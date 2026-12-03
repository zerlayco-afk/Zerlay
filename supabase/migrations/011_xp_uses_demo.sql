-- 011: more ways to use XP (Streak Freeze, Focus Bet) and one-click demo accounts.
-- Idempotent: safe to run more than once.

-- Streak Freeze: bought with XP, held on the user (capped in app config), used automatically for a missed day.
alter table users add column if not exists streak_freezes int not null default 0 check (streak_freezes >= 0 and streak_freezes <= 10);

-- Demo accounts: real accounts with sample data, removed by the daily job after they expire.
-- They never appear on leaderboards and are not counted in "your place among all users".
alter table users add column if not exists is_demo boolean not null default false;
alter table users add column if not exists demo_expires_at timestamptz;
create index if not exists users_demo_expiry_idx on users(demo_expires_at) where is_demo;

-- Focus Bet: stake XP on a number of finished focus sessions this week (Monday to Sunday in the user's timezone).
-- Only sessions finished after the bet was placed count. Win: stake back plus the same again. Lose: the stake is gone.
create table if not exists focus_bets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  week_start date not null,
  stake int not null check (stake > 0),
  target int not null check (target between 1 and 50),
  status text not null default 'active' check (status in ('active', 'won', 'lost')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (user_id, week_start)
);
create index if not exists focus_bets_active_idx on focus_bets(status, week_start) where status = 'active';

alter table focus_bets enable row level security;
