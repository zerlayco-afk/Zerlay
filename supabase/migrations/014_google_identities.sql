-- Sign in with Google: links a Google account (its stable "sub" id) to a ZERLAY user.
-- Additive only: one new table, nothing existing is changed. Rollback: supabase/rollback/014_google_identities.down.sql
create table if not exists user_identities (
  provider       text not null check (provider in ('google')),
  subject        text not null,                 -- Google's stable account id ("sub"), never the email
  user_id        uuid not null references users(id) on delete cascade,
  email          citext not null,               -- the Google email at the last sign-in (for display only)
  created_at     timestamptz not null default now(),
  last_login_at  timestamptz not null default now(),
  primary key (provider, subject),
  unique (provider, user_id)                     -- one Google account per ZERLAY user
);
create index if not exists user_identities_user_id on user_identities (user_id);

-- Same rule as every other table: RLS on with no policies, so the public REST API can't read it.
alter table user_identities enable row level security;
