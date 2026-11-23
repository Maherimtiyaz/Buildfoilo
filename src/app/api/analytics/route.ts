import { authed, ok } from "@/lib/http";
import { dateRangeSchema } from "@/schemas";
import { getAnalyticsSummary } from "@/services/analytics.service";

export const GET = authed(async (req, { user }) => {
  const range = dateRangeSchema.catch("30d").parse(new URL(req.url).searchParams.get("range"));
  return ok(await getAnalyticsSummary(user.id, range));
});
