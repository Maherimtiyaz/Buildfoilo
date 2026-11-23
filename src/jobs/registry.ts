import "server-only";
import type { JobType } from "@/lib/db/schema";
import type { JobHandler } from "@/services/job.service";
import { syncRepositoriesHandler } from "./sync-repositories";
import { analyzeRepositoryHandler } from "./analyze-repository";
import { aggregateContributionsHandler } from "./aggregate-contributions";
import { generateReleaseNotesHandler } from "./generate-release-notes";

export const JOB_HANDLERS: Record<JobType, JobHandler> = {
  sync_repositories: syncRepositoriesHandler,
  analyze_repository: analyzeRepositoryHandler,
  aggregate_contributions: aggregateContributionsHandler,
  generate_release_notes: generateReleaseNotesHandler,
};
