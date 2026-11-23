import { publicRoute, parseJson, ok, ApiError } from "@/lib/http";
import { loginSchema } from "@/schemas";
import { authenticate } from "@/services/user.service";
import { createSession } from "@/lib/auth/session";

export const POST = publicRoute(
  async (req) => {
    const { email, password } = await parseJson(req, loginSchema);
    const user = await authenticate(email, password);
    if (!user) throw new ApiError(401, "invalid_credentials", "Email or password is incorrect");
    await createSession(user.id);
    return ok({ id: user.id });
  },
  { csrf: true, rateLimit: { limit: 20, windowMs: 15 * 60 * 1000, key: "login" } },
);
