import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, ContactLine } from "@/components/marketing/legal";
import { legal } from "@/config/launch";

export const metadata: Metadata = { title: "Privacy policy", description: "What Buildfolio collects, why, how long it is kept, and how to export or delete it." };

export default function PrivacyPage() {
  const operator = legal.operator();
  return (
    <LegalPage
      title="Privacy policy"
      intro={<>Buildfolio reads the repositories you choose so it can describe your work. This page says exactly what we collect, why, how long we keep it, and how you can take it with you or delete it. {operator} (&ldquo;we&rdquo;) operates this service.</>}
    >
      <LegalSection id="summary" title="The short version">
        <ul>
          <li>We only read the GitHub repositories you choose, and never your secrets: <code>.env</code> files, keys and credentials are excluded and anything that looks like a secret is redacted.</li>
          <li>Your GitHub access token is stored encrypted. Your password is stored only as a one-way hash.</li>
          <li>No ads, no tracking cookies, and we don&apos;t sell or share your data for marketing.</li>
          <li>Portfolio analytics are aggregate counts with no IP addresses or cookies.</li>
          <li>You can export everything or delete your account from Settings at any time.</li>
        </ul>
      </LegalSection>

      <LegalSection id="collect" title="What we collect">
        <p><strong>Your account.</strong> Your name, email address, username and the profile details you add (headline, bio, location, links). If you sign up with email, your password is stored as a salted scrypt hash, never in plain text.</p>
        <p><strong>GitHub, when you connect it.</strong> Your GitHub profile (login, name, avatar, bio, location) and your verified primary email. An OAuth access token, encrypted with AES-256-GCM. For the repositories you choose: metadata (name, description, languages, stars, dates), the README, package manifests, configuration and CI files, a few short source excerpts, and commit, pull-request and release metadata. Private repositories are read only if you tick &ldquo;Include private repositories&rdquo;. Dependencies, build output, binaries, <code>.env</code> files and keys are never collected, and text that looks like a credential is redacted before it is stored.</p>
        <p><strong>What you create.</strong> Case studies and your edits to them, portfolio settings, release notes, and screenshots you upload. Uploaded images are resized and stripped of their metadata (such as camera and location data) before they are stored.</p>
        <p><strong>Portfolio analytics.</strong> When someone views your public portfolio we count page views, project views and the referring website&apos;s hostname. We don&apos;t store visitors&apos; IP addresses, browser details, cookies or full URLs, and browsers that send Do Not Track or Global Privacy Control aren&apos;t counted.</p>
        <p><strong>Sessions and security.</strong> A session cookie keeps you signed in; it is essential and not used for tracking. We keep a record of each active session (created and last-seen times) so you can review and sign out of them in Settings. IP addresses are used to rate-limit sign-in and form submissions; these records are deleted within a day.</p>
        <p><strong>The waitlist.</strong> If you join the waitlist: your email address, an optional referral tag from the link you used (such as &ldquo;x&rdquo; or &ldquo;linkedin&rdquo;), and when you joined and were invited.</p>
      </LegalSection>

      <LegalSection id="use" title="How we use it">
        <ul>
          <li>To run Buildfolio: sync your repositories, detect technologies, draft case studies and publish your portfolio.</li>
          <li>To keep accounts secure: sign-in, rate limiting, abuse prevention.</li>
          <li>To send emails you need: email verification, password resets and your waitlist invite. We don&apos;t send newsletters unless you ask for them.</li>
          <li>To fix problems: error reports and operational logs.</li>
        </ul>
        <p>Case studies are drafted from your repository&apos;s own evidence (README, manifests, commits and releases), without AI. If we ever turn on AI drafting, we will update this policy first and say exactly what is sent and to whom.</p>
      </LegalSection>

      <LegalSection id="public" title="What becomes public">
        <p>Your portfolio at <code>/@username</code> and the projects you publish are public: anyone can see them, search engines can index them, and they appear in our sitemap. Nothing is public until you publish it, and you can unpublish your portfolio or any project at any time.</p>
      </LegalSection>

      <LegalSection id="providers" title="Who helps us run it">
        <p>We use service providers that process data on our behalf, only to run Buildfolio: hosting (Vercel), database and file storage (Supabase), transactional email (Resend), background jobs (Inngest), error monitoring (Sentry), and GitHub itself for sign-in and repository data. They may process data in countries other than yours, under their own security and data-protection commitments.</p>
        <p>We disclose data otherwise only if the law requires it, or to protect the safety of people or the service.</p>
      </LegalSection>

      <LegalSection id="retention" title="How long we keep it">
        <ul>
          <li><strong>Your account and content:</strong> until you delete your account. Deleting it removes your profile, repositories, case studies, uploads, analytics and sessions straight away, and your waitlist entry too.</li>
          <li><strong>GitHub token:</strong> until you disconnect GitHub, when we also ask GitHub to revoke the grant.</li>
          <li><strong>Sessions:</strong> they expire after 30 days, or when you sign out.</li>
          <li><strong>Analytics:</strong> individual view events are combined into daily counts after 90 days.</li>
          <li><strong>Failed analysis runs:</strong> deleted after 30 days. Unused uploads are deleted after 24 hours.</li>
          <li><strong>Backups:</strong> our providers keep encrypted backups for a limited period, after which deleted data is gone from them too.</li>
        </ul>
      </LegalSection>

      <LegalSection id="choices" title="Your choices and rights">
        <ul>
          <li><strong>Export:</strong> download all your data as JSON from <Link href="/dashboard/settings">Settings</Link>.</li>
          <li><strong>Delete:</strong> delete your account from Settings. It can&apos;t be undone.</li>
          <li><strong>Disconnect GitHub</strong> or choose which repositories are imported, at any time.</li>
          <li><strong>Sessions:</strong> see where you&apos;re signed in and sign out of any device.</li>
          <li><strong>Waitlist:</strong> ask us to remove your email and we will.</li>
        </ul>
        <p>Depending on where you live, you may have the right to access, correct, delete or port your data, and to object to or restrict how we process it. <ContactLine /> You can also complain to your local data-protection authority.</p>
      </LegalSection>

      <LegalSection id="security" title="Security">
        <p>Traffic is encrypted in transit, GitHub tokens are encrypted at rest, passwords are hashed, and sign-in is rate-limited. No system is perfectly secure; if we learn of a breach that affects your data, we will tell you without undue delay.</p>
      </LegalSection>

      <LegalSection id="children" title="Children">
        <p>Buildfolio is not intended for anyone under 16, and we don&apos;t knowingly collect their data.</p>
      </LegalSection>

      <LegalSection id="changes" title="Changes to this policy">
        <p>When we change this policy we update the date above. For significant changes we will notify you by email or in the app before they take effect.</p>
      </LegalSection>
    </LegalPage>
  );
}
