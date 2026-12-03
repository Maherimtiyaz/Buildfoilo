import Link from "next/link";
import { primaryCta } from "@/config/launch";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const plans = [
  {
    name: "Free",
    price: "$0",
    note: "during early access",
    cta: primaryCta(),
    features: [
      "GitHub sync for public repositories",
      "Optional private repository access",
      "Case studies with evidence references",
      "Case-study editor with autosave",
      "Public portfolio at /@username",
      "Technology & contribution insights",
      "Release-note drafts",
      "Privacy-friendly portfolio analytics",
    ],
  },
  {
    name: "Pro",
    price: "Planned",
    note: "not available yet",
    cta: null,
    features: ["Custom domains", "Multiple portfolio layouts", "Scheduled re-analysis", "Priority analysis queue"],
  },
];

export function PricingTable() {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {plans.map((p, i) => (
        <div key={p.name} className={`relative rounded-2xl border p-7 ${i === 0 ? "border-accent/50 bg-bg-elevated shadow-[0_0_0_1px_var(--accent-soft),0_30px_80px_-40px_var(--accent)]" : "border-border bg-bg-elevated"}`}>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold">{p.name}</h3>
            {i === 1 && <Badge variant="outline">Roadmap</Badge>}
          </div>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tracking-tight">{p.price}</span>
            <span className="text-sm text-fg-muted">{p.note}</span>
          </p>
          <ul className="mt-6 space-y-2.5">
            {p.features.map((f) => (
              <li key={f} className="flex gap-2.5 text-sm text-fg-muted">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" /> {f}
              </li>
            ))}
          </ul>
          {p.cta ? (
            <Button asChild className="mt-7 w-full">
              <Link href={p.cta.href}>{p.cta.label}</Link>
            </Button>
          ) : (
            <p className="mt-7 text-center text-sm text-fg-subtle">We&apos;ll announce Pro when it&apos;s ready.</p>
          )}
        </div>
      ))}
    </div>
  );
}
