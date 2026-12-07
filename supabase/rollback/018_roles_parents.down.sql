-- Rolls back 018_roles_parents.sql. Run by hand only; it deletes parent links and the account type.
begin;
drop table if exists parent_links;
alter table users drop column if exists account_type;
delete from schema_migrations where name = '018_roles_parents.sql';
commit;
