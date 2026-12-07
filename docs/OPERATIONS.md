# Operations

## Daily jobs

`vercel.json` runs `GET /api/cron/daily` once a day (05:17 UTC). Vercel sends `Authorization: Bearer $CRON_SECRET`. Without `CRON_SECRET` the endpoint returns 503, and a wrong token returns 401. Each run is logged in `cron_runs`, and the last run shows in `/admin` (Integrations).

| Job | What it does |
| --- | --- |
| expireOrders | Pending checkouts older than 24 h become `expired`. |
| endPrepaidPlans | Prepaid plans past their end date are marked `expired` and the user is notified. Access already stops at the end date even if the job doesn't run. |
| renewalReminders | Notification plus email 3 days before a prepaid plan ends, once per period. |
| taskReminders | Deadline and overdue notifications for users active in the last 30 days. These are also created whenever the user opens the app. |
| weeklyEmails | Mondays only: last week's summary to users with *Weekly summary* on, a verified email and activity in the last 30 days. Each user gets one per week; nothing is sent without Resend. |
| cleanup | Removes expired sessions, old auth tokens and old rate-limit rows. |

Run it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://zerlay.co/api/cron/daily
```

Add `?weekly=force` to send the weekly summary on a day other than Monday. Each user still gets at most one per week.

The job handles up to 500 users per step per run. Beyond a few thousand active users, run it more often or move the email step to a queue.

## Monitoring

- `/admin` overview: DAU/WAU/MAU, day-1 and week-1 retention, feature usage, verified revenue, AI cost, integration status, last cron run.
- `/admin → AI usage`: requests, tokens, cost per day and per request type, error log, top users by cost.
- `/admin → Payments`: provider status, orders, the notification log (including rejected notifications) and refunds.
- Vercel → Logs: server errors are logged with prefixes such as `[payments]`, `[cron]`, `[email]` and `[checkout]`.

## Backups

- **Supabase:** daily backups are included on paid plans (Pro: 7 days; point-in-time recovery is an add-on). The Free plan has no automatic backups, so before launch either upgrade or export regularly:
  ```bash
  pg_dump "$DATABASE_URL" --no-owner --format=custom -f zerlay-$(date +%F).dump
  ```
  Store dumps somewhere private and encrypted. They contain personal data.
- Restore a dump into a fresh database with `pg_restore --no-owner -d "$NEW_DATABASE_URL" zerlay-YYYY-MM-DD.dump`.
- Test a restore at least once before launch.

## Estimated running costs

These are list prices as published by each vendor (check them before deciding; they change). They are estimates, not quotes.

| Service | Starting point | Notes |
| --- | --- | --- |
| Vercel | Hobby: free (non-commercial use only). Pro: about $20/month per member | A paid product needs Pro under Vercel's terms. Pro also allows more frequent cron jobs. |
| Supabase | Free (500 MB database, pauses after inactivity). Pro: about $25/month | Pro is recommended for production: no pausing, daily backups. |
| Resend | Free: 3,000 emails/month (100/day). Pro: about $20/month | Weekly summaries plus reminders: roughly 5–6 emails per active user per month. |
| Anthropic API | Pay per token. Opus-class model about $4 / $20 per million input/output tokens; Sonnet 5.5 about $2 / $10; Haiku 5.5 about $0.10 / $0.50 | The app logs exact token counts and cost per request. A typical coach request is roughly 1–3k input and 0.5–1k output tokens, so about $0.01–$0.03 on Opus. Switch `AI_MODEL` to a cheaper model to cut this. |
| Epoint / PASHA Bank | Per-transaction fees set in the merchant agreement | Not published. Get them in writing during onboarding. |
| Domain (zerlay.co) | Registrar renewal, yearly | |

**Example:** 1,000 monthly active users, 30% using the coach daily at Free-plan limits, on Opus: up to about 1,000 × 0.3 × 5 × 30 = 45,000 requests/month. At about $0.02 each that's about $900/month. That is why AI quotas are per plan and the model is configurable. On Haiku the same load is about $25/month. Check real numbers in `/admin → AI usage`.

## Incident checklist

- **Payments failing:** check `/admin → Payments` (provider status and notification log), then the provider's merchant portal. Plans never activate without a verified notification, so a broken notification URL shows up as orders stuck in `pending`.
- **AI errors:** check `/admin → AI usage → Recent errors`. While the API is down the coach falls back to the offline planner, and quota is refunded for failed requests.
- **Emails not arriving:** check the Resend dashboard and domain DNS (SPF/DKIM).

## Sign in with Google

Off until both keys are set; with them missing the button is not shown at all.

**Who sets it up.** The Google Cloud project and the OAuth consent screen are created under Google Cloud's terms, which require an adult. A parent, guardian or adult business representative creates them; the developer only receives the two values below and puts them in the server's environment variables (never in chat, never in the repository).

**Steps (adult account holder).**
1. Google Cloud console → create a project → *APIs & Services* → *OAuth consent screen*: app name ZERLAY, support email, scopes `openid`, `email`, `profile`. While in *Testing*, only the listed test users can sign in.
2. *Credentials* → *Create credentials* → *OAuth client ID* → type *Web application*.
3. *Authorized redirect URIs*: `<APP_URL>/api/auth/google/callback`, exactly, one per environment (for example the test service and, later, production).
4. Copy the client ID and client secret into the service's environment variables.

**Environment variables (server only).**

| Variable | Notes |
|---|---|
| `GOOGLE_CLIENT_ID` | From the OAuth client. |
| `GOOGLE_CLIENT_SECRET` | Secret. Never `NEXT_PUBLIC_`, never committed. |
| `APP_URL` | Must match the redirect URI's origin. |

`GOOGLE_TEST_ENDPOINTS`, `GOOGLE_AUTH_URL` and `GOOGLE_TOKEN_URL` exist only for the local e2e suite (a fake Google). They are ignored on Render, Netlify and Vercel production.

**How it works.** Authorization code flow with PKCE (S256), `state` and `nonce` kept in a 10-minute, single-use, httpOnly cookie. The code is exchanged server to server; the ID token's `iss`, `aud`/`azp`, `exp`, `iat`, `nonce`, `sub` and `email_verified` are checked before any session is created. Accounts are linked by Google's `sub` (table `user_identities`, migration 014).

**Existing emails.** Verified email → linked automatically. Unverified email → linked, marked verified, its password removed, every other session ended and pending email links cancelled (protects against someone registering the address before its owner). New email → new account without a password; the owner can add one with "Forgot password?" (needs email sending).

**Rollback.** `supabase/rollback/014_google_identities.down.sql` (run by hand; read its notes first: Google-only accounts then need "Forgot password?").
