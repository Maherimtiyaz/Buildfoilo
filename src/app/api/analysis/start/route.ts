import { z } from "zod";
import { authed, ok, parseJson } from "@/lib/http";
import { TONES } from "@/schemas";
import { startAnalyses } from "@/services/analysis.service";
import { getJobForUser } from "@/services/job.service";
import { dispatchJob } from "@/jobs/dispatch";

const body = z.object({ repositoryIds: z.array(z.string().uuid()).min(1).max(25), tone: z.enum(TONES).default("professional") });

export const POST = authed(
  async (req, { user }) => {
    const { repositoryIds, tone } = await parseJson(req, body);
    const results = await startAnalyses(user, repositoryIds, tone);
    for (const r of results.filter((x) => x.created)) {
      const job = await getJobForUser(user.id, r.jobId);
      if (job) await dispatchJob(job);
    }
    return ok({ analyses: results }, { status: 202 });
  },
  { rateLimit: { limit: 30, windowMs: 60 * 60 * 1000, key: "analysis" } },
);

// Without Inngest, jobs run after the response within this function invocation.
export const maxDuration = 300;
