import { publicRoute, parseJson, ok } from "@/lib/http";
import { waitlistSchema } from "@/schemas";
import { joinWaitlist } from "@/services/waitlist.service";
import { log } from "@/lib/logger";

/** Join the early-access waitlist. Same response whether or not the email was already listed. */
export const POST = publicRoute(
  async (req) => {
    const input = await parseJson(req, waitlistSchema);
    if (input.website) {
      log.info("waitlist.honeypot");
      return ok({ joined: true });
    }
    await joinWaitlist(input.email, input.source);
    return ok({ joined: true });
  },
  { csrf: true, rateLimit: { limit: 5, windowMs: 60 * 60 * 1000, key: "waitlist" } },
);
