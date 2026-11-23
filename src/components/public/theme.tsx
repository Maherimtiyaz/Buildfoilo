import type { CSSProperties } from "react";

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Scopes the portfolio's own theme + accent, independent of the app theme. */
export function portfolioThemeProps(theme: string, accent: string): { className: string; style: CSSProperties } {
  const safe = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : "#7c5cff";
  const fg = luminance(safe) > 0.4 ? "#0b0b0f" : "#ffffff";
  return {
    className: theme === "light" ? "pf-light" : "pf-dark",
    style: {
      "--accent": safe,
      "--accent-hover": safe,
      "--accent-soft": `${safe}1f`,
      // Readable accent for text on tinted surfaces: lighten on dark, darken on light.
      "--accent-text": theme === "light" ? `color-mix(in oklab, ${safe} 60%, black)` : `color-mix(in oklab, ${safe} 65%, white)`,
      "--accent-fg": fg,
      "--ring": `${safe}66`,
      "--series-1": safe,
      background: "var(--bg)",
      color: "var(--fg)",
      colorScheme: theme === "light" ? "light" : "dark",
    } as CSSProperties,
  };
}
