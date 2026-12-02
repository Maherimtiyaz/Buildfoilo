import { ImageResponse } from "next/og";
import { brandMarkDataUri } from "@/config/brand";
import { usernameSchema } from "@/schemas";
import { getPublicPortfolio } from "@/services/public-portfolio.service";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Developer portfolio";

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const data = usernameSchema.safeParse(username).success ? await getPublicPortfolio(username, null) : null;
  const accent = data && /^#[0-9a-fA-F]{6}$/.test(data.portfolio.accentColor) ? data.portfolio.accentColor : "#8b6cff";
  const light = data?.portfolio.theme === "light";
  const name = data ? (data.user.name ?? data.user.username) : "Buildfolio";
  const headline = data?.user.headline ?? (data ? "Developer portfolio" : "Your GitHub tells your story.");
  const tech = data?.stack.technologies.slice(0, 6).map((t) => t.name) ?? [];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: light ? "#fbfbf9" : "#0b0b0f", color: light ? "#16161c" : "#f2f2f7" }}>
        <div style={{ display: "flex", width: 72, height: 8, borderRadius: 4, background: accent }} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, fontWeight: 600, letterSpacing: -2, lineHeight: 1.05 }}>{name}</div>
          <div style={{ fontSize: 36, marginTop: 20, opacity: 0.7 }}>{headline}</div>
          <div style={{ display: "flex", gap: 12, marginTop: 36 }}>
            {tech.map((t) => (
              <div key={t} style={{ display: "flex", fontSize: 24, padding: "6px 16px", borderRadius: 10, background: `${accent}26`, color: accent }}>{t}</div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, opacity: 0.55 }}>
          <span>{data ? `/@${data.user.username}` : ""}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img src={brandMarkDataUri} width={30} height={30} alt="" />
            Buildfolio
          </span>
        </div>
      </div>
    ),
    size,
  );
}
