import { z } from "zod";
import { authed, ok, parseJson, notFound } from "@/lib/http";
import { TONES } from "@/schemas";
import { getAnalysisForUser, startAnalyses } from "@/services/analysis.service";
import { getJobForUser } from "@/services/job.service";
import { dispatchJob } from "@/jobs/dispatch";

const body = z.object({ tone: z.enum(TONES).default("professional") });

/** Re-run the analysis for the same repository. User-edited sections are preserved. */
export const POST = authed<{ id: string }>(
  async (req, { user, params }) => {
    const { tone } = await parseJson(req, body);
    const row = await getAnalysisForUser(user.id, params.id);
    if (!row) throw notFound("Analysis");
    // An explicit full regeneration uses the quality-tier model.
    const [result] = await startAnalyses(user, [row.repo.id], tone, { quality: true });
    if (result?.created) {
      const job = await getJobForUser(user.id, result.jobId);
      if (job) await dispatchJob(job);
    }
    return ok({ analysis: result }, { status: 202 });
  },
  { rateLimit: { limit: 30, windowMs: 60 * 60 * 1000, key: "analysis" } },
);

// Without Inngest, jobs run after the response within this function invocation.
export const maxDuration = 300;
