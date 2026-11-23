/** The subset of GitHub REST payloads Buildfolio reads. */
export type GhUser = {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string;
  bio: string | null;
  blog: string | null;
  location: string | null;
  html_url: string;
};

export type GhEmail = { email: string; primary: boolean; verified: boolean };

export type GhRepo = {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  private: boolean;
  visibility?: string;
  fork: boolean;
  archived: boolean;
  language: string | null;
  topics?: string[];
  stargazers_count: number;
  forks_count: number;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
  default_branch: string;
  license: { spdx_id: string | null; name: string } | null;
  owner: { login: string };
};

export type GhRelease = {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  prerelease: boolean;
  draft: boolean;
  published_at: string | null;
  html_url: string;
};

export type GhCommit = {
  sha: string;
  commit: { message: string; author: { name: string; date: string } | null };
  author: { login: string } | null;
};

export type GhPull = {
  number: number;
  title: string;
  state: string;
  merged_at: string | null;
  created_at: string;
  user: { login: string } | null;
};

export type GhTree = { tree: { path: string; type: "blob" | "tree" | "commit"; size?: number }[]; truncated: boolean };
