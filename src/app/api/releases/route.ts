import { authed, ok } from "@/lib/http";
import { listReleaseNotes } from "@/services/release.service";

export const GET = authed(async (req, { user }) => {
  const projectId = new URL(req.url).searchParams.get("projectId") ?? undefined;
  const valid = projectId && /^[0-9a-f-]{36}$/i.test(projectId) ? projectId : undefined;
  return ok({ notes: await listReleaseNotes(user.id, valid) });
});
