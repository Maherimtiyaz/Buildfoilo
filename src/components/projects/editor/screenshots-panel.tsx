"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Screenshot } from "@/schemas";
import { ApiClientError } from "@/lib/api-client";

export async function uploadImage(file: File, kind: "screenshot" | "avatar"): Promise<string> {
  if (file.size > 5 * 1024 * 1024) throw new ApiClientError(413, "too_large", "Images must be 5 MB or smaller");
  const form = new FormData();
  form.set("file", file);
  form.set("kind", kind);
  const res = await fetch("/api/uploads", { method: "POST", body: form, credentials: "same-origin" }).catch(() => null);
  if (!res) throw new ApiClientError(0, "network_error", "You appear to be offline");
  const body = (await res.json().catch(() => null)) as { data?: { url: string }; error?: { message: string } } | null;
  if (!res.ok || !body?.data) throw new ApiClientError(res.status, "upload_failed", body?.error?.message ?? "Upload failed");
  return body.data.url;
}

export function ScreenshotsPanel({ screenshots, onChange }: { screenshots: Screenshot[]; onChange: (next: Screenshot[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const added: Screenshot[] = [];
    for (const file of Array.from(files).slice(0, 12 - screenshots.length)) {
      try {
        added.push({ url: await uploadImage(file, "screenshot"), alt: "" });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Upload failed");
      }
    }
    if (added.length) onChange([...screenshots, ...added]);
    setUploading(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="space-y-3">
      {screenshots.map((s, i) => (
        <div key={s.url} className="overflow-hidden rounded-lg border border-border">
          {/* eslint-disable-next-line @next/next/no-img-element -- user uploads from our own storage */}
          <img src={s.url} alt={s.alt || `Screenshot ${i + 1}`} className="aspect-video w-full bg-surface object-cover" />
          <div className="flex gap-1.5 p-2">
            <Input value={s.alt} onChange={(e) => onChange(screenshots.map((x, j) => (j === i ? { ...x, alt: e.target.value.slice(0, 200) } : x)))} placeholder="Describe this image (alt text)" aria-label="Alt text" className="h-8 text-xs" />
            <Button variant="ghost" size="icon-sm" onClick={() => onChange(screenshots.filter((_, j) => j !== i))} aria-label="Remove screenshot"><Trash2 /></Button>
          </div>
        </div>
      ))}
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      <Button variant="secondary" className="w-full" onClick={() => input.current?.click()} loading={uploading} disabled={screenshots.length >= 12}>
        <ImagePlus /> {screenshots.length >= 12 ? "Maximum 12 screenshots" : "Upload screenshots"}
      </Button>
      <p className="text-[11px] text-fg-subtle">PNG, JPEG, WebP or GIF up to 5 MB.</p>
    </div>
  );
}
