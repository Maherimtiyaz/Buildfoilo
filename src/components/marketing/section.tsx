import { cn } from "@/lib/utils";

export function Section({ id, eyebrow, title, description, children, className }: { id?: string; eyebrow?: string; title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cn("mx-auto max-w-6xl px-5 py-20 md:py-28", className)}>
      <div className="max-w-2xl">
        {eyebrow && <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">{eyebrow}</p>}
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-fg md:text-[2.6rem] md:leading-[1.1]">{title}</h2>
        {description && <p className="mt-4 text-[17px] leading-relaxed text-fg-muted">{description}</p>}
      </div>
      {children && <div className="mt-12">{children}</div>}
    </section>
  );
}

export function Serif({ children }: { children: React.ReactNode }) {
  return <span className="font-serif font-normal italic">{children}</span>;
}
