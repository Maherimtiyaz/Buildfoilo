import { NextResponse, type NextRequest } from "next/server";
import { env, features } from "@/lib/env";
import { safeEqual } from "@/lib/security/crypto";
import { runDailyMaintenance } from "@/services/maintenance.service";
import { runJobInline } from "@/jobs/dispatch";
import { log } from "@/lib/logger";

/**
 * Vercel Cron entry point (see vercel.json), for deployments without Inngest.
 * Vercel sends `Authorization: Bearer $CRON_SECRET`. With Inngest configured
 * the Inngest cron does this work instead, so this route does nothing.
 */
export async function GET(req: NextRequest) {
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized" } }, { status: 401 });
  }
  if (features.inngest()) return NextResponse.json({ data: { skipped: "handled by Inngest cron" } });

  const { queued, purged } = await runDailyMaintenance();
  // Run sequentially within this invocation's time budget; anything left stays pending for the next run.
  const deadline = Date.now() + 240_000;
  let ran = 0;
  for (const job of queued) {
    if (Date.now() > deadline) break;
    await runJobInline(job.id).catch((err) => log.error("cron.job_failed", { error: err, jobId: job.id }));
    ran++;
  }
  return NextResponse.json({ data: { queued: queued.length, ran, purged } });
}

export const maxDuration = 300;
