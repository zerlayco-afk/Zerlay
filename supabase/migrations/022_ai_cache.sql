-- AI response cache: the same generation request from the same user within 24 hours reuses the earlier answer
-- (no model call, no cost). Keyed by a hash of user, task kind, model, prompt and schema; never shared between users.
-- Also lets ai_requests record cache hits (source 'cache'). Additive; rollback in supabase/rollback/022_ai_cache.down.sql.
create table if not exists ai_cache (
  key        text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  kind       text not null,
  value      jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_cache_time on ai_cache (created_at);
alter table ai_cache enable row level security;
alter table ai_requests drop constraint if exists ai_requests_source_check;
alter table ai_requests add constraint ai_requests_source_check check (source in ('ai', 'planner', 'cache'));
