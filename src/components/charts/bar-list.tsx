import { cn } from "@/lib/utils";

/**
 * Horizontal ranked bars in plain HTML — sharper than a pie for comparing
 * shares, readable on mobile, and accessible as a list.
 */
export function BarList({ items, valueFormatter = (v) => v.toLocaleString("en-US"), max, className, emptyText = "No data yet" }: { items: { name: string; value: number; hint?: string; highlight?: boolean }[]; valueFormatter?: (v: number) => string; max?: number; className?: string; emptyText?: string }) {
  if (!items.length) return <p className="py-6 text-center text-sm text-fg-subtle">{emptyText}</p>;
  const top = max ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className={cn("space-y-2.5", className)}>
      {items.map((item) => (
        <li key={item.name} title={item.hint ? `${item.name}: ${item.hint}` : `${item.name}: ${valueFormatter(item.value)}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-fg">{item.name}{item.highlight && <span className="ml-1.5 text-accent" aria-label="highlighted">★</span>}</span>
            <span className="shrink-0 tabular-nums text-fg-muted">{valueFormatter(item.value)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-[var(--series-1)]" style={{ width: `${Math.max(2, (item.value / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
