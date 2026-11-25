import "server-only";
import { Inngest, NonRetriableError } from "inngest";
import { runJobAttempt } from "@/services/job.service";
import { JOB_HANDLERS } from "./registry";
import type { JobType } from "@/lib/db/schema";

export const inngest = new Inngest({ id: "buildfolio" });

export const JOB_EVENT = "buildfolio/job.requested";
/** AI-backed jobs go through their own function so they can be throttled globally. */
export const AI_JOB_EVENT = "buildfolio/ai-job.requested";

const AI_JOB_TYPES: ReadonlySet<JobType> = new Set(["analyze_repository", "generate_release_notes"]);
export const eventForJob = (type: JobType) => (AI_JOB_TYPES.has(type) ? AI_JOB_EVENT : JOB_EVENT);

/**
 * The job row (not the event) holds the work, so duplicate deliveries are
 * harmless: `runJobAttempt` atomically claims the row and skips it if it is
 * no longer pending.
 */
async function attempt(jobId: string, step: { run: <T>(id: string, fn: () => Promise<T>) => Promise<unknown>; sleep: (id: string, ms: number) => Promise<unknown> }) {
  const outcome = (await step.run("attempt", () => runJobAttempt(jobId, JOB_HANDLERS))) as Awaited<ReturnType<typeof runJobAttempt>>;
  if (outcome.retry) {
    if (outcome.retryAfterMs && outcome.retryAfterMs > 0) await step.sleep("backoff", Math.min(outcome.retryAfterMs, 3_600_000));
    // Throwing hands the retry to Inngest; the next attempt re-claims the pending row.
    throw new Error("Retryable job failure");
  }
  if (outcome.status === "failed") throw new NonRetriableError("Job failed");
  return outcome;
}

/** GitHub sync and contribution aggregation: limited per user (GitHub limits are per token). */
export const runJob = inngest.createFunction(
  {
    id: "run-job",
    retries: 2, // = MAX_ATTEMPTS - 1
    concurrency: [{ key: "event.data.userId", limit: 2 }],
    idempotency: "event.data.jobId + '-' + event.data.attempt",
    triggers: [{ event: JOB_EVENT }],
  },
  async ({ event, step }) => attempt(String(event.data.jobId), step),
);

/**
 * Claude-backed jobs: one at a time per user and AI_MAX_CONCURRENCY in total
 * across every instance. A signup wave queues here instead of hitting the
 * Claude API's rate limits all at once.
 */
export const runAiJob = inngest.createFunction(
  {
    id: "run-ai-job",
    retries: 2,
    concurrency: [
      { key: "event.data.userId", limit: 1 },
      { limit: Math.max(1, Number(process.env.AI_MAX_CONCURRENCY ?? 8) || 8) },
    ],
    idempotency: "event.data.jobId + '-' + event.data.attempt",
    triggers: [{ event: AI_JOB_EVENT }],
  },
  async ({ event, step }) => attempt(String(event.data.jobId), step),
);

/** Daily at 03:17 UTC: scheduled re-sync fan-out + housekeeping. */
export const dailyMaintenance = inngest.createFunction(
  { id: "daily-maintenance", retries: 2, triggers: [{ cron: "17 3 * * *" }] },
  async ({ step }) => {
    const { runDailyMaintenance } = await import("@/services/maintenance.service");
    const result = await step.run("maintenance", async () => {
      const r = await runDailyMaintenance();
      return { jobIds: r.queued.map((j) => ({ id: j.id, userId: j.userId, type: j.type })), purged: r.purged };
    });
    if (result.jobIds.length) {
      await step.sendEvent(
        "fan-out-syncs",
        result.jobIds.map((j) => ({ name: eventForJob(j.type), data: { jobId: j.id, userId: j.userId, attempt: 0 } })),
      );
    }
    return result;
  },
);

export const inngestFunctions = [runJob, runAiJob, dailyMaintenance];
