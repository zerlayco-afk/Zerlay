-- Smart flashcards with spaced repetition. Additive only: three new tables, nothing existing changes.
-- Rollback: supabase/rollback/015_flashcards.down.sql
create table if not exists flashcard_decks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  subject     text not null default '' check (char_length(subject) <= 60),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists flashcard_decks_user on flashcard_decks (user_id, updated_at desc);

create table if not exists flashcards (
  id                uuid primary key default gen_random_uuid(),
  deck_id           uuid not null references flashcard_decks(id) on delete cascade,
  user_id           uuid not null references users(id) on delete cascade,
  front             text not null check (char_length(front) between 1 and 500),
  back              text not null check (char_length(back) between 1 and 1000),
  ease              real not null default 2.5 check (ease >= 1.3),
  interval_days     int  not null default 0 check (interval_days between 0 and 365),
  repetitions       int  not null default 0 check (repetitions >= 0),
  lapses            int  not null default 0 check (lapses >= 0),
  due_at            timestamptz not null default now(),
  last_reviewed_at  timestamptz,
  created_at        timestamptz not null default now()
);
create index if not exists flashcards_deck on flashcards (deck_id, created_at);
create index if not exists flashcards_due on flashcards (user_id, due_at);

-- Learning history: one row per answer (used for stats and the review streak).
create table if not exists flashcard_reviews (
  id             bigserial primary key,
  card_id        uuid not null references flashcards(id) on delete cascade,
  user_id        uuid not null references users(id) on delete cascade,
  grade          smallint not null check (grade between 0 and 3),
  interval_days  int not null,
  reviewed_at    timestamptz not null default now()
);
create index if not exists flashcard_reviews_user on flashcard_reviews (user_id, reviewed_at desc);

-- Same rule as every other table: RLS on with no policies (the server connects as owner; the public REST API sees nothing).
alter table flashcard_decks enable row level security;
alter table flashcards enable row level security;
alter table flashcard_reviews enable row level security;
