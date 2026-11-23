import { authed, ok, ApiError } from "@/lib/http";
import { features } from "@/lib/env";
import { importDemoRepositories, removeDemoData } from "@/services/repository.service";
import { enqueue } from "@/jobs/dispatch";

/** Load clearly-labelled sample repositories (demo mode only). */
export const POST = authed(async (_req, { user }) => {
  if (!features.demoMode()) throw new ApiError(403, "demo_disabled", "Demo mode is disabled on this deployment");
  const count = await importDemoRepositories(user.id);
  await enqueue({ userId: user.id, type: "aggregate_contributions", idempotencyKey: `contrib:${user.id}` });
  return ok({ imported: count });
});

export const DELETE = authed(async (_req, { user }) => {
  await removeDemoData(user.id);
  return ok({ removed: true });
});

// Without Inngest, jobs run after the response within this function invocation.
export const maxDuration = 300;
