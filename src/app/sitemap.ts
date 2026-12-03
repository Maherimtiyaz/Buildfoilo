import type { MetadataRoute } from "next";
import { countPublicUrls, listPublicUrls, SITEMAP_CHUNK } from "@/services/public-portfolio.service";
import { log } from "@/lib/logger";

// One cheap query per request (no N+1), so always serve fresh data.
export const dynamic = "force-dynamic";

/** One sitemap file per 45k URLs (served at /sitemap/<id>.xml); robots.txt lists them all. */
export async function generateSitemaps() {
  const total = await countPublicUrls().catch(() => 0);
  return Array.from({ length: Math.max(1, Math.ceil(total / SITEMAP_CHUNK)) }, (_, id) => ({ id }));
}

export default async function sitemap({ id }: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const page = Number(await id) || 0;
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const marketing: MetadataRoute.Sitemap =
    page === 0
      ? ["", "/features", "/how-it-works", "/examples", "/pricing", "/waitlist", "/privacy", "/terms"].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly", priority: p ? 0.6 : 1 }))
      : [];
  try {
    const rows = await listPublicUrls(page * SITEMAP_CHUNK, SITEMAP_CHUNK);
    return [
      ...marketing,
      ...rows.map((r) => ({
        url: `${base}/@${r.username}${r.slug ? `/${r.slug}` : ""}`,
        lastModified: r.updatedAt,
        changeFrequency: r.slug ? ("monthly" as const) : ("weekly" as const),
        priority: r.slug ? 0.5 : 0.8,
      })),
    ];
  } catch (err) {
    log.error("sitemap.failed", { error: err, page });
    return marketing;
  }
}
