"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";

export type JobView = {
  id: string;
  type: string;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled";
  progress: number;
  progressMessage: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  payload: Record<string, unknown>;
};

const ACTIVE = new Set(["pending", "processing"]);

/**
 * Polls the user's recent jobs while any are active (1.5s), otherwise slowly
 * (20s). Calls `onSettled` when a job transitions to a terminal state.
 */
export function useJobs(onSettled?: (job: JobView) => void) {
  const [jobs, setJobs] = useState<JobView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const prev = useRef(new Map<string, string>());
  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  });

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ jobs: JobView[] }>("/api/jobs");
      for (const job of data.jobs) {
        const before = prev.current.get(job.id);
        if (before && ACTIVE.has(before) && !ACTIVE.has(job.status)) settledRef.current?.(job);
        prev.current.set(job.id, job.status);
      }
      setJobs(data.jobs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load job status");
    }
  }, []);

  const hasActive = jobs.some((j) => ACTIVE.has(j.status));
  useEffect(() => {
    queueMicrotask(() => void refresh());
  }, [refresh]);
  useEffect(() => {
    const id = setInterval(refresh, hasActive ? 1500 : 20000);
    return () => clearInterval(id);
  }, [refresh, hasActive]);

  return { jobs, active: jobs.filter((j) => ACTIVE.has(j.status)), refresh, error };
}

export const JOB_LABELS: Record<string, string> = {
  sync_repositories: "Repository sync",
  analyze_repository: "Repository analysis",
  aggregate_contributions: "Contribution data",
  generate_release_notes: "Release notes",
};
