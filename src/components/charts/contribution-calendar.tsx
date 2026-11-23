"use client";

import { useMemo } from "react";

/**
 * GitHub-style contribution heatmap: one hue, five lightness steps (sequential).
 * Each cell has a native tooltip and the grid has a text summary for screen readers.
 */
export function ContributionCalendar({ days, accent = "var(--series-1)" }: { days: { date: string; count: number }[]; accent?: string }) {
  const { weeks, total, max } = useMemo(() => {
    const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
    const weeks: ({ date: string; count: number } | null)[][] = [];
    let week: ({ date: string; count: number } | null)[] = [];
    if (sorted[0]) {
      const offset = new Date(`${sorted[0].date}T00:00:00Z`).getUTCDay();
      week = Array.from({ length: offset }, () => null);
    }
    for (const d of sorted) {
      week.push(d);
      if (week.length === 7) {
        weeks.push(week);
        week = [];
      }
    }
    if (week.length) weeks.push(week);
    return { weeks, total: sorted.reduce((n, d) => n + d.count, 0), max: Math.max(1, ...sorted.map((d) => d.count)) };
  }, [days]);

  if (!days.length) return <p className="py-6 text-center text-sm text-fg-subtle">No calendar data. It&apos;s available once GitHub is connected and contribution data is refreshed.</p>;

  const level = (c: number) => (c === 0 ? 0 : Math.min(4, Math.ceil((c / max) * 4)));
  const opacity = [0, 0.3, 0.55, 0.78, 1];

  return (
    <div>
      <p className="sr-only">{total} contributions in the period shown.</p>
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-[3px]" aria-hidden>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col gap-[3px]">
              {Array.from({ length: 7 }).map((_, j) => {
                const d = w[j];
                return (
                  <div
                    key={j}
                    title={d ? `${d.count} contribution${d.count === 1 ? "" : "s"} on ${new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : undefined}
                    className="size-[11px] rounded-[3px]"
                    style={{ background: d ? (d.count === 0 ? "var(--surface-2)" : accent) : "transparent", opacity: d && d.count > 0 ? opacity[level(d.count)] : 1 }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-fg-subtle">
        <span>{total.toLocaleString("en-US")} contributions</span>
        <span className="flex items-center gap-1">Less {opacity.map((o, i) => <span key={i} className="size-[10px] rounded-[2px]" style={{ background: i === 0 ? "var(--surface-2)" : accent, opacity: i === 0 ? 1 : o }} />)} More</span>
      </div>
    </div>
  );
}
