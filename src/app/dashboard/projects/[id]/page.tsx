import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { getProjectForUser } from "@/services/project.service";
import { ProjectEditor } from "@/components/projects/editor/project-editor";

export const metadata: Metadata = { title: "Edit project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser();
  const project = await getProjectForUser(user.id, id);
  if (!project) notFound();
  return <ProjectEditor initial={project} username={user.username} aiEnabled={features.ai()} />;
}
