import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { getGitHubAccount } from "@/services/github.service";
import { PageHeader } from "@/components/dashboard/page-header";
import { ProjectsWorkspace } from "@/components/projects/projects-workspace";

export const metadata: Metadata = { title: "My Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const { tab } = await searchParams;
  const account = await getGitHubAccount(user.id);
  return (
    <>
      <PageHeader title="My Projects" description="Choose which repositories become portfolio projects, run AI analysis, and decide what's featured or hidden." />
      <ProjectsWorkspace
        initialTab={tab === "repositories" ? "repositories" : "projects"}
        github={{ configured: features.github(), connected: Boolean(account), login: account?.login ?? null }}
        demoMode={features.demoMode()}
        aiEnabled={features.ai()}
      />
    </>
  );
}
