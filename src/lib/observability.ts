import "server-only";
import { log } from "@/lib/logger";

/**
 * Error reporting. Every error is written to the structured log; when
 * SENTRY_DSN is configured it is also sent to Sentry (loaded lazily, so it
 * costs nothing when unused). Never put secrets or repository content in
 * `context`.
 */
type Sentry = typeof import("@sentry/nextjs");
let sentry: Sentry | null = null;
let initialised = false;

export async function initServerMonitoring(): Promise<void> {
  if (initialised) return;
  initialised = true;
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  const mod = await import("@sentry/nextjs");
  mod.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { deny: ["authorization", "cookie", "x-forwarded-for"] }, response: false },
      httpBodies: [],
      // Password-reset and OAuth links carry secrets in the query string.
      urlQueryParams: { deny: ["token", "code", "state"] },
    },
    // Strip cookies and auth headers defensively even though PII sending is off.
    beforeSend(event) {
      if (event.request?.headers) {
        delete event.request.headers.cookie;
        delete event.request.headers.authorization;
      }
      delete event.request?.cookies;
      return event;
    },
  });
  sentry = mod;
}

export function reportError(error: unknown, context: Record<string, unknown> = {}): void {
  log.error(String(context.event ?? "error.reported"), { error, ...context });
  if (sentry) {
    sentry.withScope((scope) => {
      for (const [k, v] of Object.entries(context)) scope.setExtra(k, v);
      sentry!.captureException(error);
    });
  }
}

export function sentryServer(): Sentry | null {
  return sentry;
}
