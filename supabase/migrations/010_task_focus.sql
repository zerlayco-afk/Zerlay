-- Task XP is earned by focusing on the task, not by ticking it.
-- A task pays XP only when focus sessions on it cover at least a share (default 80%) of its focus target.
-- The target comes from the task's difficulty, or from the AI coach's estimate when that is longer.
-- Safe to re-run.

alter table tasks add column if not exists ai_target_min int check (ai_target_min is null or (ai_target_min between 1 and 480));
alter table tasks add column if not exists xp_earned boolean not null default false;

-- Tasks that already paid XP keep counting as verified.
update tasks t set xp_earned = true
where not t.xp_earned and exists (select 1 from xp_transactions x where x.user_id = t.user_id and x.ref_key = 'task:' || t.id::text);

-- AI-planned tasks already have an estimate from the coach.
update tasks set ai_target_min = least(480, estimate_min)
where ai_target_min is null and estimate_min is not null and description = 'Planned with the ZERLAY coach.';
