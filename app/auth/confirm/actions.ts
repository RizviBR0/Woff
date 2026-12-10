"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isVerifiedSender } from "@/lib/account-helpers";
import { authOrigin } from "@/lib/auth";
import { EMAIL_INTENT_COOKIE, EMAIL_LINK_COOKIE, readEmailLink } from "@/lib/auth/email-link";
import { requestWoffAuth } from "@/lib/auth/request";
import { commitWoffCookies, readWoffSession } from "@/lib/auth/session";
import { getLaunchConfig } from "@/lib/launch-config";

export async function confirmEmailLink() {
  const jar = await cookies();
  const proof = readEmailLink(jar.get(EMAIL_LINK_COOKIE)?.value);
  if (!proof || !getLaunchConfig().accountsEnabled)
    redirect("/sign-in?error=link");

  const { token, nonce, next } = proof;
  const [session, requestHeaders] = await Promise.all([readWoffSession(), headers()]);
  if (isVerifiedSender(session?.user ?? null)) redirect(next);
  if (session?.user.isAnonymous && (!/^[a-f0-9]{48}$/.test(nonce) ||
        jar.get(EMAIL_INTENT_COOKIE)?.value !== nonce + "." + session.user.id))
    redirect("/sign-in?error=transfer-required");

  const query = new URLSearchParams({ token, callbackURL: next, errorCallbackURL: "/sign-in?error=link" });
  let result: Response;
  try {
    result = await requestWoffAuth("/magic-link/verify?" + query, requestHeaders);
  } catch {
    redirect("/sign-in?error=transfer-failed");
  }
  if (result.status === 409 || result.status >= 500) redirect("/sign-in?error=transfer-failed");
  const location = result.headers.get("location");
  if (!location || new URL(location, authOrigin()).href !== new URL(next, authOrigin()).href)
    redirect("/sign-in?error=link");

  await commitWoffCookies(result.headers.getSetCookie());
  for (const name of [EMAIL_INTENT_COOKIE, EMAIL_LINK_COOKIE]) jar.delete({ name, path: "/" });
  redirect(next);
}
