import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/marketing/legal";
import { legal } from "@/config/launch";

export const metadata: Metadata = { title: "Terms of service", description: "The terms for using Buildfolio during early access." };

export default function TermsPage() {
  const operator = legal.operator();
  return (
    <LegalPage
      title="Terms of service"
      intro={<>These terms cover your use of Buildfolio, operated by {operator} (&ldquo;we&rdquo;). By creating an account or joining the waitlist you agree to them. Our <Link href="/privacy" className="text-accent-text underline underline-offset-4 hover:text-fg">privacy policy</Link> explains how we handle your data.</>}
    >
      <LegalSection id="service" title="The service">
        <p>Buildfolio connects to GitHub, drafts case studies from the evidence in the repositories you choose, and lets you publish a portfolio. It is in <strong>early access</strong>: features may change, be added or be removed, and there may be interruptions while we improve it.</p>
      </LegalSection>

      <LegalSection id="accounts" title="Your account">
        <ul>
          <li>You must be at least 16 and give accurate information.</li>
          <li>One account per person. Keep your password safe; you are responsible for activity under your account.</li>
          <li>During early access, accounts may require an invite from the waitlist.</li>
        </ul>
      </LegalSection>

      <LegalSection id="github" title="GitHub access">
        <p>When you connect GitHub you let Buildfolio read your profile and the repositories you choose. Buildfolio only reads; it never writes to your repositories. Only connect repositories you are allowed to share in this way, and respect your employer&apos;s and clients&apos; confidentiality. You can disconnect GitHub at any time.</p>
      </LegalSection>

      <LegalSection id="content" title="Your content">
        <p>You own your code, your case studies and everything you add. You give us a limited licence to store, process and display that content only to run Buildfolio for you, including showing what you publish to the public. The licence ends when you delete the content or your account, except for copies already shared publicly by others or kept briefly in backups.</p>
        <p>Drafted case studies are a starting point. Review them before you publish: you are responsible for what your portfolio says, including that claims about your work and contributions are accurate.</p>
      </LegalSection>

      <LegalSection id="use" title="Acceptable use">
        <p>Don&apos;t use Buildfolio to:</p>
        <ul>
          <li>break the law, or infringe anyone&apos;s intellectual property or privacy;</li>
          <li>publish other people&apos;s work as your own, or misrepresent your role in a project;</li>
          <li>upload malware, or probe, overload or disrupt the service;</li>
          <li>scrape the service or other people&apos;s portfolios in bulk, or get around rate limits and access controls;</li>
          <li>impersonate someone, or publish content that is hateful, harassing or sexually explicit.</li>
        </ul>
        <p>We may remove content or suspend accounts that break these rules. Where we reasonably can, we will tell you why and give you a chance to respond.</p>
      </LegalSection>

      <LegalSection id="pricing" title="Pricing">
        <p>Buildfolio is free during early access. If we introduce paid plans, we will tell you in advance, and nothing you already use will start costing money without your agreement.</p>
      </LegalSection>

      <LegalSection id="ending" title="Ending your use">
        <p>You can stop using Buildfolio and delete your account at any time from Settings; you can export your data first. We may end or suspend access for serious or repeated breaches of these terms, or if we shut the service down, in which case we will give you reasonable notice to export your data.</p>
      </LegalSection>

      <LegalSection id="warranty" title="Disclaimers and liability">
        <p>Buildfolio is provided &ldquo;as is&rdquo; during early access, without warranties of any kind, to the extent the law allows. We are not liable for indirect or consequential losses, or for lost data, profits or opportunities, and our total liability is limited to the greater of the amount you paid us in the past twelve months or 50 US dollars. Nothing in these terms limits liability that cannot be limited by law, or your rights as a consumer.</p>
      </LegalSection>

      <LegalSection id="changes" title="Changes to these terms">
        <p>We may update these terms as Buildfolio grows. We will change the date above, and tell you in advance about significant changes. If you keep using Buildfolio after they take effect, the new terms apply.</p>
      </LegalSection>
    </LegalPage>
  );
}
