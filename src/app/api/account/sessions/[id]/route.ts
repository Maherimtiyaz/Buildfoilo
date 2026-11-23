import { authed, ok, notFound } from "@/lib/http";
import { revokeSession } from "@/lib/auth/session";

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  if (!(await revokeSession(user.id, params.id))) throw notFound("Session");
  return ok({ revoked: true });
});
