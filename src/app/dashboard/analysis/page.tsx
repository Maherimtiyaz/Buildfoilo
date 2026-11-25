import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { env, features } from "@/lib/env";
import { listAnalyses } from "@/services/analysis.service";
import { getTechnologyOverview } from "@/services/technology.service";
import { getAiUsage } from "@/services/ai-quota.service";
import { PageHeader } from "@/components/dashboard/page-header";
import { AnalysisWorkspace } from "@/components/analysis/analysis-workspace";

export const metadata: Metadata = { title: "AI Analysis" };

export default async function AnalysisPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const { tab } = await searchParams;
  const [analyses, technology, usage] = await Promise.all([listAnalyses(user.id), getTechnologyOverview(user.id), getAiUsage(user.id)]);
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
        model={features.ai() ? env().ANTHROPIC_DRAFT_MODEL : null}
        qualityModel={features.ai() ? env().ANTHROPIC_MODEL : null}
        usage={usage.enabled ? { analyses: usage.analyses, sectionRewrites: usage.sectionRewrites, resetsAt: usage.resetsAt.toISOString() } : null}
      />
    </>
  );
}
