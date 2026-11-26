/** Report an error caught by a React error boundary (Sentry if configured, otherwise /api/errors). */
export function reportClientError(error: Error & { digest?: string }) {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
    void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error));
    return;
  }
  const body = JSON.stringify({ message: error.message.slice(0, 500), stack: error.stack?.slice(0, 4000), path: location.pathname, digest: error.digest });
  navigator.sendBeacon?.("/api/errors", new Blob([body], { type: "application/json" }));
}
