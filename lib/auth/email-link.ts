import { safeReturnPath } from "../account-helpers";

export const EMAIL_LINK_SECONDS = 600;
export const EMAIL_INTENT_COOKIE = "woff_email_intent";
export const EMAIL_LINK_COOKIE = "woff_email_link";

export function getEmailLink(token: unknown, intent: unknown, next: unknown) {
  if (typeof token !== "string" || !/^[a-zA-Z0-9_-]{20,128}$/.test(token)) return null;
  const nonce = typeof intent === "string" && /^[a-f0-9]{48}$/.test(intent) ? intent : "";
  return { token, nonce, next: safeReturnPath(next) };
}

export function readEmailLink(value: string | undefined) {
  if (!value || value.length > 3500) return null;
  try {
    const data = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    return getEmailLink(data?.token, data?.nonce, data?.next);
  } catch {
    return null;
  }
}
