import type { JobHandler } from "@/services/job.service";
import { runAnalysisJob } from "@/services/analysis.service";

export const analyzeRepositoryHandler: JobHandler = (ctx) => runAnalysisJob(ctx);
