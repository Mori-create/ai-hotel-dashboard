const BASE = "http://internal.invalid";

/**
 * Returns `value` if it is a same-site path (e.g. "/dashboard?tab=1"), otherwise `fallback`.
 * Guards post-login redirects against open-redirect tricks such as "//evil.com",
 * "/\evil.com" or "https://evil.com".
 */
export function safeRedirectPath(value: unknown, fallback = "/login"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  try {
    // The URL parser strips tabs/newlines, so "/\t/evil.com" would become "//evil.com".
    // Resolving against a dummy origin catches every form that escapes the site.
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
