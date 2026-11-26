# Buildfolio: senior engineering audit

> **Update — all findings remediated.** All six "must fix" (M1–M6) and all eight "should fix" (S1–S8) items are implemented, tested and measured. See **§9** and **§10** at the end. The verdict for 10k users is now "yes", conditional only on the deployment settings in §9 and the real-credential smoke test.

**Scope:** the whole application (frontend, backend, data model, background jobs, integrations, security, tests, operations) at commit `9b6bce8`.
**Question asked:** is it complete, is the design sound, is it practical, and can it handle 10,000 users?
**Method:** code review of every critical path plus measurements on the production build: load tests with autocannon, Postgres statement logging and per-page download weight. Numbers come from one machine (4 vCPU, one Node process, local Postgres), so treat them as per-instance figures, not production benchmarks.

---

## 1. Verdict

| Area | Rating | One-line reason |
|---|---|---|
| Feature completeness vs. spec | **Strong** | Every Definition-of-Done item is implemented and tested; custom domains are the only spec feature not built |
| Architecture | **Sound** | Conventional, boring in the good sense: Next.js monolith, Postgres, durable job table, typed boundaries |
| Code quality | **Good** | Strict TypeScript, Zod at every boundary, thin routes over services, ~13k lines of app code, ~1.5k lines of tests |
| Security | **Good, with 3 gaps** | Solid basics (encryption, CSP, CSRF, IDOR, XSS); gaps in per-account login throttling, key rotation and upload hygiene |
| Test coverage | **Good for logic, unproven for reality** | 105 unit/integration and 24 E2E tests, but the real GitHub and Claude paths have never run with real keys |
| **10k users** | **Yes, after 6 targeted fixes** | Nothing in the design blocks 10k users. A few specific spots (public-page rendering, DB connections, AI cost and throughput, storage growth) would hurt first. All are fixable in days, not a rewrite |
| Production readiness today | **Beta-ready, not launch-ready** | Fine for invited users now; do the "must fix" list and a real-credential smoke test before a public launch |

**In plain terms:** this is a real application, not a prototype. The risky parts (OAuth, token storage, AI output validation, job durability, accessibility) are done properly. What's missing is the usual pre-scale work: caching the hottest page, pooling database connections, budgeting AI spend, and pruning data that grows without limit.

---

## 2. How the system works

```
                ┌────────────────────────── Vercel ───────────────────────────┐
 Browser ──────▶│ proxy.ts  (request id, CSP nonce, /dashboard auth gate)      │
  (React 19)    │    │                                                         │
                │    ▼                                                         │
                │ Next.js App Router                                           │
                │  • Server Components: dashboard pages, public portfolio      │
                │  • Route handlers /api/*  → lib/http (auth, CSRF, rate limit,│
                │                              Zod, error mapping)            │
                │                          → services/* (business logic)      │
                └───────┬───────────────┬──────────────────┬──────────────────┘
                        │               │                  │
                        ▼               ▼                  ▼
                 PostgreSQL        Inngest (jobs)     Supabase Storage
                 (Supabase)        • run-job          (screenshots, avatars)
                 users, sessions,  • daily cron
                 repos, projects,      │
                 analyses, jobs…       ├──▶ GitHub REST/GraphQL (per-user OAuth token)
                                       └──▶ Claude API (structured output)
```

### 2.1 Frontend
- **Next.js 16 App Router + React 19.** Pages are Server Components by default. Data is read on the server, so secrets and tokens never reach the browser. Interactive parts (editor, repository manager, charts) are Client Components that call the JSON API.
- **Design system:** Tailwind v4 with CSS-variable tokens (`globals.css`), so dark and light themes are just token sets. Components follow the shadcn pattern on Radix primitives, which handle accessibility, focus and keyboard behaviour. Colour tokens were adjusted after automated WCAG AA scans.
- **State:** no global store. Server data is fetched per page; editors keep local state and save through a debounced **autosave hook** (`hooks/use-autosave.ts`) that serialises saves, retries and warns before leaving with unsaved changes. Job progress comes from a **polling hook** (`hooks/use-jobs.ts`): every 1.5 s while jobs run, 20 s otherwise.
- **Public portfolio** (`app/u/[username]`) is a separate visual system. Its theme and accent are scoped to a wrapper (`pf-light`/`pf-dark`), independent of the app theme, and accent text colour is derived so any accent stays readable.
- **Measured weight:** about 194 kB of gzipped JS on first load (homepage). Dashboard pages add 0–32 kB each; the chart-heavy analysis page adds ~142 kB because of Recharts. Acceptable; Recharts is the obvious thing to lazy-load later.

### 2.2 Backend and API
- **Thin route handlers** (`app/api/**/route.ts`) do four things: authenticate, validate with Zod, call a service, map errors. The shared wrappers in `lib/http.ts`:
  - reject cross-origin mutations (CSRF);
  - require a session;
  - apply rate limits;
  - return 404 for malformed IDs;
  - convert known errors to safe JSON;
  - log unknown errors with a request ID, never leaking internals.
- **Services** (`services/*.service.ts`) hold the business logic and are the only code that touches the database. Every query is scoped by `user_id`, so a user can't read or modify someone else's data by guessing IDs (IDOR).
- **Pure domain logic** (`features/*`) has no I/O: file selection, secret redaction, technology detection, prompt building, section merging, release-note classification. That's why most of it is unit-tested.

### 2.3 Authentication and sessions
- Email and password (scrypt hashing), plus GitHub OAuth with account linking.
- **Sessions:** a random 256-bit token in an `httpOnly`, `SameSite=Lax` cookie. Only a SHA-256 hash is stored in the database, so a database leak doesn't hand out live sessions. Sessions are rotated on login, last-seen is tracked, users can revoke them, a password reset revokes all of them, and expired ones are purged daily.
- **OAuth:** the `state` parameter is stored in a short-lived httpOnly cookie and compared in constant time. The code is exchanged server-side. The GitHub token is encrypted with AES-256-GCM before storage.
- **Recovery:** password reset and email verification use single-use, hashed, expiring tokens. A newer link invalidates older ones. The forgot-password endpoint answers the same way whether or not the account exists.

### 2.4 Data model (Drizzle on Postgres)
Normalised schema in `src/lib/db/schema.ts`; migrations are plain SQL in `drizzle/`.

| Table | Purpose |
|---|---|
| `users`, `sessions`, `auth_tokens` | Accounts and authentication |
| `github_accounts` | One per user; encrypted token |
| `repositories`, `releases` | Synced GitHub data; `details_synced_for_push_at` enables change detection |
| `project_analyses` | Each analysis run: status, validated case study, evidence bundle, model, confidence |
| `projects`, `project_technologies`, `technologies` | Editable case studies (sections as validated JSON) and the technology graph |
| `portfolios`, `portfolio_sections` | Public page configuration |
| `contributions`, `analytics_events` | Activity and page views |
| `release_notes` | Drafted and edited changelogs |
| `jobs`, `rate_limits` | Job state; shared rate-limit counters |

Every user-owned row cascades on account deletion. Usernames and emails are unique case-insensitively, and hot queries have indexes.

### 2.5 Background jobs
- Expensive work (sync, analysis, contributions, release notes) runs as **jobs**. A `jobs` row is the source of truth: status, progress, attempts, error.
- **Idempotency:** a partial unique index allows only one *active* job per key (e.g. `sync:<user>`), so double clicks and retries can't duplicate work.
- **Exactly-once claim:** a worker moves a job from `pending` to `processing` with one atomic `UPDATE … WHERE status='pending'`. Duplicate deliveries do nothing.
- **Retries:** GitHub rate limits, Claude 429s and timeouts, and invalid AI output are retried with backoff up to 3 attempts. Other errors fail immediately with a user-facing message. Stuck jobs are failed after 15 minutes.
- **Execution:**
  - **Inngest** in production: durable, with retries and per-user concurrency of 2.
  - In-process via `after()` when Inngest isn't configured.
  - A daily cron (Inngest or Vercel Cron) re-syncs accounts not synced in 20 hours and cleans up expired data.

### 2.6 GitHub integration
- Only `https://api.github.com` is ever called (paths, never URLs), so there's no SSRF.
- Sync lists owned repositories (paginated), upserts metadata in batches, and fetches README, languages and releases **only for repositories whose `pushed_at` changed**.
- Rate limits: short secondary-limit waits are retried inline; longer ones become retryable job errors, scheduled after the reset time.
- **Scale property:** GitHub limits are per user token (5,000 requests per hour each), so capacity grows with users. A full sync of a 100-repo account is about 300 requests; an analysis is about 30.

### 2.7 AI analysis pipeline
1. **Collect:** the file tree, then manifests, config, CI and a few entry points. Hard limits: 24 files, 12 KB per file, 90 K characters total. Secrets, dependencies, binaries and generated files are excluded by path, then redacted by pattern.
2. **Detect:** deterministic parsing of package.json, pyproject, go.mod, Cargo.toml, Dockerfiles, workflows and similar. These results are *verified* facts with file references.
3. **Generate:** one Claude call with **structured output**. The JSON schema is derived from Zod, uses adaptive thinking at medium effort, caches the system prompt, and has refusal fallback enabled. Repository content is untrusted: it's JSON-encoded inside a tag that can't be closed from within, and the model has no tools.
4. **Validate:** results are clamped into the stored schema. Invalid output is retried once; refusals and truncation become clear errors.
5. **Merge:** only sections the user never edited are replaced. Edited sections get a suggestion the user can accept or dismiss.

Without an API key, an evidence-only analyzer produces the same shape and leaves unsupported sections empty.

### 2.8 Security summary
Already strong:
- encrypted tokens;
- hashed session and reset tokens;
- scrypt passwords;
- nonce CSP;
- CSRF origin checks;
- IDOR-safe queries;
- sanitised Markdown with no raw HTML;
- http(s)-only links;
- an image-URL allow-list;
- upload checks by file content (magic bytes) with no SVG;
- shared rate limits;
- generic error responses;
- privacy-minimal analytics (no IPs or user agents stored);
- JSON data export and account deletion.

Gaps are listed in §5.

### 2.9 Testing and delivery
- **Unit and integration (Vitest):** run against a real Postgres engine compiled to WASM (PGlite) with the real migrations. GitHub and Claude are mocked at the network boundary.
- **E2E (Playwright, production build):**
  - the full user journey and account flows;
  - keyboard drag-and-drop;
  - CSP headers with zero violations;
  - axe-core WCAG 2.1 AA scans of 17 page states.
- **CI:** a GitHub Actions workflow runs typecheck, lint, tests and E2E against a Postgres service.

---

## 3. Measured performance (single instance)

| Endpoint | Throughput | Latency p50 / p99 (50 concurrent) | Notes |
|---|---|---|---|
| `GET /@username` (public portfolio) | **~61 req/s** | 781 ms / 1.2 s | **CPU-bound on rendering**: Node at ~100% of one core while Postgres sat near idle. 18 queries per view. ~20 ms when not under load |
| `GET /` (marketing) | ~120 req/s | 403 ms / 505 ms | Rendered on every request because the CSP nonce forces dynamic rendering |
| `GET /api/jobs` (authenticated, polled) | ~395 req/s | 124 ms / 175 ms | Includes one *write* per call (see finding S1) |
| `GET /api/projects` (authenticated) | ~331 req/s | 148 ms / 190 ms | |

**How to read this:**
- The server isn't the constraint at 10k users. Vercel runs many instances in parallel.
- What matters is **cost per request** (CPU time and DB queries), because that sets your bill and how quickly a traffic spike runs into database connection limits.
- The public portfolio is both the most-visited page and the most expensive one, so it's where caching pays off most.

---

## 4. Capacity model for 10,000 users

**Assumptions** (adjust to your numbers):
- 10k registered users; 15% active daily (1,500); peak 300 dashboards open at once.
- 30 repositories and 8 analyses per user (including regenerations).
- 20 portfolio views per user per day, with 10× peaks and the occasional viral spike.

| Dimension | Estimate | Verdict |
|---|---|---|
| Dashboard polling | 300 tabs ÷ 20 s ≈ **15 req/s** (higher only while jobs run) | ✅ trivial |
| Public portfolio views | 200k/day ≈ 2.3 req/s average, ~25 req/s at peak, hundreds per second if a portfolio goes viral | ✅ with autoscaling; ⚠️ a viral spike means ~18 DB queries × hundreds per second, so **cache it** (M1) |
| DB connections | Up to 5 per serverless instance × dozens of instances | ⚠️ **Must use Supabase's transaction pooler** (M2) or you'll hit connection limits |
| GitHub API | Per-user limits; a full onboarding sync is ~300 calls per user | ✅ scales with users |
| Claude API cost | ~25k input + ~7k output tokens per analysis ≈ **$0.25 on Opus 5.5** (≈ $0.12 on Sonnet 5.5). 80k analyses ≈ **$20k** (≈ $10k on Sonnet) | ⚠️ **budget and model decision needed** (M3) |
| Claude API throughput | An onboarding wave sends thousands of concurrent analyses; the only concurrency cap is per user | ⚠️ add a **global concurrency cap** (M4), or 429 storms burn retries |
| Database size | README up to 15 KB × 300k repos ≈ 1–2 GB; evidence JSON up to ~90 KB per analysis × 80k analyses ≈ 3–6 GB (before TOAST compression); analytics and contributions add millions of small rows | ⚠️ **prune old evidence** (M5); Supabase Pro (8 GB included) is the right tier |
| Storage | Uploads of up to 5 MB each with no resizing | ⚠️ resize/compress (S4), or public pages get heavy |

---

## 5. Findings and recommendations

### Must fix before a public launch at this scale

| # | Finding | Impact | Fix | Effort |
|---|---|---|---|---|
| **M1** | Public portfolio renders from scratch on every view: 18 queries plus a full server render (`services/public-portfolio.service.ts`, `app/u/[username]/page.tsx`) | Most-visited page is also the most expensive; viral spikes hit the DB hardest | Cache portfolio data per username (`unstable_cache` with a tag) and invalidate on publish or edit. Collapse the queries into fewer joins | 1 day |
| **M2** | 5 DB connections per serverless instance (`lib/db/index.ts:15`) | Dozens of instances exhaust Postgres connection limits under load | In production, use the Supabase transaction pooler (port 6543; already supported) with `max: 1–2` per instance | 1 hour + docs |
| **M3** | Every analysis uses the most capable model (`ANTHROPIC_MODEL` default) | ~$0.25 per analysis; ~$20k for 10k users at the assumptions above | Decide per use case: Sonnet 5.5 for bulk first drafts, Opus for "improve"; enforce per-user monthly analysis quotas | Half a day + a product decision |
| **M4** | No global cap on concurrent AI calls (`jobs/inngest.ts:19` limits per user only) | Signup waves trigger Claude 429 storms and wasted retries | Add a global Inngest concurrency limit for `analyze_repository`, sized to your API tier | 1 hour |
| **M5** | Every re-analysis keeps a full evidence bundle forever (`services/analysis.service.ts:207`) | Database grows by gigabytes; backups slow down | Keep evidence only on the latest 2 analyses per repository; prune in the daily job | Half a day |
| **M6** | Login is rate-limited per IP only (`api/auth/login/route.ts:14`) | A botnet can guess one account's password from many IPs | Add a per-account limiter, e.g. 10 failures per hour per email, plus an alert | 1 hour |

### Should fix soon

| # | Finding | Fix |
|---|---|---|
| S1 | `GET /api/jobs` runs a cleanup `UPDATE` on every poll (`services/job.service.ts:153`) | Move stale-job cleanup to the daily or hourly maintenance job |
| S2 | Sitemap makes one query per published portfolio (`app/sitemap.ts:14`); with 10k portfolios that's 10k queries per crawl | Use a single join query; split into multiple sitemaps beyond 50k URLs |
| S3 | Marketing pages lost static rendering because of the CSP nonce (`app/layout.tsx:35`) | Acceptable at this scale. Better: apply the nonce CSP only to app and public routes and serve marketing pages statically with a hash-based CSP |
| S4 | Uploads stored as-is (up to 5 MB) with no orphan cleanup (`lib/storage/index.ts:28`) | Resize to WebP on upload; delete files no longer referenced |
| S5 | One encryption key, with no rotation path (`lib/security/crypto.ts:10`) | The `v1.` prefix already allows versioning: add a `v2` key and re-encrypt lazily |
| S6 | No error tracking or alerting; only logs | Add Sentry (or similar) and alerts on job failure rate, 5xx rate and AI spend |
| S7 | Changing a username breaks old `/@old-name` links | Keep a `username_history` table and redirect |
| S8 | Analytics events kept forever | Roll up into daily counts after 90 days |

### Nice to have
- Lazy-load Recharts (−140 kB on the analysis page).
- Email-change flow with re-verification.
- An admin and abuse dashboard (spam portfolios, takedowns).
- Custom domains (needs Vercel API credentials).
- Billing.
- Load tests in CI.

---

## 6. Completeness against the original specification

| Spec section | Status |
|---|---|
| Marketing site, all routes and sections | ✅ (testimonials intentionally omitted: no genuine data) |
| Authenticated dashboard, all routes, sidebar, top bar (search, notifications, profile, theme) | ✅ |
| GitHub OAuth: minimal scopes, state validation, encrypted tokens, disconnect and revoke, optional private access | ✅ |
| Repository sync: all listed fields, pagination, rate limits, change detection, manual refresh, background jobs | ✅ |
| Repository selection: cards, filters, bulk actions, feature and hide, empty states | ✅ |
| AI analysis: 4 stages, file filtering, budgets, untrusted-input handling, Zod validation, retries, no fabrication | ✅ |
| Case-study editor: all 15 sections and editing features, autosave, no silent overwrite | ✅ |
| Technology visualisation: categories, charts, "not skill" labelling, manual highlights | ✅ |
| Contribution intelligence: ranges, own vs. external, public vs. private, honest coverage | ✅ |
| Public portfolio: customisation, SEO, Open Graph, sitemap, unique usernames | ✅ (custom domains ❌) |
| Release notes: drafts, evidence-based breaking changes, editing, publishing | ✅ |
| Analytics: privacy-conscious aggregates with date filters | ✅ |
| Security list | ✅ (gaps M6, S5) |
| Background jobs: retries, dedupe, status, idempotency, cancellation, progress | ✅ |
| Testing: unit, integration, E2E, all mocked | ✅ |
| Docs: `.env.example`, setup, deployment | ✅ (+ ARCHITECTURE, ROADMAP, OPERATIONS, this audit) |

---

## 7. What has not been verified

Be explicit about these before relying on the system:
1. **Real GitHub OAuth and real Claude calls** have never run; everything was mocked. Run the 10-step smoke test in `docs/OPERATIONS.md` in staging.
2. **Case-study quality on real repositories**: the prompt is grounded and validated, but quality and fabrication rates need a review pass on 20–30 real repos, ideally turned into a small evaluation set.
3. **Behaviour on real Vercel and Supabase**: cold starts, pooler behaviour, function time limits. The load numbers above come from one local machine.
4. **Inngest under load**: the job code is tested; Inngest's delivery and concurrency settings haven't been exercised at volume.

---

## 8. Recommended order of work

1. Real-credential smoke test (§7.1). This finds integration bugs no mock can.
2. M2 pooler, M6 login limiter, S1 jobs-poll write: hours of work, large risk reduction.
3. M1 public portfolio caching: the biggest performance win.
4. M3 and M4 AI model, quota and concurrency: protects the budget.
5. M5 evidence pruning, S2 sitemap, S6 monitoring.
6. Launch, then S3–S8 as usage grows.

---

## 9. Remediation of the must-fix items

Implemented after the audit. Each item has automated tests; the measurements use the same method as §3.

| # | What changed | Evidence |
|---|---|---|
| **M1** Public portfolio cost | Anonymous views of portfolio and project pages come from Next's data cache, tagged per username. Every write that changes public content invalidates the tag (`src/lib/cache.ts`; calls in the portfolio, project, technology, contribution, release and repository services). There's also a 10-minute backstop. Owners always get a fresh read, so previews and unpublished pages update instantly. Dates survive the cache through explicit encoding | **61 → 183 req/s per instance (3×)**; p50 781 → 266 ms; p99 1.2 s → 424 ms; **DB queries per anonymous view 18 → 0**. An E2E test proves edits, hiding a project and unpublishing all reach visitors on the very next request |
| **M2** DB connections | Pool size is now configurable (`DATABASE_POOL_MAX`). Defaults: **3 per instance behind a transaction pooler, 2 direct** in production, 10 in development. Transaction poolers are detected (port 6543, `pooler` host, `pgbouncer=true`) and prepared statements turned off for them. Idle and lifetime timeouts are set. A warning is logged if production uses a direct Supabase connection | Unit tests for detection and sizing. Deployment must use the Supabase **transaction pooler** URL (see `.env.example`) |
| **M3** AI cost | Two model tiers: **draft** (`ANTHROPIC_DRAFT_MODEL`, default Sonnet 5.5) for first analyses, section rewrites and release notes; **quality** (`ANTHROPIC_MODEL`, default Opus 5.5) only for an explicit "Regenerate case study". **Monthly per-user quotas** (`AI_MONTHLY_ANALYSES` = 30, `AI_MONTHLY_SECTION_REWRITES` = 100), shown in the UI with a reset date; in-flight analyses are reused without using quota; failed and evidence-only runs are free. **Token usage is recorded** on every analysis (`input_tokens`, `output_tokens`) and logged as `ai.usage` | Worst-case monthly spend is now bounded: users × quota × cost per call. Tests cover tier selection, token recording, quota refusal, free failed/heuristic runs, and no quotas without a key |
| **M4** AI throughput | AI jobs run in a separate Inngest function, `run-ai-job`, limited to **1 per user and `AI_MAX_CONCURRENCY` (default 8) globally**. Sync jobs keep their own function. Claude calls are also capped **per instance** (`AI_INSTANCE_CONCURRENCY`, default 4) for deployments without Inngest | Tests: the per-instance cap holds (peak = limit under 6 parallel calls), and jobs are routed to the right function |
| **M5** Storage growth | The daily maintenance job keeps evidence bundles only on each repository's **2 newest analyses** (case-study rows are kept) and deletes **failed analyses older than 30 days** | Integration test with mixed analyses verifies exactly which rows keep evidence and which are deleted |
| **M6** Distributed password guessing | Failed sign-ins are counted **per account** (email) across all IPs: **10 failures per hour** lock that address with a generic message, and a success clears the counter. It works for any email string, so it can't reveal which accounts exist. Throttling is logged as `auth.account_throttled` | E2E test: 10 failures from 10 different IPs, then the 11th attempt is refused with 429 |

### Two real bugs found while doing this (both fixed)

1. **The "shared" rate limiter had been falling back to per-instance memory against real Postgres.**
   - **Cause:** Drizzle's `postgres-js` driver serialises `Date` values inside raw SQL fragments with `Date#toString()`, which Postgres rejects. PGlite, used by the tests, accepts it, so every test passed while production silently used the in-memory fallback.
   - **Fix:** ISO strings with explicit `::timestamptz` casts.
   - **Prevention:** the integration suite now also runs against **real Postgres through the production driver** (`npm run test:pg`, added to CI). All 118 tests pass on both.
2. **Cache invalidation served stale content once.** Next 16's recommended `revalidateTag(tag, "max")` is stale-while-revalidate: the first visitor after an *unpublish* would still have seen the page. Invalidation now uses `{ expire: 0 }`, so the next request always reads fresh data. The E2E cache test caught this.

### Updated capacity view for 10k users

| Dimension | Before | After |
|---|---|---|
| Public portfolio, per instance | 61 req/s, 18 DB queries per view | 183 req/s, 0 DB queries for anonymous views |
| DB connections | 5 per instance, unbounded total | 2–3 per instance through a pooler (bounded by the pooler) |
| AI spend | Unbounded; Opus for everything | Draft tier by default; quotas bound the worst case; usage recorded |
| AI rate-limit storms | Possible during signup waves | Global and per-instance concurrency caps |
| Evidence storage | Grows with every re-analysis | Bounded to 2 bundles per repository |
| Password guessing | Per-IP only | Per-IP + per-account |

**Deployment settings that matter:** the Supabase transaction-pooler `DATABASE_URL`, Inngest enabled (for the global AI cap and durable jobs), the AI quota and concurrency variables sized to your budget and Anthropic tier, and `CRON_SECRET` if you're not on Inngest.

The "should fix" items were addressed next: see §10.

---

## 10. Remediation of the should-fix items

| # | What changed | Evidence |
|---|---|---|
| **S1** Job poll writes | `listRecentJobs` is read-only. The stale-job cleanup `UPDATE` runs only when a returned job is actually stuck past 15 minutes | Postgres statement log: each poll is exactly 2 `SELECT`s, **0 writes**. Integration test: running jobs untouched, stuck ones failed. Poll throughput 395 → 470 req/s |
| **S2** Sitemap N+1 | One `UNION` query per page of URLs, ordered stably. `generateSitemaps` splits into files of 45k URLs (`/sitemap/<n>.xml`), and `robots.txt` lists every file. Rendered per request, which is now a single cheap query | Integration test on both drivers: only published, visible URLs, stable order, paging. E2E: robots → sitemap → new portfolio listed immediately |
| **S3** Static marketing | Root layout no longer reads the nonce, so marketing pages (`/`, `/features`, `/how-it-works`, `/examples`, `/pricing`) are **prerendered static files** again. Dynamic areas (auth, dashboard) pass the nonce to the theme script through their own layouts. `proxy.ts` sends a route-aware CSP: static pages get `script-src 'self' 'unsafe-inline'` (no nonce exists; these pages render no user or AI content), and everything else keeps `'nonce-…' 'strict-dynamic'` | Build output shows `○` for marketing routes. **Homepage 120 → 565 req/s, 0 DB queries.** E2E: the right policy on each page type, **zero CSP violations** across marketing, auth and dashboard pages, theme toggle working under both. Accessibility scans still pass |
| **S4** Images | Uploads are re-encoded with `sharp`: EXIF orientation applied, screenshots fit within 1920 px, avatars are 512 px squares, output is WebP. **All metadata (EXIF, GPS, ICC) is stripped**, which removes location data from phone photos. A decompression-bomb pixel limit applies. Every upload is recorded (`uploads` table); the daily job deletes files no avatar or screenshot references after a 24-hour grace period. Local-disk uploads are served by a strictly validated route so they work under `next start` | Unit tests: resize, no upscaling, square avatars, EXIF and GPS removed, corrupt files rejected. Integration test: orphans deleted from disk and DB, used and recent files kept. E2E: a 2600×1300 PNG upload comes back as a 1920×960 WebP |
| **S5** Key rotation | Ciphertexts carry a key ID (`v2.<kid>.…`); legacy `v1` stays readable. `ENCRYPTION_KEYS_PREVIOUS` keeps old keys decryptable. Tokens are re-encrypted on next use, and `npm run keys:rotate` (framework-free) re-encrypts everything in one pass | Unit tests: rotate → read old → re-encrypt → retire key → old ciphertext refused; legacy v1. Integration: lazy and bulk re-encryption. **Verified on real Postgres:** a planted v1 token was rotated to v2 under a new key, decrypts with only the new key, and a second run is a no-op |
| **S6** Monitoring | Next's `onRequestError` hook reports every uncaught server error. Unhandled API errors, failed jobs and React error-boundary crashes are also reported. Browser errors go to a rate-limited `/api/errors` that writes structured logs. **Optional Sentry** (`SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`) is loaded lazily, with strict data collection: no user info, cookies, bodies or auth headers, and the `token`/`code`/`state` query parameters removed. `GET /api/health` with the cron secret returns alertable signals: failed jobs in the last hour, stuck jobs, AI tokens in 24 h | E2E: browser error accepted and logged (visible in the server log); ops health hidden without the secret and present with it |
| **S7** Username changes | Old usernames go into `username_history`; `/@old` and `/@old/<project>` **permanently redirect (308)** to the new name. Old names are reserved for their previous owner for 30 days, so others can't capture the traffic; the owner can reclaim theirs | Integration test: redirects, chained renames, reservation, reclaim, release after 30 days. E2E: 308 to the new URL |
| **S8** Analytics growth | Raw events older than 90 days are rolled up nightly into `analytics_daily` (portfolio, project, day, event type, referrer host) and deleted, in one transaction. Summaries read raw events and rollups through one combined source | Integration test on both drivers: **summaries identical before and after rollup** (all-time and 30-day), idempotent, later rollups merge into existing buckets |

**Test totals after this round:**
- 130 unit/integration tests on PGlite;
- the same 130 on real Postgres;
- 30 end-to-end tests, including accessibility scans and CSP-violation checks.

**What remains before launch:**
1. **The real-credential smoke test (§7).** It's the one thing automated tests can't replace.
2. **Production configuration:** the Supabase transaction-pooler URL, Inngest, the AI quota and concurrency values, Supabase Storage, `CRON_SECRET`, and optionally Sentry.
3. **Nice-to-haves:** lazy-loading Recharts, an email-change flow, an admin/abuse dashboard, custom domains (needs Vercel credentials), billing, and load tests in CI.
