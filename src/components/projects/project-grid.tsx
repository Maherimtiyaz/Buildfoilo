"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, FolderGit2, RefreshCw, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { Tooltip } from "@/components/ui/tooltip";
import { api, ApiClientError } from "@/lib/api-client";
import { DragHandle, SortableList } from "@/components/ui/sortable";
import { cn, formatRelative } from "@/lib/utils";

type ProjectItem = {
  id: string;
  title: string;
  shortDescription: string | null;
  featured: boolean;
  published: boolean;
  hidden: boolean;
  updatedAt: string;
  repository: { isDemo: boolean; name: string } | null;
  analysisStale: boolean;
  technologies: { name: string; highlighted: boolean }[];
};

export function ProjectGrid({ onBrowseRepositories }: { onBrowseRepositories: () => void }) {
  const [projects, setProjects] = useState<ProjectItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setProjects((await api<{ projects: ProjectItem[] }>("/api/projects")).projects);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Couldn't load projects");
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  async function patch(p: ProjectItem, changes: Partial<Pick<ProjectItem, "featured" | "hidden">>) {
    setProjects((list) => list?.map((x) => (x.id === p.id ? { ...x, ...changes } : x)) ?? null);
    try {
      await api(`/api/projects/${p.id}`, { method: "PATCH", json: changes });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't update project");
      void load();
    }
  }

  async function move(index: number, delta: number) {
    if (!projects) return;
    const next = [...projects];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item!);
    await saveOrder(next);
  }

  async function saveOrder(next: ProjectItem[]) {
    setProjects(next);
    try {
      await api("/api/projects/reorder", { method: "POST", json: { ids: next.map((p) => p.id) } });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't reorder");
      void load();
    }
  }

  if (error) return <Alert variant="danger" title="Couldn't load projects" action={<Button size="sm" variant="secondary" onClick={load}>Retry</Button>}>{error}</Alert>;
  if (!projects) return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-48" />)}</div>;
  if (projects.length === 0) {
    return (
      <EmptyState
        icon={FolderGit2}
        title="No projects yet"
        description="Projects are created when you import or analyze repositories. Pick your best work to get started."
        action={<Button onClick={onBrowseRepositories}>Browse repositories</Button>}
      />
    );
  }

  return (
    <>
    <p className="mb-3 text-xs text-fg-subtle">Drag the handle (or focus it and press Space, then the arrow keys) to set the order projects appear on your portfolio.</p>
    <SortableList items={projects} getId={(p) => p.id} onReorder={saveOrder} layout="grid" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {(p, i, handle) => (
        <div className={cn("flex h-full flex-col rounded-xl border border-border bg-bg-elevated transition-colors hover:border-border-strong", p.hidden && "opacity-60")}>
          <Link href={`/dashboard/projects/${p.id}`} className="flex-1 p-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={p.published ? "success" : "neutral"}>{p.published ? "Published" : "Draft"}</Badge>
              {p.featured && <Badge variant="accent"><Star /> Featured</Badge>}
              {p.hidden && <Badge variant="warning"><EyeOff /> Hidden</Badge>}
              {p.repository?.isDemo && <Badge variant="outline">Sample data</Badge>}
              {p.analysisStale && <Badge variant="info"><RefreshCw /> Repo changed</Badge>}
            </div>
            <h3 className="mt-3 font-semibold tracking-tight">{p.title}</h3>
            <p className="mt-1 line-clamp-2 text-sm text-fg-muted">{p.shortDescription ?? "No description yet — open to edit."}</p>
            <div className="mt-3 flex flex-wrap gap-1">
              {p.technologies.slice(0, 6).map((t) => <span key={t.name} className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] text-fg-muted">{t.name}</span>)}
            </div>
          </Link>
          <div className="flex items-center gap-1 border-t border-border px-3 py-2">
            <DragHandle handle={handle} label={`Reorder ${p.title}`} />
            <span className="mr-auto px-1 text-xs text-fg-subtle">Edited {formatRelative(p.updatedAt)}</span>
            <Tooltip content={p.featured ? "Remove from featured" : "Feature on portfolio"}>
              <Button variant="ghost" size="icon-sm" onClick={() => patch(p, { featured: !p.featured })} aria-label={p.featured ? "Unfeature" : "Feature"} aria-pressed={p.featured}>
                <Star className={p.featured ? "fill-accent text-accent" : ""} />
              </Button>
            </Tooltip>
            <Tooltip content={p.hidden ? "Show on portfolio" : "Hide from portfolio"}>
              <Button variant="ghost" size="icon-sm" onClick={() => patch(p, { hidden: !p.hidden })} aria-label={p.hidden ? "Show on portfolio" : "Hide from portfolio"} aria-pressed={p.hidden}>
                {p.hidden ? <EyeOff /> : <Eye />}
              </Button>
            </Tooltip>
            <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp /></Button>
            <Button variant="ghost" size="icon-sm" disabled={i === projects.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown /></Button>
          </div>
        </div>
      )}
    </SortableList>
    </>
  );
}
