# Buildfolio architecture and decisions

## Stack

Next.js 16 (App Router, Turbopack), React 19, strict TypeScript, Tailwind CSS v4 with design tokens, shadcn-style components on Radix primitives, Recharts, React Hook Form + Zod, Drizzle ORM on PostgreSQL (Supabase-compatible), Inngest, the Anthropic TypeScript SDK, Vitest + PGlite, and Playwright.

## Decisions

### Drizzle instead of Prisma
Drizzle is pure TypeScript with no engine binary. It runs the same schema on postgres-js in the app and on PGlite (in-memory PostgreSQL in WASM) in tests, so integration tests exercise the real migrations without a database server. Migrations are generated SQL files in `drizzle/` and applied by `scripts/migrate.ts`, and drizzle records them so they're reproducible and idempotent.

### Own session auth instead of a library
Requirements were email/password plus GitHub OAuth with linking. That is a small surface, so it is implemented directly:
- Sessions: an opaque 256-bit token in an `httpOnly`, `SameSite=Lax` cookie (secure in production). Only its SHA-256 hash is stored, with a 30-day expiry.
- Passwords: scrypt with stored parameters. Login always runs a hash comparison to avoid user enumeration by timing.
- OAuth: the state is a random token in an `httpOnly` cookie scoped to `/api/auth/github`, compared in constant time on callback. The code is exchanged server-side.
- Account matching on GitHub login: linked GitHub id → signed-in user → verified primary email → new account.

### Cache Components disabled
`create-next-app` enables `cacheComponents`. Almost every Buildfolio page is per-user and request-time, so the classic dynamic model is simpler and less error-prone. Marketing pages are still statically prerendered.

### `/@username`
`@`-prefixed folders are parallel-route slots in the App Router, so the public page lives at `/u/[username]` and a rewrite serves it at `/@username`. Canonical URLs use `/@username`.

### Background jobs
A `jobs` table is the single source of truth: status `pending | processing | completed | failed | cancelled`, progress, error and attempts. A partial unique index on `idempotency_key WHERE status IN ('pending','processing')` guarantees one active job per key (`sync:<user>`, `analyze:<repo>`, …), so double clicks never duplicate work.

`runJobAttempt` atomically claims a pending row (`UPDATE … WHERE status='pending' RETURNING`), which makes duplicate deliveries harmless. Retryable errors (GitHub rate limits, Claude 429s and timeouts, invalid output) put the job back in `pending` until `MAX_ATTEMPTS`. Cancellation is checked between steps. Stale `processing` jobs (dead workers) are failed after 15 minutes so the UI never spins forever.

Dispatch: with Inngest configured, one Inngest function runs every job type. A retry throws, Inngest re-delivers, and the next attempt re-claims the row; rate-limit resets are honoured with `step.sleep`. Without Inngest, the job runs via `after()` in the same invocation with in-process backoff.

### Analysis pipeline (`features/analysis`, `services/analysis.service.ts`)
1. **Collect.** Only through the official GitHub API: tree, then `selectFiles` (manifests, config, CI, infra, a few entry points) under hard budgets: 24 files, 12 KB per file, 90 K characters total, 15 K for the README. Secrets (`.env*`, keys, credentials, service accounts, tfstate…), dependencies, build output, binaries and generated or lock files are excluded by path. Everything is then passed through `redactSecrets` (pattern-based: AWS, GitHub, Anthropic, OpenAI, Stripe, Slack and Google keys, JWTs, private keys, URL passwords, `password = "…"`). Commits and PRs are sampled and attributed to the owner by login.
2. **Detect.** `detectTechnologies` parses package.json, requirements and pyproject, go.mod, Cargo.toml, Gemfile, composer and pom/gradle, Prisma datasources, compose services and infra files. Each result carries a pointer to the proving file. These are the *verified* facts.
3. **Generate.** `generateStructured` calls `client.beta.messages.parse` with a JSON schema derived from `caseStudyModelSchema` (structured outputs), adaptive thinking at medium effort, and a cached system prompt. Server-side refusal fallback is enabled (`fallbacks: "default"`). Repository data is JSON-encoded with `<` escaped inside `<repository_data>`, and the system prompt declares it untrusted. The model has no tools, so a successful injection still cannot act.
4. **Validate.** `normalizeCaseStudy` clamps the result into `caseStudySchema` (lengths, counts, confidence 0–1, blank claims dropped). Invalid output is retried once; refusals and truncation become typed errors with user-facing messages.
5. **Merge.** `mergeGeneratedSections` replaces only sections the user never edited. Edited sections receive a `pendingSuggestion` to accept or dismiss, deleted sections stay deleted (`dismissedKinds`), and custom sections and ordering are preserved.

Without an API key, `buildHeuristicCaseStudy` produces the same shape from evidence only. Problem, solution, architecture and challenges stay empty, and the UI labels it “From repository evidence”. AI-written drafts are labelled “AI draft”.

### Accuracy guardrails
- The system prompt forbids invented users, revenue, traffic, performance, team size and contributions, and requires a basis plus evidence for each claim.
- Contribution claims are based solely on the commit/PR sample.
- Technology statistics are labelled as detection counts, never proficiency.
- Contribution charts state the API's 12-month coverage and whether private activity is included.
- Breaking changes in release notes require explicit evidence (Conventional Commits `!` or `BREAKING CHANGE`).

### Security summary
| Concern | Mitigation |
|---|---|
| Token storage | AES-256-GCM (`v1.iv.tag.ciphertext`); key from `ENCRYPTION_KEY`; never sent to the client |
| CSRF | SameSite=Lax cookies plus same-origin check (`Origin`/`Sec-Fetch-Site`) on every mutating route |
| IDOR | Every query is scoped by `user_id`; foreign rows return 404 |
| XSS | Markdown via react-markdown (no raw HTML) + rehype-sanitize; links limited to http(s) with `noopener`; no `dangerouslySetInnerHTML` |
| Unsafe URLs | `safeHttpUrl` (Zod) on input and `safeHref` on render; same-site-only redirects after login |
| SSRF | GitHub client accepts paths, not URLs, with a fixed `https://api.github.com` base; repository names validated |
| Uploads | Magic-byte sniffing (PNG/JPEG/WebP/GIF only, no SVG), 5 MB limit, random names |
| Rate limiting | Per-user/IP limits on auth, analysis, uploads, saves and the tracking beacon; counters in Postgres (atomic upsert, hashed keys) so limits hold across serverless instances, with an in-process fallback if the DB is down |
| CSP | Per-request nonce set in `proxy.ts`: `script-src 'self' 'nonce-…' 'strict-dynamic'`, `object-src 'none'`, `frame-ancestors 'self'`, images only from self, GitHub avatars and Supabase storage. Next.js and next-themes scripts receive the nonce |
| Sessions | Rotated on login; users can list and revoke sessions; a password reset revokes all sessions; expired sessions are purged daily |
| Account recovery | Password reset and email verification use single-use, hashed, short-lived tokens; a newer token supersedes older ones; forgot-password always answers the same way and is rate-limited per IP and per address |
| Image URLs | Screenshots and avatars must come from Buildfolio storage or GitHub avatars (no external tracking pixels) |
| Error leakage | `ApiError` messages only; unknown errors are logged server-side and return a generic 500 |
| Credentials in forms | Auth forms are `method="post"` and disabled until hydrated, so a password can't land in a URL |
| Headers | `nosniff`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy` |
| Env | Validated with Zod on first use |
| Privacy | Analytics store event type, timestamp and referrer hostname only; DNT/GPC and bots are skipped |

### Data model
See `src/lib/db/schema.ts`. Beyond the specification it adds `sessions`, `jobs`, `releases` (raw GitHub releases, separate from editable `release_notes`), `users.password_hash`, `repositories.is_demo` and `details_synced_for_push_at` (change detection), `projects.hidden/tone/screenshots`, `project_technologies.highlighted/evidence`, and `contributions.external_id/is_own_repository/is_private/count` for idempotent upserts and own/external and public/private splits. Unique indexes are case-insensitive for usernames and emails, and every user-owned table cascades from `users`.
