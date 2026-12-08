-- Rolls back 020_study_v2.sql. Run by hand only.
-- Drops the test time limit and the exam topics / level / minutes, and restores the old checks.
-- Data loss on purpose (the old schema cannot hold them): tests made from text without AI (source 'text') and
-- attempts with nothing auto-scored (total 0) are deleted. Back up first if they matter.
begin;
delete from practice_attempts where total = 0;
alter table practice_attempts drop constraint if exists practice_attempts_check;
alter table practice_attempts add constraint practice_attempts_check check (total > 0 and score <= total);
delete from practice_tests where source = 'text';
alter table practice_tests drop constraint if exists practice_tests_source_check;
alter table practice_tests add constraint practice_tests_source_check check (source in ('ai', 'deck'));
alter table exams drop column if exists minutes_per_day;
alter table exams drop column if exists level;
alter table exams drop column if exists topics;
alter table practice_tests drop column if exists time_limit_min;
delete from schema_migrations where name = '020_study_v2.sql';
commit;
