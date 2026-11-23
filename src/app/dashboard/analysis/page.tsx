import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { listAnalyses } from "@/services/analysis.service";
import { getTechnologyOverview } from "@/services/technology.service";
import { PageHeader } from "@/components/dashboard/page-header";
import { AnalysisWorkspace } from "@/components/analysis/analysis-workspace";

export const metadata: Metadata = { title: "AI Analysis" };

export default async function AnalysisPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const { tab } = await searchParams;
  const [analyses, technology] = await Promise.all([listAnalyses(user.id), getTechnologyOverview(user.id)]);
  return (
    <>
      <PageHeader
        title="AI Analysis"
        description="Analysis runs, the technologies detected across your projects, and your GitHub contribution activity."
      />
      <AnalysisWorkspace
        initialTab={tab === "technology" || tab === "contributions" ? tab : "analyses"}
        analyses={analyses}
        technology={technology}
        aiEnabled={features.ai()}
        model={features.ai() ? process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5" : null}
      />
    </>
  );
}
