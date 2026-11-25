import { publicRoute, parseJson, ok, ApiError } from "@/lib/http";
import { loginSchema } from "@/schemas";
import { authenticate } from "@/services/user.service";
import { createSession } from "@/lib/auth/session";
import { clearRateLimit, peekRateLimit, rateLimit } from "@/lib/security/rate-limit";
import { log } from "@/lib/logger";

/** Failed attempts allowed per account (email) per window, across all IPs. */
const ACCOUNT_FAILURE_LIMIT = 10;
const ACCOUNT_WINDOW_MS = 60 * 60 * 1000;

export const POST = publicRoute(
  async (req) => {
    const { email, password } = await parseJson(req, loginSchema);
    const accountKey = `login-fail:${email}`;

    // Per-account throttle stops distributed guessing against one account (the per-IP limit below can't).
    // It applies to any email string, so it doesn't reveal whether an account exists.
    if ((await peekRateLimit(accountKey, ACCOUNT_WINDOW_MS)) >= ACCOUNT_FAILURE_LIMIT) {
      log.warn("auth.account_throttled", { requestId: req.headers.get("x-request-id") });
      throw new ApiError(429, "account_throttled", "Too many failed sign-in attempts for this account. Try again in an hour, or reset your password.");
    }

    const user = await authenticate(email, password);
    if (!user) {
      await rateLimit(accountKey, ACCOUNT_FAILURE_LIMIT, ACCOUNT_WINDOW_MS);
      throw new ApiError(401, "invalid_credentials", "Email or password is incorrect");
    }
    await clearRateLimit(accountKey);
    await createSession(user.id);
    return ok({ id: user.id });
  },
  { csrf: true, rateLimit: { limit: 20, windowMs: 15 * 60 * 1000, key: "login" } },
);
