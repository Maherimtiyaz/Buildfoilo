import { z } from "zod";
import { publicRoute, parseJson, ok } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { features } from "@/lib/env";
import { emailSchema } from "@/schemas";
import { requestPasswordReset } from "@/services/account.service";

const body = z.object({ email: emailSchema });

/** Always answers the same way, whether or not the account exists. */
export const POST = publicRoute(
  async (req) => {
    const { email } = await parseJson(req, body);
    // Also limit per target address so one inbox can't be flooded from many IPs.
    if ((await rateLimit(`forgot:${email}`, 3, 60 * 60 * 1000)).allowed) await requestPasswordReset(email);
    return ok({ sent: true, emailConfigured: features.email() });
  },
  { csrf: true, rateLimit: { limit: 10, windowMs: 60 * 60 * 1000, key: "forgot" } },
);
