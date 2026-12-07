-- Rolls back 017_classroom.sql. Run by hand only; it deletes classes, memberships and assignments.
-- Students keep the tasks and decks they received (only the link to the assignment is dropped).
begin;
drop index if exists tasks_assignment;
drop index if exists flashcard_decks_assignment;
alter table practice_attempts drop column if exists assignment_id;
alter table flashcard_decks drop column if exists assignment_id;
alter table tasks drop column if exists assignment_id;
drop table if exists class_assignments;
drop table if exists class_members;
drop table if exists classes;
delete from schema_migrations where name = '017_classroom.sql';
commit;
