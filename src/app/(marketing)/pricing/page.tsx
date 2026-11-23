import type { Metadata } from "next";
import { PricingTable } from "@/components/marketing/pricing-table";
import { Faq } from "@/components/marketing/faq";
import { Section } from "@/components/marketing/section";

export const metadata: Metadata = { title: "Pricing", description: "Buildfolio is free during early access." };

export default function PricingPage() {
  return (
    <>
      <Section eyebrow="Pricing" title="Free while we're in early access." description="No credit card. Everything needed to analyse your repositories and publish a portfolio is included.">
        <PricingTable />
      </Section>
      <Section title="Frequently asked questions">
        <Faq />
      </Section>
    </>
  );
}
