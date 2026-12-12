"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, authOrigin, googleAuthConfigured } from "@/lib/auth";
import { getLaunchConfig } from "@/lib/launch-config";
import { isVerifiedSender, safeReturnPath } from "@/lib/account-helpers";
import { emailProviderConfigured } from "@/lib/auth/email";
import { EMAIL_INTENT_COOKIE, EMAIL_LINK_SECONDS } from "@/lib/auth/email-link";
import { requestWoffAuth } from "@/lib/auth/request";
import { commitWoffCookies, readWoffSession } from "@/lib/auth/session";

export type SignInState = { ok?: boolean; message?: string; email?: string };

export async function sendSignInEmail(
  _previous: SignInState,
  form: FormData,
): Promise<SignInState> {
  const config = getLaunchConfig();
  if (!config.accountsEnabled || !config.emailDeliveryVerified || !emailProviderConfigured())
    return { message: "Email sign-in is being prepared. Your current rooms still work in this browser." };

  const email = String(form.get("email") || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith("@guest.woff.invalid"))
    return { message: "Enter a valid email address." };
  const existing = form.get("mode") === "existing";
  const next = safeReturnPath(form.get("next"));
  const success: SignInState = {
    ok: true,
    email,
    message: existing
      ? "If this email has an account, a sign-in link is on its way. Open it in this browser within 10 minutes."
      : "Check your email for your confirmation link. Open it in this browser within 10 minutes to keep your rooms attached.",
  };

  try {
    const session = await readWoffSession();
    if (isVerifiedSender(session?.user ?? null))
      return { message: "You are already signed in. Open your account to continue." };

    const nonce = randomBytes(24).toString("hex");
    const auth = await getAuth().$context;
    const account = await auth.internalAdapter.findUserByEmail(email);
    if (existing && !isVerifiedSender(account?.user ?? null)) return success;

    const response = await requestWoffAuth("/sign-in/magic-link", await headers(), {
      email, callbackURL: next, metadata: { nonce, next },
    });
    if (response.status === 429) return { message: "Please wait before requesting another email." };
    if (!response.ok) return { message: "Email could not be sent. Please try again later." };

    (await cookies()).set(EMAIL_INTENT_COOKIE, nonce + "." + (session?.user.id ?? ""), {
      httpOnly: true, sameSite: "lax", secure: authOrigin().startsWith("https:"),
      path: "/", maxAge: EMAIL_LINK_SECONDS,
    });
    return success;
  } catch {
    return { message: "Email sign-in is unavailable. Your current rooms still work in this browser." };
  }
}

async function startGoogle(next: string, linkAccount: boolean) {
  const failurePath = linkAccount
    ? "/account?notice=google-link-failed"
    : `/sign-in?${new URLSearchParams({ provider: "google", next })}`;
  const session = await readWoffSession();
  const verified = isVerifiedSender(session?.user ?? null);
  if (!googleAuthConfigured() || !getLaunchConfig().accountsEnabled)
    redirect(failurePath);
  if (verified !== linkAccount) redirect(verified ? next : "/sign-in?next=%2Faccount");

  let destination: string | undefined;
  try {
    const result = await requestWoffAuth(linkAccount ? "/link-social" : "/sign-in/social", await headers(), {
      provider: "google",
      callbackURL: next,
      errorCallbackURL: failurePath,
      disableRedirect: true,
    });
    if (result.ok) {
      const { url } = await result.json();
      const google = new URL(url);
      if (google.origin === "https://accounts.google.com") {
        await commitWoffCookies(result.headers.getSetCookie());
        destination = google.href;
      }
    }
  } catch {
    // The browser retains its current account and guest identity.
  }
  redirect(destination ?? failurePath);
}

export async function signInWithGoogle(form: FormData) {
  return startGoogle(safeReturnPath(form.get("next")), false);
}

export async function linkGoogleAccount() {
  return startGoogle("/account?notice=google-connected", true);
}
