import { authed, ok } from "@/lib/http";
import { getTechnologyOverview } from "@/services/technology.service";

export const GET = authed(async (_req, { user }) => ok(await getTechnologyOverview(user.id)));
