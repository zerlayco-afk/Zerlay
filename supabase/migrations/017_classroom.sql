-- ZERLAY Classroom with teacher control. Additive: three new tables and nullable columns on existing tables.
-- Rollback: supabase/rollback/017_classroom.down.sql
-- Rules enforced in the server code: a teacher approves every join request and can remove students;
-- teachers see assignment progress only (never tutor chats, personal tasks, notes or decks).

create table if not exists classes (
  id           uuid primary key default gen_random_uuid(),
  teacher_id   uuid not null references users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  subject      text not null default '' check (char_length(subject) <= 60),
  code         char(6) not null unique check (code ~ '^[0-9]{6}$'),
  joining_open boolean not null default true,
  archived_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists classes_teacher on classes (teacher_id, created_at desc);

create table if not exists class_members (
  class_id    uuid not null references classes(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  status      text not null check (status in ('pending','active')),
  requested_at timestamptz not null default now(),
  approved_at  timestamptz,
  primary key (class_id, user_id)
);
create index if not exists class_members_user on class_members (user_id);

create table if not exists class_assignments (
  id              uuid primary key default gen_random_uuid(),
  class_id        uuid not null references classes(id) on delete cascade,
  kind            text not null check (kind in ('task','deck','test')),
  title           text not null check (char_length(title) between 1 and 120),
  instructions    text not null default '' check (char_length(instructions) <= 1000),
  due_date        date,
  estimate_min    int check (estimate_min between 5 and 480),
  source_deck_id  uuid references flashcard_decks(id) on delete set null,
  test_id         uuid references practice_tests(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists class_assignments_class on class_assignments (class_id, created_at desc);

-- Each student gets their own copy: a task in their task list, or a copy of the deck (their reviews stay theirs).
alter table tasks add column if not exists assignment_id uuid references class_assignments(id) on delete set null;
alter table flashcard_decks add column if not exists assignment_id uuid references class_assignments(id) on delete set null;
alter table practice_attempts add column if not exists assignment_id uuid references class_assignments(id) on delete set null;
create unique index if not exists tasks_assignment on tasks (assignment_id, user_id) where assignment_id is not null;
create unique index if not exists flashcard_decks_assignment on flashcard_decks (assignment_id, user_id) where assignment_id is not null;

alter table classes enable row level security;
alter table class_members enable row level security;
alter table class_assignments enable row level security;
