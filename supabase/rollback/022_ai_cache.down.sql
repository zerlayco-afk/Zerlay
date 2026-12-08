-- Rolls back 022_ai_cache.sql. Run by hand only.
-- Cache rows are disposable. Logged cache hits are kept but relabelled 'planner' (no model call, no cost).
begin;
drop table if exists ai_cache;
update ai_requests set source = 'planner' where source = 'cache';
alter table ai_requests drop constraint if exists ai_requests_source_check;
alter table ai_requests add constraint ai_requests_source_check check (source in ('ai', 'planner'));
delete from schema_migrations where name = '022_ai_cache.sql';
commit;
