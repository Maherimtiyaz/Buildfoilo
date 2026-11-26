import { and, count, eq, gte, lt, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { env, features } from "@/lib/env";
import { safeEqual } from "@/lib/security/crypto";

/**
 * Liveness for uptime monitors. With `Authorization: Bearer $CRON_SECRET`
 * it also returns operational signals worth alerting on: failed jobs in the
 * last hour, jobs stuck in processing, and AI tokens used in the last 24h.
 */
export async function GET(req: NextRequest) {
  try {
    await db().execute(sql`select 1`);
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  const body: Record<string, unknown> = {
    ok: true,
    integrations: {
      github: features.github(),
      ai: features.ai(),
      inngest: features.inngest(),
      storage: features.supabaseStorage() ? "supabase" : "local",
      email: features.email(),
      monitoring: Boolean(process.env.SENTRY_DSN),
    },
  };
  const secret = env().CRON_SECRET;
  if (secret && safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    const hourAgo = new Date(Date.now() - 3600_000);
    const [[failed], [stuck], [tokens]] = await Promise.all([
      db().select({ n: count() }).from(schema.jobs).where(and(eq(schema.jobs.status, "failed"), gte(schema.jobs.finishedAt, hourAgo))),
      db().select({ n: count() }).from(schema.jobs).where(and(eq(schema.jobs.status, "processing"), lt(schema.jobs.startedAt, new Date(Date.now() - 15 * 60_000)))),
      db()
        .select({
          input: sql<number>`coalesce(sum(${schema.projectAnalyses.inputTokens}), 0)`.mapWith(Number),
          output: sql<number>`coalesce(sum(${schema.projectAnalyses.outputTokens}), 0)`.mapWith(Number),
        })
        .from(schema.projectAnalyses)
        .where(gte(schema.projectAnalyses.analyzedAt, new Date(Date.now() - 86400_000))),
    ]);
    body.ops = {
      failedJobsLastHour: Number(failed?.n ?? 0),
      stuckJobs: Number(stuck?.n ?? 0),
      aiTokensLast24h: { input: tokens?.input ?? 0, output: tokens?.output ?? 0 },
    };
  }
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
