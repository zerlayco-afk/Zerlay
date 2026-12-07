-- Rolls back 014_google_identities.sql. Run by hand (it is NOT in supabase/migrations, so it never runs on start).
-- Effect: Google links are removed. Accounts created through Google have no password, so their owners must use
-- "Forgot password" (needs email sending) to sign in again. Back up the table first if it holds data:
--   create table user_identities_backup as table user_identities;
begin;
drop table if exists user_identities;
delete from schema_migrations where name = '014_google_identities.sql';
commit;
