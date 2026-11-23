"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, CheckCircle2, Loader2, LogOut, Search, Settings, User, XCircle, CornerDownLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useJobs, JOB_LABELS } from "@/hooks/use-jobs";
import { dashboardNav } from "@/config/dashboard";
import { api } from "@/lib/api-client";
import { cn, formatRelative, initials } from "@/lib/utils";

export type ShellUser = { name: string | null; username: string; email: string | null; avatarUrl: string | null };

function Avatar({ user, size = 32 }: { user: ShellUser; size?: number }) {
  if (user.avatarUrl) {
    return <Image src={user.avatarUrl} alt="" width={size} height={size} className="rounded-full border border-border object-cover" style={{ width: size, height: size }} unoptimized={user.avatarUrl.startsWith("/")} />;
  }
  return (
    <span className="grid place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-text" style={{ width: size, height: size }}>
      {initials(user.name ?? user.username)}
    </span>
  );
}

function CommandSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => {
          if (!v) {
            setQuery("");
            setActive(0);
          }
          return !v;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    api<{ projects: { id: string; title: string }[] }>("/api/projects")
      .then((d) => setProjects(d.projects))
      .catch(() => setProjects([]));
  }, [open]);

  const openSearch = (next: boolean) => {
    if (next) {
      setQuery("");
      setActive(0);
    }
    setOpen(next);
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pages = dashboardNav.map((n) => ({ key: n.href, label: n.label, hint: "Page", href: n.href }));
    const projs = projects.map((p) => ({ key: p.id, label: p.title, hint: "Project", href: `/dashboard/projects/${p.id}` }));
    return [...pages, ...projs].filter((r) => !q || r.label.toLowerCase().includes(q)).slice(0, 10);
  }, [query, projects]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <button
        onClick={() => openSearch(true)}
        className="flex h-9 w-full max-w-sm items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-fg-subtle hover:border-border-strong"
        aria-keyshortcuts="Meta+K Control+K"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Search…</span>
        <kbd className="hidden rounded border border-border px-1.5 font-mono text-[10px] sm:inline">⌘K</kbd>
      </button>
      <Dialog open={open} onOpenChange={openSearch}>
        <DialogContent className="top-[20%] max-w-xl translate-y-0 p-0" onOpenAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}>
          <DialogTitle className="sr-only">Search</DialogTitle>
          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search className="size-4 text-fg-subtle" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActive(0); }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                if (e.key === "Enter" && results[active]) go(results[active].href);
              }}
              placeholder="Search projects and pages"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-fg-subtle"
              aria-label="Search"
            />
          </div>
          <ul className="max-h-80 overflow-y-auto p-2" role="listbox">
            {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-fg-subtle">No results</li>}
            {results.map((r, i) => (
              <li key={r.key} role="option" aria-selected={i === active}>
                <button
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(r.href)}
                  className={cn("flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm", i === active ? "bg-surface text-fg" : "text-fg-muted")}
                >
                  <span className="truncate">{r.label}</span>
                  <span className="flex items-center gap-2 text-xs text-fg-subtle">
                    {r.hint}
                    {i === active && <CornerDownLeft className="size-3" />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Notifications() {
  const router = useRouter();
  const { jobs, active } = useJobs((job) => {
    if (job.status === "completed") toast.success(`${JOB_LABELS[job.type] ?? "Job"} finished`);
    if (job.status === "failed") toast.error(`${JOB_LABELS[job.type] ?? "Job"} failed`, { description: job.error ?? undefined });
    router.refresh();
  });
  const recent = jobs.slice(0, 8);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={active.length ? `${active.length} jobs running` : "Notifications"} className="relative">
          {active.length ? <Loader2 className="animate-spin text-accent" /> : <Bell />}
          {active.length > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-accent text-[9px] font-bold text-accent-fg">{active.length}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80">
        <DropdownMenuLabel>Background activity</DropdownMenuLabel>
        {recent.length === 0 && <p className="px-2.5 py-4 text-center text-sm text-fg-subtle">Nothing yet. Syncs and analyses show up here.</p>}
        {recent.map((job) => (
          <div key={job.id} className="flex items-start gap-2.5 rounded-md px-2.5 py-2">
            {job.status === "completed" ? <CheckCircle2 className="mt-0.5 size-4 text-success" /> : job.status === "failed" ? <XCircle className="mt-0.5 size-4 text-danger" /> : job.status === "cancelled" ? <XCircle className="mt-0.5 size-4 text-fg-subtle" /> : <Loader2 className="mt-0.5 size-4 animate-spin text-accent" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm text-fg">{JOB_LABELS[job.type] ?? job.type}</p>
              <p className="truncate text-xs text-fg-subtle">
                {job.status === "failed" ? job.error : job.status === "processing" || job.status === "pending" ? (job.progressMessage ?? "Queued…") : formatRelative(job.finishedAt ?? job.createdAt)}
              </p>
            </div>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopBar({ user, menuButton }: { user: ShellUser; menuButton: React.ReactNode }) {
  const router = useRouter();
  async function signOut() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/");
    router.refresh();
  }
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-bg/80 px-4 backdrop-blur-xl md:px-8">
      {menuButton}
      <CommandSearch />
      <div className="ml-auto flex items-center gap-1">
        <Notifications />
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 rounded-full">
              <span className="sr-only">Account menu: </span>
              <Avatar user={user} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>
              <span className="block text-sm text-fg">{user.name ?? user.username}</span>
              <span className="block truncate">{user.email ?? `@${user.username}`}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link href={`/@${user.username}`} target="_blank"><User /> View portfolio</Link></DropdownMenuItem>
            <DropdownMenuItem asChild><Link href="/dashboard/settings"><Settings /> Settings</Link></DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={signOut}><LogOut /> Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
