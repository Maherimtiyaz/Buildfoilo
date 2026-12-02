import { FadeIn } from "./motion";

export const STEPS = [
  { n: "01", title: "Connect GitHub", body: "Sign in with GitHub. Public repositories need no extra permission; private access is a separate, explicit opt-in." },
  { n: "02", title: "Pick your best work", body: "Buildfolio syncs your repositories. Filter by language, stars or recency and choose what belongs in your portfolio." },
  { n: "03", title: "Let the analysis run", body: "Each repository is analysed in the background: technologies are detected from manifests, and a case study is drafted from the README, commits and releases." },
  { n: "04", title: "Review, edit, verify", body: "Every section is editable. Regenerate one section or all of them in a different tone — your edits are never overwritten silently." },
  { n: "05", title: "Publish and share", body: "Choose a theme and accent, order your sections, and publish. Your portfolio lives at a clean, shareable URL." },
];

export function Steps() {
  return (
    <ol className="grid gap-4 md:grid-cols-5">
      {STEPS.map((s, i) => (
        <FadeIn as="li" key={s.n} delay={i * 0.06} className="relative rounded-xl border border-border bg-bg-elevated p-5">
          <span className="font-mono text-xs text-accent">{s.n}</span>
          <h3 className="mt-3 font-semibold tracking-tight">{s.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">{s.body}</p>
        </FadeIn>
      ))}
    </ol>
  );
}
