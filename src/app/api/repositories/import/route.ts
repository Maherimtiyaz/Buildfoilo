import { z } from "zod";
import { authed, ok, parseJson } from "@/lib/http";
import { importRepositoriesAsProjects } from "@/services/project.service";

const body = z.object({ ids: z.array(z.string().uuid()).min(1).max(100) });

export const POST = authed(async (req, { user }) => {
  const { ids } = await parseJson(req, body);
  const projects = await importRepositoriesAsProjects(user.id, ids);
  return ok({ projects: projects.map((p) => ({ id: p.id, title: p.title })) });
});
