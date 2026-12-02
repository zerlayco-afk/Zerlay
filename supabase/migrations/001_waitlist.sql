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
