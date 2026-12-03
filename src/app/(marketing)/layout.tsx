import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Providers } from "@/components/providers";
import { primaryCta } from "@/config/launch";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  // Static pages: no per-request nonce exists, so proxy.ts serves them a CSP without one.
  return (
    <Providers>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg">
        Skip to content
      </a>
      <SiteHeader cta={primaryCta()} />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </Providers>
  );
}
