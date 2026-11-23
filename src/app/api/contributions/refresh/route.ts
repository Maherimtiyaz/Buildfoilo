import { authed, ok } from "@/lib/http";
import { enqueue } from "@/jobs/dispatch";

export const POST = authed(
  async (_req, { user }) => {
    const job = await enqueue({ userId: user.id, type: "aggregate_contributions", idempotencyKey: `contrib:${user.id}` });
    return ok({ job }, { status: 202 });
  },
  { rateLimit: { limit: 10, windowMs: 10 * 60 * 1000 } },
);

// Without Inngest, jobs run after the response within this function invocation.
export const maxDuration = 300;
