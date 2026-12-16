# ZERLAY EDU

Schools on ZERLAY: several teachers, higher class limits, a school report and shared class templates.

## How a school gets EDU
1. A teacher account opens **Classes → ZERLAY EDU** (`/app/school`) and creates a school.
   The school gets a free **30-day trial** right away. No card, no payment.
2. The creator becomes the school's **owner** and sees an 8-character invite code.
   Other teacher accounts join with that code (one school per teacher, up to 50 teachers).
3. When the trial ends, nothing is deleted. Classes, students, assignments and templates stay.
   Limits go back to free, and templates can't be applied until access is active again.
4. To continue after the trial, the school arranges it with the ZERLAY team outside the app.
   This means an agreement and an invoice, signed by an adult representative on both sides.
   An admin then extends access in **Admin → Schools** (+30 days, +1 year, or end now). Each change is written to the audit log.

EDU is **not sold online**. There is no checkout and no price in the app ("Price on request").
Online payment for EDU would be a payment change and needs the owner's approval first.
It would also need the adult merchant onboarding described in `docs/PAYMENTS.md`.

## Limits (`lib/server/config.ts`)
| | Free teacher | With EDU |
|---|---|---|
| Active classes per teacher | 3 (`TEACHER_FREE`) | 30 (`TEACHER_EDU`) |
| Active students per class | 40 | 200 |

Existing classes over a limit are always kept. The limit only blocks new classes and new students.

## What each part does
- **School report** (owner only, `/app/school` and `/app/school/export` CSV).
  - One row per active class of the school's teachers: students, assigned tasks done %, homework handed in %, average test score, and focus minutes on assigned tasks in the last 30 days.
  - Class totals only. It never shows a single student's data, or anything students didn't get from a class.
- **Class templates** (`class_templates`).
  - Save a class's tasks and homework from the class page → Assign. Decks and tests are not saved.
  - Due dates are stored as "days after you add it".
  - Shared templates are visible to every teacher of the same school.
  - Applying a template creates the assignments and gives every active student their own task copy, just like assigning by hand.

## Database
Migration `supabase/migrations/027_zerlay_edu.sql` is additive: it creates `schools`, `school_members` and `class_templates`.
Rollback: `supabase/rollback/027_zerlay_edu.down.sql`. It removes only those tables; classes and student work stay.

## Tests
- `tests/e2e/s34.js` covers the full flow:
  - trial;
  - join;
  - limits;
  - templates;
  - report and CSV;
  - access ending;
  - admin extension;
  - leaving;
  - one trial per owner;
  - phone layout.
- `tests/e2e/s18.js` covers the free limits.
