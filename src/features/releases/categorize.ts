/**
 * Rule-based release-note drafting from release bodies and commit messages.
 * Used directly when no AI key is configured and as structured input otherwise.
 * A change is only marked breaking when the text itself says so
 * (Conventional Commits "!" or "BREAKING CHANGE").
 */
import type { ReleaseNoteContent } from "@/schemas";

export type ChangeLine = { text: string; ref: string };

const BREAKING = /BREAKING[ -]CHANGE|^\s*\w+(\([^)]*\))?!:/i;
const FEATURE = /^\s*(feat|feature|add(ed|s)?|new|introduce[sd]?|implement(ed|s)?|support)\b/i;
const FIX = /^\s*(fix(e[sd])?|bug ?fix|bug|patch(ed)?|resolve[sd]?|correct(ed|s)?|hotfix)\b/i;
const NOISE = /^\s*(merge (pull request|branch)|bump version|release v?\d|chore\(release\)|wip\b|update readme|initial commit$)/i;

export function cleanLine(text: string): string {
  return text
    .replace(/^\s*[-*+]\s+/, "")
    .replace(/^\s*\w+(\([^)]*\))?!?:\s*/, (m) => (/^\s*(feat|fix|perf|refactor|docs|style|test|build|ci|chore|revert)/i.test(m) ? "" : m))
    .replace(/\s*\(#\d+\)\s*$/, "")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

/** Split a release body (markdown) into candidate change lines. */
export function linesFromBody(body: string | null | undefined): string[] {
  if (!body) return [];
  return body
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^[-*+]\s+/.test(l))
    .map((l) => l.replace(/^[-*+]\s+/, ""))
    .filter((l) => l.length > 2)
    .slice(0, 60);
}

export function categorize(changes: ChangeLine[], summaryHint: string | null): ReleaseNoteContent {
  const out: ReleaseNoteContent = { summary: "", features: [], improvements: [], fixes: [], breakingChanges: [] };
  const seen = new Set<string>();
  for (const change of changes) {
    const firstLine = change.text.split("\n")[0]!.trim();
    if (!firstLine || NOISE.test(firstLine)) continue;
    const text = cleanLine(firstLine).slice(0, 300);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    if (BREAKING.test(change.text)) out.breakingChanges.push({ text, evidence: change.ref });
    else if (FEATURE.test(firstLine)) out.features.push(text);
    else if (FIX.test(firstLine)) out.fixes.push(text);
    else out.improvements.push(text);
  }
  const counts = [
    out.features.length && `${out.features.length} new feature${out.features.length > 1 ? "s" : ""}`,
    out.improvements.length && `${out.improvements.length} improvement${out.improvements.length > 1 ? "s" : ""}`,
    out.fixes.length && `${out.fixes.length} fix${out.fixes.length > 1 ? "es" : ""}`,
  ].filter(Boolean);
  out.summary = summaryHint?.trim()
    ? summaryHint.trim().slice(0, 500)
    : counts.length
      ? `This release includes ${counts.join(", ")}.`
      : "No notable changes were found in the release notes or commit history.";
  out.features = out.features.slice(0, 50);
  out.improvements = out.improvements.slice(0, 50);
  out.fixes = out.fixes.slice(0, 50);
  out.breakingChanges = out.breakingChanges.slice(0, 20);
  return out;
}
