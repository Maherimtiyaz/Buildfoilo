import Link from "next/link";
import { ArrowRight, Check, Eye, FolderGit2, Globe, Sparkles, Star } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getOverview } from "@/services/dashboard.service";
import { listProjects } from "@/services/project.service";
import { PageHeader } from "@/components/dashboard/page-header";
import { IntegrationNotices } from "@/components/dashboard/integration-notices";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { CopyLinkButton } from "@/components/dashboard/copy-link-button";
import { env } from "@/lib/env";
import { formatRelative } from "@/lib/utils";

export default async function OverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const user = await requireUser();
  const [{ steps, stats, portfolio, account }, projects] = await Promise.all([getOverview(user), listProjects(user.id)]);
  const done = steps.filter((s) => s.done).length;
  const nextStep = steps.find((s) => !s.done);
  const url = `${env().APP_URL}/@${user.username}`;

  return (
    <>
      <PageHeader
        title={`Welcome${user.name ? `, ${user.name.split(" ")[0]}` : ""}`}
        description="Here's where your portfolio stands."
        actions={
          <>
            <Button asChild variant="secondary"><Link href={`/@${user.username}`} target="_blank"><Eye /> Preview portfolio</Link></Button>
            <Button asChild><Link href="/dashboard/projects?tab=repositories"><Sparkles /> Analyze repositories</Link></Button>
          </>
        }
      />

      {params.github === "connected" && (
        <Alert variant="success" title="GitHub connected" className="mb-4">
          We&apos;re syncing your repositories in the background. Progress appears in the bell menu.
        </Alert>
      )}
      {params.password === "reset" && <Alert variant="success" title="Password updated" className="mb-4">You&apos;ve been signed out everywhere else.</Alert>}
      {user.email && !user.emailVerifiedAt && (
        <Alert variant="info" title="Confirm your email address" className="mb-4" action={<Button asChild size="sm" variant="secondary"><Link href="/dashboard/settings#account">Resend</Link></Button>}>
          We sent a confirmation link to {user.email}. Confirming it lets you recover your account.
        </Alert>
      )}
      <div className="mb-6"><IntegrationNotices hasDemoData={stats.demoRepositories > 0} /></div>

      {done < steps.length && (
        <Card className="mb-6 overflow-hidden">
          <div className="grid md:grid-cols-[280px_1fr]">
            <div className="border-b border-border bg-surface/50 p-6 md:border-b-0 md:border-r">
              <p className="font-mono text-xs uppercase tracking-widest text-accent">Getting started</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight">{done}<span className="text-fg-subtle">/{steps.length}</span></p>
              <p className="mt-1 text-sm text-fg-muted">steps complete</p>
              <Progress value={(done / steps.length) * 100} className="mt-4" />
              {nextStep && (
                <Button asChild className="mt-5 w-full" size="sm">
                  <Link href={nextStep.href}>{nextStep.label} <ArrowRight /></Link>
                </Button>
              )}
            </div>
            <ol className="grid gap-1 p-4 sm:grid-cols-2">
              {steps.map((s, i) => (
                <li key={s.key}>
                  <Link href={s.href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-surface">
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full border text-[11px] ${s.done ? "border-accent bg-accent text-accent-fg" : "border-border-strong text-fg-subtle"}`}>
                      {s.done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={s.done ? "text-fg-muted line-through decoration-border-strong" : "text-fg"}>{s.label}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Repositories synced", value: stats.repositories, icon: FolderGit2, hint: account ? `Last sync ${formatRelative(account.lastSyncedAt)}` : stats.demoRepositories ? "Sample data" : "Connect GitHub to sync" },
          { label: "Projects analyzed", value: stats.analyzed, icon: Sparkles, hint: `${stats.projects} imported` },
          { label: "Published projects", value: stats.published, icon: Star, hint: `${stats.featured} featured` },
          { label: "Portfolio views (30d)", value: stats.views30d, icon: Eye, hint: portfolio.published ? "Live" : "Portfolio unpublished" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-fg-subtle">
                <span className="text-xs font-medium uppercase tracking-wider">{s.label}</span>
                <s.icon className="size-4" />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight">{s.value.toLocaleString("en-US")}</p>
              <p className="mt-1 text-xs text-fg-subtle">{s.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Your projects</CardTitle>
              <CardDescription>Most recent first. Open one to review its case study.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm"><Link href="/dashboard/projects">View all <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent>
            {projects.length === 0 ? (
              <EmptyState
                icon={FolderGit2}
                title="No projects yet"
                description="Import repositories and run an analysis to generate your first case study."
                action={<Button asChild size="sm"><Link href="/dashboard/projects?tab=repositories">Choose repositories</Link></Button>}
              />
            ) : (
              <ul className="divide-y divide-border">
                {projects.slice(0, 6).map((p) => (
                  <li key={p.id}>
                    <Link href={`/dashboard/projects/${p.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.title}</p>
                        <p className="truncate text-xs text-fg-subtle">{p.shortDescription ?? "No description yet"}</p>
                      </div>
                      {p.repository?.isDemo && <Badge variant="outline">Sample data</Badge>}
                      {p.featured && <Badge variant="accent">Featured</Badge>}
                      <Badge variant={p.published ? "success" : "neutral"}>{p.published ? "Published" : "Draft"}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Globe className="size-4 text-accent" /> Public portfolio</CardTitle>
            <CardDescription>{portfolio.published ? "Live and shareable." : "Not published yet — only you can preview it."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="truncate rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-fg-muted">{url}</div>
            <div className="flex gap-2">
              <CopyLinkButton url={url} />
              <Button asChild variant="secondary" size="sm" className="flex-1"><Link href="/dashboard/portfolio">Customize</Link></Button>
            </div>
            <Badge variant={portfolio.published ? "success" : "warning"}>{portfolio.published ? "Published" : "Unpublished"}</Badge>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
