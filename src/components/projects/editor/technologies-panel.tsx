"use client";

import { useState } from "react";
import { Plus, Star, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { TECH_CATEGORY_LABELS } from "@/schemas/case-study";
import type { ProjectDetail } from "@/services/project.service";

type Tech = ProjectDetail["technologies"][number];

export function TechnologiesPanel({ technologies, onChange }: { technologies: Tech[]; onChange: (custom: string[], highlighted: string[]) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const custom = technologies.filter((t) => t.source === "user").map((t) => t.name);
  const highlighted = technologies.filter((t) => t.highlighted).map((t) => t.name);

  async function commit(nextCustom: string[], nextHighlighted: string[]) {
    setSaving(true);
    try {
      await onChange(nextCustom, nextHighlighted);
    } finally {
      setSaving(false);
    }
  }

  const grouped = technologies.reduce<Record<string, Tech[]>>((acc, t) => {
    (acc[t.category] ??= []).push(t);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      {technologies.length === 0 && <p className="text-sm text-fg-subtle">No technologies detected yet. Run an analysis or add your own.</p>}
      {Object.entries(grouped).map(([cat, list]) => (
        <div key={cat}>
          <p className="mb-1.5 text-[11px] uppercase tracking-wider text-fg-subtle">{TECH_CATEGORY_LABELS[cat as keyof typeof TECH_CATEGORY_LABELS] ?? cat}</p>
          <div className="flex flex-wrap gap-1.5">
            {list.map((t) => (
              <span key={t.name} className="group inline-flex items-center gap-1 rounded-md border border-border bg-surface py-0.5 pl-2 pr-1 text-xs text-fg-muted">
                <Tooltip content={t.source === "user" ? "Added by you" : t.source === "ai" ? "Inferred by AI — not found in a manifest" : `Detected: ${t.evidence ?? "manifest"}`}>
                  <span className={t.source === "ai" ? "italic" : ""}>{t.name}</span>
                </Tooltip>
                <button
                  onClick={() => commit(custom, t.highlighted ? highlighted.filter((h) => h !== t.name) : [...highlighted, t.name])}
                  className="rounded p-0.5 hover:bg-surface-2"
                  aria-label={t.highlighted ? `Stop highlighting ${t.name}` : `Highlight ${t.name}`}
                  aria-pressed={t.highlighted}
                  disabled={saving}
                >
                  <Star className={`size-3 ${t.highlighted ? "fill-accent text-accent" : "text-fg-subtle"}`} />
                </button>
                {t.source === "user" && (
                  <button onClick={() => commit(custom.filter((c) => c !== t.name), highlighted)} className="rounded p-0.5 hover:bg-surface-2" aria-label={`Remove ${t.name}`} disabled={saving}>
                    <X className="size-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const name = value.trim().slice(0, 40);
          if (!name || technologies.some((t) => t.name.toLowerCase() === name.toLowerCase())) return setValue("");
          setValue("");
          void commit([...custom, name], highlighted);
        }}
      >
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Add a technology" aria-label="Add a technology" className="h-8 text-[13px]" />
        <Button type="submit" size="sm" variant="secondary" loading={saving} aria-label="Add technology">{!saving && <Plus />}</Button>
      </form>
      <p className="text-[11px] leading-relaxed text-fg-subtle">★ highlights a technology on your portfolio. Italic entries were inferred rather than found in a manifest.</p>
    </div>
  );
}
