"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/charts/stat";
import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { BarList } from "@/components/charts/bar-list";
import { api, ApiClientError } from "@/lib/api-client";
import { RANGE_LABELS } from "@/features/contributions/range";
import type { DateRange } from "@/schemas";

type Summary = {
  range: DateRange;
  published: boolean;
  portfolioViews: number;
  projectViews: number;
  daily: { day: string; portfolio: number; projects: number }[];
  topProjects: { projectId: string; title: string; slug: string; n: number }[];
  referrers: { host: string; n: number }[];
};

/** Fill missing days with zeros so the series is continuous. */
function fillDays(daily: Summary["daily"], range: DateRange) {
  if (range === "all" && daily.length === 0) return [];
  const days = range === "30d" ? 30 : range === "90d" ? 90 : range === "12m" ? 365 : Math.max(30, Math.ceil((Date.now() - new Date(`${daily[0]?.day ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime()) / 86400000) + 1);
  const map = new Map(daily.map((d) => [d.day, d]));
  const out: { bucket: string; portfolio: number; projects: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const d = map.get(key);
    out.push({ bucket: key, portfolio: d?.portfolio ?? 0, projects: d?.projects ?? 0 });
  }
  return out;
}

export function AnalyticsDashboard() {
  const [range, setRange] = useState<DateRange>("30d");
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Summary>(`/api/analytics?range=${range}`));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Couldn't load analytics");
    }
  }, [range]);
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Time range">
        {(Object.keys(RANGE_LABELS) as DateRange[]).map((r) => (
          <button key={r} onClick={() => setRange(r)} aria-pressed={range === r} className={`cursor-pointer rounded-full border px-3 py-1 text-[13px] ${range === r ? "border-accent bg-accent-soft text-accent-text" : "border-border text-fg-muted hover:text-fg"}`}>
            {r === "all" ? "All time" : RANGE_LABELS[r]}
          </button>
        ))}
      </div>

      {error && <Alert variant="danger" title="Couldn't load analytics" action={<Button size="sm" variant="secondary" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!data && !error && <div className="grid gap-4 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}<Skeleton className="h-72 sm:col-span-3" /></div>}

      {data && (
        <>
          {!data.published && (
            <Alert variant="warning" title="Your portfolio is unpublished" action={<Button asChild size="sm" variant="secondary"><Link href="/dashboard/portfolio">Publish</Link></Button>}>
              Views are only recorded on published portfolios.
            </Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Portfolio views" value={data.portfolioViews} />
            <Stat label="Project page views" value={data.projectViews} />
            <Stat label="Top referrer" value={data.referrers[0]?.host ?? "—"} hint={data.referrers[0] ? `${data.referrers[0].n} visits` : "Direct or unknown"} />
          </div>
          {data.portfolioViews + data.projectViews === 0 ? (
            <EmptyState icon={BarChart3} title="No views in this period" description="Share your portfolio link — views show up here within seconds." />
          ) : (
            <>
              <Card>
                <CardHeader><CardTitle>Traffic over time</CardTitle><CardDescription>Daily views</CardDescription></CardHeader>
                <CardContent>
                  <TimeSeriesChart
                    data={fillDays(data.daily, range)}
                    series={[
                      { key: "portfolio", label: "Portfolio views", color: "var(--series-1)" },
                      { key: "projects", label: "Project views", color: "var(--series-2)" },
                    ]}
                    height={260}
                  />
                </CardContent>
              </Card>
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle>Most viewed projects</CardTitle></CardHeader>
                  <CardContent><BarList items={data.topProjects.map((p) => ({ name: p.title, value: p.n }))} valueFormatter={(v) => `${v} views`} emptyText="No project views yet" /></CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle>Referrers</CardTitle><CardDescription>Hostname of the referring site, when the browser sends one</CardDescription></CardHeader>
                  <CardContent><BarList items={data.referrers.map((r) => ({ name: r.host, value: r.n }))} valueFormatter={(v) => `${v}`} emptyText="No referrer data — most visits were direct" /></CardContent>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
