-- Galaxy Rewards: study points (= XP) from study activities, a ladder of galaxies with point multipliers,
-- a galaxy shop with an inventory, a personal galaxy layout, visits, and free monthly streak restores.
-- Additive and idempotent: no existing data is changed or removed (galaxy_objects, the Starter Planet,
-- stays as it is). The item catalog lives in code (lib/game/galaxy-items.ts), like the Starter Planet.
-- Rollback in supabase/rollback/023_galaxy_rewards.down.sql.

-- Who may see my galaxy (also needs a public profile or friendship). Off by default.
alter table users add column if not exists show_galaxy boolean not null default false;
-- Free streak restores: counter for the current month (YYYY-MM).
alter table users add column if not exists streak_restore_month text;
alter table users add column if not exists streak_restores_used int not null default 0 check (streak_restores_used between 0 and 31);

-- Anti-idle for focus: "tab active" signals while the timer runs. NULL = session started before this
-- feature (paid by the old rule, never cut).
alter table focus_sessions add column if not exists active_pings int check (active_pings >= 0);
alter table focus_sessions add column if not exists last_ping_at timestamptz;

-- Flashcard reviews that count toward points (at least 2 s after the previous review).
alter table flashcard_reviews add column if not exists counted boolean not null default false;

-- Galaxies bought on the ladder (the Starter Planet is implicit and never stored).
create table if not exists user_galaxies (
  user_id     uuid not null references users(id) on delete cascade,
  galaxy_id   text not null check (galaxy_id in ('beginner','intermediate','advanced','expert')),
  unlocked_at timestamptz not null default now(),
  xp_tx_id    bigint references xp_transactions(id) on delete set null,
  primary key (user_id, galaxy_id)
);
alter table user_galaxies enable row level security;

-- Objects owned (bought in the shop or earned as collectibles). One row per copy.
create table if not exists galaxy_inventory (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  item_id     text not null,
  source      text not null check (source in ('purchase','collectible')),
  ref_key     text not null,
  xp_tx_id    bigint references xp_transactions(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (user_id, ref_key)
);
create index if not exists galaxy_inventory_user on galaxy_inventory (user_id, item_id);
alter table galaxy_inventory enable row level security;

-- Where each owned object sits in each galaxy. "version" stops a stale tab from overwriting newer edits.
create table if not exists galaxy_layouts (
  user_id     uuid not null references users(id) on delete cascade,
  galaxy_id   text not null check (galaxy_id in ('starter','beginner','intermediate','advanced','expert')),
  placements  jsonb not null default '[]'::jsonb,
  version     int not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, galaxy_id)
);
alter table galaxy_layouts enable row level security;
