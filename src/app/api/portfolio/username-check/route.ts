import { authed, ok } from "@/lib/http";
import { usernameSchema } from "@/schemas";
import { isUsernameAvailable } from "@/services/user.service";

export const GET = authed(
  async (req, { user }) => {
    const value = new URL(req.url).searchParams.get("u") ?? "";
    const parsed = usernameSchema.safeParse(value);
    if (!parsed.success) return ok({ available: false, reason: parsed.error.issues[0]?.message ?? "Invalid username" });
    const available = await isUsernameAvailable(parsed.data, user.id);
    return ok({ available, reason: available ? null : "That username is already taken" });
  },
  { rateLimit: { limit: 120, windowMs: 60 * 1000, key: "username-check" } },
);
