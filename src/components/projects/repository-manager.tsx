"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Database, GitFork, Import, Lock, RefreshCw, Search, Sparkles, Star, WifiOff, FolderGit2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { GitHubIcon } from "@/components/ui/icons";
import { api, ApiClientError } from "@/lib/api-client";
import { useJobs } from "@/hooks/use-jobs";
import { cn, formatRelative } from "@/lib/utils";
import { TONES, type Tone } from "@/schemas";
import { AnalysisBadge } from "./status-badge";
import type { GitHubState } from "./projects-workspace";

type Repo = {
  id: string;
  name: string;
  fullName: string;
  description: string | null;
  primaryLanguage: string | null;
  topics: string[];
  stars: number;
  forks: number;
  visibility: string;
  isFork: boolean;
  isArchived: boolean;
  githubPushedAt: string | null;
  selected: boolean;
  isDemo: boolean;
  analysisStatus: "pending" | "processing" | "completed" | "failed" | null;
  analysisStale: boolean;
  projectId: string | null;
  featured: boolean;
  hidden: boolean;
};

const FILTERS = [
  { value: "all", label: "All" },
  { value: "imported", label: "Imported" },
  { value: "featured", label: "Featured" },
  { value: "recent", label: "Recently updated" },
  { value: "starred", label: "Most starred" },
  { value: "analyzed", label: "Analyzed" },
  { value: "not_analyzed", label: "Not analyzed" },
] as const;

export function RepositoryManager({ github, demoMode, aiEnabled }: { github: GitHubState; demoMode: boolean; aiEnabled: boolean }) {
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [languages, setLanguages] = useState<string[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
  const [language, setLanguage] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tone, setTone] = useState<Tone>("professional");
  const [busy, setBusy] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ filter });
      if (language) params.set("language", language);
      const data = await api<{ repositories: Repo[]; languages: string[] }>(`/api/github/repositories?${params}`);
      setRepos(data.repositories);
      setLanguages(data.languages);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof ApiClientError ? err.message : "Couldn't load repositories");
    }
  }, [filter, language]);

  const { active } = useJobs((job) => {
    if (job.type === "sync_repositories" || job.type === "analyze_repository") void load();
  });
  const syncing = active.some((j) => j.type === "sync_repositories");
  // Poll while a job is active OR any row still shows an in-flight analysis
  // (a fast job can finish between two job polls).
  const analyzing =
    active.some((j) => j.type === "analyze_repository") ||
    (repos ?? []).some((r) => r.analysisStatus === "pending" || r.analysisStatus === "processing");

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);
  // Keep statuses fresh while analyses run.
  useEffect(() => {
    if (!analyzing) return;
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, [analyzing, load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (repos ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.description?.toLowerCase().includes(q) || r.topics.some((t) => t.includes(q)));
  }, [repos, query]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.id));

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  const sync = () =>
    run("sync", async () => {
      await api("/api/github/sync", { method: "POST" });
      toast.success("Sync started", { description: "Repositories will update as they're fetched." });
    });
  const loadDemo = () =>
    run("demo", async () => {
      const d = await api<{ imported: number }>("/api/github/demo", { method: "POST" });
      toast.success(`Loaded ${d.imported} sample repositories`, { description: "They're labelled “Sample data” everywhere." });
      await load();
    });
  const importSelected = () =>
    run("import", async () => {
      const d = await api<{ projects: { id: string }[] }>("/api/repositories/import", { method: "POST", json: { ids: [...selected] } });
      toast.success(`Imported ${d.projects.length} project${d.projects.length === 1 ? "" : "s"}`);
      setSelected(new Set());
      await load();
    });
  const analyzeSelected = () =>
    run("analyze", async () => {
      const d = await api<{ analyses: { created: boolean }[] }>("/api/analysis/start", { method: "POST", json: { repositoryIds: [...selected], tone } });
      const started = d.analyses.filter((a) => a.created).length;
      toast.success(started ? `Analyzing ${started} repositor${started === 1 ? "y" : "ies"}` : "Already analyzing", {
        description: aiEnabled ? "Claude is writing the case studies. This usually takes under a minute each." : "Drafting case studies from your repository evidence. This takes a few seconds each.",
      });
      setSelected(new Set());
      await load();
    });

  /* ------------------------------------------------------------ states */

  if (!github.connected && repos && repos.length === 0 && filter === "all" && !language) {
    return (
      <EmptyState
        icon={FolderGit2}
        title={github.configured ? "Connect GitHub to see your repositories" : "No repositories yet"}
        description={
          github.configured
            ? "Buildfolio reads your public repositories with minimal permissions. Private repositories are a separate opt-in."
            : "GitHub OAuth isn't configured on this deployment. Load sample repositories to try the full workflow — they're clearly labelled as sample data."
        }
        action={
          <>
            {github.configured && (
              <Button asChild><a href="/api/auth/github?next=/dashboard/projects%3Ftab%3Drepositories"><GitHubIcon /> Connect GitHub</a></Button>
            )}
            {demoMode && <Button variant={github.configured ? "secondary" : "primary"} onClick={loadDemo} loading={busy === "demo"}><Database /> Load sample repositories</Button>}
          </>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {loadError && (
        <Alert variant="danger" title="Couldn't load repositories" action={<Button size="sm" variant="secondary" onClick={load}>Retry</Button>}>
          {loadError.includes("offline") ? <span className="inline-flex items-center gap-1"><WifiOff className="size-3.5" /> {loadError}</span> : loadError}
        </Alert>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter repositories">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              aria-pressed={filter === f.value}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-[13px] transition-colors",
                filter === f.value ? "border-accent bg-accent-soft text-accent-text" : "border-border text-fg-muted hover:border-border-strong hover:text-fg",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2 lg:ml-auto">
          <div className="relative flex-1 lg:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by name or topic" className="pl-8" aria-label="Filter by name or topic" />
          </div>
          <NativeSelect value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language" className="w-40">
            <option value="">All languages</option>
            {languages.map((l) => <option key={l} value={l}>{l}</option>)}
          </NativeSelect>
          {github.connected && (
            <Button variant="secondary" onClick={sync} loading={busy === "sync" || syncing} aria-label="Sync repositories">
              <RefreshCw /> <span className="hidden sm:inline">{syncing ? "Syncing…" : "Sync"}</span>
            </Button>
          )}
          {!github.connected && demoMode && (
            <Button variant="secondary" onClick={loadDemo} loading={busy === "demo"}><Database /> <span className="hidden sm:inline">Reload samples</span></Button>
          )}
        </div>
      </div>

      {/* Bulk actions */}
      <div className={cn("sticky top-16 z-20 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 transition-colors", selected.size ? "border-accent/40 bg-bg-elevated shadow-card" : "border-border bg-surface/40")}>
        <Checkbox
          checked={allVisibleSelected}
          onCheckedChange={(v) => setSelected(v ? new Set(visible.map((r) => r.id)) : new Set())}
          aria-label="Select all visible repositories"
        />
        <span className="text-sm text-fg-muted">{selected.size ? `${selected.size} selected` : `${visible.length} repositor${visible.length === 1 ? "y" : "ies"}`}</span>
        {selected.size > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <NativeSelect value={tone} onChange={(e) => setTone(e.target.value as Tone)} aria-label="Writing tone" className="h-8 w-40 text-[13px]">
              {TONES.map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)} tone</option>)}
            </NativeSelect>
            <Button size="sm" variant="secondary" onClick={importSelected} loading={busy === "import"}><Import /> Import</Button>
            <Button size="sm" onClick={analyzeSelected} loading={busy === "analyze"}><Sparkles /> Analyze {selected.size}</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        )}
      </div>

      {repos === null && !loadError ? (
        <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title={repos && repos.length === 0 && filter === "all" ? "No repositories found" : "Nothing matches these filters"}
          description={repos && repos.length === 0 && filter === "all" ? (syncing ? "Your first sync is running — repositories will appear here shortly." : "We didn't find repositories you own. Create one on GitHub, then sync again.") : "Try another filter or clear your search."}
          action={(filter !== "all" || query || language) && <Button variant="secondary" size="sm" onClick={() => { setFilter("all"); setQuery(""); setLanguage(""); }}>Clear filters</Button>}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {visible.map((r) => (
            <li key={r.id}>
              <div
                className={cn(
                  "group relative flex h-full gap-3 rounded-xl border bg-bg-elevated p-4 transition-colors",
                  selected.has(r.id) ? "border-accent/60 ring-1 ring-accent/30" : "border-border hover:border-border-strong",
                )}
              >
                <Checkbox checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} className="mt-1" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => toggle(r.id)} className="truncate text-left font-medium hover:text-accent">{r.name}</button>
                    {r.visibility !== "public" && <Badge variant="warning"><Lock /> Private</Badge>}
                    {r.isDemo && <Badge variant="outline">Sample data</Badge>}
                    {r.isFork && <Badge variant="neutral"><GitFork /> Fork</Badge>}
                    {r.isArchived && <Badge variant="neutral"><Archive /> Archived</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-fg-muted">{r.description ?? <span className="italic text-fg-subtle">No description</span>}</p>
                  {r.topics.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {r.topics.slice(0, 5).map((t) => <span key={t} className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] text-accent-text">{t}</span>)}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-fg-subtle">
                    {r.primaryLanguage && <span>{r.primaryLanguage}</span>}
                    <span className="inline-flex items-center gap-1"><Star className="size-3" /> {r.stars}</span>
                    <span>Updated {formatRelative(r.githubPushedAt)}</span>
                    <span className="ml-auto flex items-center gap-2">
                      <AnalysisBadge status={r.analysisStatus} />
                      {r.analysisStale && <Badge variant="info" title="New commits since the last analysis">Changed</Badge>}
                      {r.projectId && <Link href={`/dashboard/projects/${r.projectId}`} className="text-accent hover:underline">Open</Link>}
                    </span>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
