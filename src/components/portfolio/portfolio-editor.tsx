"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ExternalLink, Eye, EyeOff, Globe, ImagePlus, Plus, RefreshCw, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAutosave } from "@/hooks/use-autosave";
import { api, ApiClientError } from "@/lib/api-client";
import { isSafeHttpUrl } from "@/lib/validation/url";
import { cn, initials } from "@/lib/utils";
import { usernameSchema, type PortfolioSectionContent, type PortfolioSectionType, type SocialLinks } from "@/schemas";
import { SaveIndicator } from "@/components/projects/editor/save-indicator";
import { uploadImage } from "@/components/projects/editor/screenshots-panel";
import { CopyLinkButton } from "@/components/dashboard/copy-link-button";
import { DragHandle, SortableList } from "@/components/ui/sortable";

type Section = { id?: string; type: PortfolioSectionType; title: string | null; content: PortfolioSectionContent; visible: boolean };
type State = {
  username: string;
  name: string;
  headline: string | null;
  bio: string | null;
  location: string | null;
  avatarUrl: string | null;
  theme: "dark" | "light";
  accentColor: string;
  seoTitle: string | null;
  seoDescription: string | null;
  contactEmail: string | null;
  socialLinks: SocialLinks;
  sections: Section[];
};
type ProjectRow = { id: string; title: string; featured: boolean; published: boolean; hidden: boolean; isDemo: boolean };

const ACCENTS = ["#7c5cff", "#3b82f6", "#10b981", "#f97316", "#ec4899", "#eab308", "#06b6d4", "#ef4444"];
const SECTION_LABELS: Record<PortfolioSectionType, string> = {
  about: "About", featured: "Featured projects", projects: "All projects", stack: "Technology stack", contributions: "Contribution highlights",
  activity: "GitHub activity", experience: "Experience", custom: "Custom section", contact: "Contact",
};
const SOCIALS: { key: keyof SocialLinks; label: string; placeholder: string }[] = [
  { key: "github", label: "GitHub", placeholder: "https://github.com/you" },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/you" },
  { key: "x", label: "X / Twitter", placeholder: "https://x.com/you" },
  { key: "mastodon", label: "Mastodon", placeholder: "https://mastodon.social/@you" },
  { key: "website", label: "Website", placeholder: "https://you.dev" },
];

function cleanSocial(links: SocialLinks): SocialLinks {
  return Object.fromEntries(Object.entries(links).filter(([, v]) => v && isSafeHttpUrl(v))) as SocialLinks;
}

export function PortfolioEditor({ initial, published: initialPublished, projects: initialProjects, appUrl }: { initial: State; published: boolean; projects: ProjectRow[]; appUrl: string }) {
  const [state, setState] = useState<State>(initial);
  const [savedUsername, setSavedUsername] = useState(initial.username);
  const [published, setPublished] = useState(initialPublished);
  const [projects, setProjects] = useState(initialProjects);
  const [usernameCheck, setUsernameCheck] = useState<{ username: string; ok: boolean; message: string | null } | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [uploading, setUploading] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const usernameOk = useRef(true);

  const autosave = useAutosave<State>(async (value) => {
    const { username, sections, socialLinks, contactEmail, ...rest } = value;
    const res = await api<{ sections: { id: string }[] }>("/api/portfolio", {
      method: "PATCH",
      json: {
        ...rest,
        name: rest.name.trim() || savedUsername,
        socialLinks: cleanSocial(socialLinks),
        contactEmail: contactEmail && /^\S+@\S+\.\S+$/.test(contactEmail) ? contactEmail : null,
        sections: sections.map((s) => ({ ...s, content: { ...s.content, items: s.content.items?.filter((i) => i.title.trim()).map((i) => ({ ...i, url: i.url && isSafeHttpUrl(i.url) ? i.url : undefined })) } })),
        ...(username !== savedUsername && usernameOk.current && usernameSchema.safeParse(username).success ? { username } : {}),
      },
    });
    // Attach server ids to newly created sections so they aren't duplicated next save.
    setState((s) => ({ ...s, sections: s.sections.map((sec, i) => (sec.id ? sec : { ...sec, id: res.sections[i]?.id })) }));
    if (username !== savedUsername && usernameOk.current && usernameSchema.safeParse(username).success) setSavedUsername(username);
    setPreviewKey((k) => k + 1);
  }, 1000);

  const update = (patch: Partial<State> | ((s: State) => Partial<State>)) =>
    setState((s) => {
      const next = { ...s, ...(typeof patch === "function" ? patch(s) : patch) };
      autosave.schedule(next);
      return next;
    });

  // Username status is derived: format errors synchronously, availability from a debounced check.
  const usernameFormat = usernameSchema.safeParse(state.username);
  const usernameStatus: { ok: boolean; message: string | null } =
    state.username === savedUsername
      ? { ok: true, message: null }
      : !usernameFormat.success
        ? { ok: false, message: usernameFormat.error.issues[0]?.message ?? "Invalid username" }
        : usernameCheck?.username === state.username
          ? { ok: usernameCheck.ok, message: usernameCheck.message }
          : { ok: false, message: "Checking availability…" };
  useEffect(() => {
    usernameOk.current = usernameStatus.ok;
  });

  useEffect(() => {
    const username = state.username;
    if (username === savedUsername || !usernameSchema.safeParse(username).success) return;
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; reason: string | null }>(`/api/portfolio/username-check?u=${encodeURIComponent(username)}`);
        setUsernameCheck({ username, ok: r.available, message: r.available ? "Available" : r.reason });
      } catch {
        setUsernameCheck({ username, ok: false, message: "Couldn't check availability" });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [state.username, savedUsername]);

  const setSection = (i: number, patch: Partial<Section>) => update((s) => ({ sections: s.sections.map((sec, j) => (j === i ? { ...sec, ...patch } : sec)) }));
  const moveSection = (i: number, d: number) =>
    update((s) => {
      const next = [...s.sections];
      const [item] = next.splice(i, 1);
      next.splice(i + d, 0, item!);
      return { sections: next };
    });

  async function togglePublish(next: boolean) {
    try {
      await autosave.flush();
      await api("/api/portfolio/publish", { method: "POST", json: { published: next } });
      setPublished(next);
      toast.success(next ? "Portfolio published 🎉" : "Portfolio unpublished", { description: next ? `${appUrl}/@${savedUsername}` : "Only you can see it now." });
      setPreviewKey((k) => k + 1);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't update");
    }
  }

  async function patchProject(p: ProjectRow, changes: Partial<ProjectRow>) {
    setProjects((list) => list.map((x) => (x.id === p.id ? { ...x, ...changes } : x)));
    try {
      if ("published" in changes) await api(`/api/projects/${p.id}/publish`, { method: "POST", json: { published: changes.published } });
      else await api(`/api/projects/${p.id}`, { method: "PATCH", json: changes });
      setPreviewKey((k) => k + 1);
    } catch (err) {
      setProjects((list) => list.map((x) => (x.id === p.id ? p : x)));
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't update project");
    }
  }

  async function onAvatar(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      update({ avatarUrl: await uploadImage(file, "avatar") });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const publicUrl = `${appUrl}/@${savedUsername}`;
  const publishedCount = projects.filter((p) => p.published && !p.hidden).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        {/* Publish */}
        <Card className={published ? "border-success/40" : ""}>
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center gap-3">
              <Globe className={cn("size-5", published ? "text-success" : "text-fg-subtle")} />
              <div className="flex-1">
                <p className="font-medium">{published ? "Your portfolio is live" : "Your portfolio is unpublished"}</p>
                <p className="text-xs text-fg-muted">{published ? "Anyone with the link can view it. Search engines can index it." : "Only you can preview it while signed in."}</p>
              </div>
              <Switch checked={published} onCheckedChange={togglePublish} aria-label="Publish portfolio" />
            </div>
            <div className="flex flex-wrap gap-2">
              <code className="flex-1 truncate rounded-lg border border-border bg-surface px-3 py-2 text-xs text-fg-muted">{publicUrl}</code>
              <CopyLinkButton url={publicUrl} />
              <Button asChild variant="secondary" size="sm"><Link href={`/@${savedUsername}`} target="_blank"><ExternalLink /> Open</Link></Button>
            </div>
            {publishedCount === 0 && <p className="text-xs text-warning">No published projects yet — publish projects from their editor or below so your portfolio isn&apos;t empty.</p>}
            <SaveIndicator state={autosave.state} error={autosave.error} onRetry={() => void autosave.retry()} />
          </CardContent>
        </Card>

        <Tabs defaultValue="profile">
          <TabsList className="flex w-full flex-wrap">
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="appearance">Appearance</TabsTrigger>
            <TabsTrigger value="sections">Sections</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
            <TabsTrigger value="links">Links & SEO</TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="mt-4">
            <Card>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center gap-4">
                  {state.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- user-provided avatar
                    <img src={state.avatarUrl} alt="" className="size-16 rounded-full border border-border object-cover" />
                  ) : (
                    <span className="grid size-16 place-items-center rounded-full bg-accent-soft text-lg font-semibold text-accent-text">{initials(state.name)}</span>
                  )}
                  <div className="flex gap-2">
                    <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => onAvatar(e.target.files?.[0])} />
                    <Button variant="secondary" size="sm" onClick={() => avatarInput.current?.click()} loading={uploading}><ImagePlus /> Upload photo</Button>
                    {state.avatarUrl && <Button variant="ghost" size="sm" onClick={() => update({ avatarUrl: null })}><X /> Remove</Button>}
                  </div>
                </div>
                <Field label="Username" htmlFor="username" error={!usernameStatus.ok ? (usernameStatus.message ?? undefined) : undefined} hint={usernameStatus.ok && usernameStatus.message ? <span className="inline-flex items-center gap-1 text-success"><Check className="size-3" /> {usernameStatus.message} — saves automatically</span> : `Your portfolio URL: /@${state.username}`}>
                  <Input id="username" value={state.username} onChange={(e) => update({ username: e.target.value.trim().slice(0, 39) })} aria-invalid={!usernameStatus.ok} autoComplete="off" />
                </Field>
                <Field label="Name" htmlFor="name"><Input id="name" value={state.name} onChange={(e) => update({ name: e.target.value.slice(0, 80) })} /></Field>
                <Field label="Professional headline" htmlFor="headline" hint="e.g. “Backend engineer building developer tools”"><Input id="headline" value={state.headline ?? ""} onChange={(e) => update({ headline: e.target.value.slice(0, 140) || null })} /></Field>
                <Field label="Introduction" htmlFor="bio" hint={`${state.bio?.length ?? 0}/2000 · shown in your hero. Markdown supported in the About section.`}>
                  <Textarea id="bio" rows={4} value={state.bio ?? ""} onChange={(e) => update({ bio: e.target.value.slice(0, 2000) || null })} />
                </Field>
                <Field label="Location" htmlFor="location"><Input id="location" value={state.location ?? ""} onChange={(e) => update({ location: e.target.value.slice(0, 80) || null })} /></Field>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="appearance" className="mt-4">
            <Card>
              <CardContent className="space-y-6 p-5">
                <div>
                  <p className="text-[13px] font-medium">Theme</p>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    {(["dark", "light"] as const).map((t) => (
                      <button key={t} onClick={() => update({ theme: t })} aria-pressed={state.theme === t} className={cn("cursor-pointer overflow-hidden rounded-xl border-2 text-left transition-colors", state.theme === t ? "border-accent" : "border-border hover:border-border-strong")}>
                        <div className="h-16 p-3" style={{ background: t === "dark" ? "#0d0d12" : "#fbfbf9" }}>
                          <div className="h-2 w-16 rounded" style={{ background: state.accentColor }} />
                          <div className="mt-2 h-1.5 w-24 rounded" style={{ background: t === "dark" ? "#33333f" : "#dcdcd4" }} />
                        </div>
                        <p className="px-3 py-2 text-sm capitalize">{t}</p>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[13px] font-medium">Accent color</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {ACCENTS.map((c) => (
                      <button key={c} onClick={() => update({ accentColor: c })} aria-label={`Accent ${c}`} aria-pressed={state.accentColor.toLowerCase() === c} className={cn("size-8 cursor-pointer rounded-full ring-offset-2 ring-offset-bg-elevated", state.accentColor.toLowerCase() === c && "ring-2 ring-fg")} style={{ background: c }} />
                    ))}
                    <label className="ml-2 flex items-center gap-2 text-xs text-fg-muted">
                      <input type="color" value={state.accentColor} onChange={(e) => update({ accentColor: e.target.value })} className="size-8 cursor-pointer rounded border border-border bg-transparent" aria-label="Custom accent color" />
                      <code>{state.accentColor}</code>
                    </label>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="sections" className="mt-4 space-y-3">
            <SortableList
              as="div"
              className="space-y-3"
              items={state.sections.map((sec, idx) => ({ sec, key: sec.id ?? `new-${idx}` }))}
              getId={(x) => x.key}
              onReorder={(next) => update({ sections: next.map((x) => x.sec) })}
            >
              {({ sec: s }, i, handle) => (
              <Card className={s.visible ? "" : "opacity-70"}>
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <DragHandle handle={handle} label={`Reorder ${s.title ?? SECTION_LABELS[s.type]} section`} />
                    <Badge variant="neutral">{SECTION_LABELS[s.type]}</Badge>
                    <Input value={s.title ?? ""} onChange={(e) => setSection(i, { title: e.target.value.slice(0, 120) || null })} placeholder="Section heading" className="h-8 max-w-56 flex-1" aria-label="Section heading" />
                    <div className="ml-auto flex items-center gap-0.5">
                      <Button variant="ghost" size="icon-sm" onClick={() => setSection(i, { visible: !s.visible })} aria-label={s.visible ? "Hide section" : "Show section"}>{s.visible ? <Eye /> : <EyeOff />}</Button>
                      <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => moveSection(i, -1)} aria-label="Move up"><ArrowUp /></Button>
                      <Button variant="ghost" size="icon-sm" disabled={i === state.sections.length - 1} onClick={() => moveSection(i, 1)} aria-label="Move down"><ArrowDown /></Button>
                      {(s.type === "custom" || s.type === "experience") && (
                        <Button variant="ghost" size="icon-sm" onClick={() => update((st) => ({ sections: st.sections.filter((_, j) => j !== i) }))} aria-label="Remove section"><Trash2 /></Button>
                      )}
                    </div>
                  </div>
                  {(s.type === "about" || s.type === "custom") && (
                    <Textarea className="mt-3" rows={4} value={s.content.body ?? ""} onChange={(e) => setSection(i, { content: { ...s.content, body: e.target.value.slice(0, 10000) } })} placeholder={s.type === "about" ? "Tell visitors about yourself (markdown supported). Leave empty to use your introduction." : "Markdown supported"} aria-label={`${SECTION_LABELS[s.type]} content`} />
                  )}
                  {s.type === "experience" && <ItemsEditor items={s.content.items ?? []} onChange={(items) => setSection(i, { content: { ...s.content, items } })} />}
                  {s.type === "contact" && (
                    <Field label="Public contact email" htmlFor="contact-email" className="mt-3" hint="Optional. Shown as a mailto link.">
                      <Input id="contact-email" type="email" value={state.contactEmail ?? ""} onChange={(e) => update({ contactEmail: e.target.value || null })} />
                    </Field>
                  )}
                  {["featured", "projects", "stack", "contributions", "activity"].includes(s.type) && (
                    <p className="mt-2 text-xs text-fg-subtle">Filled automatically from your published projects and GitHub data.</p>
                  )}
                </CardContent>
              </Card>
              )}
            </SortableList>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => update((s) => ({ sections: [...s.sections, { type: "custom", title: "New section", content: { body: "" }, visible: true }] }))}><Plus /> Add custom section</Button>
              {!state.sections.some((s) => s.type === "experience") && (
                <Button variant="ghost" onClick={() => update((s) => ({ sections: [...s.sections, { type: "experience", title: "Experience", content: { items: [] }, visible: true }] }))}><Plus /> Add experience</Button>
              )}
            </div>
          </TabsContent>

          <TabsContent value="projects" className="mt-4">
            <Card>
              <CardHeader><CardTitle>Projects on your portfolio</CardTitle><CardDescription>Published, non-hidden projects appear publicly. Featured ones get the spotlight.</CardDescription></CardHeader>
              <CardContent>
                {projects.length === 0 ? (
                  <p className="text-sm text-fg-subtle">No projects yet. <Link href="/dashboard/projects?tab=repositories" className="text-accent hover:underline">Import repositories</Link> to add some.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {projects.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
                        <Link href={`/dashboard/projects/${p.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-accent">{p.title}</Link>
                        {p.isDemo && <Badge variant="outline">Sample</Badge>}
                        <Button variant="ghost" size="icon-sm" onClick={() => patchProject(p, { featured: !p.featured })} aria-label={p.featured ? "Unfeature" : "Feature"} aria-pressed={p.featured}><Star className={p.featured ? "fill-accent text-accent" : ""} /></Button>
                        <label className="flex items-center gap-2 text-xs text-fg-muted">Published <Switch checked={p.published} onCheckedChange={(v) => patchProject(p, { published: v })} /></label>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="links" className="mt-4 space-y-4">
            <Card>
              <CardHeader><CardTitle>Social links</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {SOCIALS.map((s) => {
                  const v = state.socialLinks[s.key] ?? "";
                  return (
                    <Field key={s.key} label={s.label} htmlFor={`social-${s.key}`} error={v && !isSafeHttpUrl(v) ? "Enter a full https:// URL" : undefined}>
                      <Input id={`social-${s.key}`} value={v} placeholder={s.placeholder} onChange={(e) => update((st) => ({ socialLinks: { ...st.socialLinks, [s.key]: e.target.value || undefined } }))} />
                    </Field>
                  );
                })}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Search & sharing</CardTitle><CardDescription>Used for the page title, search results and link previews.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <Field label="SEO title" htmlFor="seo-title" hint={`${state.seoTitle?.length ?? 0}/70 · defaults to “${state.name} — ${state.headline ?? "Developer portfolio"}”`}>
                  <Input id="seo-title" value={state.seoTitle ?? ""} onChange={(e) => update({ seoTitle: e.target.value.slice(0, 70) || null })} />
                </Field>
                <Field label="SEO description" htmlFor="seo-desc" hint={`${state.seoDescription?.length ?? 0}/160`}>
                  <Textarea id="seo-desc" rows={2} value={state.seoDescription ?? ""} onChange={(e) => update({ seoDescription: e.target.value.slice(0, 160) || null })} />
                </Field>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Live preview */}
      <div className="hidden xl:block">
        <div className="sticky top-20">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">Live preview</p>
            <Button variant="ghost" size="sm" onClick={() => setPreviewKey((k) => k + 1)}><RefreshCw /> Refresh</Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-border shadow-card">
            <iframe key={previewKey} src={`/@${savedUsername}?preview=1`} title="Portfolio preview" className="h-[calc(100vh-9rem)] w-full bg-bg" />
          </div>
        </div>
      </div>
    </div>
  );
}

function ItemsEditor({ items, onChange }: { items: NonNullable<PortfolioSectionContent["items"]>; onChange: (items: NonNullable<PortfolioSectionContent["items"]>) => void }) {
  const set = (i: number, patch: Partial<(typeof items)[number]>) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  return (
    <div className="mt-3 space-y-3">
      {items.map((it, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input value={it.title} onChange={(e) => set(i, { title: e.target.value.slice(0, 120) })} placeholder="Role or title" aria-label="Title" />
            <Input value={it.subtitle ?? ""} onChange={(e) => set(i, { subtitle: e.target.value.slice(0, 160) || undefined })} placeholder="Company / organisation" aria-label="Subtitle" />
            <Input value={it.period ?? ""} onChange={(e) => set(i, { period: e.target.value.slice(0, 60) || undefined })} placeholder="2022 — present" aria-label="Period" />
            <Input value={it.url ?? ""} onChange={(e) => set(i, { url: e.target.value || undefined })} placeholder="https://…" aria-label="Link" aria-invalid={!!it.url && !isSafeHttpUrl(it.url)} />
          </div>
          <Textarea rows={2} value={it.description ?? ""} onChange={(e) => set(i, { description: e.target.value.slice(0, 2000) || undefined })} placeholder="What you did (markdown supported)" aria-label="Description" />
          <Button variant="ghost" size="sm" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /> Remove</Button>
        </div>
      ))}
      <Button variant="secondary" size="sm" onClick={() => onChange([...items, { title: "" }])} disabled={items.length >= 30}><Plus /> Add entry</Button>
    </div>
  );
}
