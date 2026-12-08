-- Study tools, part 2: an optional time limit for practice tests, and topics / level / minutes per day for exams.
-- Additive only (new nullable or defaulted columns). New question types (true/false, written) and question topics
-- live inside practice_tests.questions (jsonb), so old tests stay valid unchanged.
-- Rollback: supabase/rollback/020_study_v2.down.sql

alter table practice_tests add column if not exists time_limit_min integer check (time_limit_min between 1 and 180);

alter table exams add column if not exists topics jsonb not null default '[]'::jsonb check (jsonb_typeof(topics) = 'array' and jsonb_array_length(topics) <= 30);
alter table exams add column if not exists level text not null default 'some' check (level in ('new', 'some', 'confident'));
alter table exams add column if not exists minutes_per_day integer not null default 45 check (minutes_per_day between 10 and 300);

-- Tests built from pasted text or a PDF without AI (term extraction) are labelled 'text'.
alter table practice_tests drop constraint if exists practice_tests_source_check;
alter table practice_tests add constraint practice_tests_source_check check (source in ('ai', 'deck', 'text'));

-- An attempt whose questions are all written answers waiting for self-check has nothing auto-scored (total 0).
alter table practice_attempts drop constraint if exists practice_attempts_check;
alter table practice_attempts add constraint practice_attempts_check check (total >= 0 and score <= total);
