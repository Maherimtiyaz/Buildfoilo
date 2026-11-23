import { authed, ok, notFound } from "@/lib/http";
import { getAnalysisForUser } from "@/services/analysis.service";
import { getJobForUser } from "@/services/job.service";

export const GET = authed<{ id: string }>(async (_req, { user, params }) => {
  const row = await getAnalysisForUser(user.id, params.id);
  if (!row) throw notFound("Analysis");
  const job = row.analysis.jobId ? await getJobForUser(user.id, row.analysis.jobId) : null;
  return ok({
    id: row.analysis.id,
    status: row.analysis.status,
    model: row.analysis.model,
    confidence: row.analysis.confidence,
    error: row.analysis.error,
    analyzedAt: row.analysis.analyzedAt,
    caseStudy: row.analysis.generatedContent,
    repository: { id: row.repo.id, name: row.repo.name },
    job: job && { id: job.id, status: job.status, progress: job.progress, progressMessage: job.progressMessage },
  });
});
