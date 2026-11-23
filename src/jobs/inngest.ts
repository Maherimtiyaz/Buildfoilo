import "server-only";
import { Inngest, NonRetriableError } from "inngest";
import { runJobAttempt } from "@/services/job.service";
import { JOB_HANDLERS } from "./registry";

export const inngest = new Inngest({ id: "buildfolio" });

export const JOB_EVENT = "buildfolio/job.requested";

/**
 * One Inngest function runs every job type. The job row (not the event) holds
 * the work, so duplicate deliveries are harmless: `runJobAttempt` atomically
 * claims the row and skips it if it is no longer pending.
 */
export const runJob = inngest.createFunction(
  {
    id: "run-job",
    retries: 2, // = MAX_ATTEMPTS - 1
    concurrency: [{ key: "event.data.userId", limit: 2 }],
    idempotency: "event.data.jobId + '-' + event.data.attempt",
    triggers: [{ event: JOB_EVENT }],
  },
  async ({ event, step }) => {
    const jobId = String(event.data.jobId);
    const outcome = await step.run("attempt", () => runJobAttempt(jobId, JOB_HANDLERS));
    if (outcome.retry) {
      if (outcome.retryAfterMs && outcome.retryAfterMs > 0) await step.sleep("backoff", Math.min(outcome.retryAfterMs, 3_600_000));
      // Throwing hands the retry to Inngest; the next attempt re-claims the pending row.
      throw new Error("Retryable job failure");
    }
    if (outcome.status === "failed") throw new NonRetriableError("Job failed");
    return outcome;
  },
);

/** Daily at 03:17 UTC: scheduled re-sync fan-out + housekeeping. */
export const dailyMaintenance = inngest.createFunction(
  { id: "daily-maintenance", retries: 2, triggers: [{ cron: "17 3 * * *" }] },
  async ({ step }) => {
    const { runDailyMaintenance } = await import("@/services/maintenance.service");
    const result = await step.run("maintenance", async () => {
      const r = await runDailyMaintenance();
      return { jobIds: r.queued.map((j) => ({ id: j.id, userId: j.userId })), purged: r.purged };
    });
    if (result.jobIds.length) {
      await step.sendEvent(
        "fan-out-syncs",
        result.jobIds.map((j) => ({ name: JOB_EVENT, data: { jobId: j.id, userId: j.userId, attempt: 0 } })),
      );
    }
    return result;
  },
);

export const inngestFunctions = [runJob, dailyMaintenance];
