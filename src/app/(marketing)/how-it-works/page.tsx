import type { Metadata } from "next";
import { primaryCta } from "@/config/launch";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Steps } from "@/components/marketing/steps";
import { Section, Serif } from "@/components/marketing/section";

export const metadata: Metadata = { title: "How it works", description: "How Buildfolio turns GitHub repositories into evidence-based case studies and a public portfolio." };

const PIPELINE = [
  ["Collect", "Repository metadata, README, manifests, config, CI workflows, a few entry-point excerpts, recent commits, pull requests and releases — all through the official GitHub API, under strict file and token budgets."],
  ["Filter & redact", "Secrets, keys, .env files, dependencies, build output, binaries and generated files are excluded by path. Anything that still looks like a credential is redacted."],
  ["Detect", "Manifests and config are parsed into a verified technology list with a pointer to the file that proves each one."],
  ["Draft", "The evidence is turned into a structured case study. Each claim is marked verified or inferred, and sections without evidence are left for you to write."],
  ["Validate", "The response is schema-checked, clamped to safe limits and stored. Failures are reported, never hidden."],
  ["Review", "You edit, verify and decide what's public. Regeneration never overwrites your edits without asking."],
];

export default function HowItWorksPage() {
  return (
    <>
      <Section eyebrow="How it works" title={<>Five steps from GitHub to a <Serif>published</Serif> portfolio.</>}>
        <Steps />
      </Section>
      <Section eyebrow="Under the hood" title="The analysis pipeline." description="What happens when you click Analyze.">
        <ol className="space-y-px overflow-hidden rounded-2xl border border-border bg-border">
          {PIPELINE.map(([t, d], i) => (
            <li key={t} className="grid gap-2 bg-bg-elevated p-6 md:grid-cols-[180px_1fr]">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span className="font-semibold">{t}</span>
              </div>
              <p className="text-fg-muted">{d}</p>
            </li>
          ))}
        </ol>
        <Button asChild size="lg" className="mt-12"><Link href={primaryCta().href}>{primaryCta().href === "/signup" ? "Try it with your repositories" : primaryCta().label}</Link></Button>
      </Section>
    </>
  );
}
