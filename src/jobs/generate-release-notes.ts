import type { JobHandler } from "@/services/job.service";
import { generateReleaseNotesJob } from "@/services/release.service";

export const generateReleaseNotesHandler: JobHandler = (ctx) => generateReleaseNotesJob(ctx);
