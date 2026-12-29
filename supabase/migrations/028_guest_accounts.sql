-- Guest accounts ("Start free" opens the app at once, without a sign-up form) and the colour palette setting.
-- A guest can plan tasks and run focus sessions. The AI coach and XP need a real account (checked on the server).
-- Signing up turns the guest row into a normal account, so nothing the guest made is lost.
-- Guests with no activity for 30 days are removed by the daily job.
-- Additive only: two new columns and an index. Nothing existing is changed or deleted.
-- Rollback: supabase/rollback/028_guest_accounts.down.sql

alter table users add column if not exists is_guest boolean not null default false;
alter table users add column if not exists guest_expires_at timestamptz;
create index if not exists users_guest_expiry_idx on users(guest_expires_at) where is_guest;

-- Colour palette picked in Settings (momentum, midnight, ocean, forest, sunset). Checked in the server code.
alter table users add column if not exists palette text not null default 'momentum';
