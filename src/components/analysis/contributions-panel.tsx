"use client";

import { useCallback, useEffect, useState } from "react";
import { GitCommitHorizontal, Info, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/charts/stat";
import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { BarList } from "@/components/charts/bar-list";
import { ContributionCalendar } from "@/components/charts/contribution-calendar";
import { api, ApiClientError } from "@/lib/api-client";
import { useJobs } from "@/hooks/use-jobs";
import { formatDate, formatRelative } from "@/lib/utils";
import { RANGE_LABELS } from "@/features/contributions/range";
import type { ContributionSummary } from "@/services/contribution.service";
import type { DateRange } from "@/schemas";

type Summary = ContributionSummary;

export function ContributionsPanel() {
  const [range, setRange] = useState<DateRange>("12m");
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<Summary>(`/api/contributions?range=${range}`));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Couldn't load contributions");
    }
  }, [range]);
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);
  const { active } = useJobs((job) => {
    if (job.type === "aggregate_contributions" || job.type === "sync_repositories") void load();
  });
  const running = active.some((j) => j.type === "aggregate_contributions");

  async function refresh() {
    setRefreshing(true);
    try {
      await api("/api/contributions/refresh", { method: "POST" });
      toast.success("Refreshing contribution data");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't refresh");
    } finally {
      setRefreshing(false);
    }
  }

  const empty = data && data.series.length === 0 && data.calendar.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Time range">
          {(Object.keys(RANGE_LABELS) as DateRange[]).map((r) => (
            <button key={r} onClick={() => setRange(r)} aria-pressed={range === r} className={`cursor-pointer rounded-full border px-3 py-1 text-[13px] ${range === r ? "border-accent bg-accent-soft text-accent-text" : "border-border text-fg-muted hover:text-fg"}`}>
              {RANGE_LABELS[r]}
            </button>
          ))}
        </div>
        <Button variant="secondary" size="sm" className="sm:ml-auto" onClick={refresh} loading={refreshing || running}><RefreshCw /> Refresh data</Button>
      </div>

      {error && <Alert variant="danger" title="Couldn't load contributions" action={<Button size="sm" variant="secondary" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!data && !error && <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}<Skeleton className="h-64 md:col-span-4" /></div>}

      {data && (
        <>
          <div className="flex items-start gap-2 rounded-xl border border-border bg-surface/40 px-4 py-3 text-sm text-fg-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-info" />
            <span>
              Commit, pull request and issue data comes from GitHub&apos;s contributions API, which covers the last 12 months. Older periods include only repository creation and releases.
              {data.meta.includesPrivate ? " Private activity is included because you authorized private repositories." : " Private activity is not included."}
              {data.meta.hasDemoData && " Sample repositories contribute sample data."}
            </span>
          </div>

          {empty ? (
            <EmptyState
              icon={GitCommitHorizontal}
              title="No contribution data yet"
              description={data.meta.githubConnected ? "Refresh to pull your activity from GitHub." : "Connect GitHub (or load sample repositories) and refresh."}
              action={<Button onClick={refresh} loading={refreshing || running}><RefreshCw /> Refresh data</Button>}
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Stat label="Commits" value={data.totals.commits} />
                <Stat label="Pull requests" value={data.totals.pullRequests} hint={`${data.totals.mergedPullRequests} merged`} />
                <Stat label="Issues" value={data.totals.issues} />
                <Stat label="Releases" value={data.totals.releases} />
                <Stat label="Repos created" value={data.totals.repositoriesCreated} />
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Activity over time</CardTitle>
                  <CardDescription>{RANGE_LABELS[range]} · grouped by {range === "all" ? "month" : range === "12m" ? "week" : "day"}</CardDescription>
                </CardHeader>
                <CardContent>
                  <TimeSeriesChart
                    kind="bar"
                    data={data.series}
                    series={[
                      { key: "commits", label: "Commits", color: "var(--series-1)" },
                      { key: "pullRequests", label: "Pull requests", color: "var(--series-2)" },
                      { key: "releases", label: "Releases", color: "var(--series-3)" },
                    ]}
                  />
                </CardContent>
              </Card>

              {data.calendar.length > 0 && (range === "12m" || range === "all") && (
                <Card>
                  <CardHeader><CardTitle>Contribution calendar</CardTitle><CardDescription>Daily contributions as reported by GitHub (last 12 months).</CardDescription></CardHeader>
                  <CardContent><ContributionCalendar days={data.calendar} /></CardContent>
                </Card>
              )}

              <div className="grid gap-6 lg:grid-cols-3">
                <Card>
                  <CardHeader><CardTitle>Most active repositories</CardTitle><CardDescription>By commits in range</CardDescription></CardHeader>
                  <CardContent><BarList items={data.topRepositories.map((r) => ({ name: r.repo, value: r.commits }))} valueFormatter={(v) => `${v} commits`} emptyText="No commits in this range" /></CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle>Where you contributed</CardTitle><CardDescription>Commits by repository ownership and visibility</CardDescription></CardHeader>
                  <CardContent className="space-y-4">
                    <BarList items={[{ name: "Your repositories", value: data.scope.ownCommits }, { name: "Others' repositories", value: data.scope.externalCommits }]} valueFormatter={(v) => `${v}`} />
                    <BarList items={[{ name: "Public", value: data.scope.publicCommits }, { name: "Private", value: data.scope.privateCommits }]} valueFormatter={(v) => `${v}`} />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle>Timeline</CardTitle><CardDescription>Releases and new repositories</CardDescription></CardHeader>
                  <CardContent>
                    {data.timeline.length === 0 ? <p className="text-sm text-fg-subtle">Nothing in this range.</p> : (
                      <ol className="space-y-3 border-l border-border pl-4">
                        {data.timeline.slice(0, 8).map((t) => (
                          <li key={`${t.type}-${t.date}-${t.repo}`} className="relative text-sm">
                            <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-accent" />
                            <p className="font-medium">{t.type === "release" ? `Released ${t.label}` : "Created repository"}</p>
                            <p className="text-xs text-fg-subtle">{t.repo} · {formatDate(t.date)}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader><CardTitle>Recently maintained</CardTitle></CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {data.recentlyMaintained.map((r) => (
                    <Badge key={r.fullName} variant="neutral" className="py-1">{r.name} · {formatRelative(r.pushedAt)}{r.isDemo ? " · sample" : ""}</Badge>
                  ))}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
