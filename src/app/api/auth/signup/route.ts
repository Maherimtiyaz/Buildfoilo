import { publicRoute, parseJson, ok } from "@/lib/http";
import { signupSchema } from "@/schemas";
import { createUserWithPassword } from "@/services/user.service";
import { createSession } from "@/lib/auth/session";
import { sendVerificationEmail } from "@/services/account.service";
import { log } from "@/lib/logger";
import { assertSignupAllowed } from "@/services/waitlist.service";

export const POST = publicRoute(
  async (req) => {
    const input = await parseJson(req, signupSchema);
    await assertSignupAllowed(input.email);
    const user = await createUserWithPassword(input);
    await createSession(user.id);
    // Best effort: a mail outage must not block signup; the user can resend from Settings.
    await sendVerificationEmail(user).catch((err) => log.error("signup.verification_email_failed", { error: err }));
    return ok({ id: user.id, username: user.username }, { status: 201 });
  },
  { csrf: true, rateLimit: { limit: 10, windowMs: 60 * 60 * 1000, key: "signup" } },
);
