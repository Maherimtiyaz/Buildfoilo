import "server-only";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Job, JobType } from "@/lib/db/schema";
import { reportError } from "@/lib/observability";

/**
 * Background job bookkeeping.
 *
 * Every job is a row in `jobs`. The partial unique index on idempotency_key
 * (pending/processing only) guarantees at most one active job per key, so
 * double-clicks and retries never start duplicate work.
 *
 * Execution is delegated to Inngest when configured, otherwise jobs run
 * in-process after the HTTP response (see `dispatchJob`). Either way the job
 * row is the single source of truth for status and progress.
 */

export const MAX_ATTEMPTS = 3;
const STALE_AFTER_MS = 15 * 60 * 1000;

export class JobCancelledError extends Error {
  constructor() {
    super("Job was cancelled");
  }
}

/** Errors that should be retried (rate limits, timeouts, 5xx). */
export class RetryableJobError extends Error {
  constructor(message: string, public retryAfterMs?: number) {
    super(message);
  }
}

export type JobContext = {
  job: Job;
  progress: (pct: number, message?: string) => Promise<void>;
  /** Throws JobCancelledError if the user cancelled the job. */
  checkCancelled: () => Promise<void>;
};

export type JobHandler = (ctx: JobContext) => Promise<Record<string, unknown> | void>;

export async function createJob(input: {
  userId: string;
  type: JobType;
  idempotencyKey: string;
  payload?: Record<string, unknown>;
}): Promise<{ job: Job; created: boolean }> {
  const inserted = await db()
    .insert(schema.jobs)
    .values({ userId: input.userId, type: input.type, idempotencyKey: input.idempotencyKey, payload: input.payload ?? {} })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) return { job: inserted[0], created: true };

  const existing = await db()
    .select()
    .from(schema.jobs)
    .where(and(eq(schema.jobs.idempotencyKey, input.idempotencyKey), inArray(schema.jobs.status, ["pending", "processing"])))
    .limit(1);
  if (existing[0]) return { job: existing[0], created: false };
  // The active job finished between our insert and select; try once more.
  return createJob(input);
}

/** Atomically move a pending job to processing. Returns null if someone else has it. */
export async function claimJob(jobId: string): Promise<Job | null> {
  const rows = await db()
    .update(schema.jobs)
    .set({ status: "processing", attempts: sql`${schema.jobs.attempts} + 1`, startedAt: new Date(), error: null })
    .where(and(eq(schema.jobs.id, jobId), eq(schema.jobs.status, "pending")))
    .returning();
  return rows[0] ?? null;
}

/**
 * Run one attempt of a job. Returns `retry: true` when the attempt failed with
 * a retryable error and attempts remain — the job is then back in `pending`.
 */
export async function runJobAttempt(
  jobId: string,
  handlers: Record<JobType, JobHandler>,
): Promise<{ status: Job["status"] | "skipped"; retry: boolean; retryAfterMs?: number }> {
  const job = await claimJob(jobId);
  if (!job) return { status: "skipped", retry: false };

  const ctx: JobContext = {
    job,
    progress: async (pct, message) => {
      await db()
        .update(schema.jobs)
        .set({ progress: Math.max(0, Math.min(100, Math.round(pct))), progressMessage: message?.slice(0, 200) ?? null })
        .where(eq(schema.jobs.id, job.id));
    },
    checkCancelled: async () => {
      const [row] = await db().select({ status: schema.jobs.status }).from(schema.jobs).where(eq(schema.jobs.id, job.id));
      if (row?.status === "cancelled") throw new JobCancelledError();
    },
  };

  try {
    const result = await handlers[job.type](ctx);
    await db()
      .update(schema.jobs)
      .set({ status: "completed", progress: 100, result: result ?? {}, finishedAt: new Date() })
      .where(and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, "processing")));
    return { status: "completed", retry: false };
  } catch (err) {
    if (err instanceof JobCancelledError) return { status: "cancelled", retry: false };
    const retryable = err instanceof RetryableJobError && job.attempts < MAX_ATTEMPTS;
    const message = err instanceof Error ? err.message : "Unknown error";
    if (!(err instanceof RetryableJobError)) reportError(err, { event: "job.failed", jobId: job.id, type: job.type, attempt: job.attempts });
    await db()
      .update(schema.jobs)
      .set(
        retryable
          ? { status: "pending", error: message.slice(0, 500), progressMessage: "Retrying…" }
          : { status: "failed", error: message.slice(0, 500), finishedAt: new Date() },
      )
      .where(and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, "processing")));
    return {
      status: retryable ? "pending" : "failed",
      retry: retryable,
      retryAfterMs: err instanceof RetryableJobError ? err.retryAfterMs : undefined,
    };
  }
}

/** Fail jobs whose worker died (e.g. serverless timeout) so the UI never spins forever. */
export async function failStaleJobs(userId: string) {
  await db()
    .update(schema.jobs)
    .set({ status: "failed", error: "The job stopped responding. Please try again.", finishedAt: new Date() })
    .where(
      and(
        eq(schema.jobs.userId, userId),
        eq(schema.jobs.status, "processing"),
        lt(schema.jobs.startedAt, new Date(Date.now() - STALE_AFTER_MS)),
      ),
    );
}

export async function getJobForUser(userId: string, jobId: string): Promise<Job | null> {
  const [job] = await db()
    .select()
    .from(schema.jobs)
    .where(and(eq(schema.jobs.id, jobId), eq(schema.jobs.userId, userId)));
  return job ?? null;
}

/**
 * Recent jobs for the dashboard (polled every few seconds). Read-only in the
 * normal case: the stale-job cleanup write only runs when a returned job has
 * actually been "processing" past the threshold.
 */
export async function listRecentJobs(userId: string, limit = 20): Promise<Job[]> {
  const read = () => db().select().from(schema.jobs).where(eq(schema.jobs.userId, userId)).orderBy(desc(schema.jobs.createdAt)).limit(limit);
  const jobs = await read();
  const cutoff = Date.now() - STALE_AFTER_MS;
  if (!jobs.some((j) => j.status === "processing" && j.startedAt && j.startedAt.getTime() < cutoff)) return jobs;
  await failStaleJobs(userId);
  return read();
}

export async function cancelJob(userId: string, jobId: string): Promise<boolean> {
  const rows = await db()
    .update(schema.jobs)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(and(eq(schema.jobs.id, jobId), eq(schema.jobs.userId, userId), inArray(schema.jobs.status, ["pending", "processing"])))
    .returning({ id: schema.jobs.id });
  return rows.length > 0;
}
