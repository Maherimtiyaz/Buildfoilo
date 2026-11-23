"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

/**
 * Debounced autosave. Call `schedule(value)` on every change; the latest value
 * is saved `delay` ms after the last change. Concurrent saves are serialised
 * and unsaved changes trigger a beforeunload warning.
 */
export function useAutosave<T>(save: (value: T) => Promise<void>, delay = 900) {
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<void> | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (inflight.current) await inflight.current;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setState("saving");
    inflight.current = saveRef
      .current(next.value)
      .then(() => {
        if (!pending.current) setState("saved");
        setSavedAt(new Date());
        setError(null);
      })
      .catch((err: unknown) => {
        setState("error");
        setError(err instanceof Error ? err.message : "Couldn't save changes");
        pending.current ??= next; // keep the unsaved value for retry
      })
      .finally(() => {
        inflight.current = null;
      });
    await inflight.current;
  }, []);

  const schedule = useCallback(
    (value: T) => {
      pending.current = { value };
      setState("dirty");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delay);
    },
    [delay, flush],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || inflight.current) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return { state, error, savedAt, schedule, flush, retry: flush };
}
