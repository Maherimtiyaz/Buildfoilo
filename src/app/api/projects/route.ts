import { authed, ok } from "@/lib/http";
import { listProjects } from "@/services/project.service";

export const GET = authed(async (_req, { user }) => {
  const projects = await listProjects(user.id);
  return ok({ projects: projects.map(({ content: _c, ...p }) => p) });
});
