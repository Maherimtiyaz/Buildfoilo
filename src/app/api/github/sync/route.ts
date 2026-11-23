import { authed, ok, ApiError } from "@/lib/http";
import { getGitHubAccount } from "@/services/github.service";
import { enqueue } from "@/jobs/dispatch";

export const POST = authed(
  async (_req, { user }) => {
    if (!(await getGitHubAccount(user.id))) throw new ApiError(400, "github_not_connected", "Connect GitHub first");
    const job = await enqueue({ userId: user.id, type: "sync_repositories", idempotencyKey: `sync:${user.id}` });
    return ok({ job }, { status: 202 });
  },
  { rateLimit: { limit: 10, windowMs: 10 * 60 * 1000 } },
);

// Without Inngest, jobs run after the response within this function invocation.
export const maxDuration = 300;
