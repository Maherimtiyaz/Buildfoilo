"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "./chart-tooltip";

export type Series = { key: string; label: string; color: string };

function fmtBucket(b: string) {
  if (/^\d{4}-\d{2}$/.test(b)) return new Date(`${b}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
  return new Date(`${b}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * Time series on one shared y-axis (never dual-axis). Area for continuous
 * activity, stacked bars for counts. Legend shown for ≥2 series.
 */
export function TimeSeriesChart({ data, series, kind = "area", height = 240, xKey = "bucket" }: { data: Record<string, string | number>[]; series: Series[]; kind?: "area" | "bar"; height?: number; xKey?: string }) {
  const common = {
    data,
    margin: { top: 8, right: 8, left: -16, bottom: 0 },
  };
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
      <XAxis dataKey={xKey} tickFormatter={fmtBucket} tick={{ fill: "var(--fg-subtle)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
      <YAxis allowDecimals={false} tick={{ fill: "var(--fg-subtle)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
      <Tooltip content={<ChartTooltip labelFormatter={fmtBucket} />} cursor={kind === "bar" ? { fill: "var(--surface)" } : { stroke: "var(--border-strong)" }} />
    </>
  );
  return (
    <div>
      {series.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-fg-muted" aria-hidden>
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>
          ))}
        </div>
      )}
      <div style={{ height }} role="img" aria-label={`Chart of ${series.map((s) => s.label).join(", ")} over time`}>
        <ResponsiveContainer width="100%" height="100%">
          {kind === "area" ? (
            <AreaChart {...common}>
              <defs>
                {series.map((s) => (
                  <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              {axes}
              {series.map((s) => (
                <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} fill={`url(#fill-${s.key})`} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--bg-elevated)" }} />
              ))}
            </AreaChart>
          ) : (
            <BarChart {...common} barCategoryGap="20%">
              {axes}
              {series.map((s, i) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.color} stroke="var(--bg-elevated)" strokeWidth={1} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={28} />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
