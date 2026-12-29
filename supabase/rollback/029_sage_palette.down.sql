-- Undo 029: Momentum is the default palette again.
begin;
update users set palette = 'momentum' where palette = 'sage';
alter table users alter column palette set default 'momentum';
delete from schema_migrations where name = '029_sage_palette.sql';
commit;
