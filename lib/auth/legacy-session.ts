import { createServerClient } from "@supabase/ssr";
import { createAuthEndpoint } from "better-auth/api";
import { parseCookies, setSessionCookie } from "better-auth/cookies";

export function legacyCookieNames(headers: Headers) {
  return [...parseCookies(headers.get("cookie") || "").keys()].filter((name) =>
    /^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/.test(name),
  );
}

export function hasLegacySession(headers: Headers) {
  return legacyCookieNames(headers).length > 0;
}

/** Adopt a previously issued Supabase session during rollout. The public auth
 * route does not expose this endpoint. Woff creates new sessions in Better Auth. */
export function legacySession() {
  return {
    id: "woff-legacy-session",
    endpoints: {
      adoptLegacySession: createAuthEndpoint(
        "/adopt-woff-session",
        { method: "POST", requireHeaders: true },
        async (ctx) => {
          const requestHeaders = ctx.headers!;
          const oldNames = legacyCookieNames(requestHeaders);
          if (!oldNames.length) return ctx.json({ migrated: false });

          const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
          const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
          if (!url || !key) throw new Error("Legacy session verification requires Supabase configuration.");
          const oldCookies = parseCookies(requestHeaders.get("cookie") || "");
          const legacy = createServerClient(url, key, {
            cookies: {
              getAll: () => [...oldCookies].map(([name, value]) => ({ name, value })),
              setAll: (writes) => {
                for (const { name, value, options } of writes) {
                  oldCookies.set(name, value);
                  if (!oldNames.includes(name)) oldNames.push(name);
                  ctx.setCookie(name, value, {
                    ...options,
                    sameSite: options.sameSite === true ? "strict" : options.sameSite || undefined,
                  });
                }
              },
            },
          });

          const { data, error } = await legacy.auth.getUser();
          if (error && error.name !== "AuthSessionMissingError" &&
              ![400, 401, 403].includes(error.status ?? 0)) {
            throw new Error("Could not verify the legacy session.");
          }

          if (data.user) {
            const user = await ctx.context.internalAdapter.findUserById(data.user.id);
            if (!user) throw new Error("The legacy Woff identity has not been imported.");
            // A session for an unverified legacy browser must never promote it.
            if (user.emailVerified && (data.user.is_anonymous || !data.user.email_confirmed_at ||
                  user.email !== data.user.email?.toLowerCase())) {
              return ctx.json({ migrated: false });
            }
            const session = await ctx.context.internalAdapter.createSession(user.id);
            if (!session) throw new Error("Could not migrate the legacy session.");
            await setSessionCookie(ctx, { user, session });
          }

          for (const name of oldNames) {
            ctx.setCookie(name, "", { path: "/", maxAge: 0, sameSite: "lax" });
          }
          return ctx.json({ migrated: Boolean(data.user) });
        },
      ),
    },
  };
}
