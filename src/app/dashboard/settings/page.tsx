import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { getGitHubAccount } from "@/services/github.service";
import { PageHeader } from "@/components/dashboard/page-header";
import { SettingsView } from "@/components/settings/settings-view";
import { db, schema } from "@/lib/db";
import { and, count, eq } from "drizzle-orm";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ github?: string; verified?: string }> }) {
  const user = await requireUser();
  const { github, verified } = await searchParams;
  const account = await getGitHubAccount(user.id);
  const [demo] = await db()
    .select({ n: count() })
    .from(schema.repositories)
    .where(and(eq(schema.repositories.userId, user.id), eq(schema.repositories.isDemo, true)));
  return (
    <>
      <PageHeader title="Settings" description="Your account, GitHub connection and integrations." />
      <SettingsView
        notice={github === "not_configured" ? "GitHub OAuth isn't configured on this deployment." : null}
        verifiedNotice={verified === "1" ? "verified" : verified === "invalid" ? "invalid" : verified === "rate_limited" ? "rate_limited" : null}
        emailConfigured={features.email()}
        user={{ username: user.username, email: user.email, name: user.name, hasPassword: Boolean(user.passwordHash), emailVerified: Boolean(user.emailVerifiedAt) }}
        github={{
          configured: features.github(),
          connected: Boolean(account),
          login: account?.login ?? null,
          scopes: account?.scopes ?? [],
          privateReposAuthorized: account?.privateReposAuthorized ?? false,
          connectedAt: account?.connectedAt?.toISOString() ?? null,
          lastSyncedAt: account?.lastSyncedAt?.toISOString() ?? null,
        }}
        integrations={{ ai: features.ai(), inngest: features.inngest(), storage: features.supabaseStorage() ? "Supabase Storage" : "Local disk (development)" }}
        demo={{ available: features.demoMode(), repositories: Number(demo?.n ?? 0) }}
      />
    </>
  );
}
