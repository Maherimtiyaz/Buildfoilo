import { CheckCircle2, FileCode2, GitBranch, Sparkles, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * Static illustration of the case-study editor. Clearly labelled as sample data —
 * the project and numbers are fictional.
 */
export function DashboardPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-x-10 -top-16 h-64 glow" aria-hidden />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-bg-elevated shadow-[0_40px_120px_-40px_rgba(0,0,0,0.6)]">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="ml-3 min-w-0 truncate font-mono text-[11px] text-fg-subtle">buildfolio.app/dashboard/projects/queue-dashboard</span>
          <Badge variant="outline" className="ml-auto shrink-0">Sample data</Badge>
        </div>
        <div className="grid md:grid-cols-[200px_1fr]">
          <aside className="hidden border-r border-border p-3 md:block">
            {["Overview", "My Projects", "AI Analysis", "Portfolio Editor", "Analytics"].map((l, i) => (
              <div key={l} className={`rounded-md px-2.5 py-1.5 text-[13px] ${i === 1 ? "bg-surface text-fg" : "text-fg-subtle"}`}>{l}</div>
            ))}
          </aside>
          <div className="p-5 md:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-semibold tracking-tight">Queue Dashboard</h3>
              <Badge variant="success"><CheckCircle2 /> Analyzed</Badge>
              <Badge variant="accent"><Sparkles /> AI draft · review before publishing</Badge>
            </div>
            <p className="mt-1.5 text-sm text-fg-muted">A realtime dashboard for monitoring background job queues.</p>
            <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_220px]">
              <div className="space-y-4">
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wider text-fg-subtle">Technical implementation</p>
                    <Badge variant="success">Verified</Badge>
                  </div>
                  <ul className="mt-2.5 space-y-2 text-[13px] text-fg-muted">
                    <li className="flex gap-2"><span className="text-accent">▸</span> Streams queue counts to the browser with Server-Sent Events.</li>
                    <li className="flex gap-2"><span className="text-accent">▸</span> BullMQ on Redis for jobs; PostgreSQL via Drizzle ORM for audit data.</li>
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {["package.json → bullmq", "src/app/api/queues/stream/route.ts"].map((e) => (
                      <span key={e} className="inline-flex items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10.5px] text-fg-subtle"><FileCode2 className="size-3" />{e}</span>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wider text-fg-subtle">Architecture</p>
                    <Badge variant="warning">Inferred</Badge>
                  </div>
                  <p className="mt-2.5 text-[13px] text-fg-muted">A Next.js app whose route handlers read queue state from Redis and push updates to clients…</p>
                </div>
              </div>
              <div className="space-y-3">
                <div className="rounded-xl border border-border p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-fg-subtle">Stack</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {["Next.js", "TypeScript", "Redis", "BullMQ", "PostgreSQL", "Playwright"].map((t) => (
                      <span key={t} className="rounded-md bg-surface-2 px-2 py-0.5 text-[11.5px] text-fg-muted">{t}</span>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-border p-4 text-[12.5px] text-fg-muted">
                  <div className="flex items-center gap-2"><GitBranch className="size-3.5" /> 2 releases</div>
                  <div className="mt-1.5 flex items-center gap-2"><Star className="size-3.5" /> Featured on portfolio</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
