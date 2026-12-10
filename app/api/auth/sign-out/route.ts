import { NextResponse } from "next/server";
import { authOrigin } from "@/lib/auth";
import { EMAIL_INTENT_COOKIE, EMAIL_LINK_COOKIE } from "@/lib/auth/email-link";
import { legacyCookieNames } from "@/lib/auth/legacy-session";
import { requestWoffAuth } from "@/lib/auth/request";

export async function POST(request: Request) {
  const origin = authOrigin();
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  const requestOrigin = request.headers.get("origin");
  // Woff's no-referrer policy makes browsers send Origin: null on native forms.
  const sameOriginForm = requestOrigin === "null" &&
    request.headers.get("sec-fetch-site") === "same-origin" && new URL(request.url).origin === origin;
  if (requestOrigin !== origin && !sameOriginForm) return new Response(null, { status: 403, headers });

  const authHeaders = new Headers(request.headers);
  if (sameOriginForm) authHeaders.set("origin", origin);

  let signedOut: Response;
  try {
    signedOut = await requestWoffAuth("/sign-out", authHeaders, {});
  } catch {
    return NextResponse.redirect(new URL("/account?notice=sign-out-failed", origin), { status: 303, headers });
  }
  const location = signedOut.ok ? "/sign-in" : "/account?notice=sign-out-failed";
  const response = NextResponse.redirect(new URL(location, origin), { status: 303, headers });
  if (signedOut.ok) {
    for (const name of [EMAIL_INTENT_COOKIE, EMAIL_LINK_COOKIE, ...legacyCookieNames(request.headers)]) {
      response.cookies.delete(name);
    }
    for (const value of signedOut.headers.getSetCookie()) response.headers.append("Set-Cookie", value);
  }
  return response;
}
