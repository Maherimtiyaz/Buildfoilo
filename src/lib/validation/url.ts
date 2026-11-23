import { z } from "zod";

/**
 * Accepts only absolute http(s) URLs without credentials. Used for every
 * user-supplied link we render (live demo, social links, …) so `javascript:`
 * and `data:` URLs can never reach an href.
 */
export function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    if (url.username || url.password) return false;
    return url.hostname.includes(".") || url.hostname === "localhost";
  } catch {
    return false;
  }
}

export const safeHttpUrl = z
  .string()
  .trim()
  .max(500)
  .refine(isSafeHttpUrl, "Enter a full http(s) URL, e.g. https://example.com");

/** Returns the URL if safe, otherwise null — for rendering untrusted data. */
export function safeHref(value: string | null | undefined): string | null {
  if (!value) return null;
  return isSafeHttpUrl(value) ? value : null;
}

/** Only allow same-site relative redirects ("/dashboard"), never "//evil.com". */
export function safeRedirectPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  return value;
}

/**
 * Images rendered on public pages may only come from our own storage or GitHub
 * avatars, never arbitrary hosts (prevents tracking pixels and mixed content).
 */
export function isAllowedImageUrl(value: string): boolean {
  if (/^\/uploads\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(value)) return true;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (url.hostname === "avatars.githubusercontent.com") return true;
    return /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) && url.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

export const imageUrl = z.string().trim().max(1000).refine(isAllowedImageUrl, "Images must be uploaded through Buildfolio");
