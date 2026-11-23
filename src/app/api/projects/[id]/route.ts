import { authed, ok, parseJson, notFound } from "@/lib/http";
import { projectUpdateSchema } from "@/schemas";
import { deleteProject, getProjectForUser, updateProject } from "@/services/project.service";

export const GET = authed<{ id: string }>(async (_req, { user, params }) => {
  const project = await getProjectForUser(user.id, params.id);
  if (!project) throw notFound("Project");
  return ok({ project });
});

export const PATCH = authed<{ id: string }>(
  async (req, { user, params }) => {
    const input = await parseJson(req, projectUpdateSchema);
    const project = await updateProject(user.id, params.id, input);
    return ok({ project, savedAt: new Date().toISOString() });
  },
  { rateLimit: { limit: 240, windowMs: 60 * 1000, key: "project-save" } },
);

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  await deleteProject(user.id, params.id);
  return ok({ deleted: true });
});
