import Link from "next/link";
import { primaryCta } from "@/config/launch";
import { ArrowRight, Braces, FileCheck2, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GitHubIcon } from "@/components/ui/icons";
import { DashboardPreview } from "@/components/marketing/dashboard-preview";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { Steps } from "@/components/marketing/steps";
import { PricingTable } from "@/components/marketing/pricing-table";
import { Faq } from "@/components/marketing/faq";
import { ExamplePortfolios } from "@/components/marketing/example-portfolios";
import { FadeIn } from "@/components/marketing/motion";
import { Section, Serif } from "@/components/marketing/section";

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]" aria-hidden />
        <div className="absolute inset-x-0 top-0 h-[480px] glow" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-20 md:pt-28">
          <FadeIn className="mx-auto max-w-3xl text-center">
            <Link href="/how-it-works" className="inline-flex items-center gap-2 rounded-full border border-border bg-bg-elevated/70 px-3 py-1 text-xs text-fg-muted hover:text-fg">
              <span className="size-1.5 rounded-full bg-accent" /> Case studies grounded in your actual code
              <ArrowRight className="size-3" />
            </Link>
            <h1 className="mt-7 text-5xl font-semibold tracking-[-0.035em] md:text-7xl md:leading-[1.02]">
              Your GitHub tells <Serif>your story.</Serif>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-fg-muted">
              Turn your GitHub repositories into a professional developer portfolio with evidence-based case studies, technology insights, and beautiful shareable pages.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href={primaryCta().href}>
                  {primaryCta().label} <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/examples">Explore examples</Link>
              </Button>
            </div>
            <p className="mt-5 text-xs text-fg-subtle">Free during early access · Public repos need no extra permissions</p>
          </FadeIn>
          <FadeIn delay={0.15} className="mt-16">
            <DashboardPreview />
          </FadeIn>
        </div>
      </section>

      {/* GitHub connection CTA */}
      <section className="border-y border-border bg-surface/40">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-12 md:grid-cols-[1fr_auto]">
          <div className="flex items-start gap-4">
            <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-border bg-bg-elevated">
              <GitHubIcon className="size-6" />
            </div>
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Connect once. Keep it current.</h2>
              <p className="mt-1 max-w-xl text-fg-muted">
                OAuth with minimal scopes, tokens encrypted at rest, private repositories only if you opt in. Re-sync whenever you ship something new.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-sm text-fg-muted">
            <span className="inline-flex items-center gap-1.5"><Lock className="size-4 text-accent" /> AES-256 token storage</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-accent" /> Secrets never sent</span>
          </div>
        </div>
      </section>

      <Section id="how-it-works" eyebrow="How it works" title={<>From repositories to a portfolio <Serif>in minutes.</Serif></>}>
        <Steps />
      </Section>

      <Section
        eyebrow="Repository analysis"
        title={<>Reads your code like a reviewer, <Serif>not a copywriter.</Serif></>}
        description="A modular pipeline collects only what matters — manifests, configuration, CI, entry points, commits and releases — then detects your stack deterministically and drafts only what that evidence supports."
      >
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { icon: Braces, title: "Deterministic detection first", body: "package.json, pyproject, go.mod, Cargo.toml, Dockerfiles and workflows are parsed into a verified technology list." },
            { icon: ShieldCheck, title: "Untrusted input, treated that way", body: "README text and commit messages are data, never instructions. Secrets are filtered by path and redacted by pattern." },
            { icon: FileCheck2, title: "Validated, structured output", body: "Every section is checked against a schema before it is stored or rendered, and empty beats invented." },
          ].map((c, i) => (
            <FadeIn key={c.title} delay={i * 0.05} className="rounded-2xl border border-border bg-bg-elevated p-6">
              <c.icon className="size-5 text-accent" />
              <h3 className="mt-4 font-semibold">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">{c.body}</p>
            </FadeIn>
          ))}
        </div>
      </Section>

      <Section
        eyebrow="Automatic case studies"
        title={<>Every claim comes with <Serif>receipts.</Serif></>}
        description="Overview, problem, solution, implementation, architecture, challenges and contributions — each marked verified or inferred, each linked to the file, commit or release that supports it. Unsupported sections stay empty instead of being padded with fiction."
      >
        <FeatureGrid limit={6} />
      </Section>

      <Section
        eyebrow="Technology visualization"
        title={<>See your stack <Serif>across projects.</Serif></>}
        description="Languages, frameworks, databases, infrastructure and tooling — grouped and charted from what was actually detected. Usage, not a made-up skill meter."
      >
        <div className="rounded-2xl border border-border bg-bg-elevated p-6">
          <div className="grid gap-6 md:grid-cols-4">
            {[
              ["Programming Languages", ["TypeScript", "Python", "Go"]],
              ["Frontend", ["React", "Next.js", "Tailwind CSS"]],
              ["Databases", ["PostgreSQL", "Redis"]],
              ["DevOps", ["Docker", "GitHub Actions"]],
            ].map(([cat, items]) => (
              <div key={cat as string}>
                <p className="text-xs font-medium uppercase tracking-wider text-fg-subtle">{cat as string}</p>
                <div className="mt-3 space-y-2">
                  {(items as string[]).map((t, i) => (
                    <div key={t}>
                      <div className="flex justify-between text-sm"><span>{t}</span><span className="text-fg-subtle">{3 - i} projects</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${100 - i * 28}%` }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-xs text-fg-subtle">Illustration with sample data.</p>
        </div>
      </Section>

      <Section eyebrow="Portfolio examples" title={<>Looks like a personal site, <Serif>not a dashboard.</Serif></>} description="Light or dark, your accent color, your section order. These are sample layouts.">
        <ExamplePortfolios />
      </Section>

      <Section eyebrow="Pricing" title="Simple while we're early." description="Everything you need to publish a portfolio is free during early access.">
        <PricingTable />
      </Section>

      <Section eyebrow="FAQ" title="Questions developers ask us.">
        <Faq />
      </Section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-bg-elevated px-8 py-16 text-center">
          <div className="absolute inset-x-0 top-0 h-full glow" aria-hidden />
          <h2 className="relative text-3xl font-semibold tracking-tight md:text-5xl">
            Your work is already there. <Serif>Show it.</Serif>
          </h2>
          <div className="relative mt-8 flex justify-center">
            <Button asChild size="lg">
              <Link href={primaryCta().href}>{primaryCta().label} <ArrowRight /></Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
