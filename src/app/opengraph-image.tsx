import { ImageResponse } from "next/og";
import { brandMarkDataUri } from "@/config/brand";
import { siteConfig } from "@/config/site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `${siteConfig.name}: ${siteConfig.tagline}`;

/** Site-wide share card. Public portfolios override it with their own (u/[username]/opengraph-image). */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: "radial-gradient(900px 500px at 50% -10%, #2a1f5c 0%, #0b0b0f 70%)", color: "#f2f2f7" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <img src={brandMarkDataUri} width={72} height={72} alt="" />
          <span style={{ fontSize: 44, fontWeight: 600, letterSpacing: -1 }}>{siteConfig.name}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 88, fontWeight: 600, letterSpacing: -3, lineHeight: 1.02 }}>Your GitHub tells your story.</div>
          <div style={{ fontSize: 34, marginTop: 26, color: "#a1a1b0", maxWidth: 900 }}>Evidence-based case studies and a portfolio you can share, built from your repositories.</div>
        </div>
      </div>
    ),
    size,
  );
}
