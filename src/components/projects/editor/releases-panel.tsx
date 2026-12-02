"use client";

import { useState } from "react";
import { FileText, Loader2, Sparkles, Tag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api, ApiClientError } from "@/lib/api-client";
import { formatDate } from "@/lib/utils";
import type { ReleaseNoteContent } from "@/schemas";
import type { ProjectDetail } from "@/services/project.service";

type Note = ProjectDetail["releaseNotes"][number];

const lines = (s: string) => s.split("\n").map((l) => l.replace(/^[-*]\s*/, "").trim()).filter(Boolean);

function NoteEditor({ note, onSaved, onClose }: { note: Note; onSaved: (n: Note) => void; onClose: () => void }) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState<ReleaseNoteContent>(note.content);
  const [published, setPublished] = useState(note.published);
  const [saving, setSaving] = useState(false);
  const list = (key: "features" | "improvements" | "fixes") => content[key].join("\n");

  async function save() {
    setSaving(true);
    try {
      const res = await api<{ note: Note }>(`/api/releases/${note.id}`, { method: "PATCH", json: { title, content, published } });
      onSaved(res.note);
      toast.success("Release note saved");
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
      <Field label="Title" htmlFor="rn-title"><Input id="rn-title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Summary" htmlFor="rn-summary"><Textarea id="rn-summary" value={content.summary} onChange={(e) => setContent({ ...content, summary: e.target.value })} rows={3} /></Field>
      {(["features", "improvements", "fixes"] as const).map((k) => (
        <Field key={k} label={k === "fixes" ? "Bug fixes" : k[0]!.toUpperCase() + k.slice(1)} htmlFor={`rn-${k}`} hint="One item per line">
          <Textarea id={`rn-${k}`} value={list(k)} onChange={(e) => setContent({ ...content, [k]: lines(e.target.value) })} rows={3} />
        </Field>
      ))}
      <Field label="Breaking changes" htmlFor="rn-breaking" hint="Only list changes the history marks as breaking. One per line.">
        <Textarea
          id="rn-breaking"
          value={content.breakingChanges.map((b) => b.text).join("\n")}
          onChange={(e) => setContent({ ...content, breakingChanges: lines(e.target.value).map((text) => ({ text, evidence: content.breakingChanges.find((b) => b.text === text)?.evidence ?? "added by you" })) })}
          rows={2}
        />
      </Field>
      <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-sm">
        Show on public project page <Switch checked={published} onCheckedChange={setPublished} />
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={save} loading={saving}>Save</Button>
      </div>
    </div>
  );
}

export function ReleasesPanel({ releases, notes: initialNotes, hasRepository, generating, onGenerate }: { releases: ProjectDetail["releases"]; notes: Note[]; hasRepository: boolean; generating: boolean; onGenerate: () => Promise<void> }) {
  const [notes, setNotes] = useState(initialNotes);
  const [editing, setEditing] = useState<Note | null>(null);
  // Notes arrive via server refresh after generation; keep local edits in sync.
  if (initialNotes.length !== notes.length && !editing) setNotes(initialNotes);

  if (!hasRepository) return <p className="text-sm text-fg-subtle">Link a repository to track releases.</p>;
  return (
    <div className="space-y-3">
      {releases.length === 0 ? (
        <p className="text-sm text-fg-subtle">No GitHub releases found for this repository.</p>
      ) : (
        <ul className="space-y-1.5">
          {releases.slice(0, 6).map((r) => {
            const note = notes.find((n) => n.version === r.tagName);
            return (
              <li key={r.id} className="flex items-center gap-2 text-sm">
                <Tag className="size-3.5 text-fg-subtle" />
                <span className="font-mono text-xs">{r.tagName}</span>
                <span className="text-xs text-fg-subtle">{formatDate(r.publishedAt)}</span>
                {note ? (
                  <button onClick={() => setEditing(note)} className="ml-auto inline-flex items-center gap-1 text-xs text-accent hover:underline">
                    <FileText className="size-3" /> {note.published ? "Published notes" : "Draft notes"}
                  </button>
                ) : (
                  <span className="ml-auto text-xs text-fg-subtle">No notes</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {releases.length > 0 && (
        <Button variant="secondary" size="sm" className="w-full" onClick={onGenerate} disabled={generating}>
          {generating ? <Loader2 className="animate-spin" /> : <Sparkles />} {generating ? "Drafting release notes…" : "Draft missing release notes"}
        </Button>
      )}
      {notes.some((n) => n.source === "heuristic") && <Badge variant="outline">Some drafts use release and commit text only</Badge>}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogTitle>Edit release notes</DialogTitle>
          <DialogDescription>Kept separate from the project description. Published notes appear on the public project page.</DialogDescription>
          <div className="mt-4">
            {editing && <NoteEditor key={editing.id} note={editing} onClose={() => setEditing(null)} onSaved={(n) => setNotes((list) => list.map((x) => (x.id === n.id ? n : x)))} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
