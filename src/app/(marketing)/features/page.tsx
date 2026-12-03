import type { Metadata } from "next";
import { primaryCta } from "@/config/launch";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { Section, Serif } from "@/components/marketing/section";

export const metadata: Metadata = { title: "Features", description: "Repository analysis, evidence-based case studies, technology and contribution insights, and a portfolio you'll want to share." };

const DETAILS = [
  ["Repository sync", "Paginated, rate-limit aware sync of every repository you own. Unchanged repositories are skipped, so re-syncs are fast."],
  ["Repository selection", "Filter by language, stars, recency or analysis status. Import, feature or hide projects in bulk."],
  ["Case-study editor", "Edit every section, add custom ones, reorder, regenerate a single section or the whole study in a new tone. Autosaves as you type."],
  ["Screenshots & links", "Upload screenshots, add your live demo and GitHub links. Links are validated; uploads are checked by content, not file name."],
  ["Portfolio customization", "Theme, accent color, profile photo, headline, section order and visibility, social links, SEO title and description."],
  ["Release notes", "Draft changelogs from GitHub releases and commit history. Breaking changes are only flagged when the history says so."],
];

export default function FeaturesPage() {
  return (
    <>
      <Section eyebrow="Features" title={<>Built for developers who&apos;d rather <Serif>ship</Serif> than write about shipping.</>}>
        <FeatureGrid />
      </Section>
      <Section title="And the details that make it work.">
        <dl className="grid gap-x-10 gap-y-8 md:grid-cols-2">
          {DETAILS.map(([t, d]) => (
            <div key={t} className="border-t border-border pt-5">
              <dt className="font-semibold">{t}</dt>
              <dd className="mt-2 text-fg-muted">{d}</dd>
            </div>
          ))}
        </dl>
        <Button asChild size="lg" className="mt-12"><Link href={primaryCta().href}>{primaryCta().label}</Link></Button>
      </Section>
    </>
  );
}
