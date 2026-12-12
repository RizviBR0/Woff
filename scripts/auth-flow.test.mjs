import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import vm from "node:vm";
import ts from "typescript";
import * as accountHelpers from "../lib/account-helpers.ts";
import { signInErrorMessage } from "../lib/auth/sign-in-feedback.ts";

const site = "https://woff-three.vercel.app";
const guest = { id: "guest", isAnonymous: true, emailVerified: false };
const sender = { id: "sender", email: "sender@example.invalid", isAnonymous: false, emailVerified: true };
const nonce = "a".repeat(48);
const token = "b".repeat(32);

function loadModule(path, dependencies, globals = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require(name) {
      assert.ok(name in dependencies, "Unexpected dependency: " + name);
      return dependencies[name];
    },
    URL, URLSearchParams, Buffer, Headers, Response, AbortSignal,
    ...globals,
  });
  return exports;
}

const emailLink = loadModule("../lib/auth/email-link.ts", { "../account-helpers": accountHelpers });

function loadEmailProvider(env, fetch) {
  return loadModule("../lib/auth/email.ts", {
    "../account-helpers": accountHelpers,
    "./brevo-mcp": loadModule("../lib/auth/brevo-mcp.ts", {}, { fetch }),
  }, { process: { env }, fetch });
}

test("Brevo sends a plain-text sign-in link on Woff's configured origin", async () => {
  const providerCalls = [];
  const { deliverMagicLink } = loadEmailProvider({
    BREVO_API_KEY: "fixture-brevo-key",
    BREVO_MCP_KEY: "fixture-mcp-key",
    BREVO_SENDER_EMAIL: "woff-sender@example.test",
  }, async (url, options) => {
    providerCalls.push({ url, options });
    return Response.json({ messageId: "fixture-message" }, { status: 201 });
  });
  await deliverMagicLink(site, { email: sender.email, token, metadata: { next: "/checkout", nonce } });
  assert.equal(providerCalls.length, 1);
  const { url, options } = providerCalls[0];
  assert.equal(url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(options.method, "POST");
  assert.equal(options.headers["api-key"], "fixture-brevo-key");
  assert.equal(options.redirect, "error");
  const message = JSON.parse(options.body);
  assert.deepEqual(message.sender, { name: "Woff", email: "woff-sender@example.test" });
  assert.deepEqual(message.to, [{ email: sender.email }]);
  const link = new URL(message.textContent.split("\n")[1]);
  assert.equal(link.origin, site);
  assert.equal(link.pathname, "/auth/link");
  assert.equal(link.searchParams.get("token"), token);
  assert.equal(link.searchParams.get("next"), "/checkout");
  assert.equal(link.searchParams.get("intent"), nonce);
});

test("Brevo MCP sends once and requires a transactional email receipt", async () => {
  for (const failure of [false, true]) {
    const calls = [];
    const { emailProviderConfigured, deliverMagicLink } = loadEmailProvider({
      BREVO_MCP_KEY: "fixture-mcp-key",
      BREVO_SENDER_EMAIL: "woff-sender@example.test",
    }, async (url, { headers, body, redirect }) => {
      assert.equal(url, "https://mcp.brevo.com/v1/brevo_transac_templates/mcp");
      assert.equal(redirect, "error");
      assert.equal(headers.get("Authorization"), "Bearer fixture-mcp-key");
      assert.equal(headers.get("api-key"), null);
      const request = JSON.parse(body);
      calls.push(request.method);
      assert.equal(request.jsonrpc, "2.0");

      if (request.method === "initialize") {
        return Response.json({ jsonrpc: "2.0", id: request.id, result: { protocolVersion: "2025-06-18" } }, {
          headers: { "Mcp-Session-Id": "fixture-session" },
        });
      }

      assert.equal(headers.get("MCP-Protocol-Version"), "2025-06-18");
      assert.equal(headers.get("Mcp-Session-Id"), "fixture-session");
      if (request.method === "notifications/initialized") return new Response(null, { status: 202 });

      assert.equal(request.params.name, "send_transac_email");
      assert.deepEqual(request.params.arguments.to, [{ email: sender.email }]);
      assert.match(request.params.arguments.textContent, /https:\/\/woff-three\.vercel\.app\/auth\/link\?token=/);
      const result = failure ? { isError: true } : {
        content: [{ type: "text", text: JSON.stringify({ messageId: "fixture-message" }) }],
      };
      const data = JSON.stringify({ jsonrpc: "2.0", id: request.id, result });
      return new Response(`: stream open\r\n\r\nevent: message\r\ndata: ${data}\r\n\r\n`, {
        headers: { "Content-Type": "text/event-stream" },
      });
    });

    assert.equal(emailProviderConfigured(), true);
    const delivery = deliverMagicLink(site, { email: sender.email, token });
    if (failure) await assert.rejects(delivery, { message: "Sign-in email delivery failed." });
    else await delivery;
    assert.deepEqual(calls, ["initialize", "notifications/initialized", "tools/call"]);
  }
});

function fixture({ user = guest, known = true, responder, google = true } = {}) {
  const jar = new Map();
  const calls = [];
  let committedCookies = [];
  const deps = {
    "node:crypto": { randomBytes },
    "next/headers": {
      headers: async () => new Headers(),
      cookies: async () => ({
        get: name => jar.get(name),
        set: (name, value, options) => jar.set(name, { value, options }),
        delete: ({ name }) => jar.delete(name),
      }),
    },
    "next/navigation": {
      redirect(destination) { throw Object.assign(new Error("redirect"), { destination }); },
    },
    "@/lib/auth": {
      authOrigin: () => site,
      googleAuthConfigured: () => google,
      getAuth: () => ({
        $context: Promise.resolve({ internalAdapter: { findUserByEmail: async () => known ? { user: sender } : null } }),
      }),
    },
    "@/lib/launch-config": { getLaunchConfig: () => ({ accountsEnabled: true, emailDeliveryVerified: true }) },
    "@/lib/account-helpers": accountHelpers,
    "@/lib/auth/email": { emailProviderConfigured: () => true },
    "@/lib/auth/email-link": emailLink,
    "@/lib/auth/session": {
      readWoffSession: async () => user ? { user } : null,
      commitWoffCookies: async (cookies) => { committedCookies = cookies; },
    },
    "@/lib/auth/request": {
      requestWoffAuth: async (path, _headers, body) => {
        calls.push({ path, body });
        return responder ? responder(path) : new Response(null, { status: 200 });
      },
    },
  };
  return {
    jar, calls, get committed() { return committedCookies; },
    actions: loadModule("../app/sign-in/actions.ts", deps),
    confirm: loadModule("../app/auth/confirm/actions.ts", deps).confirmEmailLink,
  };
}

function signInForm(mode = "existing", next = "/checkout?plan=pro#summary") {
  const form = new FormData();
  form.set("email", "  Sender@Example.invalid  ");
  form.set("mode", mode);
  form.set("next", next);
  return form;
}

function stageLink(f, intent) {
  f.jar.set(emailLink.EMAIL_LINK_COOKIE, {
    value: Buffer.from(JSON.stringify({ token, nonce, next: "/checkout" })).toString("base64url"),
  });
  if (intent) f.jar.set(emailLink.EMAIL_INTENT_COOKIE, { value: intent });
}

const redirectedTo = (destination) => (error) => error.destination === destination;

test("auth redirects accept only local app destinations", () => {
  assert.equal(accountHelpers.safeReturnPath("/checkout?plan=pro#summary"), "/checkout?plan=pro#summary");
  for (const path of [
    "//example.invalid", "/%2f%2fexample.invalid", "/%5cexample.invalid", "/%zz",
    "/auth/confirm", "/notes/../auth/callback", "/api/auth/token", "/" + "a".repeat(2048),
  ]) assert.equal(accountHelpers.safeReturnPath(path), "/dashboard", path);
});

test("email sign-in binds the verified request to the guest browser and keeps checkout as the destination", async () => {
  const f = fixture();
  const result = await f.actions.sendSignInEmail({}, signInForm());
  assert.equal(result.ok, true);
  assert.equal(result.email, sender.email);
  assert.equal(f.calls[0].path, "/sign-in/magic-link");
  assert.equal(f.calls[0].body.callbackURL, "/checkout?plan=pro#summary");
  const intent = f.jar.get(emailLink.EMAIL_INTENT_COOKIE);
  assert.equal(intent.value, f.calls[0].body.metadata.nonce + ".guest");
  assert.equal(intent.options.httpOnly, true);
  assert.equal(intent.options.secure, true);
});

test("existing-account mode returns the same public status for an unknown email", async () => {
  const f = fixture({ known: false });
  const sent = fixture();
  assert.deepEqual(JSON.stringify(await f.actions.sendSignInEmail({}, signInForm())), JSON.stringify(await sent.actions.sendSignInEmail({}, signInForm())));
  assert.equal(f.calls.length, 0);
});

test("failed email delivery leaves the current browser intent and session intact", async () => {
  const f = fixture({ responder: () => new Response(null, { status: 429 }) });
  f.jar.set(emailLink.EMAIL_INTENT_COOKIE, { value: "previous" });
  const result = await f.actions.sendSignInEmail({}, signInForm());
  assert.match(result.message, /wait/);
  assert.equal(f.jar.get(emailLink.EMAIL_INTENT_COOKIE).value, "previous");
  assert.equal(f.committed.length, 0);
});

test("an email link cannot replace an unrelated guest session", async () => {
  const f = fixture();
  stageLink(f, nonce + ".other-guest");
  await assert.rejects(f.confirm(), redirectedTo("/sign-in?error=transfer-required"));
  assert.equal(f.calls.length, 0);
  assert.equal(f.committed.length, 0);
});

test("a failed room transfer cannot publish the target session cookie", async () => {
  const f = fixture({ responder: () => new Response(null, {
    status: 409, headers: { "set-cookie": "woff.session_token=failing" },
  }) });
  stageLink(f, nonce + ".guest");
  await assert.rejects(f.confirm(), redirectedTo("/sign-in?error=transfer-failed"));
  assert.equal(f.committed.length, 0);
});

test("a confirmed email commits the Better Auth cookie only after successful verification", async () => {
  const f = fixture({ responder: () => new Response(null, {
    status: 302, headers: { location: site + "/checkout", "set-cookie": "woff.session_token=verified" },
  }) });
  stageLink(f, nonce + ".guest");
  await assert.rejects(f.confirm(), redirectedTo("/checkout"));
  assert.match(f.calls[0].path, /^\/magic-link\/verify\?/);
  assert.deepEqual(f.committed, ["woff.session_token=verified"]);
  assert.equal(f.jar.has(emailLink.EMAIL_LINK_COOKIE), false);
});

test("Google initiation commits state and permits only the Google authorization origin", async () => {
  const next = "/checkout?plan=pro#summary";
  const errorPath = "/sign-in?" + new URLSearchParams({ provider: "google", next });
  for (const [origin, expected] of [["https://accounts.google.com", true], ["https://other.invalid", false]]) {
    const url = origin + "/o/oauth2/v2/auth";
    const f = fixture({ responder: () => Response.json({ url }, { headers: { "set-cookie": "woff.oauth_state=proof" } }) });
    await assert.rejects(f.actions.signInWithGoogle(signInForm()), redirectedTo(expected ? url : errorPath));
    assert.equal(f.calls[0].body.provider, "google");
    assert.equal(f.calls[0].body.callbackURL, next);
    assert.equal(f.calls[0].body.errorCallbackURL, errorPath);
    assert.equal(f.committed.length, expected ? 1 : 0);
  }
});

test("an unlinked Google account gets email instructions and the original destination", async () => {
  const next = "/admin/room-recovery";
  const f = fixture({ responder: () => Response.json({ url: "https://accounts.google.com/o/oauth2/v2/auth" }) });
  await assert.rejects(f.actions.signInWithGoogle(signInForm("existing", next)), redirectedTo("https://accounts.google.com/o/oauth2/v2/auth"));
  const callback = new URL(f.calls[0].body.errorCallbackURL, site);
  callback.searchParams.append("error", "account_not_linked");
  assert.equal(callback.searchParams.get("next"), next);
  assert.match(signInErrorMessage(callback.searchParams.getAll("error"), callback.searchParams.get("provider")), /Continue with email.*Connect Google/);
  assert.match(signInErrorMessage(["provider", "account_not_linked"]), /Connect Google/);
  assert.match(signInErrorMessage("access_denied", "google"), /cancelled/);
});

test("connecting Google starts a link only for a signed-in sender", async () => {
  const guestFixture = fixture();
  await assert.rejects(guestFixture.actions.linkGoogleAccount(), redirectedTo("/sign-in?next=%2Faccount"));
  assert.equal(guestFixture.calls.length, 0);

  const googleUrl = "https://accounts.google.com/o/oauth2/v2/auth";
  const senderFixture = fixture({ user: sender, responder: () => Response.json({ url: googleUrl }) });
  await assert.rejects(senderFixture.actions.linkGoogleAccount(), redirectedTo(googleUrl));
  assert.equal(senderFixture.calls[0].path, "/link-social");
  assert.equal(senderFixture.calls[0].body.callbackURL, "/account?notice=google-connected");
});

test("guest sessions go to sign-in before room recovery admin authorization", async () => {
  for (const [user, expected] of [
    [null, "sign-in"],
    [guest, "sign-in"],
    [sender, "allowed"],
    [{ ...sender, email: "other@example.invalid" }, "disabled"],
    [{ ...sender, id: "different-account" }, "disabled"],
  ]) {
    const { getRoomRecoveryAccess } = loadModule("../app/admin/room-recovery/access.ts", {
      "server-only": {},
      "@/lib/account-helpers": accountHelpers,
      "@/lib/auth/session": { readWoffSession: async () => user ? { user } : null },
    }, { process: { env: {
      WOFF_ROOM_RECOVERY_ADMIN_EMAIL: sender.email,
      WOFF_ROOM_RECOVERY_ADMIN_USER_ID: sender.id,
    } } });
    assert.equal(await getRoomRecoveryAccess(), expected);
  }
});

function transferActions({ access = "allowed", rpc }) {
  return loadModule("../app/admin/room-recovery/actions.ts", {
    "./access": { getRoomRecoveryAccess: async () => access },
    "@/lib/supabase": { createServerSupabaseClient: async () => ({ rpc }) },
  }, { console: { error() {} } });
}

test("staff room lookup returns missing-room and input errors as serializable results", async () => {
  const submissions = [];
  const actions = transferActions({ rpc: async (name, params) => {
    submissions.push({ name, params });
    return { data: null, error: null };
  } });
  const invalid = await actions.previewRoomTransfer("\\x1234");
  assert.equal(invalid.ok, false);
  assert.match(invalid.message, /full recovery hash/);
  assert.equal(submissions.length, 0);

  const noRoom = await actions.previewRoomTransfer("\\x" + "A".repeat(64));
  assert.equal(noRoom.ok, false);
  assert.match(noRoom.message, /No active room available for transfer/);
  assert.equal(submissions[0].name, "preview_approved_room_transfer");
  assert.equal(submissions[0].params.p_hash, "a".repeat(64));
});

test("staff transfer keeps access checks and does not expose database errors", async () => {
  const hash = "b".repeat(64);
  const id = "00000000-0000-4000-8000-000000000001";
  const unauthorized = transferActions({
    access: "sign-in",
    rpc: async () => assert.fail("Unauthenticated request reached the database"),
  });
  assert.match((await unauthorized.previewRoomTransfer(hash)).message, /configured admin account/);

  const submissions = [];
  const actions = transferActions({ rpc: async (name, params) => {
    submissions.push({ name, params });
    return { data: null, error: { code: "fixture_failure", message: "internal payload" } };
  } });
  assert.match((await actions.completeRoomTransfer("invalid-id", hash)).message, /Look up the room again/);
  assert.equal(submissions.length, 0);
  const failure = await actions.completeRoomTransfer(id, hash);
  assert.equal(failure.ok, false);
  assert.match(failure.message, /Check the room before retrying/);
  assert.doesNotMatch(failure.message, /internal payload/);
  assert.equal(submissions[0].name, "complete_approved_room_transfer");
  assert.equal(submissions[0].params.p_approval_id, id);
});

test("sign-out accepts same-origin forms with a null Origin and blocks cross-site requests", async () => {
  const origins = [];
  const { POST } = loadModule("../app/api/auth/sign-out/route.ts", {
    "next/server": {
      NextResponse: {
        redirect(url, options) {
          const response = new Response(null, { ...options, headers: { ...options.headers, location: String(url) } });
          response.cookies = { delete() {} };
          return response;
        },
      },
    },
    "@/lib/auth": { authOrigin: () => site },
    "@/lib/auth/email-link": emailLink,
    "@/lib/auth/legacy-session": { legacyCookieNames: () => [] },
    "@/lib/auth/request": {
      requestWoffAuth: async (_path, headers) => {
        origins.push(headers.get("origin"));
        return new Response(null, { status: 200 });
      },
    },
  });
  const request = (origin, fetchSite, url = site) => new Request(url + "/api/auth/sign-out", {
    method: "POST", headers: { origin, "sec-fetch-site": fetchSite },
  });
  assert.equal((await POST(request("null", "cross-site"))).status, 403);
  assert.equal((await POST(request("null", "same-origin", "https://other.invalid"))).status, 403);
  assert.equal((await POST(request("https://other.invalid", "cross-site"))).status, 403);
  assert.deepEqual(origins, []);
  const logout = await POST(request("null", "same-origin"));
  assert.equal(logout.status, 303);
  assert.equal(logout.headers.get("location"), site + "/sign-in");
  assert.deepEqual(origins, [site]);
});
