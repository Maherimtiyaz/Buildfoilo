import { authed, ok, ApiError } from "@/lib/http";
import { sendVerificationEmail } from "@/services/account.service";

export const POST = authed(
  async (_req, { user }) => {
    if (!user.email) throw new ApiError(400, "no_email", "Your account has no email address");
    if (user.emailVerifiedAt) return ok({ alreadyVerified: true, delivered: false });
    const result = await sendVerificationEmail(user);
    return ok({ alreadyVerified: false, delivered: result?.delivered ?? false });
  },
  { rateLimit: { limit: 5, windowMs: 60 * 60 * 1000, key: "verify-resend" } },
);
