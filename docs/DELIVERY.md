# ZERLAY: delivery report (3 December 2026)

Status of the "Complete Master Development Prompt" build. Everything listed as working was exercised by an automated browser test against a production build (`next build` + `next start`) and a real PostgreSQL 16 database. Results are in §9.

## 1. Features that work (tested)

- **Landing page:** brand line, "Other apps help you plan. ZERLAY helps you execute.", feature badges showing which plan includes each feature, interactive demo, FAQ that's honest about payment status, CTA to signup/pricing. No horizontal scroll on phones.
- **Auth:** signup, login, logout, password change, reset flow with no account enumeration, email verification links, rate limits, admin by `ADMIN_EMAILS`.
- **Onboarding:** goals, challenges, schedule and working hours, priorities, preferences. Skippable, editable later in Settings. Answers feed the dashboard and the AI context.
- **Tasks and projects:**
  - subtasks, recurrence, priorities, sorting, time spent vs estimate;
  - project completion with XP (≥3 tasks, daily limit, once per project) and reopen (no XP again);
  - completing a task never pays XP; a task counts toward goals, bonuses, achievements and challenges once focus on it reaches 80% of its target (10/25/45 min by difficulty, or the AI coach's longer estimate).
- **Smart Execution Mode** (all plans): objective, progress, "your next step", AI or offline next-step suggestion, add steps, built-in focus timer. Adaptive replanning is Gold.
- **Focus Mode and time-based XP:** server-timed sessions with pause/resume, cancel and end early. XP only when the full timer ran: 10 min +10, 25 +15, 60 +25, 90 +35, 120 +45 (configurable). Completes automatically at zero with a celebration (XP count-up, level progress), on any app page; the daily job settles sessions nobody came back to. Paid once per session (row locks + unique ledger key). **XP & focus** page: total, today, this week, focus time, sessions, level, and the full history with duration and task.
- **AI coach:** task breakdown with dependencies, prioritisation, daily plan with a time-realism check (all plans), weekly review (Silver+). Personalised from onboarding and real stats. Per-plan quotas; every request logged with tokens and cost.
  - Context now includes each task's next unfinished step, tasks that look stuck (open 7+ days or over estimate), the user's most focused hours (last 30 days), 7-day focus pattern, Focus Bet progress and Streak Freezes, and 7 days of conversation. The live model runs at medium effort for better plans.
  - **Offline coach** (no API key, which is the case on the live site today): a timed plan for the rest of the day from real tasks (respects working hours and the light/detailed plan style), prioritisation with reasons, "I'm behind" replanning, week plan sized to recent focus, end-of-day and weekly reviews, recognition of the user's own tasks, procrastination and low-energy replies, and paced multi-week plans for long-term goals ("learn Spanish in 3 months"). One click adds proposed tasks with ordered steps.
- **XP and levels:**
  - server-side, idempotent ledger;
  - high-priority bonus, project XP, focus XP, daily caps;
  - 10 levels (Beginner → Legend) and level history on the profile.
- **Achievements:** all 12 from the brief plus 6 extra (18 total), unlocked automatically from real activity. Admins can create, edit and hide them.
- **Challenges:**
  - 13 individual challenges, including daily, focus-session and project challenges;
  - community challenges that show how many people take part and their combined progress;
  - claim flow and history.
- **Rewards store:** XP prices, level requirements (enforced on the server), plan exclusives, equip/unequip, inventory, purchase history.
- **Leaderboards and friends:** competitive XP only (purchases, admin grants and subscriptions excluded). **Your place among all users** for this week, this month and all time ("#12 of 340", top %, XP to move up a place), also on the dashboard.
- **Using XP:** Streak Freeze (bought with XP, used automatically for a missed day) and weekly Focus Bets (stake XP on a number of focus sessions; double back if reached), alongside the store.
- **Live demo** (`/demo`): one click opens the real app in a temporary account with a week of sample tasks, projects, focus sessions and XP. Everything works; it's deleted after 24 hours and kept out of rankings, search, profiles and payments.
- **Analytics:**
  - tasks, XP per day/week/month and cumulative;
  - project progress, activity calendar heatmap, weekday patterns;
  - weekly report and monthly report (Silver+), breakdowns (Gold), insights (Diamond).
- **Notifications:** in-app deadline, overdue, achievement, level, challenge and subscription notices.
- **Payments (test mode):**
  - provider abstraction;
  - sandbox hosted checkout clearly labelled TEST MODE;
  - signed notifications with amount/currency/order checks;
  - idempotency, failed payments, prepaid extension, upgrade time conversion, downgrade block;
  - admin refunds;
  - payment history with masked card only;
  - notification log including rejected requests.
- **Daily jobs** (`/api/cron/daily`, `CRON_SECRET`): renewal reminders, plan expiry, stale order expiry, task reminders, Monday weekly email (skipped honestly without an email provider), cleanup, run log.
- **Admin:**
  - DAU/WAU/MAU, day-1 and week-1 retention, feature usage, verified revenue;
  - AI usage, cost and errors, top users by cost;
  - payments, achievements, challenges, rewards, XP/levels/plan prices (USD and AZN), users, reports, audit log.
- **Security:**
  - RLS on every table (anon/authenticated roles see nothing);
  - users can't open other users' data (404);
  - non-admins can't reach admin;
  - no secrets in any of the 64 client bundles;
  - no card number or CVV columns anywhere.

## 2. Not finished, not verified, or needing a person

| Item | Status |
| --- | --- |
| 🔒 Merchant onboarding (Epoint / PASHA Bank) | Must be done by a parent/guardian or the adult legal representative of a registered business. See `docs/PAYMENTS.md`. |
| Epoint adapter | Built from Epoint's commonly published API format, but **not verified** (developer.epoint.az blocked automated access). Disabled until `EPOINT_INTEGRATION_VERIFIED=true`. Never tested against Epoint. |
| PASHA Bank adapter | Placeholder that refuses to run. Integration details are only issued after onboarding. |
| Real money flow | Only the sandbox was tested. No live or provider-test payment has been made. |
| Manual refunds (provider portal → admin record) | Not built. API refunds only. |
| Chargebacks | No API; handled in the provider portal. |
| 🔒 Terms, Privacy Policy, Refund Policy | Still the old waitlist-only text. Need rewriting for a paid service and legal review before taking payments. |
| Email delivery | Code paths are tested up to "provider not configured". No real email was sent (no `RESEND_API_KEY`). |
| Real AI responses | Only the offline planner ran here (no `ANTHROPIC_API_KEY`). The live-model code path, structured output and cost logging were not exercised against the API in this build. |
| Languages | English only. There is a language setting, but no translations exist. |
| Native mobile apps | None. The web app works on phones. |
| Deployment | Deployed on Render from `main`. The live app needs `DATABASE_URL` set in Render (Supabase pooler URL); `/api/health` reports whether the database is reachable. |

## 3. Database schema and migrations

PostgreSQL. 11 plain SQL migrations in `supabase/migrations/` (001 waitlist → 011 XP uses and demo accounts). `npm start` applies any that are missing before the server starts. To apply by hand:

```bash
DATABASE_URL=postgres://... node scripts/migrate.mjs
```

Verified on an empty database: all 11 apply in order, seed 17+1 achievements (the brief's 12 + extras), 13 challenges and the store catalog, and leave 0 tables without row-level security. Main tables: users, sessions, tasks, projects, categories, xp_transactions, user_achievements, activity_days, store_items, purchases, equipped_items, challenges, challenge_participants, friendships, competitions, focus_sessions, focus_bets, notifications, ai_usage, ai_messages, ai_requests, subscriptions, payment_orders, payment_events, payments, webhook_events, admin_audit, app_config, cron_runs.

## 4. Environment variables

See `.env.example` (comments explain each one). Minimum to run: `DATABASE_URL`, `APP_URL`, `NEXT_PUBLIC_SITE_URL`, `ADMIN_EMAILS`. For production also: `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `ANTHROPIC_API_KEY`. Payments: `PAYMENT_PROVIDER` plus provider keys (docs/PAYMENTS.md).

## 5. Run locally

```bash
npm install
cp .env.example .env.local
DATABASE_URL=... node scripts/migrate.mjs
npm run dev
```

## 6. GitHub

The project folder is not a git repository yet. From the project folder:

```bash
git init && git add -A && git commit -m "ZERLAY platform"
git remote add origin https://github.com/<account>/zerlay-web.git
git push -u origin main
```

`.env.local` is git-ignored. Never commit real keys.

## 7. Vercel and Supabase

1. Create a Supabase project, copy the session-pooler connection string, and run the migrations against it.
2. Import the GitHub repo into Vercel and add the environment variables.
3. `vercel.json` already schedules the daily job.
4. Add the zerlay.co domain in Vercel and set up the Resend domain.

Vercel's Hobby plan is non-commercial. A paid product needs Pro. Full steps are in `README.md`.

## 8. Payments

See `docs/PAYMENTS.md`: architecture, test mode, Epoint and PASHA Bank go-live steps, the questions to get answered in writing (fees, payouts, foreign cards, recurring limits, refunds, chargebacks), and every step marked 🔒 that an adult representative must complete.

## 9. Test results (production build, PostgreSQL 16, 3 Dec 2026)

| Suite | Checks | Result |
| --- | --- | --- |
| Full regression (auth, tasks, XP, achievements, levels, store, leaderboards, friends, coach, Gold features, Stripe webhook signatures/idempotency, settings, password flows, admin) | 85 | 85 passed |
| Stage 2: onboarding, personalization, email preferences | 13 | 13 passed |
| Stage 3: no task XP, project XP, Execution Mode, next step, focus XP, auto-completion and limits, coach access, sorting | 17 | 17 passed |
| Stage 4: achievements, level history, store level requirement (UI and server), purchase history, community challenges, admin achievements | 23 | 23 passed |
| Stage 5: sandbox checkout, forged/mismatched/unknown/replayed notifications, activation, extension, downgrade block, decline, isolation, upgrade conversion, refunds, revenue | 34 | 34 passed |
| Stage 6–7: landing copy, mobile layout, cron auth and effects, analytics, data isolation, admin monitoring, secret scan | 30 | 30 passed |
| Time-based XP: ticking pays nothing; tier preview; end early and cancel pay nothing; fast-forwarded browser clock refused; auto-completion after refresh with celebration and header update; two tabs paid once; pause excluded; completion on another page; daily job settles and notifies; time capped; XP dashboard and history; isolation between users | 33 | 33 passed |
| Live demo, XP uses, standings, coach: demo account creation (timezone, 24 h expiry, ledger-consistent balance, sample data), demo banner, demo can add tasks, payments blocked for demos; Streak Freeze purchase, cap, ledger entry, streak saved after a missed day with notification; Focus Bet stake, progress, one per week, win on target with non-competitive payout, daily job marks expired bets lost; "your place" card counts every real user and no demos; demos hidden from boards, search and profiles; expired demo deleted with its data; offline coach plan with clock times, light style, next steps, "what next", procrastination, own-task recognition, multi-week goal plan, list vs goal, accepted steps keep their order | 50 | 50 passed |
| Fresh-database migration chain | 11 migrations | all applied, RLS on every table, re-run is a no-op |

TypeScript (`tsc --noEmit`) and `next build` complete without errors. Test scripts live outside the repo (session scratchpad). They aren't part of the codebase yet.

## 10. Security summary

- **Server-side auth:** scrypt passwords and hashed session tokens.
- **Rules on the server:** XP, entitlements and store rules are all enforced on the server; leaderboards are protected from purchases and admin grants.
- **Payments:**
  - activation only from signed notifications whose amount and currency match the stored order;
  - the browser redirect never activates anything;
  - processed once (idempotent);
  - no card data stored (masked card only).
- **Database:** RLS everywhere, admin role checks on the server, audit log.
- **Abuse protection:** rate limits on sign-up, login, reset, AI, checkout, social and reports.
- **Secrets:** server-only environment variables. Scanned: none in client code.

## 11. Operating costs

See `docs/OPERATIONS.md` for a cost table and a worked AI-cost example. The biggest variable cost is the AI model: per-plan quotas and a configurable model keep it bounded. Provider transaction fees aren't public; get them during onboarding.

## 12. Before launch, in order

1. 🔒 An adult representative registers the business and completes merchant onboarding.
2. 🔒 Legal pages are rewritten and reviewed.
3. Set up Supabase (Pro recommended for backups), Vercel Pro, Resend and the Anthropic key.
4. Verify the Epoint adapter with test credentials (docs/PAYMENTS.md §3).
5. Make one small live payment and refund it.
