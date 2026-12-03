import type { Metadata } from "next";
import Link from "next/link";
import { WaitlistForm } from "@/components/marketing/waitlist-form";
import { Serif } from "@/components/marketing/section";

export const metadata: Metadata = {
  title: "Join the waitlist",
  description: "Buildfolio is opening in early access. Join the waitlist and we'll email you an invite.",
};

const steps = [
  ["Join the list", "Leave your email. That's all we ask for."],
  ["Get your invite", "We open access in small batches and email you when it's your turn."],
  ["Publish your portfolio", "Connect GitHub, review the drafted case studies, and share /@you."],
] as const;

export default function WaitlistPage() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]" aria-hidden />
      <div className="absolute inset-x-0 top-0 h-[420px] glow" aria-hidden />
      <div className="relative mx-auto max-w-2xl px-5 pb-24 pt-20 text-center md:pt-28">
        <p className="inline-flex items-center gap-2 rounded-full border border-border bg-bg-elevated/70 px-3 py-1 text-xs text-fg-muted">
          <span className="size-1.5 rounded-full bg-accent" /> Early access, coming soon
        </p>
        <h1 className="mt-7 text-4xl font-semibold tracking-[-0.03em] md:text-6xl md:leading-[1.05]">
          Be first to show <Serif>your story.</Serif>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-fg-muted">
          Buildfolio turns your GitHub repositories into evidence-based case studies and a portfolio you can share. Join the waitlist and we&apos;ll email you an invite.
        </p>
        <div className="mx-auto mt-10 max-w-lg">
          <WaitlistForm />
        </div>
        <ol className="mt-16 grid gap-4 text-left sm:grid-cols-3">
          {steps.map(([title, body], i) => (
            <li key={title} className="rounded-xl border border-border bg-bg-elevated p-5">
              <span className="font-mono text-xs text-fg-subtle">Step {i + 1}</span>
              <p className="mt-2 font-medium">{title}</p>
              <p className="mt-1 text-sm text-fg-muted">{body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-sm text-fg-muted">
          Already invited? <Link href="/signup" className="text-accent-text underline underline-offset-4 hover:text-fg">Create your account</Link> with the email your invite was sent to.
        </p>
      </div>
    </section>
  );
}
