-- Rolls back 016_study_tools.sql. Run by hand only (after 017 is rolled back); it deletes notes, tests, attempts, tutor chats and exams.
begin;
drop table if exists exams;
drop table if exists tutor_messages;
drop table if exists practice_attempts;
drop table if exists practice_tests;
drop table if exists study_notes;
delete from schema_migrations where name = '016_study_tools.sql';
commit;
