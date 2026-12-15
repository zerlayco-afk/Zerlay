-- Focus Shield: restrictions around a normal focus session. Additive only.
-- A shielded session is a regular focus_sessions row with shield = true; XP rules do not change.

alter table focus_sessions add column if not exists shield boolean not null default false;

-- The user's own list of sites to block (chosen by them, not usage data).
create table if not exists shield_lists (
  user_id    uuid primary key references users(id) on delete cascade,
  enabled    boolean not null default true,
  domains    text[] not null default '{}' check (cardinality(domains) <= 50),
  updated_at timestamptz not null default now()
);
alter table shield_lists enable row level security;

-- Browsers / phones connected to the shield. Only a hash of each token is stored.
create table if not exists shield_devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  token_hash   text not null unique,
  kind         text not null default 'extension' check (kind in ('extension','ios','android')),
  label        text not null default '' check (length(label) <= 60),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at   timestamptz
);
create index if not exists shield_devices_user_idx on shield_devices(user_id);
alter table shield_devices enable row level security;

-- One-time pairing codes, valid for 10 minutes. Only a hash is stored.
create table if not exists shield_pair_codes (
  code_hash  text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index if not exists shield_pair_codes_user_idx on shield_pair_codes(user_id);
alter table shield_pair_codes enable row level security;
