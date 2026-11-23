import { authed, ok, parseJson } from "@/lib/http";
import { portfolioUpdateSchema } from "@/schemas";
import { getPortfolioWithSections, updatePortfolio } from "@/services/portfolio.service";

export const GET = authed(async (_req, { user }) => {
  const { portfolio, sections } = await getPortfolioWithSections(user.id);
  return ok({ portfolio, sections, profile: { username: user.username, name: user.name, headline: user.headline, bio: user.bio, location: user.location, avatarUrl: user.avatarUrl } });
});

export const PATCH = authed(
  async (req, { user }) => {
    const input = await parseJson(req, portfolioUpdateSchema);
    const { portfolio, sections } = await updatePortfolio(user, input);
    return ok({ portfolio, sections, savedAt: new Date().toISOString() });
  },
  { rateLimit: { limit: 240, windowMs: 60 * 1000, key: "portfolio-save" } },
);
