import { z } from "zod";
import { authed, ok, parseJson } from "@/lib/http";
import { setRepositoriesSelected } from "@/services/repository.service";

const body = z.object({ ids: z.array(z.string().uuid()).min(1).max(200), selected: z.boolean() });

export const POST = authed(async (req, { user }) => {
  const { ids, selected } = await parseJson(req, body);
  return ok({ updated: await setRepositoriesSelected(user.id, ids, selected) });
});
