import "server-only";

/**
 * Minimal GitHub REST/GraphQL client.
 *
 * SSRF safety: requests can only ever target https://api.github.com — callers
 * pass paths, never URLs, and repository names are validated before use.
 */
const API = "https://api.github.com";
const REPO_NAME = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

export class GitHubError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
export class GitHubRateLimitError extends GitHubError {
  constructor(public resetAt: Date) {
    super(429, `GitHub rate limit reached; resets at ${resetAt.toISOString()}`);
  }
}
export class GitHubAuthError extends GitHubError {
  constructor() {
    super(401, "GitHub authorization is no longer valid. Please reconnect GitHub.");
  }
}

export function assertRepoFullName(fullName: string): string {
  if (!REPO_NAME.test(fullName) || fullName.includes("..")) {
    throw new GitHubError(400, "Invalid repository name");
  }
  return fullName;
}

export type GitHubResponse<T> = { status: number; data: T | null; etag: string | null; headers: Headers };

type RequestOptions = {
  etag?: string | null;
  accept?: string;
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  /** Return null data instead of throwing on 404 (e.g. missing README). */
  allow404?: boolean;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class GitHubClient {
  constructor(private token: string, private fetchImpl: typeof fetch = fetch) {}

  async request<T>(path: string, opts: RequestOptions = {}): Promise<GitHubResponse<T>> {
    if (!path.startsWith("/") || path.startsWith("//")) throw new GitHubError(400, "Invalid GitHub API path");
    const headers: Record<string, string> = {
      Accept: opts.accept ?? "application/vnd.github+json",
      Authorization: `Bearer ${this.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Buildfolio",
    };
    if (opts.etag) headers["If-None-Match"] = opts.etag;
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";

    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(`${API}${path}`, {
        method: opts.method ?? "GET",
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });

      if (res.status === 304) return { status: 304, data: null, etag: opts.etag ?? null, headers: res.headers };
      if (res.status === 401) throw new GitHubAuthError();
      if (res.status === 404 && opts.allow404) return { status: 404, data: null, etag: null, headers: res.headers };

      const remaining = res.headers.get("x-ratelimit-remaining");
      if ((res.status === 403 || res.status === 429) && (remaining === "0" || res.headers.has("retry-after"))) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const reset = Number(res.headers.get("x-ratelimit-reset"));
        const resetAt = retryAfter ? new Date(Date.now() + retryAfter * 1000) : new Date((reset || Date.now() / 1000 + 60) * 1000);
        // Short secondary-limit waits are retried inline; long ones bubble up.
        if (attempt < 2 && resetAt.getTime() - Date.now() <= 10_000) {
          await sleep(Math.max(1000, resetAt.getTime() - Date.now()));
          continue;
        }
        throw new GitHubRateLimitError(resetAt);
      }
      if (res.status >= 500 && attempt < 2) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      if (!res.ok) {
        // 409 = empty repository for several endpoints.
        throw new GitHubError(res.status, `GitHub request failed (${res.status})`);
      }
      const isJson = (res.headers.get("content-type") ?? "").includes("json");
      const data = (isJson ? await res.json() : await res.text()) as T;
      return { status: res.status, data, etag: res.headers.get("etag"), headers: res.headers };
    }
  }

  async get<T>(path: string, opts: RequestOptions = {}): Promise<T | null> {
    return (await this.request<T>(path, opts)).data;
  }

  /** Follows Link: rel="next" up to `maxPages` pages. */
  async paginate<T>(path: string, maxPages = 10): Promise<T[]> {
    const out: T[] = [];
    let next: string | null = path + (path.includes("?") ? "&" : "?") + "per_page=100";
    for (let page = 0; next && page < maxPages; page++) {
      const res: GitHubResponse<T[]> = await this.request<T[]>(next);
      out.push(...(res.data ?? []));
      const link = res.headers.get("link") ?? "";
      const match = link.match(/<https:\/\/api\.github\.com([^>]+)>;\s*rel="next"/);
      next = match ? match[1]! : null;
    }
    return out;
  }

  async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const res = await this.request<{ data?: T; errors?: { message: string }[] }>("/graphql", {
      method: "POST",
      body: { query, variables },
    });
    if (!res.data?.data) {
      throw new GitHubError(502, res.data?.errors?.[0]?.message ?? "GitHub GraphQL request failed");
    }
    return res.data.data;
  }
}
