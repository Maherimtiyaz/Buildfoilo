# Operations runbook

## Environments

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL`, `APP_URL`, `ENCRYPTION_KEY` | yes | Database, public URL, token encryption key (32 bytes, base64) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | for real use | GitHub OAuth App |
| `DATABASE_POOL_MAX` | optional | Connections per instance (default 3 behind a pooler, 2 direct). Use Supabase's **transaction pooler** URL in production |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_DRAFT_MODEL`, `ANTHROPIC_MODEL` | for AI | Draft tier (default Sonnet 5.5) for bulk work; quality tier (default Opus 5.5) for explicit regenerations |
| `AI_MONTHLY_ANALYSES`, `AI_MONTHLY_SECTION_REWRITES` | recommended | Per-user monthly quotas: worst-case spend ≈ users × quota × cost per call |
| `AI_MAX_CONCURRENCY`, `AI_INSTANCE_CONCURRENCY` | recommended | Global (Inngest) and per-instance caps on concurrent AI work; size to your Anthropic rate-limit tier |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | recommended | Durable background jobs + daily cron |
| `CRON_SECRET` | if no Inngest | Authenticates Vercel Cron → `/api/cron/daily` |
| `RESEND_API_KEY`, `EMAIL_FROM` | for email | Password reset and verification emails |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | on Vercel | Image uploads |

**Rotating `ENCRYPTION_KEY`** makes stored GitHub tokens unreadable. Users then see "reconnect GitHub" on their next sync. There's no data loss, but plan it.

## Scheduled work
- **With Inngest:** the `daily-maintenance` function runs at 03:17 UTC. It queues a sync for every account not synced in 20 hours (oldest first, at most 50 per run) and purges expired sessions, auth tokens and rate-limit counters.
- **Without Inngest:** `vercel.json` schedules `GET /api/cron/daily` at the same time. Set `CRON_SECRET` in Vercel (Vercel sends it as a bearer token). The route runs syncs sequentially for up to about 4 minutes; anything left stays pending for the next run.

## Health and logs
- `GET /api/health` reports database reachability and which integrations are active.
- Production logs are JSON lines: `{"level","event","time",…}`. Every response carries `x-request-id`, and 500 responses include its first 8 characters as `ref …` so a user report can be matched to the log line.
- Useful events: `api.unhandled_error`, `job.failed`, `oauth.callback_failed`, `email.send_failed`, `rate_limit.db_unavailable` (should never appear; it means the shared limiter fell back to memory), `maintenance.daily`, `auth.account_throttled` (alert on spikes), `ai.usage` (tokens per call: sum for spend), `db.direct_connection_in_production`.
- **AI spend:** `select date_trunc('day', analyzed_at), model, sum(input_tokens), sum(output_tokens) from project_analyses group by 1, 2 order by 1 desc;`

## Common issues
| Symptom | Likely cause | Action |
|---|---|---|
| Analyses stuck at "Queued" | No worker: Inngest not receiving events, or an inline job killed by a timeout | Check the Inngest dashboard; jobs stuck in `processing` are failed automatically after 15 minutes and can be re-run |
| "GitHub authorization is no longer valid" | User revoked the app on GitHub | User reconnects in Settings |
| Repeated "GitHub rate limit reached" | Large accounts syncing at once | Jobs retry after the reset time automatically |
| Users don't receive reset emails | `RESEND_API_KEY` unset or the domain isn't verified in Resend | Check `email.send_failed` and `email.not_sent_no_provider` logs |
| Uploads fail on Vercel | Supabase Storage not configured | Set the Supabase variables; the bucket must be public |

## Real-credential smoke test (run once per new environment)

Automated tests mock GitHub and Claude. Before launch, run this by hand in staging with real keys:

1. Sign up with email → receive the verification email → the link marks the address verified.
2. Request a password reset → the email arrives → the reset signs out other sessions.
3. Connect GitHub (public only) → the scope shown on GitHub's consent screen is `read:user user:email` → repositories appear.
4. Connect again with "Include private repositories" → private repositories appear with the Private badge.
5. Analyze one small and one large repository → both complete. Check the case studies for invented facts: users, revenue, metrics, team size.
6. Edit a section, regenerate the case study → your text is kept and a suggestion is shown.
7. Draft release notes for a repository with releases.
8. Publish the portfolio → open `/@username` signed out → share preview (OG image) renders.
9. Disconnect GitHub → the grant is gone at github.com/settings/applications.
10. Trigger `/api/cron/daily` (or the Inngest function) → `maintenance.daily` logged.
