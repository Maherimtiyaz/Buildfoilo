import { authed, ok, parseJson } from "@/lib/http";
import { releaseNoteUpdateSchema } from "@/schemas";
import { deleteReleaseNote, updateReleaseNote } from "@/services/release.service";

export const PATCH = authed<{ id: string }>(async (req, { user, params }) => {
  const input = await parseJson(req, releaseNoteUpdateSchema);
  return ok({ note: await updateReleaseNote(user.id, params.id, input) });
});

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  await deleteReleaseNote(user.id, params.id);
  return ok({ deleted: true });
});
