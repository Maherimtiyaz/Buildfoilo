import Link from "next/link";
import { legal } from "@/config/launch";

/** Shared layout and type for the privacy policy and terms. */
export function LegalPage({ title, intro, children }: { title: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-5 pb-24 pt-16 md:pt-20">
      <header className="border-b border-border pb-8">
        <h1 className="text-4xl font-semibold tracking-[-0.03em] md:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-fg-subtle">Last updated {legal.updated}</p>
        <div className="mt-6 text-lg leading-relaxed text-fg-muted">{intro}</div>
      </header>
      <div className="mt-10 space-y-10">{children}</div>
      <footer className="mt-14 rounded-xl border border-border bg-bg-elevated p-6 text-sm text-fg-muted">
        <p className="font-medium text-fg">Questions?</p>
        <p className="mt-1"><ContactLine /></p>
      </footer>
    </article>
  );
}

export function LegalSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-fg-muted [&_a]:text-accent-text [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-fg [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-fg [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

export function ContactLine() {
  const email = legal.contactEmail();
  return email ? (
    <>Email <a href={`mailto:${email}`} className="text-accent-text underline underline-offset-4 hover:text-fg">{email}</a>. We reply within 30 days, usually much sooner.</>
  ) : (
    <>Contact {legal.operator()} through the details on <Link href="/" className="text-accent-text underline underline-offset-4 hover:text-fg">our website</Link>.</>
  );
}
