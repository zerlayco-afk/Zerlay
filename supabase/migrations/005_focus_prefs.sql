alter table users add column if not exists focus_prefs jsonb not null default '{"focus":25,"short":5,"long":15}'::jsonb;
alter table ai_messages add column if not exists accepted_at timestamptz;
