-- ZERLAY EDU: schools with several teachers, a 30-day free trial, and class templates.
-- Additive only: three new tables. Nothing existing is changed or deleted.
-- Rollback: supabase/rollback/027_zerlay_edu.down.sql
-- Rules enforced in the server code: only teacher accounts join schools; one school per teacher;
-- one free trial per school owner; the school report shows class totals only (no single student's data).

create table if not exists schools (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 100),
  owner_id      uuid not null unique references users(id) on delete cascade,
  invite_code   text not null unique check (invite_code ~ '^[A-Z0-9]{8}$'),
  trial_ends_at timestamptz not null,
  active_until  timestamptz not null, -- end of the trial, or a later date set by an admin after an offline agreement
  created_at    timestamptz not null default now()
);

create table if not exists school_members (
  school_id  uuid not null references schools(id) on delete cascade,
  user_id    uuid not null unique references users(id) on delete cascade, -- one school per teacher
  role       text not null check (role in ('owner', 'teacher')),
  joined_at  timestamptz not null default now(),
  primary key (school_id, user_id)
);

-- A snapshot of a class's tasks and homework. Shared templates are visible to every teacher of the owner's school.
create table if not exists class_templates (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references users(id) on delete cascade,
  school_id   uuid references schools(id) on delete set null,
  name        text not null check (char_length(name) between 1 and 80),
  subject     text not null default '' check (char_length(subject) <= 60),
  shared      boolean not null default false,
  items       jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists class_templates_owner on class_templates (owner_id, created_at desc);
create index if not exists class_templates_school on class_templates (school_id) where shared;

alter table schools enable row level security;
alter table school_members enable row level security;
alter table class_templates enable row level security;
