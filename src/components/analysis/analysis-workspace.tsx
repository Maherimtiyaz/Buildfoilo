"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TechnologyOverview } from "@/services/technology.service";
import { AnalysesList, type AnalysisRow, type AiUsageView } from "./analyses-list";
import { TechnologyPanel } from "./technology-panel";
import { ContributionsPanel } from "./contributions-panel";

export function AnalysisWorkspace({ initialTab, analyses, technology, aiEnabled, model, qualityModel, usage }: { initialTab: string; analyses: AnalysisRow[]; technology: TechnologyOverview; aiEnabled: boolean; model: string | null; qualityModel: string | null; usage: AiUsageView | null }) {
  return (
    <Tabs defaultValue={initialTab}>
      <TabsList className="mb-6">
        <TabsTrigger value="analyses">Analyses</TabsTrigger>
        <TabsTrigger value="technology">Technology</TabsTrigger>
        <TabsTrigger value="contributions">Contributions</TabsTrigger>
      </TabsList>
      <TabsContent value="analyses"><AnalysesList analyses={analyses} aiEnabled={aiEnabled} model={model} qualityModel={qualityModel} usage={usage} /></TabsContent>
      <TabsContent value="technology"><TechnologyPanel overview={technology} /></TabsContent>
      <TabsContent value="contributions"><ContributionsPanel /></TabsContent>
    </Tabs>
  );
}
