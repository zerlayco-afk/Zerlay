# ZERLAY platform plan (study features, classroom, plans)

Status as of branch `feature/study`. "Done" means built **and** covered by tests that pass. Anything else is listed as not started or waiting for a decision.

## 1. Audit: what already exists

| Area | Status | Where |
|---|---|---|
| Accounts, sessions, email verification, password reset | Done | `lib/server/auth*`, e2e2 |
| Google sign-in | Done on `feature/google-auth` (not merged) | s10 |
| Tasks, projects, goals, focus timer with server-verified XP, XP ledger | Done | s2–s8 |
| AI coach (Anthropic, server only, daily limits per plan, labelled offline planner when no key) | Done | `lib/server/ai.ts`, `logAi` |
| Store, challenges, leaderboard, galaxy | Done | s4, s9 |
| Plans Free / Silver / Gold / Diamond with backend checks | Done (config in `lib/server/config.ts`, checks in `lib/server/entitlements.ts`) | s5 |
| Payments | Epoint / PASHA adapters exist but are **off** until a registered adult business representative completes merchant onboarding. Sandbox only in tests. | `docs/PAYMENTS*.md` |
| Languages en / ru / az | Done on `feature/i18n`, included in this branch (drafts need native-speaker review) | i18n check |
| Landing demos (assistant, dashboard preview, focus timer, `/demo/tour`) | Work in the browser and are labelled as demos | polish |
| RLS | On for every table, no policies: the browser never talks to the database, the server connects as owner | migrations |

## 2. Built in this branch: smart flashcards (phase 3)

- Decks and cards, bulk paste (`question - answer`, tab or `;`), edit, delete.
- Spaced repetition (`lib/study/srs.ts`, SM-2 variant with Again / Hard / Good / Easy). The schedule is computed on the server only, in a transaction with a row lock; the browser sends just the grade.
- Forgotten cards come back in 10 minutes; review history in `flashcard_reviews`; today / week / streak stats in the user's time zone.
- Fair-use caps (100 decks, 1000 cards per deck), not plan limits. Flashcards do not award XP (no change to the XP ledger).
- Migration `015_flashcards.sql` only adds tables; rollback in `supabase/rollback/015_flashcards.down.sql`.
- Tests: unit `tests/unit/srs.test.ts`, e2e `tests/e2e/s11.js` (including isolation between two users).

## 3. Not started: needs a decision first

| Item | Why it waits |
|---|---|
| AI tutor, AI practice tests, AI flashcard generation, notes generator | Need an `ANTHROPIC_API_KEY` on the server. Without it they can only run in a clearly labelled offline mode. All calls would go through `lib/server/ai.ts` (limits, logging, cost). |
| Exam prep mode, study calendar | Can be built on flashcards + tasks without new decisions; planned next. |
| ZERLAY Classroom (teacher / student, 6-digit codes, assignments, analytics) | Involves minors. Needs: parental consent flow, a teacher role, what teachers may see (never private AI chats), data retention. A parent/guardian or adult school representative and a legal review are required before real students use it. |
| Parent portal | Same consent design as Classroom. |
| Study leagues | Can reuse the leaderboard (opt-out via public profile); decide whether it ranks study time or XP. |
| Plan redesign and ZERLAY EDU | Changing plans, prices or permissions needs the owner's approval. Checkout stays in "coming soon" until payments are verified; successful payments are never simulated. |

## 4. Order of work (each step: tests, build, separate commit, no merge to `main` without approval)

1. ✅ Flashcards with spaced repetition.
2. Exam prep mode (exam date → daily card and task plan) and study calendar.
3. AI study tools (after the key decision), with per-plan limits in config.
4. Classroom + parent portal (after the consent design is approved).
5. Plan redesign / EDU (after approval of prices and features).
6. Merge order of open branches: `feature/study` already contains `feature/polish`, which contains `feature/i18n`. `feature/google-auth` is based on `main` and conflicts only in three pages (resolved in a trial merge). Merging needs an explicit "yes".
