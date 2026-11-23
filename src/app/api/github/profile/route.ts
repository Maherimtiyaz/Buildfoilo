import { authed, ok } from "@/lib/http";
import { features } from "@/lib/env";
import { getGitHubAccount } from "@/services/github.service";

export const GET = authed(async (_req, { user }) => {
  const account = await getGitHubAccount(user.id);
  return ok({
    configured: features.github(),
    demoModeAvailable: features.demoMode(),
    connected: Boolean(account),
    login: account?.login ?? null,
    scopes: account?.scopes ?? [],
    privateReposAuthorized: account?.privateReposAuthorized ?? false,
    connectedAt: account?.connectedAt ?? null,
    lastSyncedAt: account?.lastSyncedAt ?? null,
  });
});
