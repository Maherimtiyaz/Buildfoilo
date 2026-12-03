"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { marketingNav } from "@/config/site";
import { cn } from "@/lib/utils";

export function SiteHeader({ cta }: { cta: { href: string; label: string } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-bg/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight" aria-label="Buildfolio home">
          <Logo className="size-7" />
          <span>Buildfolio</span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {marketingNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm text-fg-muted transition-colors hover:text-fg",
                pathname === item.href && "text-fg",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href={cta.href}>{cta.label}</Link>
          </Button>
        </div>
        <button
          className="ml-auto rounded-md p-2 text-fg-muted hover:bg-surface md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-border px-5 pb-5 md:hidden">
          <nav className="flex flex-col py-2" aria-label="Mobile">
            {marketingNav.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="rounded-md px-2 py-2.5 text-fg-muted hover:text-fg">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex gap-2">
            <Button asChild variant="secondary" className="flex-1">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild className="flex-1">
              <Link href={cta.href}>{cta.href === "/signup" ? "Get started" : cta.label}</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
