-- Onboarding, project completion, focus XP, store requirements, community challenges,
-- provider-agnostic payments, AI request logging, and row-level security.

-- ---------------------------------------------------------------- users
alter table users add column if not exists onboarding jsonb not null default '{}'::jsonb;
alter table users add column if not exists onboarded_at timestamptz;
alter table users add column if not exists email_prefs jsonb not null default '{"weekly_summary": true, "product_updates": false}'::jsonb;
-- Existing accounts don't have to go through onboarding again.
update users set onboarded_at = coalesce(onboarded_at, created_at) where onboarded_at is null and created_at < now();

-- ---------------------------------------------------------------- projects
alter table projects add column if not exists completed_at timestamptz;

-- ---------------------------------------------------------------- store
alter table store_items add column if not exists min_level int not null default 1 check (min_level between 1 and 100);

-- ---------------------------------------------------------------- challenges
alter table challenges drop constraint if exists challenges_metric_check;
alter table challenges add constraint challenges_metric_check
  check (metric in ('tasks_completed','active_days','goal_days','focus_minutes','focus_sessions','weekend_tasks','category_days','projects_completed'));
alter table challenges add column if not exists scope text not null default 'individual' check (scope in ('individual','community'));

-- ---------------------------------------------------------------- subscriptions / payments
alter table subscriptions drop constraint if exists subscriptions_provider_check;
alter table subscriptions add constraint subscriptions_provider_check check (provider in ('none','stripe','admin','epoint','pasha','sandbox'));
alter table subscriptions add column if not exists renewal_reminded_for timestamptz;

alter table payments add column if not exists kind text not null default 'charge' check (kind in ('charge','refund'));
alter table payments add column if not exists card_mask text;
alter table payments add column if not exists order_id uuid;

-- One row per checkout attempt. Amount/currency are fixed server-side when the order is created
-- and re-checked against the provider's verified notification.
create table if not exists payment_orders (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  provider      text not null,
  tier          text not null check (tier in ('silver','gold','diamond')),
  billing_interval text not null check (billing_interval in ('month','year')),
  amount_minor  int not null check (amount_minor > 0),
  currency      text not null,
  status        text not null default 'pending' check (status in ('pending','paid','failed','refunded','expired')),
  provider_ref  text,
  failure_reason text,
  created_at    timestamptz not null default now(),
  paid_at       timestamptz,
  updated_at    timestamptz not null default now()
);
create index if not exists payment_orders_user_idx on payment_orders(user_id, created_at desc);

-- Every notification received, verified or not (raw payload kept for auditing; no card data is ever sent to us).
create table if not exists payment_events (
  id          bigint generated always as identity primary key,
  provider    text not null,
  order_id    uuid,
  event_key   text,                       -- provider transaction id / event id, for idempotency
  verified    boolean not null,
  outcome     text not null,              -- activated, duplicate, failed, rejected, ignored
  detail      jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);
create unique index if not exists payment_events_key_idx on payment_events(provider, event_key) where verified and event_key is not null;

-- ---------------------------------------------------------------- AI monitoring
create table if not exists ai_requests (
  id            bigint generated always as identity primary key,
  user_id       uuid references users(id) on delete set null,
  kind          text not null,
  source        text not null check (source in ('ai','planner')),
  model         text,
  status        text not null check (status in ('ok','refused','error','quota')),
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  cost_usd      numeric(10,6) not null default 0,
  latency_ms    int,
  error         text,
  created_at    timestamptz not null default now()
);
create index if not exists ai_requests_time_idx on ai_requests(created_at);

-- ---------------------------------------------------------------- row-level security
-- The app connects with a server-side database role and scopes every query to the signed-in
-- user. RLS is enabled on every table with no public policies, so Supabase's public
-- (anon/authenticated) REST API can't read or write any of this data.
do $$
declare t text;
begin
  foreach t in array array[
    'users','sessions','auth_tokens','rate_limits','app_config','projects','categories','tasks','xp_transactions',
    'achievements','user_achievements','activity_days','store_items','purchases','equipped_items','challenges',
    'challenge_participants','friendships','competitions','competition_members','reports','focus_sessions',
    'notifications','ai_usage','ai_messages','subscriptions','payments','webhook_events','admin_audit',
    'schema_migrations','payment_orders','payment_events','ai_requests'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
