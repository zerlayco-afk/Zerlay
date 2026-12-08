-- Rolls back 024_galaxy_progress.sql. Run by hand only, after taking a backup.
-- XP already paid for daily challenges and achievements stays in the ledger (never rewritten).
begin;
delete from user_achievements where achievement_id in ('galaxy-first','galaxy-tycoon','collector-10','collector-25','collector-40','legendary-first','study-10h','study-150h','tests-7days','tests-30days','daily-10');
delete from achievements where id in ('galaxy-first','galaxy-tycoon','collector-10','collector-25','collector-40','legendary-first','study-10h','study-150h','tests-7days','tests-30days','daily-10');
drop table if exists daily_challenges_done;
delete from schema_migrations where name = '024_galaxy_progress.sql';
commit;
