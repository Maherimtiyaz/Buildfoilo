import "server-only";
import { env } from "@/lib/env";

/**
 * GitHub OAuth App flow. Scopes are minimal: `read:user user:email` reads the
 * profile; public repositories need no scope. `repo` (GitHub's only scope for
 * private repositories on OAuth Apps) is requested only when the user opts in.
 */
export const BASE_SCOPES = ["read:user", "user:email"];
export const PRIVATE_SCOPES = [...BASE_SCOPES, "repo"];

export function authorizeUrl(state: string, includePrivate: boolean): string {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", env().GITHUB_CLIENT_ID!);
  url.searchParams.set("redirect_uri", `${env().APP_URL}/api/auth/github/callback`);
  url.searchParams.set("scope", (includePrivate ? PRIVATE_SCOPES : BASE_SCOPES).join(" "));
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "true");
  return url.toString();
}

export type TokenResult = { accessToken: string; scopes: string[]; expiresAt: Date | null };

export async function exchangeCode(code: string): Promise<TokenResult> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: env().GITHUB_CLIENT_ID,
      client_secret: env().GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${env().APP_URL}/api/auth/github/callback`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    scope?: string;
    expires_in?: number;
    error?: string;
  };
  if (!res.ok || !body.access_token) {
    throw new Error(`GitHub token exchange failed${body.error ? `: ${body.error}` : ""}`);
  }
  return {
    accessToken: body.access_token,
    scopes: (body.scope ?? "").split(/[,\s]+/).filter(Boolean),
    expiresAt: body.expires_in ? new Date(Date.now() + body.expires_in * 1000) : null,
  };
}

/** Revokes the OAuth grant on GitHub (best effort). */
export async function revokeGrant(accessToken: string): Promise<boolean> {
  const { GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret } = env();
  if (!id || !secret) return false;
  const res = await fetch(`https://api.github.com/applications/${encodeURIComponent(id)}/grant`, {
    method: "DELETE",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/json",
      "User-Agent": "Buildfolio",
    },
    body: JSON.stringify({ access_token: accessToken }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  return Boolean(res && (res.status === 204 || res.status === 404));
}

export const OAUTH_COOKIE = "bf_oauth";
