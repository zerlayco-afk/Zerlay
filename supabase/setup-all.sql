-- ZERLAY: complete database setup (migrations 001-010 in order). Paste into Supabase → SQL Editor → Run, once. Safe to re-run.
create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now());

-- ================= 001_waitlist.sql
-- ZERLAY early-access waitlist
create table if not exists public.waitlist (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  first_name  text,
  source      text default 'website',
  created_at  timestamptz not null default now()
);

-- One sign-up per email address (case-insensitive)
create unique index if not exists waitlist_email_unique on public.waitlist (lower(email));

-- Lock the table down. The website writes with the service-role key from the
-- server only, which bypasses RLS. No public policies = no public read/write.
alter table public.waitlist enable row level security;

insert into schema_migrations (name) values ('001_waitlist.sql') on conflict do nothing;

-- ================= 002_app.sql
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
  billing_interval         text check (billing_interval in ('month','half_year','year')),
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

insert into schema_migrations (name) values ('002_app.sql') on conflict do nothing;

-- ================= 003_catalog.sql
-- Catalog data: achievements, store items, challenges. Safe to re-run.

insert into achievements (id, name, description, icon, criteria, xp_reward, tier_required, sort) values
 ('first-step',          'First Step',          'Complete your first task.',                         'Footprints',   '{"type":"tasks_completed","count":1}',   10, 'free', 1),
 ('getting-started',     'Getting Started',     'Complete 10 tasks.',                                'Rocket',       '{"type":"tasks_completed","count":10}',  30, 'free', 2),
 ('perfect-day',         'Perfect Day',         'Complete every task planned for a day (at least 3).','Sun',          '{"type":"perfect_day","count":1}',       40, 'free', 3),
 ('consistency',         'Consistency',         'Keep a 7-day streak.',                              'Flame',        '{"type":"streak","count":7}',            50, 'free', 4),
 ('focused-mind',        'Focused Mind',        'Finish 10 focus sessions.',                         'Timer',        '{"type":"focus_sessions","count":10}',   40, 'free', 5),
 ('weekly-warrior',      'Weekly Warrior',      'Reach your weekly goal.',                           'Swords',       '{"type":"weekly_goal","count":1}',       60, 'free', 6),
 ('unstoppable',         'Unstoppable',         'Complete 50 tasks.',                                'Zap',          '{"type":"tasks_completed","count":50}',  80, 'free', 7),
 ('productivity-master', 'Productivity Master', 'Complete 100 tasks.',                               'Crown',        '{"type":"tasks_completed","count":100}', 150, 'free', 8),
 ('level-5',             'Disciplined',         'Reach level 5.',                                    'Medal',        '{"type":"level","count":5}',             50, 'free', 9),
 ('gold-deep-work',      'Deep Work (Gold)',    'Log 25 hours of focus. Gold and Diamond members.',  'Gem',          '{"type":"focus_hours","count":25}',     120, 'gold', 20),
 ('gold-planner',        'Master Planner (Gold)','Complete 30 tasks before their due date. Gold and Diamond members.', 'CalendarCheck', '{"type":"on_time_tasks","count":30}', 120, 'gold', 21)
on conflict (id) do nothing;

insert into store_items (id, name, description, category, price_xp, tier_required, preview, sort) values
 -- avatars
 ('avatar-rocket', 'Rocket avatar',   'For people who launch before they feel ready.', 'avatar', 120, 'free', '{"icon":"Rocket","from":"#8b5cf6","to":"#6d28d9"}', 1),
 ('avatar-bolt',   'Bolt avatar',     'Zero delay, in avatar form.',                   'avatar', 120, 'free', '{"icon":"Zap","from":"#fb923c","to":"#f472b6"}', 2),
 ('avatar-leaf',   'Leaf avatar',     'Calm, steady growth.',                          'avatar', 120, 'free', '{"icon":"Leaf","from":"#4ade80","to":"#16a34a"}', 3),
 ('avatar-moon',   'Night owl avatar','For focused late sessions.',                    'avatar', 150, 'free', '{"icon":"Moon","from":"#60a5fa","to":"#4338ca"}', 4),
 ('avatar-crown',  'Crown avatar',    'You earned it.',                                'avatar', 400, 'free', '{"icon":"Crown","from":"#facc15","to":"#fb923c"}', 5),
 -- frames
 ('frame-violet',  'Violet frame',    'A clean violet ring around your avatar.', 'frame', 200, 'free', '{"ring":"#8b5cf6"}', 10),
 ('frame-ember',   'Ember frame',     'Warm orange-to-pink ring.',                      'frame', 250, 'free', '{"ring":"linear-gradient(135deg,#fb923c,#f472b6)"}', 11),
 ('frame-aurora',  'Aurora frame',    'Green-to-blue gradient ring.',                   'frame', 350, 'free', '{"ring":"linear-gradient(135deg,#4ade80,#60a5fa,#8b5cf6)"}', 12),
 -- titles
 ('title-early-bird', 'Title: Early Bird',  'Shown under your name.', 'title', 100, 'free', '{"text":"Early Bird"}', 20),
 ('title-deep-worker','Title: Deep Worker', 'Shown under your name.', 'title', 150, 'free', '{"text":"Deep Worker"}', 21),
 ('title-finisher',   'Title: The Finisher','Shown under your name.', 'title', 200, 'free', '{"text":"The Finisher"}', 22),
 ('title-zero-delay', 'Title: Zero Delay',  'Shown under your name.', 'title', 500, 'free', '{"text":"Zero Delay"}', 23),
 -- badges
 ('badge-spark',   'Spark badge',     'A small spark next to your name.',  'badge', 150, 'free', '{"icon":"Sparkles","color":"#c4b5fd"}', 30),
 ('badge-shield',  'Shield badge',    'Shows you protect your focus time.','badge', 200, 'free', '{"icon":"Shield","color":"#60a5fa"}', 31),
 -- accent themes
 ('accent-emerald','Emerald accent',  'Swap the ember accent for a fresh green.', 'accent', 250, 'free', '{"accent":"emerald","swatch":["#34d399","#059669"]}', 40),
 ('accent-ocean',  'Ocean accent',    'A calm blue accent.',                   'accent', 250, 'free', '{"accent":"ocean","swatch":["#60a5fa","#2563eb"]}', 41),
 ('accent-sunset', 'Sunset accent',   'Deep coral-red accent, redder than the default ember.', 'accent', 250, 'free', '{"accent":"sunset","swatch":["#f6927a","#d94a35"]}', 42),
 ('accent-rose',   'Rose accent',     'Soft pink accent.',                     'accent', 250, 'free', '{"accent":"rose","swatch":["#f472b6","#db2777"]}', 43),
 -- backgrounds
 ('bg-nebula',     'Nebula background',  'A soft violet glow behind your workspace.', 'background', 300, 'free', '{"bg":"nebula"}', 50),
 ('bg-aurora',     'Aurora background',  'Green and blue light at the edges.',        'background', 350, 'free', '{"bg":"aurora"}', 51),
 ('bg-grid',       'Blueprint background','A subtle grid for planners.',              'background', 200, 'free', '{"bg":"grid"}', 52),
 -- productivity add-ons
 ('widget-heatmap',  'Activity heatmap widget', 'Adds a 12-week activity heatmap to your dashboard.', 'widget', 300, 'free', '{"widget":"heatmap"}', 60),
 ('widget-countdown','Deadline countdown widget','Adds a countdown to your nearest deadline.',          'widget', 250, 'free', '{"widget":"countdown"}', 61),
 ('layout-compact',  'Compact layout',          'A denser dashboard layout for power users.',          'layout', 300, 'free', '{"layout":"compact"}', 70),
 ('effect-confetti', 'Celebration effect',      'Confetti when you finish all tasks for the day.',     'effect', 200, 'free', '{"effect":"confetti"}', 80),
 -- subscription-exclusive (not sold for XP; available while subscribed)
 ('accent-aurum',  'Aurum accent',  'Gold-exclusive accent theme.',     'accent', 0, 'gold',    '{"accent":"aurum","swatch":["#facc15","#ca8a04"]}', 90),
 ('bg-prism',      'Prism background','Diamond-exclusive background.',  'background', 0, 'diamond', '{"bg":"prism"}', 91),
 ('frame-diamond', 'Diamond frame', 'Diamond-exclusive animated frame.', 'frame', 0, 'diamond', '{"ring":"linear-gradient(135deg,#a5f3fc,#c4b5fd,#f9a8d4)","animated":true}', 92)
on conflict (id) do nothing;

insert into challenges (slug, name, description, metric, metric_param, target, duration_days, difficulty, xp_reward, tier_required) values
 ('7-day-discipline',   '7-Day Discipline Challenge', 'Hit your daily task goal on 7 days within the next 7 days.',       'goal_days',       null,     7, 7,  'hard',   200, 'free'),
 ('30-day-reading',     '30-Day Reading Challenge',   'Complete at least one task in a "Reading" category on 30 days.',   'category_days',   'Reading', 30, 30, 'hard',   400, 'free'),
 ('no-procrastination-weekend', 'No Procrastination Weekend', 'Complete 5 tasks across Saturday and Sunday this week.', 'weekend_tasks', null,  5, 7,  'medium', 120, 'free'),
 ('daily-study',        'Daily Study Challenge',      'Complete a task in a "Study" category every day for 7 days.',      'category_days',   'Study',   7, 7,  'medium', 150, 'free'),
 ('20-tasks-week',      '20 Tasks This Week',         'Complete 20 tasks within 7 days.',                                 'tasks_completed', null,     20, 7, 'medium', 180, 'free'),
 ('7-days-consistency', '7 Days of Consistency',      'Be active (complete a task or a focus session) 7 days in a row.',  'active_days',     null,     7, 7,  'easy',   100, 'free'),
 ('deep-focus-week',    'Deep Focus Week',            'Log 10 hours of focus sessions in 7 days. Silver and above.',      'focus_minutes',   null,   600, 7,  'hard',   250, 'silver'),
 ('marathon-month',     'Marathon Month',             'Complete 100 tasks in 30 days. Diamond premium challenge.',        'tasks_completed', null,   100, 30, 'hard',   500, 'diamond')
on conflict (slug) do nothing;

insert into schema_migrations (name) values ('003_catalog.sql') on conflict do nothing;

-- ================= 004_tier_themes.sql
-- Silver plan theme collection (subscription-exclusive, not sold for XP)
insert into store_items (id, name, description, category, price_xp, tier_required, preview, sort) values
 ('accent-platinum', 'Platinum accent', 'Silver-exclusive cool silver accent.', 'accent', 0, 'silver', '{"accent":"platinum","swatch":["#cbd5e1","#64748b"]}', 89),
 ('bg-silverline',   'Silverline background', 'Silver-exclusive subtle light streaks.', 'background', 0, 'silver', '{"bg":"aurora"}', 88)
on conflict (id) do nothing;

insert into schema_migrations (name) values ('004_tier_themes.sql') on conflict do nothing;

-- ================= 005_focus_prefs.sql
alter table users add column if not exists focus_prefs jsonb not null default '{"focus":25,"short":5,"long":15}'::jsonb;
alter table ai_messages add column if not exists accepted_at timestamptz;

insert into schema_migrations (name) values ('005_focus_prefs.sql') on conflict do nothing;

-- ================= 006_platform.sql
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
  billing_interval text not null check (billing_interval in ('month','half_year','year')),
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

insert into schema_migrations (name) values ('006_platform.sql') on conflict do nothing;

-- ================= 007_gamification.sql
-- Stage 4: more achievements, challenges (including community scope) and level requirements in the store.
-- Safe to re-run.

insert into achievements (id, name, description, icon, criteria, xp_reward, tier_required, sort) values
 ('first-project',        'First Project',        'Finish your first project (every task done).',        'FolderCheck', '{"type":"projects_completed","count":1}', 25, 'free', 10),
 ('project-finisher',     'Project Finisher',     'Finish 5 projects.',                                  'Flag',        '{"type":"projects_completed","count":5}', 100, 'free', 11),
 ('first-focus',          'First Focus Session',  'Finish a focus session of at least 10 minutes.',      'Hourglass',   '{"type":"focus_sessions","count":1}',     10, 'free', 12),
 ('focus-master',         'Focus Master',         'Log 50 hours of focus sessions.',                     'Brain',       '{"type":"focus_hours","count":50}',      200, 'free', 13),
 ('streak-30',            '30-Day Streak',        'Keep a 30-day streak.',                               'Flame',       '{"type":"streak","count":30}',           150, 'free', 14),
 ('consistency-champion', 'Consistency Champion', 'Reach your weekly goal 4 times.',                     'Award',       '{"type":"weekly_goal","count":4}',       120, 'free', 15)
on conflict (id) do nothing;

-- Clearer names for the existing milestones the brief lists.
update achievements set name = 'First Task' where id = 'first-step' and name = 'First Step';
update achievements set name = '10 Tasks' where id = 'getting-started' and name = 'Getting Started';
update achievements set name = '50 Tasks' where id = 'unstoppable' and name = 'Unstoppable';
update achievements set name = '100 Tasks' where id = 'productivity-master' and name = 'Productivity Master';
update achievements set name = 'First Weekly Goal' where id = 'weekly-warrior' and name = 'Weekly Warrior';
update achievements set name = '7-Day Streak' where id = 'consistency' and name = 'Consistency';
update achievements set description = 'Finish 10 focus sessions of at least 10 minutes.' where id = 'focused-mind';

insert into challenges (slug, name, description, metric, metric_param, target, duration_days, difficulty, xp_reward, tier_required, scope) values
 ('five-today',        'Five Today',             'Complete 5 tasks today.',                                              'tasks_completed',    null, 5, 1,  'easy',   40,  'free', 'individual'),
 ('focus-five',        'Focus Five',             'Finish 5 focus sessions of at least 10 minutes within 7 days.',       'focus_sessions',     null, 5, 7,  'medium', 120, 'free', 'individual'),
 ('ship-a-project',    'Ship a Project',         'Finish one project (every task done) within 14 days.',                 'projects_completed', null, 1, 14, 'medium', 100, 'free', 'individual'),
 ('community-sprint',  'Community Sprint',       'Everyone who joins works toward the same week. Complete 10 tasks in 7 days; the page shows how many tasks all participants finished together.', 'tasks_completed', null, 10, 7, 'medium', 150, 'free', 'community'),
 ('community-focus',   'Community Focus Week',   'Log 5 hours of focus in 7 days alongside everyone else who joins. Combined focus time is shown on the page.', 'focus_minutes', null, 300, 7, 'hard', 200, 'free', 'community')
on conflict (slug) do nothing;

-- Some store items need a minimum level before they can be bought.
update store_items set min_level = 3 where id in ('frame-aurora', 'bg-aurora') and min_level = 1;
update store_items set min_level = 4 where id in ('avatar-crown') and min_level = 1;
update store_items set min_level = 6 where id in ('title-zero-delay') and min_level = 1;

insert into schema_migrations (name) values ('007_gamification.sql') on conflict do nothing;

-- ================= 008_prepaid.sql
-- Stage 5: prepaid plan periods bought through a hosted checkout (Epoint / PASHA Bank / sandbox).
-- Safe to re-run.

alter table payment_orders add column if not exists period_start timestamptz;
alter table payment_orders add column if not exists period_end timestamptz;
alter table payment_orders add column if not exists refunded_at timestamptz;
alter table payment_orders add column if not exists language text not null default 'en';

-- An order is paid at most once.
create unique index if not exists payments_order_charge_idx on payments(order_id) where kind = 'charge' and status = 'paid';
create index if not exists payment_orders_status_idx on payment_orders(status, created_at);

insert into schema_migrations (name) values ('008_prepaid.sql') on conflict do nothing;

-- ================= 009_ops.sql
-- Stage 6: scheduled jobs bookkeeping. Safe to re-run.

-- Monday of the last week a summary email was sent (prevents double sends when the job retries).
alter table users add column if not exists weekly_email_sent_for date;

-- One row per scheduled-job run, for the admin panel.
create table if not exists cron_runs (
  id          bigint generated always as identity primary key,
  job         text not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  ok          boolean,
  summary     jsonb not null default '{}'::jsonb
);
create index if not exists cron_runs_time_idx on cron_runs(started_at desc);
alter table cron_runs enable row level security;

insert into schema_migrations (name) values ('009_ops.sql') on conflict do nothing;

-- ================= 010_task_focus.sql
-- Time-based XP: XP comes from finished focus sessions, not from ticking tasks.
--  * A focus session pays XP only when its full planned time ran (measured on the server, pauses excluded).
--    The amount depends on the session length (tiers in app_config 'xp', editable in Admin).
--  * Completing a task never pays XP. A task "counts" toward goals, streak bonuses, achievements
--    and challenges once focus sessions on it cover 80% of its focus target (difficulty default,
--    or the AI coach's estimate when longer).
-- Safe to re-run.

alter table tasks add column if not exists ai_target_min int check (ai_target_min is null or (ai_target_min between 1 and 480));
alter table tasks add column if not exists focus_verified boolean not null default false;

alter table focus_sessions add column if not exists verified boolean not null default false; -- the full timer ran
alter table focus_sessions add column if not exists xp int not null default 0;                -- XP this session paid

-- Tasks that already paid XP keep counting.
update tasks t set focus_verified = true
where not t.focus_verified and exists (select 1 from xp_transactions x where x.user_id = t.user_id and x.ref_key = 'task:' || t.id::text);

-- AI-planned tasks already have an estimate from the coach.
update tasks set ai_target_min = least(480, estimate_min)
where ai_target_min is null and estimate_min is not null and description = 'Planned with the ZERLAY coach.';

-- Sessions that already paid XP are verified.
update focus_sessions f set verified = true, xp = x.amount
from xp_transactions x
where x.user_id = f.user_id and x.ref_key = 'focus:' || f.id::text and not f.verified;

create index if not exists focus_sessions_user_done_idx on focus_sessions(user_id, ended_at desc) where status = 'completed';
create index if not exists focus_sessions_running_idx on focus_sessions(status, started_at) where status in ('running','paused');

insert into schema_migrations (name) values ('010_task_focus.sql') on conflict do nothing;
