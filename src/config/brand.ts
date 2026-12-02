/** Brand assets shared by server-rendered images (OG cards). Keep in sync with public/favicon.svg. */
export const BRAND = {
  accent: "#8b6cff",
  gradient: ["#9d82ff", "#6d4aff"] as const,
  markSvg:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9d82ff"/><stop offset="1" stop-color="#6d4aff"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="url(#g)"/><rect x="8" y="7" width="4.5" height="18" rx="2.25" fill="#fff"/><path d="M15 7h3.5a4 4 0 0 1 0 8H15zM15 17h5a4 4 0 0 1 0 8H15z" fill="#fff"/></svg>',
};

export const brandMarkDataUri = `data:image/svg+xml;base64,${Buffer.from(BRAND.markSvg).toString("base64")}`;
