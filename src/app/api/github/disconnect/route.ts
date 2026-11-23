import { authed, ok } from "@/lib/http";
import { disconnectGitHub } from "@/services/github.service";

export const POST = authed(async (_req, { user }) => {
  const result = await disconnectGitHub(user.id);
  return ok({ disconnected: true, ...result });
});
