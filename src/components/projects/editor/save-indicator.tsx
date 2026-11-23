"use client";

import { AlertCircle, Check, Cloud, Loader2 } from "lucide-react";
import type { SaveState } from "@/hooks/use-autosave";
import { Button } from "@/components/ui/button";

export function SaveIndicator({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
  const content = {
    idle: { icon: Cloud, text: "All changes saved", cls: "text-fg-subtle" },
    dirty: { icon: Cloud, text: "Unsaved changes", cls: "text-fg-subtle" },
    saving: { icon: Loader2, text: "Saving…", cls: "text-fg-muted" },
    saved: { icon: Check, text: "Saved", cls: "text-success" },
    error: { icon: AlertCircle, text: error ?? "Couldn't save", cls: "text-danger" },
  }[state];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${content.cls}`} role="status" aria-live="polite">
      <content.icon className={`size-3.5 ${state === "saving" ? "animate-spin" : ""}`} />
      <span className="max-w-56 truncate">{content.text}</span>
      {state === "error" && <Button variant="link" size="sm" className="text-xs" onClick={onRetry}>Retry</Button>}
    </span>
  );
}
