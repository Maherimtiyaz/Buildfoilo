import type { MetadataRoute } from "next";
import { countPublicUrls, SITEMAP_CHUNK } from "@/services/public-portfolio.service";

// One cheap query per request (no N+1), so always serve fresh data.
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const total = await countPublicUrls().catch(() => 0);
  const files = Math.max(1, Math.ceil(total / SITEMAP_CHUNK));
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/"] }],
    sitemap: Array.from({ length: files }, (_, i) => `${base}/sitemap/${i}.xml`),
  };
}
