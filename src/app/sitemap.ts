import type { MetadataRoute } from "next";
import { listPublishedPortfolios, listPublishedProjectSlugs } from "@/services/public-portfolio.service";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const marketing = ["", "/features", "/how-it-works", "/examples", "/pricing"].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p ? 0.6 : 1 }));
  let portfolios: MetadataRoute.Sitemap = [];
  try {
    const published = await listPublishedPortfolios();
    for (const p of published) {
      portfolios.push({ url: `${base}/@${p.username}`, lastModified: p.updatedAt, changeFrequency: "weekly", priority: 0.8 });
      for (const proj of await listPublishedProjectSlugs(p.userId)) {
        portfolios.push({ url: `${base}/@${p.username}/${proj.slug}`, lastModified: proj.updatedAt, changeFrequency: "monthly", priority: 0.5 });
      }
    }
  } catch (err) {
    log.error("sitemap.failed", { error: err });
    portfolios = [];
  }
  return [...marketing, ...portfolios];
}
