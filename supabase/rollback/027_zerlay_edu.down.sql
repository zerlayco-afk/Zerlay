-- Rolls back 027_zerlay_edu.sql. Run by hand only, after taking a backup.
-- Classes, assignments and student work stay; only schools, school membership and class templates are removed.
begin;
drop table if exists class_templates;
drop table if exists school_members;
drop table if exists schools;
delete from schema_migrations where name = '027_zerlay_edu.sql';
commit;
