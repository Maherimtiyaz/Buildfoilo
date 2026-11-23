"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RepositoryManager } from "./repository-manager";
import { ProjectGrid } from "./project-grid";

export type GitHubState = { configured: boolean; connected: boolean; login: string | null };

export function ProjectsWorkspace({ initialTab, github, demoMode, aiEnabled }: { initialTab: "projects" | "repositories"; github: GitHubState; demoMode: boolean; aiEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <Tabs
      defaultValue={initialTab}
      onValueChange={(v) => {
        const next = new URLSearchParams(params);
        next.set("tab", v);
        router.replace(`/dashboard/projects?${next.toString()}`, { scroll: false });
      }}
    >
      <TabsList className="mb-6">
        <TabsTrigger value="projects">Projects</TabsTrigger>
        <TabsTrigger value="repositories">Repositories</TabsTrigger>
      </TabsList>
      <TabsContent value="projects">
        <ProjectGrid onBrowseRepositories={() => router.replace("/dashboard/projects?tab=repositories")} />
      </TabsContent>
      <TabsContent value="repositories">
        <RepositoryManager github={github} demoMode={demoMode} aiEnabled={aiEnabled} />
      </TabsContent>
    </Tabs>
  );
}
