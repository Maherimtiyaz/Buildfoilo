import { authed, ok } from "@/lib/http";
import { dateRangeSchema } from "@/schemas";
import { getContributionSummary } from "@/services/contribution.service";

export const GET = authed(async (req, { user }) => {
  const range = dateRangeSchema.catch("12m").parse(new URL(req.url).searchParams.get("range"));
  return ok(await getContributionSummary(user.id, range));
});
