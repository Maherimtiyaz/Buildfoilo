/** Lightweight README parsing used by the heuristic analyzer and the UI. */

/** Strip HTML tags, badges and images from a markdown line. */
function clean(line: string): string {
  return line
    .replace(/<[^>]+>/g, "")
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\s*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]{1,3}/g, "")
    .trim();
}

/** First real prose paragraph (skips headings, badges, code and HTML blocks). */
export function firstParagraph(readme: string | null | undefined, max = 600): string | null {
  if (!readme) return null;
  const lines = readme.split("\n");
  let inCode = false;
  const para: string[] = [];
  for (const raw of lines) {
    if (raw.trim().startsWith("```")) {
      inCode = !inCode;
      if (para.length) break;
      continue;
    }
    if (inCode) continue;
    const line = clean(raw);
    const isStructural = /^(#|>|\||-{3,}|={3,}|[-*+]\s|\d+\.\s)/.test(raw.trim());
    if (!line || isStructural) {
      if (para.length) break;
      continue;
    }
    if (line.length < 3) continue;
    para.push(line);
  }
  const text = para.join(" ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Bullet items under a heading such as "Features" or "Highlights". */
export function featureBullets(readme: string | null | undefined, max = 8): string[] {
  if (!readme) return [];
  const lines = readme.split("\n");
  const out: string[] = [];
  let inSection = false;
  let sectionLevel = 0;
  for (const raw of lines) {
    const heading = raw.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1]!.length;
      if (inSection && level <= sectionLevel) break;
      if (/features|highlights|what it does|capabilities|key points/i.test(heading[2]!)) {
        inSection = true;
        sectionLevel = level;
      }
      continue;
    }
    if (!inSection) continue;
    const bullet = raw.match(/^\s{0,3}[-*+]\s+(.*)$/);
    if (bullet) {
      const text = clean(bullet[1]!);
      if (text.length > 2) out.push(text.length > 240 ? `${text.slice(0, 239)}…` : text);
      if (out.length >= max) break;
    }
  }
  return out;
}

/** True when the README is effectively empty (e.g. only a title). */
export function isThinReadme(readme: string | null | undefined): boolean {
  if (!readme) return true;
  return readme.replace(/^#.*$/gm, "").replace(/\s+/g, "").length < 80;
}
