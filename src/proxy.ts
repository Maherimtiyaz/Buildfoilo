import { NextResponse, type NextRequest } from "next/server";

/**
 * Runs before every page and API request:
 * - assigns a request id (propagated to logs and returned as `x-request-id`);
 * - sets a nonce-based Content-Security-Policy for pages (Next.js applies the
 *   nonce to its own scripts automatically; see layout.tsx for next-themes);
 * - optimistically redirects signed-out users away from /dashboard. Real
 *   session validation still happens server-side on every page and route.
 */
/** Prerendered marketing pages: static HTML has no per-request nonce. */
const STATIC_PAGES = new Set(["/", "/features", "/how-it-works", "/examples", "/pricing", "/waitlist", "/privacy", "/terms"]);

function buildCsp(nonce: string | null): string {
  const dev = process.env.NODE_ENV !== "production";
  const supabase = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : "https://*.supabase.co";
  const sentry = process.env.NEXT_PUBLIC_SENTRY_DSN ? ` ${new URL(process.env.NEXT_PUBLIC_SENTRY_DSN).origin}` : "";
  return [
    "default-src 'self'",
    nonce
      ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`
      : // Static marketing pages render no user or AI content; Next's inline bootstrap needs 'unsafe-inline' without a nonce.
        `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    // React style={} attributes and chart libraries need inline styles; scripts are the XSS vector that matters.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://avatars.githubusercontent.com ${supabase}`,
    "font-src 'self' data:",
    `connect-src 'self'${sentry}${dev ? " ws: wss:" : ""}`,
    "frame-src 'self'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const isApi = request.nextUrl.pathname.startsWith("/api/");

  if (request.nextUrl.pathname.startsWith("/dashboard") && !request.cookies.has("bf_session")) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    const res = NextResponse.redirect(url);
    res.headers.set("x-request-id", requestId);
    return res;
  }

  const headers = new Headers(request.headers);
  headers.set("x-request-id", requestId);
  let csp: string | null = null;
  if (!isApi && STATIC_PAGES.has(request.nextUrl.pathname)) {
    csp = buildCsp(null);
  } else if (!isApi) {
    const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
    csp = buildCsp(nonce);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", csp);
  }

  const res = NextResponse.next({ request: { headers } });
  res.headers.set("x-request-id", requestId);
  if (csp) res.headers.set("content-security-policy", csp);
  return res;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.svg|apple-touch-icon.png|icon-512.png|opengraph-image|uploads/|robots.txt|sitemap).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
