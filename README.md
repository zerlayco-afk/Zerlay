# ZERLAY

**ZERO DELAY. REAL PROGRESS.** Other apps help you plan. ZERLAY helps you execute.

An AI productivity platform with:
- onboarding, tasks and projects
- an AI accountability coach
- Smart Execution Mode and Focus Mode
- XP, levels, achievements, streaks and challenges (individual and community)
- a rewards store, social leaderboards and "your place among all users"
- more ways to use XP: Streak Freeze and weekly Focus Bets
- a one-click live demo (a real, temporary account with sample data)
- analytics, notifications and email
- prepaid subscriptions through Azerbaijani payment providers
- an admin panel with AI-cost, payment and engagement monitoring

**Stack:** Next.js 15 (App Router, server actions), React 19, TypeScript, Tailwind CSS 4, PostgreSQL (Supabase-compatible) via `postgres`, Zod, Anthropic SDK (Claude), Resend (email, REST), Epoint / PASHA Bank / Stripe adapters, three.js (landing-page 3D logo).

## Quick start (local)

```bash
npm install
cp .env.example .env.local        # set DATABASE_URL at minimum
DATABASE_URL=... node scripts/migrate.mjs
npm run dev
```

Open http://localhost:3000 and create an account at `/signup`. You'll go through onboarding, which you can skip. To make yourself admin, put your email in `ADMIN_EMAILS` before signing up, or run `DATABASE_URL=... node scripts/make-admin.mjs you@example.com`.

To try paid plans without real money, set `PAYMENT_PROVIDER=sandbox` and `PAYMENT_SANDBOX_SECRET=<32 random chars>` (see [docs/PAYMENTS.md](docs/PAYMENTS.md)).

## What's where

| Area | Route | Code |
| --- | --- | --- |
| Landing page | `/` | `components/sections/*` |
| Auth | `/signup` `/login` `/forgot-password` `/reset-password` `/verify-email` | `lib/server/auth.ts`, `lib/actions/auth.ts` |
| Onboarding (goals, challenges, schedule, priorities, preferences) | `/onboarding` | `lib/onboarding.ts`, `lib/actions/onboarding.ts` |
| Dashboard (customisable widgets) | `/app` | `app/app/page.tsx` |
| Tasks, subtasks, recurrence, sorting, filters | `/app/tasks` | `lib/server/tasks.ts`, `lib/actions/tasks.ts` |
| Projects (completion XP, reopen) | `/app/projects` | same |
| AI coach: breakdown with dependencies, priorities, daily plan, weekly review | `/app/coach` | `lib/server/ai.ts`, `lib/actions/coach.ts` |
| Smart Execution Mode (all plans; adaptive replanning on Gold) | `/app/execute/[taskId]` | `components/app/focus/ExecutionView.tsx` |
| Focus Mode (intervals, sound, XP with limits) | `/app/focus` | `lib/actions/focus.ts` |
| Challenges (individual and community) | `/app/challenges` | `lib/actions/challenges.ts` |
| Rewards store, inventory, purchase history | `/app/store` | `lib/actions/store.ts` |
| Leaderboards, friends, competitions | `/app/leaderboard` | `lib/server/social.ts` |
| Analytics (XP per day/week/month, projects, calendar, weekly and monthly reports) | `/app/analytics` | `lib/server/analytics.ts` |
| Profile, achievements, level history, XP history | `/app/profile`, `/app/xp`, `/u/[username]` | `lib/server/profile.ts` |
| Notifications | bell menu, `/app/notifications` | `lib/server/notify.ts`, `lib/server/reminders.ts` |
| Settings (account, theme, personalization, email preferences) | `/app/settings` | `lib/actions/profile.ts` |
| Pricing and subscription | `/pricing`, `/app/billing` | `lib/server/payments/*`, `lib/actions/billing.ts` |
| Payment notifications | `POST /api/payments/[provider]` | `app/api/payments/[provider]/route.ts` |
| Test-mode checkout | `/pay/sandbox/[orderId]` | `app/pay/sandbox/*` |
| Stripe webhook (optional) | `POST /api/stripe/webhook` | `app/api/stripe/webhook/route.ts` |
| Daily jobs | `GET /api/cron/daily` | `lib/server/cron.ts`, `vercel.json` |
| Admin | `/admin` | `app/admin/page.tsx`, `lib/actions/admin.ts` |

The admin panel has tabs for overview (DAU/MAU, retention, feature usage, revenue), users, challenges, achievements, rewards, payments, AI usage, config, reports and the audit log.

**Rules engine:** `lib/server/engine.ts` handles XP, levels, streaks, daily and weekly bonuses, project and focus XP, achievements and challenge progress.
**Configuration defaults:** `lib/server/config.ts` holds plans, USD and local prices, AI quotas, XP rules and levels. Admins override them in `/admin → XP, levels & plans`, and the overrides are stored in `app_config`.

## Database

Plain SQL migrations live in `supabase/migrations/`. `node scripts/migrate.mjs` applies them in order and records each one in `schema_migrations`. They run unchanged on Supabase Postgres. `npm start` runs this first, so a deploy applies any new migration automatically (already-applied files are skipped).

| File | Contents |
| --- | --- |
| `001_waitlist.sql` | landing-page waitlist |
| `002_app.sql` | core tables, constraints, indexes |
| `003_catalog.sql` | achievements, store items, challenges (idempotent) |
| `004_tier_themes.sql`, `005_focus_prefs.sql` | plan themes, focus preferences |
| `006_platform.sql` | onboarding, email preferences, project completion, payment orders/events, AI request log, **row-level security on every table** |
| `007_gamification.sql` | brief achievements, focus/project/community challenges, store level requirements |
| `008_prepaid.sql` | prepaid periods and refunds |
| `009_ops.sql` | scheduled-job log, weekly-email bookkeeping |
| `010_task_focus.sql` | time-based XP: verified focus sessions, task focus targets |
| `011_xp_uses_demo.sql` | Streak Freeze count, Focus Bets, demo-account flags |

Authentication is ZERLAY's own: scrypt password hashes and hashed session tokens in `httpOnly` cookies, stored in the same Postgres. You only need Supabase's database, not Supabase Auth. RLS is enabled with no public policies, so Supabase's public REST API (anon/authenticated keys) can't read or write any table. The app connects with the server-side database role and scopes every query to the signed-in user.

## Security and fairness rules (enforced on the server)

- **XP is server-side only.** Amounts come from server config. Every grant goes through `awardXp` with a unique `(user_id, ref_key)`, so a reward can't be granted twice (e.g. `focus:<session>`, `project:<id>`, `ach:<id>`). Every change is in `xp_transactions`.
- **Anti-farming:**
  - **XP is time-based.** XP comes from finished focus sessions, never from ticking tasks. A session pays by its length: 10 min = 10 XP, 25 = 15, 60 = 25, 90 = 35, 120 = 45 (tiers editable in Admin → Config), and only when the full timer ran.
  - **Verified on the server** (`finishFocusSession` in `lib/server/engine.ts`): elapsed time is `now() - started_at - paused time` from the database clock, so the browser countdown, devtools and the device clock can't change it. The automatic completion at zero asks the server to finish only if the time is really up; otherwise the server refuses and says how long is left. Ending early logs the time without XP; cancelling logs nothing.
  - **Paid once:** the session row is locked (`for update`), the user row is locked, and the ledger key `focus:<session>` is unique. Two tabs or replays can't claim it twice.
  - **Leaving the page:** the timer runs on the server. The session completes on the next app page the user opens (a floating timer shows it everywhere), and the daily job settles sessions nobody came back to, with a notification.
  - **Tasks** count toward the streak, daily/weekly bonuses, achievements and challenges once focus sessions on them cover 80% of their focus target (10/25/45 min by difficulty, or the AI coach's longer estimate). Project XP needs 3+ such tasks and is limited per day.
  - Migration `010_task_focus.sql` adds `tasks.ai_target_min`, `tasks.focus_verified`, `focus_sessions.verified` and `focus_sessions.xp`.
  - Focus XP needs a server-timed session of 20+ minutes (planned and actual) and is limited per day.
  - Reopening never re-awards XP.
- **Spending XP** (`lib/actions/xpuses.ts`): a Streak Freeze (default 150 XP, hold up to 2) is used automatically when one missed day would break the streak. A Focus Bet stakes 50–300 XP on 3–20 finished 10+ minute focus sessions this week (Monday to Sunday, user's timezone); only sessions finished after the bet count. Win: the stake comes back plus the same again; miss: the stake is gone (settled by the daily job). Stakes, refunds and winnings are ledger entries marked non-competitive, so they never move leaderboards. Prices and limits are in Admin → Config.
- **Demo accounts** (`/demo`, `lib/server/demo.ts`): one click creates a real account with a week of sample data, written through the same ledger. It expires after 24 hours (deleted by the daily job), never appears on leaderboards, search, public profiles or in "your place" totals, and can't start a payment. Rate limited per IP; at most 500 active.
- **No negative balances** (database check plus a conditional update). Purchases run in one locked transaction, with level requirements checked on the server.
- **Leaderboards** count only competitive XP. Purchases, admin adjustments and subscriptions never add XP.
- **Entitlements** (AI quotas, project limits, analytics range, plan features) are checked in server actions. AI quota is taken atomically before each request and refunded on failure. Every AI request is logged with tokens and cost.
- **Payments:**
  - Card data never touches ZERLAY: customers pay on the provider's hosted page.
  - Plans activate only from a signature-verified server notification whose order, amount and currency match the stored order.
  - Notifications are processed once.
  - The browser redirect never activates anything.
  - Details are in [docs/PAYMENTS.md](docs/PAYMENTS.md).
- **Secrets** live only in server environment variables. Nothing secret is prefixed `NEXT_PUBLIC_`.
- **Admin:** every admin page and action checks `role = 'admin'` on the server, and actions are written to `admin_audit`.
- **Rate limits** on sign-up, login, password reset, AI, checkout, friend requests and reports.

## Integrations

| Integration | Env vars | Without it |
| --- | --- | --- |
| PostgreSQL | `DATABASE_URL` | Required |
| Claude (AI coach) | `ANTHROPIC_API_KEY`, optional `AI_MODEL` | A clearly labelled offline planner is used, with no cost |
| Google Gemini (alternative AI service) | `GEMINI_API_KEY`, optional `GEMINI_MODEL`, `GEMINI_MODEL_FAST`, `AI_PROVIDER=gemini` when both keys are set | Same offline planner. An adult must check the Gemini API terms (age rules, free-tier data use) before turning it on |
| Email (Resend) | `RESEND_API_KEY`, `EMAIL_FROM` | No verification, reset, reminder or weekly emails. **Required before launch** |
| Payments | `PAYMENT_PROVIDER` plus provider keys | Paid plans aren't on sale; admins can grant plans |
| Daily jobs | `CRON_SECRET` | `/api/cron/daily` refuses to run; in-app reminders still appear when users open the app |

## Deploying to Vercel (zerlay.co)

1. Create a Supabase project (or any Postgres 15+). Copy the connection string into `DATABASE_URL` (session pooler, port 5432).
2. Migrations apply automatically on every start (`npm start`). To run them by hand: `DATABASE_URL=... node scripts/migrate.mjs`.
3. Import the GitHub repo into Vercel and add the variables from `.env.example`, including `CRON_SECRET`.
4. `vercel.json` schedules `/api/cron/daily` once a day. Vercel sends the `CRON_SECRET` automatically.
5. Add the `zerlay.co` domain in Vercel and follow its DNS instructions. Set up the Resend sending domain for zerlay.co.
6. Keep `PAYMENT_PROVIDER` empty (or `sandbox` on preview deployments) until the merchant steps in [docs/PAYMENTS.md](docs/PAYMENTS.md) are done.

Operations, costs and backups are covered in [docs/OPERATIONS.md](docs/OPERATIONS.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | TypeScript check |
| `node scripts/migrate.mjs` | Apply database migrations |
| `node scripts/make-admin.mjs <email>` | Promote a user to admin |
| `npm run build:preview` | Single-file static preview of the landing page (`preview/index.html`) |

## Before launch

- 🔒 **Terms, Privacy Policy and a Refund Policy** must be rewritten for accounts, payments, AI processing and social features. They must name the legal seller and be reviewed by a lawyer or the business's adult legal representative. The current pages only cover the old waitlist.
- Configure email (needed for password reset in production).
- Set `ANTHROPIC_API_KEY` and review AI costs against plan quotas (`/admin → AI usage`).
- Complete merchant onboarding and adapter verification (docs/PAYMENTS.md). The founder is under 18, so an adult representative must handle every contract and identity step.
