/**
 * Browser error reporting. With NEXT_PUBLIC_SENTRY_DSN, Sentry is loaded
 * lazily (not part of the main bundle). Without it, uncaught errors are sent
 * to /api/errors, which writes them to the server log.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  void import("@sentry/nextjs").then((Sentry) =>
    Sentry.init({
      dsn,
      tracesSampleRate: 0,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
      dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: { deny: ["token", "code", "state"] } },
    }),
  );
} else if (typeof window !== "undefined") {
  let sent = 0;
  const report = (message: string, stack?: string) => {
    if (sent++ >= 5) return; // a broken page shouldn't flood the endpoint
    const body = JSON.stringify({ message: message.slice(0, 500), stack: stack?.slice(0, 4000), path: location.pathname });
    navigator.sendBeacon?.("/api/errors", new Blob([body], { type: "application/json" }));
  };
  window.addEventListener("error", (e) => report(e.message, e.error instanceof Error ? e.error.stack : undefined));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    report(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined);
  });
}

export {};
