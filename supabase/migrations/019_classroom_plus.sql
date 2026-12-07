-- Classroom, part 2: code expiry, homework with submissions and teacher feedback, announcements, assignment topics.
-- Additive: one new column on classes, two on class_assignments, two new tables, and 'homework' added to the kind check.
-- Rollback: supabase/rollback/019_classroom_plus.down.sql
-- Privacy rules (server code): a student sees only their own submission and feedback; teachers see submissions
-- for their own classes only. Nothing here touches tutor chats, notes or personal tasks.

alter table classes add column if not exists code_expires_at timestamptz;

alter table class_assignments add column if not exists topic text not null default '' check (char_length(topic) <= 60);
alter table class_assignments drop constraint if exists class_assignments_kind_check;
alter table class_assignments add constraint class_assignments_kind_check check (kind in ('task', 'deck', 'test', 'homework'));

create table if not exists class_announcements (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references classes(id) on delete cascade,
  author_id   uuid not null references users(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists class_announcements_class on class_announcements (class_id, created_at desc);

-- One row per student per assignment: the student's answer (homework) and/or the teacher's feedback (any kind).
create table if not exists class_submissions (
  id             uuid primary key default gen_random_uuid(),
  assignment_id  uuid not null references class_assignments(id) on delete cascade,
  user_id        uuid not null references users(id) on delete cascade,
  body           text check (body is null or char_length(body) <= 10000),
  submitted_at   timestamptz,
  feedback       text check (feedback is null or char_length(feedback) <= 2000),
  score          int check (score between 0 and 100),
  feedback_at    timestamptz,
  updated_at     timestamptz not null default now(),
  unique (assignment_id, user_id)
);
create index if not exists class_submissions_user on class_submissions (user_id);

alter table class_announcements enable row level security;
alter table class_submissions enable row level security;
