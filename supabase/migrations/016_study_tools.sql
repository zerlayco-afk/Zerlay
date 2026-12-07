-- Study tools: notes, practice tests (with server-side answers), attempts, private tutor chat, exams.
-- Additive only: five new tables. Rollback: supabase/rollback/016_study_tools.down.sql
create table if not exists study_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  source_text text not null default '' check (char_length(source_text) <= 20000),
  summary     text not null default '' check (char_length(summary) <= 4000),
  key_points  jsonb not null default '[]',
  terms       jsonb not null default '[]',
  source      text not null check (source in ('ai','offline')),
  created_at  timestamptz not null default now()
);
create index if not exists study_notes_user on study_notes (user_id, created_at desc);

-- Questions keep their answers here; the browser only ever receives prompts and options.
create table if not exists practice_tests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  subject     text not null default '' check (char_length(subject) <= 60),
  source      text not null check (source in ('ai','deck')),
  questions   jsonb not null,
  created_at  timestamptz not null default now()
);
create index if not exists practice_tests_user on practice_tests (user_id, created_at desc);

create table if not exists practice_attempts (
  id           uuid primary key default gen_random_uuid(),
  test_id      uuid not null references practice_tests(id) on delete cascade,
  user_id      uuid not null references users(id) on delete cascade,
  answers      jsonb not null,
  results      jsonb not null,
  score        int not null check (score >= 0),
  total        int not null check (total > 0 and score <= total),
  graded_by    text not null check (graded_by in ('ai','match')),
  finished_at  timestamptz not null default now()
);
create index if not exists practice_attempts_user on practice_attempts (user_id, finished_at desc);
create index if not exists practice_attempts_test on practice_attempts (test_id, finished_at desc);

-- Private to the student: never shown to teachers or parents.
create table if not exists tutor_messages (
  id          bigserial primary key,
  user_id     uuid not null references users(id) on delete cascade,
  subject     text not null default '' check (char_length(subject) <= 60),
  role        text not null check (role in ('user','assistant')),
  content     text not null check (char_length(content) <= 8000),
  source      text not null check (source in ('ai','offline')),
  created_at  timestamptz not null default now()
);
create index if not exists tutor_messages_user on tutor_messages (user_id, id desc);

create table if not exists exams (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  subject     text not null default '' check (char_length(subject) <= 60),
  exam_date   date not null,
  deck_id     uuid references flashcard_decks(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists exams_user on exams (user_id, exam_date);

alter table study_notes enable row level security;
alter table practice_tests enable row level security;
alter table practice_attempts enable row level security;
alter table tutor_messages enable row level security;
alter table exams enable row level security;
