import { authed, ok, notFound } from "@/lib/http";
import { getJobForUser } from "@/services/job.service";

export const GET = authed<{ id: string }>(async (_req, { user, params }) => {
  const job = await getJobForUser(user.id, params.id);
  if (!job) throw notFound("Job");
  return ok({ job });
});
