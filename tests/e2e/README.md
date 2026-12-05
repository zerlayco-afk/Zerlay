# End-to-end tests

Browser and database checks for the whole app (about 285 checks). They run against a production build on port 3100 and a **disposable** local Postgres; they delete users and other rows, so never point them at a real database.

| Suite | Covers |
|---|---|
| `e2e2` | Landing, auth, tasks, projects, coach, store, admin, billing (sandbox) |
| `s2` | Onboarding and row level security |
| `s3` | Execution mode, focus timer XP, AI fallbacks |
| `s4` | Gamification: achievements, challenges, competitions |
| `s5` | Payments: providers, webhooks, prepaid plans |
| `s6` | Analytics, admin, cron jobs, landing |
| `s7` | Time-based XP: verified focus, task focus targets |
| `s8` | Demo accounts, Streak Freeze, Focus Bet, standings, coach |

```bash
npm run build
```

```bash
TEST_PSQL="psql -h 127.0.0.1 -p 5433 -U postgres zerlay" bash tests/e2e/run-all.sh
```

Run one suite with `bash tests/e2e/run-all.sh s7`. Output for each suite is written to `$TEST_LOG_DIR` (default `/tmp`). Requires the `playwright` package with Chromium.
