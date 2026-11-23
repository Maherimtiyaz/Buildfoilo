import { z } from "zod";
import { authed, ok } from "@/lib/http";
import { listLanguages, listRepositories } from "@/services/repository.service";

const query = z.object({
  filter: z.enum(["all", "featured", "recent", "starred", "analyzed", "not_analyzed", "imported"]).default("all"),
  language: z.string().max(60).nullish(),
});

export const GET = authed(async (req, { user }) => {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const { filter, language } = query.parse(params);
  const [repositories, languages] = await Promise.all([listRepositories(user.id, { filter, language }), listLanguages(user.id)]);
  return ok({ repositories: repositories.map(({ readme: _readme, ...r }) => r), languages });
});
