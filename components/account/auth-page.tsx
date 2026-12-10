import Link from "next/link";
import Image from "next/image";
import { Check } from "lucide-react";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { SignInForm } from "@/components/account/sign-in-form";
import { Button } from "@/components/ui/button";
import { getLaunchConfig } from "@/lib/launch-config";
import { googleAuthConfigured } from "@/lib/auth";
import { emailProviderConfigured } from "@/lib/auth/email";
import { readWoffSession } from "@/lib/auth/session";
import { signInWithGoogle } from "@/app/sign-in/actions";
import { isVerifiedSender, safeReturnPath } from "@/lib/account-helpers";
import styles from "./auth.module.css";

const errors: Record<string, string> = {
  "transfer-required": "This browser has rooms under a different account. Sign in here and request a fresh email link to bring them with you. Your current rooms are still safe.",
  "transfer-expired": "Your room transfer link expired. Request a new sign-in link in this browser to keep your rooms together.",
  "transfer-failed": "We could not transfer your rooms. Your current session was kept. Request a fresh link and try again.",
  "account-unavailable": "We could not prepare your account just now. Your current session was kept. Please try again later.",
  provider: "Google sign-in could not be completed. If you already have a Woff account, use email to sign in and connect Google in your account settings.",
};

export async function AuthPage({ mode, params }: {
  mode: "existing" | "link";
  params: { next?: string | string[]; error?: string | string[]; email?: string | string[] };
}) {
  const signingUp = mode === "link";
  const config = getLaunchConfig();
  const rawNext = typeof params.next === "string" ? params.next : undefined;
  const errorKey = typeof params.error === "string" ? params.error : undefined;
  const initialEmail = typeof params.email === "string" ? params.email.slice(0, 254) : undefined;
  const errorMessage = errorKey
    ? Object.prototype.hasOwnProperty.call(errors, errorKey)
      ? errors[errorKey]
      : "That email link could not be completed. Request a new link and open it in this browser."
    : undefined;
  const next = safeReturnPath(rawNext);
  let signedInEmail: string | undefined;
  if (config.accountsEnabled) {
    try {
      const session = await readWoffSession();
      if (session && isVerifiedSender(session.user)) signedInEmail = session.user.email;
    } catch { /* The form can explain a temporary account outage on submission. */ }
  }
  return (
    <div className={styles.page}>
      <main id="main-content" className={styles.frame}>
        <header className={styles.header}>
          <Link href="/" aria-label="Woff home" className={styles.logo}>
            <Image src="/logo_dark.svg" alt="Woff" width={110} height={38} priority />
          </Link>
          <div className={styles.headerSwitch}>
            {signedInEmail ? <Link href="/account">Your account</Link> : <>
              <span>{signingUp ? "Already have an account?" : "Don’t have an account?"}</span>
              <Link href={`${signingUp ? "/sign-in" : "/sign-up"}?next=${encodeURIComponent(next)}${initialEmail ? `&email=${encodeURIComponent(initialEmail)}` : ""}`}>
                {signingUp ? "Sign in" : "Sign up"}
              </Link>
            </>}
          </div>
        </header>
        <aside className={styles.artPanel} aria-hidden="true">
          <Image
            src={signingUp ? "/auth/sign-up-art.webp" : "/auth/sign-in-art.webp"}
            alt=""
            fill
            priority
            sizes="(max-width: 760px) 100vw, 50vw"
            className={styles.art}
          />
        </aside>
        <section className={styles.formPanel} aria-label={signingUp ? "Create an account" : "Sign in to Woff"}>
          <div className={styles.formInner}>
            {signedInEmail ? <>
              <span className={styles.accountStatus}><Check size={16} aria-hidden="true" /> Signed in</span>
              <h1 className={styles.heading}>You’re signed in</h1>
              <p className={styles.description}>Continue with <span className="break-all text-foreground">{signedInEmail}</span>.</p>
              <Button asChild variant="primary" className={styles.primaryLink}><Link href={next}>{next.startsWith("/checkout") ? "Continue to Pro" : "Open your rooms"}</Link></Button>
              <Link href="/account" className={styles.secondaryLink}>Manage your account</Link>
            </> : <>
              <h1 className={styles.heading}>{signingUp ? "Create an account" : "Sign in"}</h1>
              <p className={styles.description}>{signingUp ? "Bring your Woff rooms together." : "Sign in to your Woff account."}</p>
              {errorMessage && <p role="alert" className={styles.error}>{errorMessage}</p>}
              {config.accountsEnabled && googleAuthConfigured() && (
                <form action={signInWithGoogle} className={styles.form}>
                  <input type="hidden" name="next" value={next} />
                  <button type="submit" className={styles.googleButton}>
                    <Image src="/auth/google-g.png" alt="" width={20} height={20} />
                    <span>Continue with Google</span>
                  </button>
                </form>
              )}
              <SignInForm mode={mode} next={next} enabled={config.accountsEnabled && config.emailDeliveryVerified && emailProviderConfigured()} initialEmail={initialEmail} />
            </>}
            <div className={styles.guestNote}><Link href="/">Keep sharing as a guest</Link></div>
          </div>
          <footer className={styles.footer}>
            <div><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/help">Help</Link></div>
            <AnimatedThemeToggler className={styles.themeToggle} aria-label="Change color theme" />
          </footer>
        </section>
      </main>
    </div>
  );
}
