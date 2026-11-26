import type { Instrumentation } from "next";

/** Runs once per server instance at startup. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initServerMonitoring } = await import("@/lib/observability");
    await initServerMonitoring();
  }
}

/** Every uncaught server error (pages, route handlers, server actions) lands here. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError, sentryServer } = await import("@/lib/observability");
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
  reportError(err, {
    event: "request.error",
    path: request.path,
    method: request.method,
    requestId: (request.headers["x-request-id"] as string | undefined) ?? undefined,
    routePath: context.routePath,
    routeType: context.routeType,
    digest,
  });
  // Sentry's Next.js integration also attaches request/route details when enabled.
  sentryServer()?.captureRequestError(err, request, context);
};
