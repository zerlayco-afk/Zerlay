-- Rolls back 023_galaxy_rewards.sql. Run by hand only, after taking a backup.
-- Removes galaxies, inventory and layouts. XP already spent on them stays in the ledger (xp_transactions
-- is never rewritten), so balances remain consistent; those purchases are simply no longer shown.
begin;
drop table if exists galaxy_layouts;
drop table if exists galaxy_inventory;
drop table if exists user_galaxies;
alter table flashcard_reviews drop column if exists counted;
alter table focus_sessions drop column if exists last_ping_at;
alter table focus_sessions drop column if exists active_pings;
alter table users drop column if exists streak_restores_used;
alter table users drop column if exists streak_restore_month;
alter table users drop column if exists show_galaxy;
delete from schema_migrations where name = '023_galaxy_rewards.sql';
commit;
