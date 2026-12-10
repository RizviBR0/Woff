import { NextResponse } from "next/server";
import { authOrigin } from "@/lib/auth";
import { EMAIL_LINK_COOKIE, EMAIL_LINK_SECONDS, getEmailLink } from "@/lib/auth/email-link";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const proof = getEmailLink(params.get("token"), params.get("intent"), params.get("next"));
  const origin = authOrigin();
  const response = NextResponse.redirect(new URL(proof ? "/auth/confirm" : "/sign-in?error=link", origin), {
    status: 303, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
  if (proof) {
    // Stage the link without consuming it or putting the token into a rendered page URL.
    response.cookies.set(EMAIL_LINK_COOKIE, Buffer.from(JSON.stringify(proof)).toString("base64url"), {
      httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), path: "/", maxAge: EMAIL_LINK_SECONDS,
    });
  }
  return response;
}
