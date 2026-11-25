"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { useJobs } from "@/hooks/use-jobs";
import { api, ApiClientError } from "@/lib/api-client";
import { formatRelative } from "@/lib/utils";
import { AnalysisBadge } from "@/components/projects/status-badge";

export type AnalysisRow = {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  model: string | null;
  confidence: number | null;
  error: string | null;
  analyzedAt: Date | string | null;
  createdAt: Date | string;
  jobId: string | null;
  repositoryId: string;
  repositoryName: string;
  isDemo: boolean;
  projectId: string | null;
};

export type AiUsageView = {
  analyses: { used: number; limit: number };
  sectionRewrites: { used: number; limit: number };
  resetsAt: string;
};

function QuotaMeter({ label, used, limit }: { label: string; used: number; limit: number }) {
  if (limit === 0) return <p className="text-xs text-fg-subtle">{label}: unlimited</p>;
  const pct = Math.min(100, (used / limit) * 100);
  return (
    <div className="min-w-44 flex-1">
      <div className="flex justify-between text-xs"><span className="text-fg-muted">{label}</span><span className="tabular-nums text-fg">{used} / {limit}</span></div>
      <Progress value={pct} label={`${label}: ${used} of ${limit} used`} className="mt-1.5" />
    </div>
  );
}

export function AnalysesList({ analyses, aiEnabled, model, qualityModel, usage }: { analyses: AnalysisRow[]; aiEnabled: boolean; model: string | null; qualityModel?: string | null; usage?: AiUsageView | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const { jobs } = useJobs((job) => {
    if (job.type === "analyze_repository") router.refresh();
  });

  async function retry(a: AnalysisRow) {
    setBusy(a.id);
    try {
      await api(`/api/analysis/${a.id}/regenerate`, { method: "POST", json: {} });
      toast.success(`Re-analyzing ${a.repositoryName}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't start analysis");
    } finally {
      setBusy(null);
    }
  }
  async function cancel(jobId: string) {
    await api(`/api/jobs/${jobId}/cancel`, { method: "POST" }).catch(() => null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center">
          <Sparkles className="size-4 text-accent" />
          {aiEnabled ? (
            <span className="text-fg-muted">
              First drafts are written by <span className="font-mono text-fg">{model}</span>
              {qualityModel && qualityModel !== model && <>; “Regenerate case study” uses <span className="font-mono text-fg">{qualityModel}</span></>}. Only a filtered, size-limited evidence bundle is sent, never secrets or dependencies.
            </span>
          ) : (
            <span className="text-fg-muted">No Anthropic API key configured — analyses build evidence-only case studies (README, manifests, commits) and leave unsupported sections empty.</span>
          )}
          <Button asChild size="sm" className="sm:ml-auto"><Link href="/dashboard/projects?tab=repositories">Analyze repositories</Link></Button>
        </CardContent>
      </Card>

      {usage && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-6 p-4">
            <QuotaMeter label="AI analyses this month" used={usage.analyses.used} limit={usage.analyses.limit} />
            <QuotaMeter label="AI section rewrites" used={usage.sectionRewrites.used} limit={usage.sectionRewrites.limit} />
            <p className="text-xs text-fg-subtle">Resets {new Date(usage.resetsAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</p>
          </CardContent>
        </Card>
      )}

      {analyses.length === 0 ? (
        <EmptyState icon={Sparkles} title="No analyses yet" description="Select repositories and click Analyze. Each one runs in the background — you can keep working." action={<Button asChild><Link href="/dashboard/projects?tab=repositories">Choose repositories</Link></Button>} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface/60 text-left text-xs uppercase tracking-wider text-fg-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Repository</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">Engine</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">Confidence</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">When</th>
                <th className="px-4 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-bg-elevated">
              {analyses.map((a) => {
                const job = jobs.find((j) => j.id === a.jobId);
                const running = a.status === "pending" || a.status === "processing";
                return (
                  <tr key={a.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2 font-medium">
                        {a.projectId ? <Link href={`/dashboard/projects/${a.projectId}`} className="hover:text-accent">{a.repositoryName}</Link> : a.repositoryName}
                        {a.isDemo && <Badge variant="outline">Sample data</Badge>}
                      </div>
                      {a.status === "failed" && a.error && <p className="mt-1 text-xs text-danger">{a.error}</p>}
                      {running && job && (
                        <div className="mt-2 max-w-xs">
                          <Progress value={job.progress} />
                          <p className="mt-1 text-xs text-fg-subtle">{job.progressMessage ?? "Queued"}</p>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3"><AnalysisBadge status={a.status} /></td>
                    <td className="hidden px-4 py-3 md:table-cell">{a.model ? (a.model === "heuristic" ? <Badge variant="outline">Without AI</Badge> : <span className="font-mono text-xs text-fg-muted">{a.model}</span>) : "—"}</td>
                    <td className="hidden px-4 py-3 tabular-nums text-fg-muted md:table-cell">{a.confidence !== null ? `${Math.round(a.confidence * 100)}%` : "—"}</td>
                    <td className="hidden px-4 py-3 text-fg-muted sm:table-cell">{formatRelative(a.analyzedAt ?? a.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {running && a.jobId ? (
                        <Button size="sm" variant="ghost" onClick={() => cancel(a.jobId!)}><X /> Cancel</Button>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => retry(a)} loading={busy === a.id}><RefreshCw /> Re-run</Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
