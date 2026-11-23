"use client";

import { useState } from "react";
import { Info, Layers } from "lucide-react";
import { toast } from "sonner";
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { BarList } from "@/components/charts/bar-list";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { TECH_CATEGORIES, TECH_CATEGORY_LABELS } from "@/schemas/case-study";
import { api, ApiClientError } from "@/lib/api-client";
import { formatRelative } from "@/lib/utils";
import type { TechnologyOverview } from "@/services/technology.service";

export function TechnologyPanel({ overview }: { overview: TechnologyOverview }) {
  const [highlighted, setHighlighted] = useState(new Set(overview.highlighted.map((t) => t.name)));
  const [saving, setSaving] = useState(false);

  if (overview.technologies.length === 0) {
    return <EmptyState icon={Layers} title="No technologies detected yet" description="Technologies appear here after you analyze repositories. Detection reads manifests and config files, so results are grounded in your code." />;
  }

  async function save() {
    setSaving(true);
    try {
      await api("/api/technologies/highlight", { method: "POST", json: { names: [...highlighted] } });
      toast.success("Highlighted technologies saved", { description: "They're emphasised on your public portfolio." });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  }

  const languageData = overview.languages.slice(0, 8).map((l) => ({ name: l.name, share: Math.round(l.share * 1000) / 10 }));

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-xl border border-border bg-surface/40 px-4 py-3 text-sm text-fg-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-info" />
        <span>These charts show where technologies were <em>detected</em> across your {overview.projectCount} project{overview.projectCount === 1 ? "" : "s"}. Language bytes and dependency lists don&apos;t measure proficiency, so nothing here is a skill level.</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Language distribution</CardTitle>
            <CardDescription>Share of code bytes across your projects&apos; repositories (GitHub linguist).</CardDescription>
          </CardHeader>
          <CardContent>
            {languageData.length ? (
              <div style={{ height: Math.max(160, languageData.length * 34) }} role="img" aria-label={`Language distribution: ${languageData.map((l) => `${l.name} ${l.share}%`).join(", ")}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={languageData} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }} barCategoryGap={6}>
                    <XAxis type="number" hide domain={[0, 100]} />
                    <YAxis type="category" dataKey="name" width={96} tick={{ fill: "var(--fg-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--surface)" }} />
                    <Bar dataKey="share" name="Share of bytes (%)" radius={[0, 4, 4, 0]} maxBarSize={18}>
                      <LabelList dataKey="share" position="right" fill="var(--fg-muted)" fontSize={11} formatter={(v: unknown) => `${v}%`} />
                      {languageData.map((l) => <Cell key={l.name} fill="var(--series-1)" />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-fg-subtle">No language statistics available.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Most frequently detected</CardTitle>
            <CardDescription>Number of projects each technology appears in.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarList
              items={overview.technologies.slice(0, 10).map((t) => ({ name: t.name, value: t.projects.length, hint: t.projects.join(", "), highlight: highlighted.has(t.name) }))}
              valueFormatter={(v) => `${v} project${v === 1 ? "" : "s"}`}
              max={overview.projectCount || undefined}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Technologies by category</CardTitle>
            <CardDescription>Click to choose what to highlight on your portfolio.</CardDescription>
          </div>
          <Button size="sm" onClick={save} loading={saving}>Save highlights</Button>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TECH_CATEGORIES.filter((c) => overview.byCategory[c]?.length).map((cat) => (
            <div key={cat}>
              <p className="text-xs font-medium uppercase tracking-wider text-fg-subtle">{TECH_CATEGORY_LABELS[cat]}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {overview.byCategory[cat]!.map((t) => {
                  const on = highlighted.has(t.name);
                  return (
                    <button
                      key={t.name}
                      aria-pressed={on}
                      onClick={() => setHighlighted((s) => { const n = new Set(s); if (on) n.delete(t.name); else n.add(t.name); return n; })}
                      className={`cursor-pointer rounded-md border px-2 py-1 text-xs transition-colors ${on ? "border-accent bg-accent-soft text-accent-text" : "border-border text-fg-muted hover:border-border-strong"}`}
                      title={`${t.projects.length} project${t.projects.length === 1 ? "" : "s"}${t.verified ? "" : " · inferred only"}`}
                    >
                      {t.name}<span className="ml-1 tabular-nums opacity-60">{t.projects.length}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle>Project ↔ technology map</CardTitle>
            <CardDescription>Which technologies each project uses.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                {overview.matrix.map((row) => (
                  <tr key={row.slug}>
                    <th scope="row" className="whitespace-nowrap py-2.5 pr-4 text-left font-medium">{row.project}</th>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {row.technologies.map((t) => <span key={t} className={`rounded px-1.5 py-0.5 text-[11px] ${highlighted.has(t) ? "bg-accent-soft text-accent-text" : "bg-surface-2 text-fg-muted"}`}>{t}</span>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recently used</CardTitle>
            <CardDescription>By the latest push to a project using it.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {overview.recent.map((t) => (
                <li key={t.name} className="flex items-center justify-between text-sm">
                  <span>{t.name}</span>
                  <Badge variant="neutral">{formatRelative(new Date(t.lastUsed))}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
