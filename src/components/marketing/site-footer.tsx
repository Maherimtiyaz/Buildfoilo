import Link from "next/link";
import { primaryCta } from "@/config/launch";
import { Logo } from "@/components/ui/icons";
import { siteConfig } from "@/config/site";

const columns = [
  { title: "Product", links: [["Features", "/features"], ["How it works", "/how-it-works"], ["Examples", "/examples"], ["Pricing", "/pricing"]] },
  { title: "Account", links: [["Sign in", "/login"], [primaryCta().label, primaryCta().href], ["Dashboard", "/dashboard"]] },
  { title: "Legal", links: [["Privacy", "/privacy"], ["Terms", "/terms"]] },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="flex items-center gap-2.5 font-semibold">
            <Logo className="size-7" /> Buildfolio
          </Link>
          <p className="mt-3 max-w-xs text-sm text-fg-muted">{siteConfig.tagline}</p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h4 className="text-sm font-medium text-fg">{col.title}</h4>
            <ul className="mt-3 space-y-2">
              {col.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="text-sm text-fg-muted hover:text-fg">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-xs text-fg-subtle sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Buildfolio</p>
          <p>Not affiliated with GitHub, Inc. GitHub is a trademark of GitHub, Inc.</p>
        </div>
      </div>
    </footer>
  );
}
