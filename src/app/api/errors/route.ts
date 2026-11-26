import { NextResponse } from "next/server";
import { z } from "zod";
import { publicRoute } from "@/lib/http";
import { log } from "@/lib/logger";

const body = z.object({
  message: z.string().max(500),
  stack: z.string().max(4000).optional(),
  path: z.string().max(300).optional(),
  digest: z.string().max(100).optional(),
});

/** Browser error reports (used when Sentry isn't configured). Always 204. */
export const POST = publicRoute(
  async (req) => {
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (parsed.success) log.error("client.error", { ...parsed.data, requestId: req.headers.get("x-request-id") });
    return new NextResponse(null, { status: 204 });
  },
  { csrf: true, rateLimit: { limit: 30, windowMs: 60_000, key: "client-errors" } },
);
