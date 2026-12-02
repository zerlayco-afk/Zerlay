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
