"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X, ExternalLink } from "lucide-react";
import { Logo } from "@/components/ui/icons";
import { dashboardNav } from "@/config/dashboard";
import { cn } from "@/lib/utils";
import { TopBar, type ShellUser } from "./top-bar";

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Dashboard">
      {dashboardNav.map((item) => {
        const active = item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-surface-2 text-fg" : "text-fg-muted hover:bg-surface hover:text-fg",
            )}
          >
            <item.icon className={cn("size-4", active ? "text-accent" : "text-fg-subtle group-hover:text-fg-muted")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function DashboardShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const portfolioLink = (
    <Link href={`/@${user.username}`} target="_blank" className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-xs text-fg-muted hover:border-border-strong hover:text-fg">
      <span className="truncate font-mono">/@{user.username}</span>
      <ExternalLink className="size-3.5 shrink-0" />
    </Link>
  );

  return (
    <div className="flex min-h-screen">
      <a href="#dashboard-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg">
        Skip to content
      </a>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-bg px-3 py-4 lg:flex">
        <Link href="/dashboard" className="mb-6 flex items-center gap-2.5 px-2 font-semibold tracking-tight">
          <Logo className="size-7" /> Buildfolio
        </Link>
        <NavLinks />
        <div className="mt-auto space-y-2">
          <p className="px-1 text-[11px] uppercase tracking-wider text-fg-subtle">Your portfolio</p>
          {portfolioLink}
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-border bg-bg px-3 py-4">
            <div className="mb-6 flex items-center justify-between px-2">
              <span className="flex items-center gap-2.5 font-semibold"><Logo className="size-7" /> Buildfolio</span>
              <button onClick={() => setMobileOpen(false)} className="rounded-md p-1.5 text-fg-muted hover:bg-surface" aria-label="Close navigation">
                <X className="size-5" />
              </button>
            </div>
            <NavLinks onNavigate={() => setMobileOpen(false)} />
            <div className="mt-auto">{portfolioLink}</div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          user={user}
          menuButton={
            <button onClick={() => setMobileOpen(true)} className="rounded-md p-2 text-fg-muted hover:bg-surface lg:hidden" aria-label="Open navigation">
              <Menu className="size-5" />
            </button>
          }
        />
        <main id="dashboard-main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
