-- Productivity patterns and leagues. Only adds columns with defaults; nothing is removed.
-- tasks.postponed_count: how many times the due date was moved later (by the user or the calendar).
-- class_members.league_opt_in: a student shows up in their class league only after choosing to.
alter table tasks add column if not exists postponed_count int not null default 0 check (postponed_count >= 0);
alter table class_members add column if not exists league_opt_in boolean not null default false;
