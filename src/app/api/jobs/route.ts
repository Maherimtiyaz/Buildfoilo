import { authed, ok } from "@/lib/http";
import { listRecentJobs } from "@/services/job.service";

export const GET = authed(async (_req, { user }) => ok({ jobs: await listRecentJobs(user.id, 30) }));
