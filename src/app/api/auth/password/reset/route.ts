import { z } from "zod";
import { publicRoute, parseJson, ok, ApiError } from "@/lib/http";
import { passwordSchema } from "@/schemas";
import { resetPassword } from "@/services/account.service";
import { createSession } from "@/lib/auth/session";

const body = z.object({ token: z.string().min(10).max(100), password: passwordSchema });

export const POST = publicRoute(
  async (req) => {
    const { token, password } = await parseJson(req, body);
    const user = await resetPassword(token, password);
    if (!user) throw new ApiError(400, "invalid_token", "This reset link is invalid or has expired. Request a new one.");
    await createSession(user.id);
    return ok({ reset: true });
  },
  { csrf: true, rateLimit: { limit: 10, windowMs: 15 * 60 * 1000, key: "reset" } },
);
