import Link from "next/link";
import { FolderX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ProjectNotFound() {
  return (
    <EmptyState
      icon={FolderX}
      title="Project not found"
      description="It may have been deleted, or it belongs to a different account."
      action={<Button asChild><Link href="/dashboard/projects">Back to projects</Link></Button>}
    />
  );
}
