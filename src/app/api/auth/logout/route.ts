import { publicRoute, ok } from "@/lib/http";
import { destroySession } from "@/lib/auth/session";

export const POST = publicRoute(
  async () => {
    await destroySession();
    return ok({ signedOut: true });
  },
  { csrf: true },
);
