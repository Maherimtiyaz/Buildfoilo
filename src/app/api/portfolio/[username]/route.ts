import { publicRoute, ok, notFound } from "@/lib/http";
import { usernameSchema } from "@/schemas";
import { getPublicPortfolio } from "@/services/public-portfolio.service";

/** Public JSON for a published portfolio (no auth). */
export const GET = publicRoute<{ username: string }>(
  async (_req, { params }) => {
    const username = usernameSchema.safeParse(params.username);
    if (!username.success) throw notFound("Portfolio");
    const data = await getPublicPortfolio(username.data, null);
    if (!data) throw notFound("Portfolio");
    const { isOwner: _o, ...rest } = data;
    return ok(rest);
  },
  { rateLimit: { limit: 120, windowMs: 60 * 1000, key: "public-portfolio" } },
);
