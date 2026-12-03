# Buildfolio

**Your GitHub tells your story. Buildfolio makes it visible.**

Buildfolio connects to a developer's GitHub account, analyses their repositories, and turns them into evidence-based technical case studies and a shareable public portfolio at `/@username`.

- **Repository sync**: GitHub OAuth with minimal scopes, paginated and rate-limit-aware sync, change detection so re-syncs are cheap.
- **AI analysis engine**: deterministic technology detection, then a Claude-written case study returned as schema-constrained JSON and validated again with Zod. Every claim is marked *verified* or *inferred* and lists the file, commit or release behind it.
- **Case-study editor**: edit every section, autosave, regenerate one section or the whole study in a different tone, add/remove/reorder sections, screenshots, links, technologies, release notes. User edits are never overwritten silently.
- **Public portfolio**: themes, accent colors, section ordering and visibility, featured projects, SEO/Open Graph, sitemap.
- **Insights**: technology visualisation (usage, never "skill level"), contribution intelligence, release-note drafts, privacy-friendly portfolio analytics.
- **Accounts & freshness**: password reset, email verification, active-session management, one-click data export, a daily scheduled re-sync, and "repository changed since analysis" detection.
- **Hardening**: nonce-based CSP, Postgres-backed rate limiting shared across instances, structured logs with request ids, and automated WCAG 2.1 AA checks.

> **Demo mode.** Without GitHub OAuth credentials, Buildfolio offers clearly labelled *sample repositories* so the whole workflow can be tried. Without an Anthropic API key, analysis falls back to an evidence-only analyzer, labelled **“From repository evidence”**, that leaves unsupported sections empty instead of guessing. Buildfolio never presents demo data as real data.

---

## Quick start (local)

Requirements: Node.js ≥ 20.9 and PostgreSQL 14+ (local, Docker, or Supabase).

```bash
cd buildfolio
npm install
cp .env.example .env
```

Edit `.env`: set `DATABASE_URL`, and generate an encryption key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Then:

```bash
npm run db:migrate
npm run dev
```

Open http://localhost:3000, create an account, and either connect GitHub or load the sample repositories.

### Optional integrations

| Integration | Env vars | Without it |
|---|---|---|
| GitHub OAuth | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Demo mode with sample repositories |
| Claude API | `ANTHROPIC_API_KEY`; `ANTHROPIC_DRAFT_MODEL` (default `claude-sonnet-5-5`, bulk work), `ANTHROPIC_MODEL` (default `claude-opus-5-5`, explicit regenerations); quotas `AI_MONTHLY_ANALYSES`, `AI_MONTHLY_SECTION_REWRITES`; concurrency `AI_MAX_CONCURRENCY`, `AI_INSTANCE_CONCURRENCY` | Evidence-only case studies, labelled “From repository evidence” (the default today: AI is optional) |
| Inngest | `INNGEST_EVENT_KEY` + `INNGEST_SIGNING_KEY` (prod) or `INNGEST_DEV=1` (local) | Jobs run in-process after the response |
| Supabase Storage | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | Uploads saved to `public/uploads` (local only; refused on Vercel) |
| Resend (email) | `RESEND_API_KEY`, `EMAIL_FROM` | Reset and verification links are written to the server log, and the UI says email isn't configured |
| Vercel Cron | `CRON_SECRET` | Only needed without Inngest: daily re-sync and cleanup via `/api/cron/daily`. Also unlocks the `ops` section of `/api/health` |
| Sentry | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Errors go to structured logs only (browser errors via `/api/errors`) |
| Waitlist | `SIGNUP_MODE=waitlist` | Signup is open to everyone. With `waitlist`, every call to action becomes "Join the waitlist" and only invited emails can create accounts (email or GitHub). Read at build time: redeploy after changing it |
| Legal pages | `LEGAL_OPERATOR_NAME`, `LEGAL_CONTACT_EMAIL` | `/privacy` and `/terms` name "Buildfolio" and point to the website instead of an email address. Set both before launch |

**GitHub OAuth App**: https://github.com/settings/developers → *New OAuth App*
- Homepage URL: your `APP_URL`
- Authorization callback URL: `${APP_URL}/api/auth/github/callback`

Default scopes are `read:user user:email`, which is enough for the profile and public repositories. `repo` is requested only when the user ticks “Include private repositories”. GitHub has no read-only private scope for OAuth Apps; Buildfolio only reads.

**Inngest locally**:

```bash
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

Then set `INNGEST_DEV=1`.

**Supabase Storage**: create a **public** bucket (default name `buildfolio`). Uploads go through the server with the service-role key, so the bucket needs no client write policy.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint (Next.js + React Compiler rules) |
| `npm test` | Unit + integration tests (Vitest, in-memory PostgreSQL via PGlite) |
| `npm run test:pg` | The same suite against a real PostgreSQL server through the production driver (`TEST_DATABASE_URL`, default `…/buildfolio_test`) |
| `npm run test:e2e` | Playwright end-to-end tests (production build, needs PostgreSQL) |
| `npm run db:generate` | Generate a SQL migration from `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations in `./drizzle` (idempotent) |
| `npm run keys:rotate` | Re-encrypt stored secrets with the current `ENCRYPTION_KEY` (see `docs/OPERATIONS.md`) |
| `npm run waitlist -- list` | Waitlist: `list`, `invite <email…>`, `invite --next <n>`, `export` (CSV), `remove <email…>` (see `docs/OPERATIONS.md`) |

### Tests

- **Unit** (`tests/unit`): file selection and secret exclusion, secret redaction, technology detection, manifest parsers, AI output validation and normalisation, heuristic analyzer (no fabrication), username, URL and portfolio validation, section merge rules (user edits preserved), release-note categorisation, token encryption and upload sniffing.
- **Integration** (`tests/integration`): GitHub sync (pagination, README redaction, change detection, rate limits), the full analysis pipeline with mocked GitHub and Claude (filtered evidence, prompt-injection escaping, retries, refusals, fallback), regeneration preserving edits, job idempotency, retries and cancellation, persistence and cascades, portfolio publishing visibility, analytics privacy.
- **E2E** (`tests/e2e`):
  - Core workflow: signup, GitHub OAuth redirect and state validation, repository import, background analysis, case-study editing with autosave, portfolio customisation and publishing, unauthenticated public rendering.
  - Account flows: forgot/reset password, verification notice, sessions, data export.
  - Keyboard drag-and-drop reordering.
  - CSP headers with zero CSP violations, and cron authentication.
  - **axe-core WCAG 2.1 AA scans** of marketing, auth, dashboard (dark and light) and public pages.

No test needs real credentials. GitHub and Claude are mocked, and E2E uses demo mode. E2E expects a database at `postgres://buildfolio:buildfolio@localhost:5432/buildfolio_e2e`; override it with `E2E_DATABASE_URL`.

---

## Deployment (Vercel + Supabase + Inngest)

1. **Database**: create a Supabase project. For the app, use the **transaction pooler** connection string (port 6543) as `DATABASE_URL`. Serverless runs many instances, and the pooler keeps Postgres connections bounded; prepared statements are disabled for it automatically. Use the direct or session string to run migrations. Run the migrations once:

   ```bash
   DATABASE_URL=... npm run db:migrate
   ```

2. **Vercel**: import the repository and set **Root Directory = `buildfolio`**. Add the environment variables from `.env.example`, with `APP_URL` set to your production URL.
3. **GitHub OAuth**: create a production OAuth App with the production callback URL.
4. **Inngest**: install the Inngest Vercel integration (it sets `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`). The endpoint is `/api/inngest`, and it also runs the daily maintenance cron. Without Inngest, set `CRON_SECRET` so the Vercel Cron in `vercel.json` can call `/api/cron/daily`. Without Inngest, jobs run inside the request's function invocation (`maxDuration = 300` on job-starting routes). That works, but Inngest adds durable retries and concurrency control.
5. **Storage**: set the Supabase Storage variables. Local-disk uploads are refused on Vercel.
6. Run migrations as part of deploys, e.g. a build command of `npm run db:migrate && npm run build`, or a CI step.

Health check: `GET /api/health` reports database connectivity and which integrations are active.

---

## Architecture

```
src/
  app/                    Next.js App Router
    (marketing)/          /, /features, /how-it-works, /examples, /pricing, /waitlist, /privacy, /terms
    (auth)/               /login, /signup
    dashboard/            authenticated app (overview, projects, editor, analysis, portfolio, analytics, settings)
    u/[username]/         public portfolio (served at /@username via rewrite) + project pages + OG image
    api/                  route handlers (thin: validate → service → respond)
  components/             ui/ (design system), marketing/, dashboard/, projects/, portfolio/, analysis/, charts/, public/
  features/               pure domain logic: analysis (file filter, redaction, detection, prompts, heuristic), projects, releases, contributions, demo data
  services/               DB-backed business logic used by routes and jobs
  jobs/                   job handlers, Inngest functions, dispatch
  lib/                    db, auth/session, github client + OAuth, ai (Claude), storage, security, validation, http helpers, env
  schemas/                Zod schemas for every JSON column and API input
drizzle/                  SQL migrations (generated, committed)
tests/                    unit, integration (PGlite), e2e (Playwright)
```

Key decisions are written up in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), the plan and its status in [`docs/ROADMAP.md`](docs/ROADMAP.md), and the production runbook (including a real-credential smoke test) in [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

### API

All JSON responses use `{ "data": … }` or `{ "error": { "code", "message", "issues?" } }`. Mutating routes require a same-origin request and a session.

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/github`, `GET /api/auth/github/callback` |
| GitHub | `GET /api/github/profile`, `GET /api/github/repositories`, `POST /api/github/sync`, `POST /api/github/disconnect`, `POST/DELETE /api/github/demo` |
| Repositories | `POST /api/repositories/select`, `POST /api/repositories/import` |
| Analysis | `POST /api/analysis/start`, `GET /api/analysis/[id]`, `POST /api/analysis/[id]/regenerate` |
| Projects | `GET /api/projects`, `GET/PATCH/DELETE /api/projects/[id]`, `POST /api/projects/[id]/publish`, `POST /api/projects/[id]/sections/regenerate`, `GET/POST /api/projects/[id]/release-notes`, `POST /api/projects/reorder` |
| Portfolio | `GET/PATCH /api/portfolio`, `POST /api/portfolio/publish`, `GET /api/portfolio/username-check`, `GET /api/portfolio/[username]` (public) |
| Releases | `GET /api/releases`, `PATCH/DELETE /api/releases/[id]` |
| Insights | `GET /api/technologies`, `POST /api/technologies/highlight`, `GET /api/contributions`, `POST /api/contributions/refresh`, `GET /api/analytics`, `POST /api/analytics/track` (public beacon) |
| Jobs | `GET /api/jobs`, `GET /api/jobs/[id]`, `POST /api/jobs/[id]/cancel`, `/api/inngest` |
| Account | `POST /api/auth/password/forgot`, `POST /api/auth/password/reset`, `GET /api/auth/verify-email`, `POST /api/auth/verify-email/resend`, `GET/DELETE /api/account/sessions`, `DELETE /api/account/sessions/[id]`, `GET /api/account/export`, `DELETE /api/account` |
| Other | `POST /api/uploads`, `POST /api/waitlist` (public), `GET /api/cron/daily` (Vercel Cron), `GET /api/health` |

---

## Known limitations and next steps

- **Custom domains** are modelled (`portfolios.custom_domain`) but not routed yet. That needs domain verification and Vercel domain APIs.
- **Contribution history** from GitHub's contributions API covers 12 months per query. Older periods only show repository creation and releases, and the UI says so.
- **Token refresh**: OAuth App tokens don't expire. If GitHub revokes one, the next sync fails with a clear "reconnect GitHub" message.
- **Real-credential verification**: the GitHub and Claude paths are covered by mocks. Run the smoke test in `docs/OPERATIONS.md` once with real keys before launch.
