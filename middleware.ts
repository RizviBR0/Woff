import { NextResponse, type NextRequest } from "next/server";
import { hasLegacySession } from "@/lib/auth/legacy-session";
import { bootstrapWoffSession } from "@/lib/auth/request";
import { isValidRoomSlug, normalizeRoomSlug } from "@/lib/room-slug";

const PRIVATE_PAGE_HEADERS = {
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "private, no-store",
};

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const segments = pathname.split("/").filter(Boolean);
  const isRoomPath =
    (segments.length === 1 || segments.length === 2) &&
    isValidRoomSlug(normalizeRoomSlug(segments[0] || ""));
  const needsGuestSession =
    isRoomPath || pathname === "/new" || pathname.startsWith("/s/") || pathname.startsWith("/n/");
  const accountPath =
    pathname === "/dashboard" || pathname.startsWith("/account") ||
    pathname.startsWith("/checkout") || pathname === "/sign-in" ||
    pathname === "/sign-up" || pathname === "/auth/confirm";

  if (!needsGuestSession && !(accountPath && hasLegacySession(request.headers))) {
    return NextResponse.next();
  }

  try {
    const { headers, setCookies } = await bootstrapWoffSession(request.headers, needsGuestSession);
    const response = NextResponse.next({ request: { headers } });
    for (const value of setCookies) response.headers.append("Set-Cookie", value);
    if (isRoomPath || pathname.startsWith("/s/") || pathname === "/auth/confirm") {
      for (const [name, value] of Object.entries(PRIVATE_PAGE_HEADERS)) response.headers.set(name, value);
    }
    return response;
  } catch {
    return new NextResponse("Woff could not prepare your session. Refresh to try again.", {
      status: 503, headers: PRIVATE_PAGE_HEADERS,
    });
  }
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/((?!api/cleanup-storage|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
