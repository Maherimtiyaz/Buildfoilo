import { BarChart3, FileSearch, GitCommitHorizontal, LayoutTemplate, Layers, ScrollText, ShieldCheck } from "lucide-react";
import { FadeIn } from "./motion";

export const FEATURES = [
  { icon: FileSearch, title: "Automated repository analysis", body: "Reads manifests, config, CI and selected source excerpts through the GitHub API — never the whole repo, never your secrets." },
  { icon: ScrollText, title: "Ready-made case studies", body: "Overview, features, implementation and highlights drafted from your repository, in structured sections you can edit and complete." },
  { icon: ShieldCheck, title: "Evidence-based by design", body: "Every claim is marked verified or inferred and points at the file, commit or release behind it. No invented metrics." },
  { icon: Layers, title: "Technology visualization", body: "Languages and frameworks grouped by category across your projects — shown as usage, never as a fake skill score." },
  { icon: GitCommitHorizontal, title: "Contribution intelligence", body: "Commits, pull requests, releases and activity over time, with own vs. external and public vs. private kept separate." },
  { icon: LayoutTemplate, title: "A portfolio you'd actually share", body: "Your own page at /@username with themes, accent colors, featured work, SEO and Open Graph built in." },
  { icon: BarChart3, title: "Release notes & analytics", body: "Draft changelogs from GitHub releases, and see privacy-friendly view counts and referrers for your portfolio." },
];

export function FeatureGrid({ limit }: { limit?: number }) {
  const items = limit ? FEATURES.slice(0, limit) : FEATURES;
  return (
    <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
      {items.map((f, i) => (
        <FadeIn key={f.title} delay={i * 0.04} className="bg-bg-elevated p-6">
          <f.icon className="size-5 text-accent" />
          <h3 className="mt-4 font-semibold tracking-tight">{f.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">{f.body}</p>
        </FadeIn>
      ))}
    </div>
  );
}
