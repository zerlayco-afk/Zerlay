-- 013: Living Galaxy — what users spend XP on.
-- One row per (user, object) once the object is restored; level 2 = upgraded.
-- The object catalog and prices live in code/config (lib/game/galaxy.ts, app_config key "galaxy"), not here.
-- Every restore/upgrade is paid through the XP ledger (xp_transactions); this table only records the result.
-- Additive and idempotent. Revert: drop table if exists galaxy_objects;  (ledger rows stay, as they should.)

create table if not exists galaxy_objects (
  user_id uuid not null references users(id) on delete cascade,
  object_id text not null check (object_id ~ '^[a-z0-9-]{2,60}$'),
  level smallint not null check (level in (1, 2)),
  restored_at timestamptz not null default now(),
  upgraded_at timestamptz,
  restore_tx_id bigint references xp_transactions(id),
  upgrade_tx_id bigint references xp_transactions(id),
  primary key (user_id, object_id)
);

create index if not exists galaxy_objects_user_idx on galaxy_objects (user_id, restored_at);

-- Same model as every other table: RLS on, no policies. Only the server (table owner) reads/writes.
alter table galaxy_objects enable row level security;
