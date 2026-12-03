import type { Metadata } from "next";
import { primaryCta } from "@/config/launch";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ExamplePortfolios } from "@/components/marketing/example-portfolios";
import { DashboardPreview } from "@/components/marketing/dashboard-preview";
import { Section, Serif } from "@/components/marketing/section";

export const metadata: Metadata = { title: "Examples", description: "Sample Buildfolio portfolios and case studies." };

export default function ExamplesPage() {
  return (
    <>
      <Section eyebrow="Examples" title={<>Portfolios that read like <Serif>you</Serif> wrote them.</>} description="Sample portfolios showing different themes and accents. The people and projects are fictional.">
        <ExamplePortfolios />
      </Section>
      <Section eyebrow="Case study" title="Inside a project page." description="Each project becomes an editable case study with verified and inferred claims kept visibly apart.">
        <DashboardPreview />
        <Button asChild size="lg" className="mt-12"><Link href={primaryCta().href}>{primaryCta().href === "/signup" ? "Create yours" : primaryCta().label}</Link></Button>
      </Section>
    </>
  );
}
