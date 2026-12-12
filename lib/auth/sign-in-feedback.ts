const messages: Record<string, string> = {
  "transfer-required": "This browser has rooms under a different account. Sign in here and request a fresh email link to bring them with you. Your current rooms are still safe.",
  "transfer-expired": "Your room transfer link expired. Request a new sign-in link in this browser to keep your rooms together.",
  "transfer-failed": "We could not transfer your rooms. Your current session was kept. Request a fresh link and try again.",
  "account-unavailable": "We could not prepare your account just now. Your current session was kept. Please try again later.",
};

export function signInErrorMessage(error?: string | string[], provider?: string | string[]) {
  const codes = typeof error === "string" ? [error] : error ?? [];

  // Older Google redirects can include both the Woff marker and the provider code.
  if (codes.includes("account_not_linked")) {
    return "Google hasn’t been connected to this Woff account. Continue with email. Once signed in, go to Account and choose Connect Google.";
  }
  if (provider === "google" || codes.includes("provider")) {
    if (codes.includes("access_denied")) return "Google sign-in was cancelled. Try again or continue with email.";
    return "Google sign-in could not be completed. Try again or continue with email.";
  }

  const [code] = codes;
  if (!code) return undefined;
  return Object.prototype.hasOwnProperty.call(messages, code)
    ? messages[code]
    : "That email link could not be completed. Request a new link and open it in this browser.";
}
