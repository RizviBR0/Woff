/** Accept a local destination only. Auth tokens must never redirect off-site. */
export function safeReturnPath(
  value: unknown,
  fallback = "/dashboard",
): string {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//")
  )
    return fallback;
  if (/[\\\u0000-\u0020\u007f]/.test(value)) return fallback;
  try {
    const decoded = decodeURIComponent(value);
    if (decoded.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(decoded))
      return fallback;
    const url = new URL(value, "https://woff.invalid");
    const decodedUrl = new URL(decoded, "https://woff.invalid");
    if (
      url.origin !== "https://woff.invalid" ||
      decodedUrl.origin !== "https://woff.invalid" ||
      decodedUrl.pathname === "/auth" ||
      decodedUrl.pathname.startsWith("/auth/") ||
      decodedUrl.pathname === "/api/auth" ||
      decodedUrl.pathname.startsWith("/api/auth/")
    )
      return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function isVerifiedSender(
  user: {
    email?: string;
    emailVerified?: boolean;
    isAnonymous?: boolean | null;
  } | null,
): boolean {
  return Boolean(user?.email && user.emailVerified === true && !user.isAnonymous);
}

export function formatAccountBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GiB`;
  return `${Math.ceil(Math.max(0, bytes) / 1024 ** 2)} MiB`;
}
