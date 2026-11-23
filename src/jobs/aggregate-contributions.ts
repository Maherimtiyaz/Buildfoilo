import type { JobHandler } from "@/services/job.service";
import { aggregateContributions } from "@/services/contribution.service";

export const aggregateContributionsHandler: JobHandler = (ctx) => aggregateContributions(ctx.job.userId, ctx);
