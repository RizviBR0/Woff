import { applySetCookies } from "better-auth/cookies";
import { AUTH_BASE_PATH, authOrigin, getAuth } from "../auth";
import { hasLegacySession } from "./legacy-session";

export function requestWoffAuth(path: string, requestHeaders: Headers, body?: Record<string, unknown>) {
  const headers = new Headers(requestHeaders);
  headers.delete("content-length");
  if (body) headers.set("content-type", "application/json");
  return getAuth().handler(new Request(`${authOrigin()}${AUTH_BASE_PATH}${path}`, {
    headers,
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  }));
}

export async function bootstrapWoffSession(requestHeaders: Headers, allowGuest: boolean, sessionAlreadyMissing = false) {
  const headers = new Headers(requestHeaders);
  const setCookies: string[] = [];
  const acceptCookies = (response: Response) => {
    if (!response.ok) throw new Error("Woff could not prepare your session.");
    const updates = response.headers.getSetCookie();
    applySetCookies(headers, updates);
    setCookies.push(...updates);
  };

  if (!sessionAlreadyMissing) {
    const session = await getAuth().api.getSession({ headers, returnHeaders: true });
    const refreshed = session.headers.getSetCookie();
    applySetCookies(headers, refreshed);
    setCookies.push(...refreshed);
    if (session.response) return { headers, setCookies };
  }

  if (hasLegacySession(headers)) {
    const adopted = await getAuth().api.adoptLegacySession({ headers, asResponse: true });
    acceptCookies(adopted);
    const { migrated } = await adopted.json();
    if (migrated) return { headers, setCookies };
  }

  if (allowGuest) {
    // This request is created by Woff during a page visit, including link opens
    // from other sites. Keep Better Auth's origin checks on the public actions.
    const guestHeaders = new Headers(headers);
    guestHeaders.set("origin", authOrigin());
    for (const name of ["sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest"]) guestHeaders.delete(name);
    acceptCookies(await requestWoffAuth("/sign-in/anonymous", guestHeaders, {}));
  }
  return { headers, setCookies };
}
