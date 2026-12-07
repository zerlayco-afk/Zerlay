-- Account types (student / teacher / personal / parent) and optional parent links. Additive only.
-- Rollback: supabase/rollback/018_roles_parents.down.sql
-- The account type only chooses the dashboard and menu; it is self-chosen and not verified.
-- Server rule: only 'teacher' accounts may create classes. Everyone may join a class.

alter table users add column if not exists account_type text not null default 'personal'
  check (account_type in ('student', 'teacher', 'personal', 'parent'));

-- A student invites a parent with a code; the student confirms the link and can revoke it at any time.
-- A linked parent sees a summary only (study consistency, assignment completion, deadlines) - never chats, notes or task titles.
create table if not exists parent_links (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references users(id) on delete cascade,
  parent_id    uuid references users(id) on delete cascade,
  code         char(8) not null unique check (code ~ '^[A-Z0-9]{8}$'),
  status       text not null default 'invited' check (status in ('invited', 'pending', 'active', 'revoked')),
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  approved_at  timestamptz,
  revoked_at   timestamptz,
  check (parent_id is null or parent_id <> student_id)
);
create index if not exists parent_links_student on parent_links (student_id, created_at desc);
create index if not exists parent_links_parent on parent_links (parent_id) where parent_id is not null;
create unique index if not exists parent_links_pair on parent_links (student_id, parent_id) where status in ('pending', 'active');

alter table parent_links enable row level security;
