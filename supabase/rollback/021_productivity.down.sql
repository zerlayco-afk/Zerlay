-- Rolls back 021_productivity.sql. Run by hand only.
-- Loses the postpone counters and league choices (nothing else depends on them).
begin;
alter table class_members drop column if exists league_opt_in;
alter table tasks drop column if exists postponed_count;
delete from schema_migrations where name = '021_productivity.sql';
commit;
