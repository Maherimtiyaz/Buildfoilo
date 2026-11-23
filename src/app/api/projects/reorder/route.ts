import { z } from "zod";
import { authed, ok, parseJson } from "@/lib/http";
import { reorderProjects } from "@/services/project.service";

const body = z.object({ ids: z.array(z.string().uuid()).min(1).max(500) });

export const POST = authed(async (req, { user }) => {
  const { ids } = await parseJson(req, body);
  await reorderProjects(user.id, ids);
  return ok({ reordered: true });
});
