import { NextResponse } from "next/server";
import { publicRoute } from "@/lib/http";
import { trackEventSchema } from "@/schemas";
import { recordView } from "@/services/analytics.service";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse/i;

/** Page-view beacon from public portfolio pages. Always 204 — never leaks state. */
export const POST = publicRoute(
  async (req) => {
    const ua = req.headers.get("user-agent") ?? "";
    if (BOT.test(ua) || req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") {
      return new NextResponse(null, { status: 204 });
    }
    const body = trackEventSchema.safeParse(await req.json().catch(() => null));
    if (body.success) {
      await recordView({ ...body.data, ownHost: req.headers.get("host")?.split(":")[0] ?? null });
    }
    return new NextResponse(null, { status: 204 });
  },
  { rateLimit: { limit: 60, windowMs: 60 * 1000, key: "track" } },
);
