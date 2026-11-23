"use client";

type Payload = { name?: string | number; value?: number | string; color?: string; dataKey?: string | number };

/** Shared tooltip: text in text tokens, a colored swatch carries identity. */
export function ChartTooltip({ active, payload, label, labelFormatter }: { active?: boolean; payload?: Payload[]; label?: string | number; labelFormatter?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs shadow-card">
      {label !== undefined && <p className="mb-1 font-medium text-fg">{labelFormatter ? labelFormatter(String(label)) : label}</p>}
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-fg-muted">
          <span className="size-2 rounded-sm" style={{ background: p.color }} />
          {p.name}: <span className="font-medium tabular-nums text-fg">{typeof p.value === "number" ? p.value.toLocaleString("en-US") : p.value}</span>
        </p>
      ))}
    </div>
  );
}
