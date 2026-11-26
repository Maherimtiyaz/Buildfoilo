import "server-only";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { env, features } from "@/lib/env";
import { randomToken } from "@/lib/security/crypto";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000; // refuse decompression bombs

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

export type Kind = "screenshot" | "avatar";

/**
 * Normalise an image: apply EXIF orientation, resize (screenshots fit within
 * 1920px, avatars are 512px squares), encode as WebP, and drop all metadata
 * (EXIF/GPS/ICC), which also removes location data from phone photos.
 */
export async function processImage(data: Uint8Array, kind: Kind): Promise<Buffer> {
  const type = sniffImageType(data);
  if (!type) throw new UploadError("Upload a PNG, JPEG, WebP or GIF image");
  try {
    const image = sharp(data, { limitInputPixels: MAX_INPUT_PIXELS, animated: type.ext === "gif" }).rotate();
    const resized =
      kind === "avatar"
        ? image.resize({ width: 512, height: 512, fit: "cover", position: "attention" })
        : image.resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true });
    return await resized.webp({ quality: 82, effort: 4 }).toBuffer();
  } catch {
    throw new UploadError("That image couldn't be processed. Try a different file.");
  }
}

export type StoredFile = { key: string; url: string; bytes: number };

/** Process and store an image. Supabase Storage in production, public/uploads locally. */
export async function storeImage(userId: string, data: Uint8Array, kind: Kind): Promise<StoredFile> {
  if (data.byteLength > MAX_UPLOAD_BYTES) throw new UploadError("Images must be 5 MB or smaller");
  const webp = await processImage(data, kind);
  const key = `${userId}/${kind}-${randomToken(12)}.webp`;

  if (features.supabaseStorage()) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET } = env();
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_STORAGE_BUCKET}/${key}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "image/webp", "x-upsert": "false", "Cache-Control": "31536000" },
      body: new Uint8Array(webp),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new UploadError("Upload failed. Please try again.");
    return { key, url: `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_STORAGE_BUCKET}/${key}`, bytes: webp.byteLength };
  }

  if (process.env.VERCEL) {
    throw new UploadError("File uploads need Supabase Storage configured (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).");
  }
  await mkdir(path.join(process.cwd(), "public", "uploads", userId), { recursive: true });
  await writeFile(path.join(process.cwd(), "public", "uploads", key), webp);
  return { key, url: `/uploads/${key}`, bytes: webp.byteLength };
}

/** Delete a stored file (best effort; missing files count as deleted). */
export async function deleteStoredFile(key: string): Promise<void> {
  if (!/^[0-9a-f-]{36}\/[a-z]+-[A-Za-z0-9_-]+\.[a-z]+$/.test(key)) throw new Error("Refusing to delete an unexpected storage key");
  if (features.supabaseStorage()) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET } = env();
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_STORAGE_BUCKET}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [key] }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok && res.status !== 404) throw new Error(`Storage delete failed (${res.status})`);
    return;
  }
  await unlink(path.join(process.cwd(), "public", "uploads", key)).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== "ENOENT") throw err;
  });
}
