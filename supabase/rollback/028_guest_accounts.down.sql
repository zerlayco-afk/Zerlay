-- Rolls back 028_guest_accounts.sql. Run by hand only, after taking a backup.
-- Removes guest accounts first (their tasks and sessions go with them), then the columns.
begin;
delete from users where is_guest;
drop index if exists users_guest_expiry_idx;
alter table users drop column if exists guest_expires_at;
alter table users drop column if exists is_guest;
alter table users drop column if exists palette;
delete from schema_migrations where name = '028_guest_accounts.sql';
commit;
