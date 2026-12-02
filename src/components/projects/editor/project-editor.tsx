"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { ArrowLeft, ExternalLink, Globe, Loader2, MoreHorizontal, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAutosave } from "@/hooks/use-autosave";
import { useJobs } from "@/hooks/use-jobs";
import { api, ApiClientError } from "@/lib/api-client";
import { isSafeHttpUrl } from "@/lib/validation/url";
import { formatRelative } from "@/lib/utils";
import { SECTION_TITLES, TONES, type ProjectContent, type ProjectSection, type Screenshot, type SectionKind, type Tone } from "@/schemas";
import { GENERATED_ORDER, sectionId } from "@/features/projects/content";
import type { ProjectDetail } from "@/services/project.service";
import { SaveIndicator } from "./save-indicator";
import { SectionCard, type Suggestion } from "./section-card";
import { TechnologiesPanel } from "./technologies-panel";
import { ScreenshotsPanel } from "./screenshots-panel";
import { ReleasesPanel } from "./releases-panel";

type Editable = {
  title: string;
  shortDescription: string | null;
  content: ProjectContent;
  screenshots: Screenshot[];
  githubUrl: string | null;
  liveUrl: string | null;
  tone: Tone;
  featured: boolean;
  hidden: boolean;
};

const pick = (p: ProjectDetail): Editable => ({
  title: p.title,
  shortDescription: p.shortDescription,
  content: p.content,
  screenshots: p.screenshots,
  githubUrl: p.githubUrl,
  liveUrl: p.liveUrl,
  tone: (TONES as readonly string[]).includes(p.tone) ? (p.tone as Tone) : "professional",
  featured: p.featured,
  hidden: p.hidden,
});

export function ProjectEditor({ initial, username, aiEnabled }: { initial: ProjectDetail; username: string; aiEnabled: boolean }) {
  const router = useRouter();
  const [project, setProject] = useState(initial);
  const [state, setState] = useState<Editable>(() => pick(initial));
  const [published, setPublished] = useState(initial.published);
  const [suggestions, setSuggestions] = useState<Record<string, Suggestion>>({});
  const [regenerating, setRegenerating] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const urlErrors = {
    githubUrl: state.githubUrl && !isSafeHttpUrl(state.githubUrl) ? "Enter a full https:// URL" : undefined,
    liveUrl: state.liveUrl && !isSafeHttpUrl(state.liveUrl) ? "Enter a full https:// URL" : undefined,
  };

  const autosave = useAutosave<Editable>(async (value) => {
    const payload: Partial<Editable> = { ...value, title: value.title.trim() || "Untitled project" };
    if (value.githubUrl && !isSafeHttpUrl(value.githubUrl)) delete payload.githubUrl;
    if (value.liveUrl && !isSafeHttpUrl(value.liveUrl)) delete payload.liveUrl;
    await api(`/api/projects/${project.id}`, { method: "PATCH", json: payload });
  });

  const update = useCallback(
    (patch: Partial<Editable> | ((s: Editable) => Partial<Editable>)) => {
      setState((s) => {
        const next = { ...s, ...(typeof patch === "function" ? patch(s) : patch) };
        autosave.schedule(next);
        return next;
      });
    },
    [autosave],
  );

  const reload = useCallback(async () => {
    const { project: fresh } = await api<{ project: ProjectDetail }>(`/api/projects/${project.id}`);
    setProject(fresh);
    setState(pick(fresh));
    setPublished(fresh.published);
  }, [project.id]);

  const analysis = project.latestAnalysis;
  const { jobs } = useJobs((job) => {
    if (job.type === "analyze_repository" && (job.payload as { analysisId?: string }).analysisId === analysis?.id) {
      void reload().then(() => {
        if (job.status === "completed") toast.success("Case study updated", { description: "Sections you edited kept your text; new suggestions are shown inline." });
      });
    }
    if (job.type === "generate_release_notes" && (job.payload as { projectId?: string }).projectId === project.id) void reload();
  });
  const analysisJob = jobs.find((j) => j.type === "analyze_repository" && (j.payload as { analysisId?: string }).analysisId === analysis?.id);
  const analysisRunning = analysis?.status === "pending" || analysis?.status === "processing" || analysisJob?.status === "pending" || analysisJob?.status === "processing";
  const notesRunning = jobs.some((j) => j.type === "generate_release_notes" && (j.payload as { projectId?: string }).projectId === project.id && (j.status === "pending" || j.status === "processing"));

  /* ------------------------------------------------------------ sections */

  const sections = state.content.sections;
  const setSections = (fn: (s: ProjectSection[]) => ProjectSection[], extra?: Partial<ProjectContent>) =>
    update((s) => ({ content: { ...s.content, ...extra, sections: fn(s.content.sections) } }));

  const missingKinds = useMemo(
    () => GENERATED_ORDER.filter((k) => !sections.some((s) => s.kind === k)),
    [sections],
  );

  async function regenerateSection(section: ProjectSection) {
    setRegenerating(section.id);
    try {
      const res = await api<Suggestion & { model: string }>(`/api/projects/${project.id}/sections/regenerate`, {
        method: "POST",
        json: { sectionId: section.id, kind: section.kind, title: section.title, currentBody: section.body, tone: state.tone },
      });
      setSuggestions((s) => ({ ...s, [section.id]: res }));
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't regenerate this section");
    } finally {
      setRegenerating(null);
    }
  }

  async function regenerateAll() {
    setBusy("regen-all");
    try {
      await autosave.flush();
      if (analysis) await api(`/api/analysis/${analysis.id}/regenerate`, { method: "POST", json: { tone: state.tone } });
      else if (project.repositoryId) await api("/api/analysis/start", { method: "POST", json: { repositoryIds: [project.repositoryId], tone: state.tone } });
      toast.success("Regenerating case study", { description: "Your edited sections won't be overwritten." });
      await reload();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't start the analysis");
    } finally {
      setBusy(null);
    }
  }

  async function togglePublished(next: boolean) {
    setPublished(next);
    try {
      await autosave.flush();
      await api(`/api/projects/${project.id}/publish`, { method: "POST", json: { published: next } });
      toast.success(next ? "Project published" : "Project unpublished", { description: next ? "It appears on your portfolio once your portfolio is published." : undefined });
    } catch (err) {
      setPublished(!next);
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't update");
    }
  }

  async function saveTechnologies(custom: string[], highlighted: string[]) {
    try {
      const res = await api<{ project: ProjectDetail }>(`/api/projects/${project.id}`, { method: "PATCH", json: { customTechnologies: custom, highlightedTechnologies: highlighted } });
      setProject((p) => ({ ...p, technologies: res.project.technologies }));
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't update technologies");
    }
  }

  async function generateNotes() {
    try {
      await api(`/api/projects/${project.id}/release-notes`, { method: "POST" });
      toast.success("Drafting release notes", { description: aiEnabled ? undefined : "Drafted from your commit and release text." });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't start release notes");
    }
  }

  async function deleteProject() {
    setBusy("delete");
    try {
      await api(`/api/projects/${project.id}`, { method: "DELETE" });
      toast.success("Project deleted");
      router.push("/dashboard/projects");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't delete");
      setBusy(null);
    }
  }

  const publicHref = `/@${username}/${project.slug}`;
  const isHeuristic = analysis?.model === "heuristic";

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4">
        <Link href="/dashboard/projects" className="inline-flex w-fit items-center gap-1.5 text-sm text-fg-muted hover:text-fg"><ArrowLeft className="size-4" /> Projects</Link>
        <div className="flex flex-col gap-3 md:flex-row md:items-start">
          <div className="min-w-0 flex-1">
            <Input
              value={state.title}
              onChange={(e) => update({ title: e.target.value.slice(0, 120) })}
              className="h-auto border-transparent bg-transparent px-0 py-1 text-2xl font-semibold tracking-tight hover:border-transparent focus:border-transparent focus:ring-0 md:text-[1.75rem]"
              aria-label="Project title"
            />
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <SaveIndicator state={autosave.state} error={autosave.error} onRetry={() => void autosave.retry()} />
              {project.repository?.isDemo && <Badge variant="outline">Sample data</Badge>}
              {project.repository && <span className="font-mono text-xs text-fg-subtle">{project.repository.fullName}</span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-9 items-center gap-2.5 rounded-lg border border-border px-3 text-sm">
              <Globe className="size-4 text-fg-subtle" /> {published ? "Published" : "Draft"}
              <Switch checked={published} onCheckedChange={togglePublished} aria-label="Published" />
            </label>
            <Button asChild variant="secondary"><Link href={publicHref} target="_blank"><ExternalLink /> Preview</Link></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Project</DropdownMenuLabel>
                {project.repositoryId && <DropdownMenuItem onSelect={regenerateAll} disabled={analysisRunning}><RefreshCw /> Regenerate case study</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setDeleteOpen(true)} className="text-danger data-[highlighted]:text-danger"><Trash2 /> Delete project</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Analysis state */}
      <div className="mb-6 space-y-3">
        {analysisRunning && (
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <Loader2 className="size-5 shrink-0 animate-spin text-accent" />
              <div className="flex-1">
                <p className="text-sm font-medium">{analysisJob?.progressMessage ?? "Analysis queued…"}</p>
                <Progress value={analysisJob?.progress ?? 5} className="mt-2" />
              </div>
            </CardContent>
          </Card>
        )}
        {!analysisRunning && analysis?.status === "failed" && (
          <Alert variant="danger" title="The last analysis failed" action={<Button size="sm" variant="secondary" onClick={regenerateAll} loading={busy === "regen-all"}>Try again</Button>}>
            {analysis.error ?? "Something went wrong while analysing the repository."}
          </Alert>
        )}
        {!analysisRunning && !analysis && project.repositoryId && (
          <Alert variant="info" title="This project hasn't been analysed yet" action={<Button size="sm" onClick={regenerateAll} loading={busy === "regen-all"}><Sparkles /> Analyze</Button>}>
            Run an analysis to draft the case study from the repository.
          </Alert>
        )}
        {!analysisRunning && analysis?.status === "completed" && analysis.stale && (
          <Alert variant="info" title="The repository changed since this case study was written" action={<Button size="sm" onClick={regenerateAll} loading={busy === "regen-all"}><RefreshCw /> Re-analyze</Button>}>
            New commits were pushed after the last analysis. Re-analyzing keeps the sections you edited and offers suggestions instead.
          </Alert>
        )}
        {!analysisRunning && analysis?.status === "completed" && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface/40 px-4 py-3 text-sm">
            {isHeuristic ? <Badge variant="outline">From repository evidence</Badge> : <Badge variant="accent"><Sparkles /> AI draft</Badge>}
            <span className="text-fg-muted">
              Analyzed {formatRelative(analysis.analyzedAt)}
              {analysis.confidence !== null && <> · evidence confidence {Math.round(analysis.confidence * 100)}%</>}
            </span>
            <span className="w-full text-xs text-fg-subtle md:ml-auto md:w-auto">Review every section before publishing. Inferred claims are marked.</span>
            {analysis.notes && <p className="w-full text-xs text-fg-subtle">{analysis.notes}</p>}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Main column */}
        <div className="min-w-0 space-y-4">
          <Card>
            <CardContent className="p-4">
              <Field label="Short description" htmlFor="short" hint={`${state.shortDescription?.length ?? 0}/300 — shown on project cards`}>
                <Textarea id="short" rows={2} value={state.shortDescription ?? ""} onChange={(e) => update({ shortDescription: e.target.value.slice(0, 300) || null })} />
              </Field>
            </CardContent>
          </Card>

          {sections.map((section, i) => (
            <SectionCard
              key={section.id}
              section={section}
              index={i}
              total={sections.length}
              canRegenerate={Boolean(project.repositoryId && analysis?.status === "completed")}
              regenerating={regenerating === section.id}
              suggestion={suggestions[section.id] ?? (section.pendingSuggestion ? { body: section.pendingSuggestion, note: "Generated during the last full regeneration. Your text was kept." } : null)}
              onChange={(patch) => setSections((list) => list.map((s) => (s.id === section.id ? { ...s, ...patch } : s)))}
              onMove={(delta) =>
                setSections((list) => {
                  const next = [...list];
                  const [item] = next.splice(i, 1);
                  next.splice(i + delta, 0, item!);
                  return next;
                })
              }
              onRemove={() =>
                setSections(
                  (list) => list.filter((s) => s.id !== section.id),
                  section.kind !== "custom" ? { dismissedKinds: [...new Set([...state.content.dismissedKinds, section.kind])] } : undefined,
                )
              }
              onRegenerate={() => regenerateSection(section)}
              onAcceptSuggestion={() => {
                const sug = suggestions[section.id] ?? { body: section.pendingSuggestion ?? "" };
                setSections((list) =>
                  list.map((s) =>
                    s.id === section.id
                      ? { ...s, body: sug.body, userEdited: true, pendingSuggestion: null, basis: sug.basis ?? s.basis, evidence: sug.evidence ?? s.evidence }
                      : s,
                  ),
                );
                setSuggestions(({ [section.id]: _drop, ...rest }) => rest);
              }}
              onDismissSuggestion={() => {
                if (section.pendingSuggestion) setSections((list) => list.map((s) => (s.id === section.id ? { ...s, pendingSuggestion: null } : s)));
                setSuggestions(({ [section.id]: _drop, ...rest }) => rest);
              }}
            />
          ))}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                setSections((list) => [
                  ...list,
                  { id: sectionId("custom"), kind: "custom", title: "New section", body: "", visible: true, userEdited: true, source: "user", basis: "user", evidence: [], pendingSuggestion: null },
                ])
              }
            >
              <Plus /> Add custom section
            </Button>
            {missingKinds.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost"><Plus /> Restore a section</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {missingKinds.map((kind: SectionKind) => (
                    <DropdownMenuItem
                      key={kind}
                      onSelect={() =>
                        setSections(
                          (list) => [...list, { id: sectionId(kind), kind, title: SECTION_TITLES[kind], body: "", visible: true, userEdited: false, source: "user", basis: "user", evidence: [], pendingSuggestion: null }],
                          { dismissedKinds: state.content.dismissedKinds.filter((k) => k !== kind) },
                        )
                      }
                    >
                      {SECTION_TITLES[kind]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Display</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <label className="flex items-center justify-between text-sm">Featured on portfolio <Switch checked={state.featured} onCheckedChange={(v) => update({ featured: v })} /></label>
              <label className="flex items-center justify-between text-sm">Hidden from portfolio <Switch checked={state.hidden} onCheckedChange={(v) => update({ hidden: v })} /></label>
              {aiEnabled && <Field label="Writing tone" htmlFor="tone" hint="Used for regeneration">
                <NativeSelect id="tone" value={state.tone} onChange={(e) => update({ tone: e.target.value as Tone })}>
                  {TONES.map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option>)}
                </NativeSelect>
              </Field>}
              {aiEnabled && project.repositoryId && (
                <Button variant="secondary" size="sm" className="w-full" onClick={regenerateAll} loading={busy === "regen-all"} disabled={analysisRunning}>
                  <RefreshCw /> Regenerate in this tone
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Links</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Field label="GitHub URL" htmlFor="gh" error={urlErrors.githubUrl}>
                <Input id="gh" value={state.githubUrl ?? ""} onChange={(e) => update({ githubUrl: e.target.value || null })} placeholder="https://github.com/…" aria-invalid={!!urlErrors.githubUrl} />
              </Field>
              <Field label="Live demo URL" htmlFor="live" error={urlErrors.liveUrl}>
                <Input id="live" value={state.liveUrl ?? ""} onChange={(e) => update({ liveUrl: e.target.value || null })} placeholder="https://…" aria-invalid={!!urlErrors.liveUrl} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Technology stack</CardTitle></CardHeader>
            <CardContent><TechnologiesPanel technologies={project.technologies} onChange={saveTechnologies} /></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Screenshots</CardTitle></CardHeader>
            <CardContent><ScreenshotsPanel screenshots={state.screenshots} onChange={(s) => update({ screenshots: s })} /></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Release history</CardTitle></CardHeader>
            <CardContent>
              <ReleasesPanel releases={project.releases} notes={project.releaseNotes} hasRepository={Boolean(project.repositoryId)} generating={notesRunning} onGenerate={generateNotes} />
            </CardContent>
          </Card>
        </aside>
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogTitle>Delete this project?</DialogTitle>
          <DialogDescription>The case study, screenshots list and release notes are removed. The GitHub repository is not affected, and you can import it again later.</DialogDescription>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={deleteProject} loading={busy === "delete"}>Delete project</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
