-- Rolls back 019_classroom_plus.sql. Run by hand only.
-- It deletes announcements, submissions and feedback, and homework assignments (the 'homework' kind did not exist before).
-- Students keep the tasks they received for homework (only the link to the assignment is dropped by 017's rollback, not here).
begin;
drop table if exists class_submissions;
drop table if exists class_announcements;
update tasks set assignment_id = null where assignment_id in (select id from class_assignments where kind = 'homework');
delete from class_assignments where kind = 'homework';
alter table class_assignments drop constraint if exists class_assignments_kind_check;
alter table class_assignments add constraint class_assignments_kind_check check (kind in ('task', 'deck', 'test'));
alter table class_assignments drop column if exists topic;
alter table classes drop column if exists code_expires_at;
delete from schema_migrations where name = '019_classroom_plus.sql';
commit;
