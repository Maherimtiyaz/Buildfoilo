import { authed, ok } from "@/lib/http";
import { getAiUsage } from "@/services/ai-quota.service";

export const GET = authed(async (_req, { user }) => ok(await getAiUsage(user.id)));
