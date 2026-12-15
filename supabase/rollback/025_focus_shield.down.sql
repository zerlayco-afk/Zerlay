-- Rolls back 025_focus_shield.sql. Run by hand only, after taking a backup.
-- Focus sessions and XP stay; only the shield flag, lists and connected devices are removed.
begin;
drop table if exists shield_pair_codes;
drop table if exists shield_devices;
drop table if exists shield_lists;
alter table focus_sessions drop column if exists shield;
delete from schema_migrations where name = '025_focus_shield.sql';
commit;
