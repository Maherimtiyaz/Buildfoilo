import type { JobHandler } from "@/services/job.service";
import { syncRepositories } from "@/services/repository.service";
import { aggregateContributions } from "@/services/contribution.service";
import { log } from "@/lib/logger";

export const syncRepositoriesHandler: JobHandler = async (ctx) => {
  const result = await syncRepositories(ctx.job.userId, ctx);
  // Contribution data depends on the synced repository list; refresh it too.
  await aggregateContributions(ctx.job.userId).catch((err) => log.warn("sync.contribution_refresh_failed", { error: err, userId: ctx.job.userId }));
  return result;
};
