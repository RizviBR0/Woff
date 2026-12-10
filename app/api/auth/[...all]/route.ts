import { NextResponse } from "next/server";
import { AUTH_BASE_PATH, authOrigin, getAuth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const publicPaths = new Set(["/ok", "/get-session", "/token", "/jwks", "/callback/google"]);
const privateHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function GET(request: Request) {
  const path = new URL(request.url).pathname.slice(AUTH_BASE_PATH.length);
  if (!publicPaths.has(path)) return new Response(null, { status: 404, headers: privateHeaders });

  try {
    const result = await getAuth().handler(request);
    if (path === "/callback/google" && result.status >= 400) {
      // A failed link/room transfer never replaces the browser's existing session.
      return NextResponse.redirect(new URL("/sign-in?error=transfer-failed", authOrigin()), {
        status: 303, headers: privateHeaders,
      });
    }
    const headers = new Headers(result.headers);
    for (const [name, value] of Object.entries(privateHeaders)) headers.set(name, value);
    return new Response(result.body, { status: result.status, headers });
  } catch {
    if (path === "/callback/google") {
      return NextResponse.redirect(new URL("/sign-in?error=provider", authOrigin()), {
        status: 303, headers: privateHeaders,
      });
    }
    return new Response(null, { status: 503, headers: privateHeaders });
  }
}
