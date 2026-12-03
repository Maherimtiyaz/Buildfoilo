import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env, features } from "@/lib/env";
import { exchangeCode, OAUTH_COOKIE } from "@/lib/github/oauth";
import { GitHubClient } from "@/lib/github/client";
import { safeEqual } from "@/lib/security/crypto";
import { safeRedirectPath } from "@/lib/validation/url";
import { createSession, getCurrentUser } from "@/lib/auth/session";
import { connectGitHubAccount, fetchGitHubIdentity, GitHubLinkError, WaitlistOnlyError } from "@/services/github.service";
import { createJob } from "@/services/job.service";
import { dispatchJob } from "@/jobs/dispatch";
import { log } from "@/lib/logger";

const stateCookie = z.object({ state: z.string().min(16), next: z.string() });

function fail(reason: string) {
  const res = NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, env().APP_URL));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/github" });
  return res;
}

export async function GET(req: NextRequest) {
  if (!features.github()) return fail("github_not_configured");
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error")) return fail("github_denied");

  // 1. Validate OAuth state against the httpOnly cookie set when the flow started.
  let saved: z.infer<typeof stateCookie>;
  try {
    saved = stateCookie.parse(JSON.parse(Buffer.from(req.cookies.get(OAUTH_COOKIE)?.value ?? "", "base64url").toString()));
  } catch {
    return fail("oauth_state");
  }
  if (!code || !state || !safeEqual(state, saved.state)) return fail("oauth_state");

  try {
    // 2. Exchange the code server-side; the token never reaches the browser.
    const token = await exchangeCode(code);
    const client = new GitHubClient(token.accessToken);
    const { profile, email } = await fetchGitHubIdentity(client);
    const current = await getCurrentUser();

    // 3. Create or link the account, store the encrypted token.
    const { user } = await connectGitHubAccount({ token, profile, email, currentUserId: current?.id ?? null });
    if (!current) await createSession(user.id);

    // 4. Kick off repository synchronisation in the background.
    const { job, created } = await createJob({ userId: user.id, type: "sync_repositories", idempotencyKey: `sync:${user.id}` });
    if (created) await dispatchJob(job);

    const res = NextResponse.redirect(new URL(`${safeRedirectPath(saved.next)}?github=connected`, env().APP_URL));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/github" });
    return res;
  } catch (err) {
    if (err instanceof GitHubLinkError) return fail("github_linked_elsewhere");
    if (err instanceof WaitlistOnlyError) return fail("waitlist_only");
    log.error("oauth.callback_failed", { error: err, requestId: req.headers.get("x-request-id") });
    return fail("github_failed");
  }
}

// Without Inngest, jobs run after the response within this function invocation.
export const maxDuration = 300;
