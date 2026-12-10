import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { getAuth } from "../auth";

export const readWoffSession = cache(async () => {
  return getAuth().api.getSession({ headers: await headers(), query: { disableRefresh: true } });
});

export async function commitWoffCookies(values: string[]) {
  if (!values.length) return;
  const jar = await cookies();
  for (const value of values) {
    for (const [name, cookie] of parseSetCookieHeader(value)) {
      jar.set(name, cookie.value, toCookieOptions(cookie));
    }
  }
}
