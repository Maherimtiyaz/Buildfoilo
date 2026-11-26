import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { deleteStoredFile, storeImage, type Kind } from "@/lib/storage";
import { log } from "@/lib/logger";

/** Store an upload and record it, so it can be cleaned up if it's never used. */
export async function saveUpload(userId: string, data: Uint8Array, kind: Kind): Promise<string> {
  const file = await storeImage(userId, data, kind);
  await db().insert(schema.uploads).values({ userId, key: file.key, url: file.url, kind, bytes: file.bytes });
  return file.url;
}

/** Grace period before an unreferenced upload is deleted (it may be in an unsaved editor). */
export const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Delete uploads no longer referenced by any avatar or project screenshot
 * (replaced photos, removed screenshots, abandoned uploads). Runs daily.
 */
export async function deleteOrphanedUploads(now = new Date(), batch = 500): Promise<number> {
  const orphans = await db()
    .select({ id: schema.uploads.id, key: schema.uploads.key })
    .from(schema.uploads)
    .where(
      and(
        lt(schema.uploads.createdAt, new Date(now.getTime() - ORPHAN_GRACE_MS)),
        sql`not exists (select 1 from ${schema.users} u where u.avatar_url = ${schema.uploads.url})`,
        sql`not exists (select 1 from ${schema.projects} p, jsonb_array_elements(p.screenshots) s where s->>'url' = ${schema.uploads.url})`,
      ),
    )
    .limit(batch);

  const deleted: string[] = [];
  for (const o of orphans) {
    try {
      await deleteStoredFile(o.key);
      deleted.push(o.id);
    } catch (err) {
      log.warn("uploads.delete_failed", { error: err, key: o.key });
    }
  }
  if (deleted.length) await db().delete(schema.uploads).where(inArray(schema.uploads.id, deleted));
  return deleted.length;
}

export async function getUploadOwner(url: string) {
  const [row] = await db().select({ userId: schema.uploads.userId }).from(schema.uploads).where(eq(schema.uploads.url, url));
  return row?.userId ?? null;
}
