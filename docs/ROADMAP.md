# Buildfolio roadmap: MVP to production

The MVP covers every item in the specification's Definition of Done. This plan addresses what stands between it and real users, ordered by risk × value. Each milestone ships on its own with tests, so work can stop after any of them and leave the product better.

Status legend: ✅ done · 🚧 in progress · ⏳ planned · 🔒 blocked on credentials or decisions

**Progress (M1–M4 shipped):** 105 unit/integration tests and 24 end-to-end tests pass, including automated WCAG 2.1 AA scans and a CSP-violation check. Notes on what changed during delivery are at the bottom.

---

## M1: Production hardening ✅

Problems the MVP has that would bite on day one on Vercel.

| # | Item | Why | Acceptance |
|---|---|---|---|
| 1.1 | **Shared rate limiter** in Postgres (fixed window, atomic upsert) | The in-memory limiter resets per serverless instance, so brute-force protection is ineffective | Limits hold across processes; covered by an integration test; old buckets are purged |
| 1.2 | **Content-Security-Policy** with per-request nonce, set in `proxy.ts` | Defence in depth against XSS on pages that render user and AI content | No inline script runs without the nonce; app, charts and public pages work; E2E passes |
| 1.3 | **Session management**: list active sessions, sign out others, rotate on login, purge expired | Users can't currently revoke a stolen session | Settings shows sessions; "sign out other sessions" works; tested |
| 1.4 | **Batch the N+1 writes** in sync, technology sync and project updates | A 100-repo sync made more than 200 sequential round trips | Repo upserts in chunks; technology inserts batched; tests still pass |
| 1.5 | **Structured logging** with request ids | Debugging production failures needs correlated logs | JSON logs in production; `x-request-id` on responses |

## M2: Account lifecycle ✅

| # | Item | Why | Acceptance |
|---|---|---|---|
| 2.1 | **Email provider abstraction** (Resend over REST, console in development) | Prerequisite for 2.2 and 2.3 | Without a key, emails are logged and the UI says so |
| 2.2 | **Password reset** with single-use, hashed, 1-hour tokens | Email accounts can't currently recover access | Request → email → reset → all sessions revoked; no user enumeration; tested |
| 2.3 | **Email verification** | Needed before using email for anything important | Verify link sets `email_verified_at`; banner until verified; GitHub-verified emails count |
| 2.4 | **Data export** (GDPR-style JSON download) | Users own their data; trust signal | One-click export of profile, projects, analyses and analytics aggregates; no secrets |

## M3: Keep portfolios fresh ✅

| # | Item | Why | Acceptance |
|---|---|---|---|
| 3.1 | **Scheduled re-sync** (Inngest cron, daily) for connected accounts | The portfolio goes stale the day after publishing | Cron fans out one idempotent sync job per account; skips recently synced accounts |
| 3.2 | **"Repository changed since analysis" detection** | Users don't know when a case study is out of date | Project editor and list show a badge when `pushed_at` is newer than the analysis, with one-click re-analysis |

## M4: UX & accessibility polish ✅

| # | Item | Why | Acceptance |
|---|---|---|---|
| 4.1 | **Automated accessibility checks** (axe-core in E2E) on key pages | Spec requires accessible contrast and keyboard navigation | No serious or critical axe violations on marketing, auth, dashboard and public pages |
| 4.2 | **Drag-and-drop ordering** for projects and portfolio sections (pointer + keyboard) | Up/down buttons are tedious for long lists | Reorder by dragging; arrow-button fallback kept for keyboard users |

## M5: Growth features ⏳ / 🔒

| # | Item | Status | Notes |
|---|---|---|---|
| 5.1 | Custom domains | 🔒 | Needs a Vercel API token and project id: domain verification, then host-based routing in `proxy.ts` to `/u/[username]`. The schema already has `portfolios.custom_domain` |
| 5.2 | Real-credential smoke test of the GitHub and Claude paths | 🔒 | Needs a GitHub OAuth app and an Anthropic key in a staging environment; run the checklist in `docs/OPERATIONS.md` |
| 5.3 | Multiple portfolio layouts | ⏳ | Theme system already scoped (`pf-light`/`pf-dark`); add layout variants |
| 5.4 | Billing (Pro plan) | ⏳ | Only once Pro features exist; Stripe Checkout + webhooks |

---

## Engineering principles for this work
- Every milestone lands with tests; `typecheck`, `lint`, `test` and `test:e2e` stay green.
- No new infrastructure unless it removes a real risk: the rate limiter uses Postgres, not Redis.
- Integrations degrade gracefully and say so in the UI. Nothing pretends to have worked.

---

## Delivery notes (M1–M4)

What the work turned up beyond the original plan:

- **Security fixes found along the way.**
  - Screenshot and avatar URLs accepted any string through the API, so a user could embed an external tracking pixel on their public page. They're now restricted to Buildfolio storage and GitHub avatars (`imageUrl` schema), which also keeps the CSP `img-src` tight.
  - Non-UUID `[id]` route parameters reached Postgres and produced 500s. They now return 404 before any query.
- **A regression caught by the new tests.** The first version of batched technology upserts kept the *last* spelling of a duplicate ("react" over "React"). Fixed: the first spelling wins, and there's a test for it.
- **Accessibility fixes from axe.**
  - The subtle-text token failed AA contrast in both themes and was raised.
  - Light-theme status colours were darkened.
  - New `accent-text` token for text on tinted accent surfaces. On public portfolios it's derived from the user's accent (via `color-mix`), so any accent colour stays readable.
  - `<ol>` lists had `<div>` children.
  - Progress bars had no accessible names.
  - Two buttons had labels that didn't match their visible text.
  - White text on the dark-theme danger button was too low-contrast.
- **CSP trade-off.** A nonce-based CSP requires dynamic rendering, so marketing pages are no longer statically prerendered. That's acceptable at current scale; revisit with Next's SRI support if marketing traffic grows.
