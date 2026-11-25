import "server-only";
import { after } from "next/server";
import { features } from "@/lib/env";
import type { Job } from "@/lib/db/schema";
import { runJobAttempt, MAX_ATTEMPTS } from "@/services/job.service";
import { JOB_HANDLERS } from "./registry";
import { log } from "@/lib/logger";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run a job to completion in this process, retrying with backoff. */
export async function runJobInline(jobId: string) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const outcome = await runJobAttempt(jobId, JOB_HANDLERS);
    if (!outcome.retry) return outcome;
    await sleep(Math.min(outcome.retryAfterMs ?? 2_000 * 2 ** attempt, 60_000));
  }
}

/**
 * Hand a newly created job to a worker.
 * - Inngest (production): send an event; Inngest calls /api/inngest.
 * - Otherwise (local dev): run in-process after the response is sent.
 */
export async function dispatchJob(job: Job) {
  if (features.inngest()) {
    const { inngest, eventForJob } = await import("./inngest");
    await inngest.send({ name: eventForJob(job.type), data: { jobId: job.id, userId: job.userId, attempt: job.attempts } });
    return;
  }
  after(() => runJobInline(job.id).catch((err) => log.error("jobs.inline_run_failed", { error: err, jobId: job.id })));
}

/** Create (or reuse) a job and dispatch it if it is new. */
export async function enqueue(input: Parameters<typeof import("@/services/job.service").createJob>[0]) {
  const { createJob } = await import("@/services/job.service");
  const { job, created } = await createJob(input);
  if (created) await dispatchJob(job);
  return job;
}
