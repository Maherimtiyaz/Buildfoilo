import { z } from "zod";
import { authed, ok, parseJson, ApiError } from "@/lib/http";
import { destroySession } from "@/lib/auth/session";
import { disconnectGitHub } from "@/services/github.service";
import { deleteAccount } from "@/services/user.service";

const body = z.object({ confirm: z.string() });

/** Permanently delete the account and all of its data. */
export const DELETE = authed(async (req, { user }) => {
  const { confirm } = await parseJson(req, body);
  if (confirm !== user.username) throw new ApiError(400, "confirmation_mismatch", "Type your username to confirm");
  await disconnectGitHub(user.id).catch(() => null);
  await destroySession();
  await deleteAccount(user.id);
  return ok({ deleted: true });
});
