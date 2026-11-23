import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env, features } from "@/lib/env";
import { randomToken } from "@/lib/security/crypto";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Detect the image type from magic bytes — never trust the client's Content-Type or filename. SVG is rejected (scriptable). */
export function sniffImageType(buf: Uint8Array): { ext: string; mime: string } | null {
  const b = buf;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return { ext: "gif", mime: "image/gif" };
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export class UploadError extends Error {}

/** Store an image and return its public URL. Supabase Storage in production, public/uploads locally. */
export async function storeImage(userId: string, data: Uint8Array, kind: "screenshot" | "avatar"): Promise<string> {
  if (data.byteLength > MAX_UPLOAD_BYTES) throw new UploadError("Images must be 5 MB or smaller");
  const type = sniffImageType(data);
  if (!type) throw new UploadError("Upload a PNG, JPEG, WebP or GIF image");
  const key = `${userId}/${kind}-${randomToken(12)}.${type.ext}`;

  if (features.supabaseStorage()) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET } = env();
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_STORAGE_BUCKET}/${key}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": type.mime, "x-upsert": "false", "Cache-Control": "31536000" },
      body: Buffer.from(data),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new UploadError("Upload failed. Please try again.");
    return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_STORAGE_BUCKET}/${key}`;
  }

  if (process.env.VERCEL) {
    throw new UploadError("File uploads need Supabase Storage configured (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).");
  }
  const dir = path.join(process.cwd(), "public", "uploads", userId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(process.cwd(), "public", "uploads", key), data);
  return `/uploads/${key}`;
}
