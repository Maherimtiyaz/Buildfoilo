import { authed, ok } from "@/lib/http";
import { cancelJob } from "@/services/job.service";

export const POST = authed<{ id: string }>(async (_req, { user, params }) => ok({ cancelled: await cancelJob(user.id, params.id) }));
