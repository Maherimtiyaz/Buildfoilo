import { z } from "zod";
import { authed, ok, parseJson } from "@/lib/http";
import { env } from "@/lib/env";
import { setPortfolioPublished } from "@/services/portfolio.service";

const body = z.object({ published: z.boolean() });

export const POST = authed(async (req, { user }) => {
  const { published } = await parseJson(req, body);
  const portfolio = await setPortfolioPublished(user.id, published);
  return ok({ published: portfolio.published, url: `${env().APP_URL}/@${user.username}` });
});
