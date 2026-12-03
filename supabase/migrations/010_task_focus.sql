-- Time-based XP: XP comes from finished focus sessions, not from ticking tasks.
--  * A focus session pays XP only when its full planned time ran (measured on the server, pauses excluded).
--    The amount depends on the session length (tiers in app_config 'xp', editable in Admin).
--  * Completing a task never pays XP. A task "counts" toward goals, streak bonuses, achievements
--    and challenges once focus sessions on it cover 80% of its focus target (difficulty default,
--    or the AI coach's estimate when longer).
-- Safe to re-run.

alter table tasks add column if not exists ai_target_min int check (ai_target_min is null or (ai_target_min between 1 and 480));
alter table tasks add column if not exists focus_verified boolean not null default false;

alter table focus_sessions add column if not exists verified boolean not null default false; -- the full timer ran
alter table focus_sessions add column if not exists xp int not null default 0;                -- XP this session paid

-- Tasks that already paid XP keep counting.
update tasks t set focus_verified = true
where not t.focus_verified and exists (select 1 from xp_transactions x where x.user_id = t.user_id and x.ref_key = 'task:' || t.id::text);

-- AI-planned tasks already have an estimate from the coach.
update tasks set ai_target_min = least(480, estimate_min)
where ai_target_min is null and estimate_min is not null and description = 'Planned with the ZERLAY coach.';

-- Sessions that already paid XP are verified.
update focus_sessions f set verified = true, xp = x.amount
from xp_transactions x
where x.user_id = f.user_id and x.ref_key = 'focus:' || f.id::text and not f.verified;

create index if not exists focus_sessions_user_done_idx on focus_sessions(user_id, ended_at desc) where status = 'completed';
create index if not exists focus_sessions_running_idx on focus_sessions(status, started_at) where status in ('running','paused');
