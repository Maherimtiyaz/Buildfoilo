import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { features } from "@/lib/env";

/** Explains, honestly, which integrations are running in demo/fallback mode. */
export function IntegrationNotices({ hasDemoData }: { hasDemoData?: boolean }) {
  return (
    <div className="space-y-3">
      {!features.github() && (
        <Alert variant="info" title="Demo mode: GitHub OAuth isn't configured on this deployment">
          You can explore the full workflow with clearly-labelled sample repositories. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to sync real repositories.
        </Alert>
      )}
      {!features.ai() && (
        <Alert variant="info" title="Case studies are built from your repository evidence">
          Buildfolio drafts what your README, manifests, commits and releases support. Sections without evidence are left empty for you to write.
        </Alert>
      )}
      {hasDemoData && (
        <Alert variant="info" title="Your workspace contains sample data" action={<Button asChild size="sm" variant="secondary"><Link href="/dashboard/settings#demo">Manage</Link></Button>}>
          Sample repositories are marked “Sample data” everywhere, including on your public portfolio.
        </Alert>
      )}
    </div>
  );
}
