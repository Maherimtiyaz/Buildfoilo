"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, FileCode2, Pencil, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { Markdown } from "@/components/ui/markdown";
import type { ProjectSection } from "@/schemas";
import { cn } from "@/lib/utils";

const BASIS: Record<ProjectSection["basis"], { label: string; variant: "success" | "warning" | "info" | "accent"; tip: string }> = {
  verified: { label: "Verified", variant: "success", tip: "Directly supported by files, commits or releases in the repository." },
  inferred: { label: "Inferred", variant: "warning", tip: "A reasonable reading of the evidence, not stated outright. Review before publishing." },
  mixed: { label: "Verified + inferred", variant: "info", tip: "Contains both verified facts and inferences. Check the inferred parts." },
  user: { label: "Written by you", variant: "accent", tip: "You wrote or reviewed this section. Regeneration won't overwrite it." },
};

export type Suggestion = { body: string; note?: string; basis?: "verified" | "inferred"; evidence?: string[] };

export function SectionCard({
  section,
  index,
  total,
  onChange,
  onMove,
  onRemove,
  onRegenerate,
  regenerating,
  suggestion,
  onAcceptSuggestion,
  onDismissSuggestion,
  canRegenerate,
}: {
  section: ProjectSection;
  index: number;
  total: number;
  onChange: (patch: Partial<ProjectSection>) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
  onRegenerate: () => void;
  regenerating: boolean;
  suggestion: Suggestion | null;
  onAcceptSuggestion: () => void;
  onDismissSuggestion: () => void;
  canRegenerate: boolean;
}) {
  const [editing, setEditing] = useState(!section.body);
  const basis = BASIS[section.userEdited ? "user" : section.basis];
  const empty = !section.body.trim();

  return (
    <section className={cn("rounded-xl border bg-bg-elevated transition-colors", section.visible ? "border-border" : "border-dashed border-border opacity-70")} aria-label={section.title}>
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
        <Input
          value={section.title}
          onChange={(e) => onChange({ title: e.target.value.slice(0, 120) })}
          className="h-8 max-w-64 border-transparent bg-transparent px-1.5 font-medium hover:border-border focus:border-accent"
          aria-label="Section title"
        />
        {empty && !section.userEdited ? (
          <Tooltip content="The repository didn't contain enough evidence for this section. Write it yourself or remove it."><Badge variant="neutral" className="cursor-help">Needs your input</Badge></Tooltip>
        ) : (
          <Tooltip content={basis.tip}><Badge variant={basis.variant} className="cursor-help">{basis.label}</Badge></Tooltip>
        )}
        {section.source === "heuristic" && !section.userEdited && !empty && <Badge variant="outline">From repository evidence</Badge>}
        {!section.visible && <Badge variant="neutral">Hidden</Badge>}
        <div className="ml-auto flex items-center gap-0.5">
          {canRegenerate && section.kind !== "custom" && (
            <Tooltip content="Regenerate this section">
              <Button variant="ghost" size="icon-sm" onClick={onRegenerate} loading={regenerating} aria-label="Regenerate section">{!regenerating && <Sparkles />}</Button>
            </Tooltip>
          )}
          <Tooltip content={editing ? "Preview" : "Edit"}>
            <Button variant="ghost" size="icon-sm" onClick={() => setEditing((v) => !v)} aria-label={editing ? "Preview section" : "Edit section"}>{editing ? <Eye /> : <Pencil />}</Button>
          </Tooltip>
          <Tooltip content={section.visible ? "Hide on portfolio" : "Show on portfolio"}>
            <Button variant="ghost" size="icon-sm" onClick={() => onChange({ visible: !section.visible })} aria-label={section.visible ? "Hide section" : "Show section"}>{section.visible ? <EyeOff /> : <Eye />}</Button>
          </Tooltip>
          <Button variant="ghost" size="icon-sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move section up"><ArrowUp /></Button>
          <Button variant="ghost" size="icon-sm" disabled={index === total - 1} onClick={() => onMove(1)} aria-label="Move section down"><ArrowDown /></Button>
          <Tooltip content="Remove section">
            <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label="Remove section"><Trash2 /></Button>
          </Tooltip>
        </div>
      </header>

      <div className="p-4">
        {editing ? (
          <Textarea
            value={section.body}
            onChange={(e) => onChange({ body: e.target.value, userEdited: true })}
            rows={Math.min(14, Math.max(4, section.body.split("\n").length + 1))}
            placeholder={section.kind === "custom" ? "Write anything — markdown is supported." : "Nothing here yet. The repository didn't contain enough evidence for this section — add it in your own words, or remove the section."}
            aria-label={`${section.title} content (markdown)`}
            className="font-[450]"
          />
        ) : empty ? (
          <button onClick={() => setEditing(true)} className="w-full rounded-lg border border-dashed border-border px-4 py-6 text-sm text-fg-subtle hover:border-border-strong hover:text-fg-muted">
            No content yet — click to write this section.
          </button>
        ) : (
          <Markdown>{section.body}</Markdown>
        )}

        {section.evidence.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] uppercase tracking-wider text-fg-subtle">Evidence</span>
            {section.evidence.slice(0, 8).map((e) => (
              <span key={e} className="inline-flex max-w-full items-center gap-1 truncate rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10.5px] text-fg-subtle">
                <FileCode2 className="size-3 shrink-0" /> <span className="truncate">{e}</span>
              </span>
            ))}
            {section.evidence.length > 8 && <span className="text-[11px] text-fg-subtle">+{section.evidence.length - 8} more</span>}
          </div>
        )}

        {suggestion && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mt-4 rounded-lg border border-accent/40 bg-accent-soft/40 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="size-4 text-accent" />
              <p className="text-sm font-medium text-fg">Suggested rewrite</p>
              {suggestion.basis && <Badge variant={suggestion.basis === "verified" ? "success" : "warning"}>{suggestion.basis === "verified" ? "Verified" : "Inferred"}</Badge>}
              <div className="ml-auto flex gap-1.5">
                <Button size="sm" onClick={onAcceptSuggestion}><Check /> Use this</Button>
                <Button size="sm" variant="ghost" onClick={onDismissSuggestion}><X /> Dismiss</Button>
              </div>
            </div>
            {suggestion.body.trim() ? (
              <Markdown className="mt-2 text-sm">{suggestion.body}</Markdown>
            ) : (
              <p className="mt-2 text-sm text-fg-muted">The repository doesn&apos;t contain enough evidence to write this section.</p>
            )}
            {suggestion.note && <p className="mt-2 flex items-start gap-1.5 text-xs text-fg-subtle"><RotateCcw className="mt-0.5 size-3" /> {suggestion.note}</p>}
          </motion.div>
        )}
      </div>
    </section>
  );
}
