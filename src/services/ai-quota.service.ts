import "server-only";
import { and, count, eq, gte, ne, or, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env, features } from "@/lib/env";
import { ApiError } from "@/lib/http";
import { peekRateLimit, rateLimit } from "@/lib/security/rate-limit";

/**
 * Per-user monthly AI quotas (calendar month, UTC). They bound spend
 * predictably: N users × quota × cost per call is the worst-case monthly bill.
 * Evidence-only (heuristic) analyses don't count, and neither do failed runs.
 */
function monthWindow(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, resetsAt, key: start.toISOString().slice(0, 7) };
}
const SECTION_WINDOW_MS = 32 * 24 * 60 * 60 * 1000;

export async function analysesUsedThisMonth(userId: string, now = new Date()): Promise<number> {
  const { start } = monthWindow(now);
  const [row] = await db()
    .select({ n: count() })
    .from(schema.projectAnalyses)
    .innerJoin(schema.repositories, eq(schema.repositories.id, schema.projectAnalyses.repositoryId))
    .where(
      and(
        eq(schema.repositories.userId, userId),
        gte(schema.projectAnalyses.createdAt, start),
        ne(schema.projectAnalyses.status, "failed"),
        or(isNull(schema.projectAnalyses.model), ne(schema.projectAnalyses.model, "heuristic")),
      ),
    );
  return Number(row?.n ?? 0);
}

export async function getAiUsage(userId: string) {
  const { resetsAt, key } = monthWindow();
  if (!features.ai()) return { enabled: false as const, resetsAt };
  const [analyses, sections] = await Promise.all([
    analysesUsedThisMonth(userId),
    peekRateLimit(`ai-sections:${userId}:${key}`, SECTION_WINDOW_MS),
  ]);
  return {
    enabled: true as const,
    resetsAt,
    analyses: { used: analyses, limit: env().AI_MONTHLY_ANALYSES },
    sectionRewrites: { used: sections, limit: env().AI_MONTHLY_SECTION_REWRITES },
  };
}

/** Throws 429 if starting `requested` more AI analyses would exceed this month's quota. */
export async function assertAnalysisQuota(userId: string, requested: number): Promise<void> {
  const limit = env().AI_MONTHLY_ANALYSES;
  if (!features.ai() || limit === 0) return;
  const used = await analysesUsedThisMonth(userId);
  if (used + requested > limit) {
    const left = Math.max(0, limit - used);
    throw new ApiError(
      429,
      "ai_quota_exceeded",
      left === 0
        ? `You've used all ${limit} AI analyses for this month. Your quota resets on the 1st.`
        : `Only ${left} AI ${left === 1 ? "analysis" : "analyses"} left this month. Select fewer repositories.`,
    );
  }
}

/** Counts one AI section rewrite against the monthly quota; throws 429 when exhausted. */
export async function consumeSectionRewrite(userId: string): Promise<void> {
  const limit = env().AI_MONTHLY_SECTION_REWRITES;
  if (!features.ai() || limit === 0) return;
  const { key } = monthWindow();
  const result = await rateLimit(`ai-sections:${userId}:${key}`, limit, SECTION_WINDOW_MS);
  if (!result.allowed) {
    throw new ApiError(429, "ai_quota_exceeded", `You've used all ${limit} AI section rewrites for this month. Your quota resets on the 1st.`);
  }
}
