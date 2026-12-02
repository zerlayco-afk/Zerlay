-- ZERLAY application schema (PostgreSQL 14+; works on Supabase Postgres)
-- Money-like values (XP) are protected by constraints, unique idempotency keys
-- and row locks in the application's transactions.

create extension if not exists citext;

-- ---------------------------------------------------------------- users & auth
create table if not exists users (
  id               uuid primary key default gen_random_uuid(),
  email            citext not null unique,
  password_hash    text not null,
  username         citext not null unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name     text not null check (char_length(display_name) between 1 and 40),
  bio              text not null default '' check (char_length(bio) <= 200),
  avatar           text not null default 'initials',
  role             text not null default 'user' check (role in ('user','admin')),
  email_verified_at timestamptz,
  timezone         text not null default 'UTC',
  locale           text not null default 'en',
  appearance       text not null default 'dark' check (appearance in ('dark','light','system')),
  is_public        boolean not null default true,
  show_activity    boolean not null default true,
  notification_prefs jsonb not null default '{}'::jsonb,
  dashboard_widgets jsonb not null default '[]'::jsonb,
  daily_goal       int not null default 3 check (daily_goal between 1 and 20),
  weekly_goal      int not null default 15 check (weekly_goal between 1 and 100),
  xp_balance       int not null default 0 check (xp_balance >= 0),
  xp_lifetime      int not null default 0 check (xp_lifetime >= 0),
  current_streak   int not null default 0,
  best_streak      int not null default 0,
  last_active_day  date,
  disabled_at      timestamptz,
  created_at       timestamptz not null default now()
);

create table if not exists sessions (
  id          text primary key,              -- sha256 of the cookie token
  user_id     uuid not null references users(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  user_agent  text
);
create index if not exists sessions_user_idx on sessions(user_id);

create table if not exists auth_tokens (
  id          text primary key,              -- sha256 of the emailed token
  user_id     uuid not null references users(id) on delete cascade,
  kind        text not null check (kind in ('verify_email','reset_password')),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- Generic fixed-window rate limiting (login attempts, AI calls, signups...)
create table if not exists rate_limits (
  key         text primary key,
  window_start timestamptz not null,
  count       int not null
);

-- Admin-editable configuration (XP rules, levels, plans, quotas)
create table if not exists app_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references users(id)
);

-- ---------------------------------------------------------------- tasks
create table if not exists projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  color       text not null default 'violet',
  archived_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists projects_user_idx on projects(user_id);

create table if not exists categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 30),
  color       text not null default 'blue',
  unique (user_id, name)
);

create table if not exists tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  project_id   uuid references projects(id) on delete set null,
  category_id  uuid references categories(id) on delete set null,
  parent_id    uuid references tasks(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 160),
  description  text not null default '' check (char_length(description) <= 4000),
  priority     text not null default 'medium' check (priority in ('low','medium','high')),
  difficulty   text not null default 'medium' check (difficulty in ('easy','medium','difficult')),
  due_date     date,
  estimate_min int check (estimate_min between 1 and 1440),
  recurrence   text not null default 'none' check (recurrence in ('none','daily','weekdays','weekly','monthly')),
  recurrence_source uuid,                    -- the task this occurrence was generated from
  status       text not null default 'pending' check (status in ('pending','completed')),
  completed_at timestamptz,
  completed_day date,                        -- completion day in the user's timezone
  time_spent_sec int not null default 0 check (time_spent_sec >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists tasks_user_status_idx on tasks(user_id, status, due_date);
create index if not exists tasks_user_completed_idx on tasks(user_id, completed_day) where status = 'completed';
create index if not exists tasks_parent_idx on tasks(parent_id);

-- ---------------------------------------------------------------- XP ledger
create table if not exists xp_transactions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users(id) on delete cascade,
  amount      int not null check (amount <> 0),
  reason      text not null,                 -- task_complete, daily_bonus, weekly_goal, streak_7, achievement, challenge, purchase, admin_adjust
  ref_key     text not null,                 -- idempotency key, e.g. task:<id>, daily:<date>
  competitive boolean not null default true, -- counts toward leaderboards
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  unique (user_id, ref_key)
);
create index if not exists xp_user_time_idx on xp_transactions(user_id, created_at);
create index if not exists xp_competitive_time_idx on xp_transactions(created_at) where competitive and amount > 0;

-- ---------------------------------------------------------------- achievements
create table if not exists achievements (
  id          text primary key,
  name        text not null,
  description text not null,
  icon        text not null,
  criteria    jsonb not null,                -- {"type":"tasks_completed","count":10}
  xp_reward   int not null default 0 check (xp_reward >= 0),
  tier_required text not null default 'free',
  sort        int not null default 0,
  active      boolean not null default true
);
create table if not exists user_achievements (
  user_id        uuid not null references users(id) on delete cascade,
  achievement_id text not null references achievements(id) on delete cascade,
  unlocked_at    timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- Daily activity per user (user's local day). Source of streaks + analytics.
create table if not exists activity_days (
  user_id          uuid not null references users(id) on delete cascade,
  day              date not null,
  tasks_completed  int not null default 0,
  focus_seconds    int not null default 0,
  xp_earned        int not null default 0,
  primary key (user_id, day)
);

-- ---------------------------------------------------------------- store
create table if not exists store_items (
  id          text primary key,
  name        text not null,
  description text not null,
  category    text not null check (category in ('avatar','frame','title','badge','theme','background','accent','widget','layout','effect')),
  price_xp    int not null check (price_xp >= 0),
  unique_item boolean not null default true,
  tier_required text not null default 'free',  -- subscription-exclusive items are not sold for XP
  preview     jsonb not null default '{}'::jsonb,
  active      boolean not null default true,
  sort        int not null default 0,
  partner     text,                             -- reserved for future partner rewards
  created_at  timestamptz not null default now()
);
create table if not exists purchases (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users(id) on delete cascade,
  item_id     text not null references store_items(id),
  price_xp    int not null,
  xp_tx_id    bigint references xp_transactions(id),
  created_at  timestamptz not null default now(),
  unique (user_id, item_id)
);
create table if not exists equipped_items (
  user_id   uuid not null references users(id) on delete cascade,
  slot      text not null,                      -- avatar, frame, title, theme, background, accent, effect
  item_id   text not null references store_items(id),
  primary key (user_id, slot)
);

-- ---------------------------------------------------------------- challenges
create table if not exists challenges (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null,
  description   text not null,
  metric        text not null check (metric in ('tasks_completed','active_days','goal_days','focus_minutes','weekend_tasks','category_days')),
  metric_param  text,                            -- e.g. category name for category_days
  target        int not null check (target > 0),
  duration_days int not null check (duration_days between 1 and 365),
  difficulty    text not null default 'medium' check (difficulty in ('easy','medium','hard')),
  xp_reward     int not null check (xp_reward >= 0),
  tier_required text not null default 'free',
  starts_at     date,                            -- optional global window; null = starts when joined
  ends_at       date,
  active        boolean not null default true,
  created_by    uuid references users(id),
  created_at    timestamptz not null default now()
);
create table if not exists challenge_participants (
  id           bigint generated always as identity primary key,
  challenge_id uuid not null references challenges(id) on delete cascade,
  user_id      uuid not null references users(id) on delete cascade,
  window_start date not null,
  window_end   date not null,
  status       text not null default 'active' check (status in ('active','completed','claimed','expired','left')),
  progress     int not null default 0,
  joined_at    timestamptz not null default now(),
  completed_at timestamptz,
  claimed_at   timestamptz,
  unique (challenge_id, user_id, window_start)
);
create index if not exists cp_user_idx on challenge_participants(user_id, status);

-- ---------------------------------------------------------------- social
create table if not exists friendships (
  id           bigint generated always as identity primary key,
  requester_id uuid not null references users(id) on delete cascade,
  addressee_id uuid not null references users(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);
create unique index if not exists friendships_pair_idx
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table if not exists competitions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references users(id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 60),
  starts_on  date not null,
  ends_on    date not null check (ends_on >= starts_on),
  created_at timestamptz not null default now()
);
create table if not exists competition_members (
  competition_id uuid not null references competitions(id) on delete cascade,
  user_id        uuid not null references users(id) on delete cascade,
  status         text not null default 'invited' check (status in ('invited','joined','declined')),
  joined_at      timestamptz,
  primary key (competition_id, user_id)
);

create table if not exists reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid not null references users(id) on delete cascade,
  target_user uuid not null references users(id) on delete cascade,
  reason      text not null check (char_length(reason) between 3 and 500),
  status      text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at  timestamptz not null default now(),
  resolved_by uuid references users(id),
  resolved_at timestamptz
);

-- ---------------------------------------------------------------- focus
create table if not exists focus_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  task_id      uuid references tasks(id) on delete set null,
  kind         text not null default 'focus' check (kind in ('focus','break')),
  planned_sec  int not null check (planned_sec between 60 and 14400),
  started_at   timestamptz not null default now(),
  paused_at    timestamptz,
  paused_sec   int not null default 0,
  ended_at     timestamptz,
  actual_sec   int,
  status       text not null default 'running' check (status in ('running','paused','completed','abandoned')),
  local_day    date not null
);
create index if not exists focus_user_day_idx on focus_sessions(user_id, local_day);

-- ---------------------------------------------------------------- notifications
create table if not exists notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users(id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text not null default '',
  link       text,
  dedupe_key text,
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists notifications_user_idx on notifications(user_id, created_at desc);

-- ---------------------------------------------------------------- AI
create table if not exists ai_usage (
  user_id uuid not null references users(id) on delete cascade,
  day     date not null,
  count   int not null default 0,
  primary key (user_id, day)
);
create table if not exists ai_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users(id) on delete cascade,
  role       text not null check (role in ('user','assistant')),
  content    text not null,
  plan       jsonb,
  source     text not null default 'ai' check (source in ('ai','planner')),
  created_at timestamptz not null default now()
);
create index if not exists ai_messages_user_idx on ai_messages(user_id, created_at);

-- ---------------------------------------------------------------- billing
create table if not exists subscriptions (
  user_id                  uuid primary key references users(id) on delete cascade,
  tier                     text not null default 'free' check (tier in ('free','silver','gold','diamond')),
  status                   text not null default 'active' check (status in ('active','trialing','past_due','canceled','expired','incomplete')),
  billing_interval         text check (billing_interval in ('month','year')),
  provider                 text not null default 'none' check (provider in ('none','stripe','admin')),
  provider_customer_id     text,
  provider_subscription_id text unique,
  current_period_end       timestamptz,
  cancel_at_period_end     boolean not null default false,
  updated_at               timestamptz not null default now()
);
create table if not exists payments (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references users(id) on delete cascade,
  provider     text not null,
  provider_ref text not null unique,          -- e.g. Stripe invoice id
  amount_cents int not null,
  currency     text not null,
  status       text not null,                 -- paid, failed, refunded
  description  text not null default '',
  created_at   timestamptz not null default now()
);
create table if not exists webhook_events (
  id          text primary key,               -- provider event id (idempotency)
  provider    text not null,
  type        text not null,
  received_at timestamptz not null default now()
);

create table if not exists admin_audit (
  id         bigint generated always as identity primary key,
  admin_id   uuid not null references users(id),
  action     text not null,
  target     text,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
