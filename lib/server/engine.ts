import "server-only";
import { sql, type Tx, type Db } from "./db";
import { ActionError } from "./auth";
import { focusXpFor, getConfig, levelInfo, taskFocusTarget, tierRank, type Tier } from "./config";
import { getTier } from "./entitlements";
import { notify } from "./notify";
import { addDays, diffDays, localDay, weekStart } from "./time";

/** What the user earned from an action; returned to the client for feedback animations. */
export type Reward = {
  xp: number;
  items: { label: string; xp: number }[];
  levelUp: { level: number; name: string } | null;
  achievements: { id: string; name: string; icon: string; xp: number }[];
  challengesCompleted: string[];
  capped: boolean;
  /** Set when a task was completed before enough focus time was logged on it to count toward goals. */
  focusNeeded?: { targetMin: number; requiredMin: number; spentMin: number };
  /** Set when a focus session ended. XP is only paid when the full timer ran. */
  focusComplete?: {
    minutes: number; plannedMinutes: number; finished: boolean; xp: number; capped: boolean; task: string | null;
    level: number; levelName: string; nextName: string | null; toNext: number; progressBefore: number; progressAfter: number;
  };
};

export const emptyReward = (): Reward => ({ xp: 0, items: [], levelUp: null, achievements: [], challengesCompleted: [], capped: false });

type LockedUser = {
  id: string; timezone: string; xp_balance: number; xp_lifetime: number; current_streak: number; best_streak: number;
  last_active_day: string | null; daily_goal: number; weekly_goal: number; streak_freezes: number;
};

/** Locks the user's row for the rest of the transaction so XP updates are serialized. */
export async function lockUser(tx: Tx, userId: string): Promise<LockedUser> {
  const [u] = await tx<LockedUser[]>`
    select id, timezone, xp_balance, xp_lifetime, current_streak, best_streak, last_active_day::text as last_active_day, daily_goal, weekly_goal, streak_freezes
    from users where id = ${userId} for update`;
  if (!u) throw new ActionError("Account not found.");
  return u;
}

/**
 * Grants XP once per (user, refKey). Returns false if this reward was already granted.
 * Never trusts the client: amounts come from server config only.
 */
export async function awardXp(
  tx: Tx, userId: string, amount: number, reason: string, refKey: string,
  opts: { competitive?: boolean; meta?: Record<string, unknown>; day?: string; label?: string; reward?: Reward } = {},
): Promise<boolean> {
  if (amount <= 0) return false;
  const rows = await tx`
    insert into xp_transactions (user_id, amount, reason, ref_key, competitive, meta)
    values (${userId}, ${amount}, ${reason}, ${refKey}, ${opts.competitive ?? true}, ${tx.json((opts.meta ?? {}) as never)})
    on conflict (user_id, ref_key) do nothing returning id`;
  if (!rows.length) return false;
  await tx`update users set xp_balance = xp_balance + ${amount}, xp_lifetime = xp_lifetime + ${amount} where id = ${userId}`;
  if (opts.day) {
    await tx`insert into activity_days (user_id, day, xp_earned) values (${userId}, ${opts.day}, ${amount})
             on conflict (user_id, day) do update set xp_earned = activity_days.xp_earned + ${amount}`;
  }
  if (opts.reward) {
    opts.reward.xp += amount;
    opts.reward.items.push({ label: opts.label ?? reason, xp: amount });
  }
  return true;
}

/** Deducts XP atomically. Throws if the balance is too low or the refKey was already used. */
export async function spendXp(tx: Tx, userId: string, amount: number, reason: string, refKey: string, meta: Record<string, unknown> = {}) {
  if (amount <= 0) return null;
  const upd = await tx`update users set xp_balance = xp_balance - ${amount} where id = ${userId} and xp_balance >= ${amount} returning xp_balance`;
  if (!upd.length) throw new ActionError("You don’t have enough XP for this yet.");
  const ins = await tx<{ id: string }[]>`
    insert into xp_transactions (user_id, amount, reason, ref_key, competitive, meta)
    values (${userId}, ${-amount}, ${reason}, ${refKey}, false, ${tx.json(meta as never)})
    on conflict (user_id, ref_key) do nothing returning id`;
  if (!ins.length) throw new ActionError("This purchase was already processed.");
  return ins[0].id;
}


/** Completes a task for its owner and runs all reward rules. */
export async function completeTask(tx: Tx, userId: string, taskId: string): Promise<Reward> {
  const reward = emptyReward();
  const user = await lockUser(tx, userId);
  const cfg = await getConfig();
  const lvlBefore = levelInfo(user.xp_lifetime, cfg.levels).level;
  const today = localDay(user.timezone);

  const [task] = await tx<{ id: string; status: string; difficulty: string; priority: string; parent_id: string | null; recurrence: string; due_date: string | null; title: string; time_spent_sec: number; ai_target_min: number | null; focus_verified: boolean }[]>`
    select id, status, difficulty, priority, parent_id, recurrence, due_date::text as due_date, title, time_spent_sec, ai_target_min, focus_verified
    from tasks where id = ${taskId} and user_id = ${userId} for update`;
  if (!task) throw new ActionError("Task not found.");
  if (task.status === "completed") return reward; // idempotent: repeated requests do nothing

  await tx`update tasks set status = 'completed', completed_at = now(), completed_day = ${today}, updated_at = now() where id = ${taskId}`;

  // Recurring: create the next occurrence once.
  if (task.recurrence !== "none" && !task.parent_id) {
    const [exists] = await tx`select 1 from tasks where recurrence_source = ${taskId} limit 1`;
    if (!exists) {
      const from = task.due_date && task.due_date > today ? task.due_date : today;
      const next = nextOccurrence(from, task.recurrence);
      await tx`
        insert into tasks (user_id, project_id, category_id, title, description, priority, difficulty, due_date, estimate_min, recurrence, recurrence_source)
        select user_id, project_id, category_id, title, description, priority, difficulty, ${next}, estimate_min, recurrence, id
        from tasks where id = ${taskId}`;
    }
  }

  // Completing a task never pays XP: XP comes from finished focus sessions.
  // Every completion is recorded; it counts toward the streak, daily/weekly bonuses, achievements and
  // challenges only once focus sessions on the task cover enough of its focus target. Subtasks never count.
  await tx`insert into activity_days (user_id, day, tasks_completed) values (${userId}, ${today}, 1)
           on conflict (user_id, day) do update set tasks_completed = activity_days.tasks_completed + 1`;
  if (task.parent_id) {
    await finalizeReward(tx, userId, lvlBefore, reward);
    return reward;
  }
  const { targetMin, requiredSec } = taskFocusTarget(cfg.xp, task.difficulty, task.ai_target_min);
  const verified = task.focus_verified || task.time_spent_sec >= requiredSec;
  if (!verified) {
    reward.focusNeeded = { targetMin, requiredMin: Math.ceil(requiredSec / 60), spentMin: Math.floor(task.time_spent_sec / 60) };
  } else {
    if (!task.focus_verified) await tx`update tasks set focus_verified = true where id = ${taskId}`;
    await afterActivity(tx, user, today, reward);
  }
  await finalizeReward(tx, userId, lvlBefore, reward);
  return reward;
}

export async function uncompleteTask(tx: Tx, userId: string, taskId: string) {
  const [task] = await tx<{ status: string; completed_day: string | null }[]>`
    select status, completed_day::text as completed_day from tasks where id = ${taskId} and user_id = ${userId} for update`;
  if (!task) throw new ActionError("Task not found.");
  if (task.status !== "completed") return;
  await tx`update tasks set status = 'pending', completed_at = null, completed_day = null, updated_at = now() where id = ${taskId}`;
  if (task.completed_day) {
    await tx`update activity_days set tasks_completed = greatest(tasks_completed - 1, 0) where user_id = ${userId} and day = ${task.completed_day}`;
  }
  // XP already granted for this task stays, and can't be earned a second time (unique ref key).
}

export function nextOccurrence(from: string, rule: string): string {
  if (rule === "daily") return addDays(from, 1);
  if (rule === "weekly") return addDays(from, 7);
  if (rule === "monthly") {
    const d = new Date(`${from}T12:00:00Z`);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + 1);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return d.toISOString().slice(0, 10);
  }
  if (rule === "weekdays") {
    let n = addDays(from, 1);
    while ([0, 6].includes(new Date(`${n}T12:00:00Z`).getUTCDay())) n = addDays(n, 1);
    return n;
  }
  return from;
}

/**
 * Marks a project complete. XP is granted once per project, only if it has enough tasks and
 * all of them are done, and at most `projectXpPerDay` projects per day are rewarded.
 */
export async function completeProject(tx: Tx, userId: string, projectId: string): Promise<Reward> {
  const reward = emptyReward();
  const user = await lockUser(tx, userId);
  const cfg = await getConfig();
  const lvlBefore = levelInfo(user.xp_lifetime, cfg.levels).level;
  const today = localDay(user.timezone);
  const [p] = await tx<{ name: string; completed_at: string | null }[]>`select name, completed_at::text as completed_at from projects where id = ${projectId} and user_id = ${userId} for update`;
  if (!p) throw new ActionError("Project not found.");
  if (p.completed_at) return reward;
  const [{ total, open, focused }] = await tx<{ total: number; open: number; focused: number }[]>`
    select count(*)::int as total, count(*) filter (where status = 'pending')::int as open, count(*) filter (where focus_verified)::int as focused
    from tasks where project_id = ${projectId} and user_id = ${userId} and parent_id is null`;
  if (open > 0) throw new ActionError(`Finish the ${open} open ${open === 1 ? "task" : "tasks"} in this project first.`);
  if (total === 0) throw new ActionError("Add and finish at least one task before completing the project.");
  await tx`update projects set completed_at = now(), archived_at = coalesce(archived_at, now()) where id = ${projectId}`;
  if (focused >= cfg.xp.projectMinTasks) {
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from xp_transactions where user_id = ${userId} and reason = 'project_complete' and meta->>'day' = ${today}`;
    if (n < cfg.xp.projectXpPerDay) {
      await awardXp(tx, userId, cfg.xp.projectComplete, "project_complete", `project:${projectId}`, { day: today, meta: { day: today, project: projectId }, label: `Project completed: ${p.name}`, reward });
    } else reward.capped = true;
  }
  await afterActivity(tx, user, today, reward);
  await finalizeReward(tx, userId, lvlBefore, reward);
  return reward;
}

/** Seconds of tolerance for network and timer rounding when checking that a session ran in full. */
const FINISH_GRACE_SEC = 2;

/**
 * Ends a live focus or break session. Everything is measured with the database clock: elapsed time is
 * now - started_at - paused time, so the browser's countdown or the device clock can't change it.
 * A focus session pays XP only if the full planned time ran; the amount comes from the length tiers.
 * The ledger's unique key (focus:<session id>) and the row lock make a second claim impossible.
 * Ending early logs the time (it still counts toward the task) without XP.
 */
export async function finishFocusSession(tx: Tx, userId: string, sessionId: string, opts: { notifyUser?: boolean; onlyIfFinished?: boolean } = {}) {
  const user = await lockUser(tx, userId);
  const cfg = await getConfig();
  const [s] = await tx<{ kind: string; planned_sec: number; elapsed: number; task_id: string | null; task_title: string | null }[]>`
    select f.kind, f.planned_sec, f.task_id, t.title as task_title,
      greatest(0, extract(epoch from now() - f.started_at)::int - f.paused_sec - coalesce(extract(epoch from now() - f.paused_at)::int, 0)) as elapsed
    from focus_sessions f left join tasks t on t.id = f.task_id
    where f.id = ${sessionId} and f.user_id = ${userId} and f.status in ('running','paused') for update of f`;
  if (!s) return null;
  const finished = s.elapsed >= s.planned_sec - FINISH_GRACE_SEC;
  // The automatic completion only ends a session the server agrees is over; otherwise it says how long is left.
  if (opts.onlyIfFinished && !finished) return { notYet: s.planned_sec - s.elapsed } as const;
  const actual = Math.min(s.elapsed, s.planned_sec); // never more than the timer that was set
  const reward = emptyReward();
  const before = levelInfo(user.xp_lifetime, cfg.levels);
  const today = localDay(user.timezone);
  let xp = 0;
  if (s.kind === "focus" && actual >= 60) {
    if (s.task_id) await tx`update tasks set time_spent_sec = time_spent_sec + ${actual} where id = ${s.task_id} and user_id = ${userId}`;
    await tx`insert into activity_days (user_id, day, focus_seconds) values (${userId}, ${today}, ${actual})
             on conflict (user_id, day) do update set focus_seconds = activity_days.focus_seconds + ${actual}`;
    if (finished) {
      const tierXp = focusXpFor(cfg.xp, Math.floor(s.planned_sec / 60));
      if (tierXp > 0) {
        const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from xp_transactions where user_id = ${userId} and reason = 'focus_session' and meta->>'day' = ${today}`;
        if (n >= cfg.xp.focusXpPerDay) reward.capped = true;
        else {
          const minutes = Math.round(s.planned_sec / 60);
          const ok = await awardXp(tx, userId, tierXp, "focus_session", `focus:${sessionId}`, {
            day: today, meta: { day: today, session: sessionId, minutes, task: s.task_id }, label: `Focus session · ${minutes} min`, reward,
          });
          if (ok) xp = tierXp;
        }
      }
    }
  }
  await tx`update focus_sessions set status = 'completed', ended_at = now(), actual_sec = ${actual}, paused_at = null,
           verified = ${s.kind === "focus" && finished}, xp = ${xp} where id = ${sessionId}`;
  if (s.kind === "focus" && finished && actual >= 60) await afterActivity(tx, user, today, reward);
  if (s.kind === "focus" && finished && actual >= 600) await checkFocusBet(tx, user, reward);
  await finalizeReward(tx, userId, before.level, reward);
  if (s.kind === "focus") {
    const [u] = await tx<{ xp_lifetime: number }[]>`select xp_lifetime from users where id = ${userId}`;
    const after = levelInfo(u.xp_lifetime, cfg.levels);
    reward.focusComplete = {
      minutes: Math.round(actual / 60), plannedMinutes: Math.round(s.planned_sec / 60), finished, xp, capped: reward.capped, task: s.task_title,
      level: after.level, levelName: after.name, nextName: after.nextName, toNext: after.next ? after.next - u.xp_lifetime : 0,
      progressBefore: after.level === before.level ? before.progress : 0, progressAfter: after.progress,
    };
    if (opts.notifyUser && xp > 0) {
      await notify(tx, userId, { type: "xp", title: `Focus session completed: +${xp} XP`, body: `You focused for ${Math.round(s.planned_sec / 60)} minutes${s.task_title ? ` on “${s.task_title}”` : ""}.`, link: "/app/xp", dedupeKey: `focus:${sessionId}` });
    }
  }
  return { reward, minutes: Math.round(actual / 60), finished, xp };
}

/**
 * Completes running focus sessions whose timer already reached zero (the user left or closed the page).
 * They're paid exactly as if the page had stayed open. Pass a user id to settle only that user's.
 */
export async function settleExpiredFocus(userId: string | null = null) {
  const due = await sql<{ id: string; user_id: string }[]>`
    select id, user_id from focus_sessions
    where status = 'running' and extract(epoch from now() - started_at) - paused_sec >= planned_sec
      ${userId ? sql`and user_id = ${userId}` : sql``}
    order by started_at limit 1000`;
  let settled = 0;
  for (const d of due) {
    const out = await sql.begin((tx) => finishFocusSession(tx, d.user_id, d.id, { notifyUser: true, onlyIfFinished: true }));
    if (out && !("notYet" in out)) settled++;
  }
  // A session left paused for two days is closed without being counted.
  const stale = await sql`update focus_sessions set status = 'abandoned', ended_at = now(), paused_at = null
    where status = 'paused' and paused_at < now() - interval '2 days' ${userId ? sql`and user_id = ${userId}` : sql``} returning 1`;
  return { settled, abandoned: stale.length };
}

/** Streak, daily bonus, weekly goal, achievements, challenges. Call after any qualifying activity. */
export async function afterActivity(tx: Tx, user: LockedUser, today: string, reward: Reward) {
  const cfg = await getConfig();

  // ---- streak (in the user's own timezone; a day counts once)
  if (user.last_active_day !== today) {
    const gap = user.last_active_day ? diffDays(today, user.last_active_day) : null;
    // gap < 0 can happen after moving to an earlier timezone: never break a streak for that.
    // Missed days are covered by Streak Freezes when the user holds enough of them.
    const missed = gap !== null && gap > 1 ? gap - 1 : 0;
    const frozen = missed > 0 && user.current_streak > 0 && missed <= user.streak_freezes;
    const current = gap === 1 || frozen ? user.current_streak + 1 : gap !== null && gap <= 0 ? user.current_streak : 1;
    if (frozen) {
      await tx`update users set streak_freezes = streak_freezes - ${missed} where id = ${user.id}`;
      user.streak_freezes -= missed;
      await notify(tx, user.id, { type: "xp", title: `Streak Freeze used: your ${current}-day streak is safe`, body: `${missed === 1 ? "One freeze covered the day" : `${missed} freezes covered the ${missed} days`} you missed. ${user.streak_freezes} left.`, link: "/app/xp", dedupeKey: `freeze:${today}` });
    }
    const best = Math.max(user.best_streak, current);
    await tx`update users set current_streak = ${current}, best_streak = ${best}, last_active_day = greatest(coalesce(last_active_day, ${today}::date), ${today}::date) where id = ${user.id}`;
    if (current > user.current_streak && current % 7 === 0) {
      const streakStart = addDays(today, -(current - 1));
      const ok = await awardXp(tx, user.id, cfg.xp.streak7, "streak_7", `streak:${streakStart}:${current}`, { day: today, label: `${current}-day streak`, reward });
      if (ok) await notify(tx, user.id, { type: "xp", title: `${current}-day streak! +${cfg.xp.streak7} XP`, body: "Consistency pays off. Keep it healthy, not perfect.", link: "/app", dedupeKey: `streak:${streakStart}:${current}` });
    }
    user.current_streak = current;
    user.best_streak = best;
    user.last_active_day = today;
  }

  // ---- daily bonus: daily goal reached and nothing due today (or earlier) left open
  const [{ done_today, open_due }] = await tx<{ done_today: number; open_due: number }[]>`
    select
      (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and focus_verified and completed_day = ${today}) as done_today,
      (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'pending' and due_date <= ${today}) as open_due`;
  if (done_today >= user.daily_goal && open_due === 0) {
    const ok = await awardXp(tx, user.id, cfg.xp.dailyBonus, "daily_bonus", `daily:${today}`, { day: today, label: "All daily tasks done", reward });
    if (ok) await notify(tx, user.id, { type: "xp", title: `Perfect day! +${cfg.xp.dailyBonus} XP`, body: "You finished everything planned for today.", link: "/app", dedupeKey: `daily:${today}` });
  }

  // ---- weekly goal
  const ws = weekStart(today);
  const [{ done_week }] = await tx<{ done_week: number }[]>`
    select count(*)::int as done_week from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and focus_verified and completed_day >= ${ws}`;
  if (done_week >= user.weekly_goal) {
    const ok = await awardXp(tx, user.id, cfg.xp.weeklyGoal, "weekly_goal", `weekly:${ws}`, { day: today, label: "Weekly goal reached", reward });
    if (ok) await notify(tx, user.id, { type: "xp", title: `Weekly goal reached! +${cfg.xp.weeklyGoal} XP`, link: "/app/analytics", dedupeKey: `weekly:${ws}` });
  }

  await evaluateAchievements(tx, user.id, today, reward);
  await updateChallenges(tx, user.id, today, reward);
}

export async function finalizeReward(tx: Tx, userId: string, levelBefore: number, reward: Reward) {
  const cfg = await getConfig();
  const [u] = await tx<{ xp_lifetime: number }[]>`select xp_lifetime from users where id = ${userId}`;
  const after = levelInfo(u.xp_lifetime, cfg.levels);
  if (after.level > levelBefore) {
    reward.levelUp = { level: after.level, name: after.name };
    await notify(tx, userId, { type: "level_up", title: `Level ${after.level}: ${after.name}`, body: "You reached a new level.", link: "/app/profile", dedupeKey: `level:${after.level}` });
    // level achievements can unlock from this
    await evaluateAchievements(tx, userId, localDay("UTC"), reward);
  }
}

type AchievementRow = { id: string; name: string; icon: string; criteria: { type: string; count: number }; xp_reward: number; tier_required: Tier };

export async function achievementStats(db: Db, userId: string) {
  const [s] = await db<{
    tasks_completed: number; best_streak: number; focus_sessions: number; focus_seconds: number;
    weekly_goals: number; perfect_days: number; on_time: number; xp_lifetime: number; projects_completed: number;
  }[]>`
    select
      (select count(*)::int from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and focus_verified) as tasks_completed,
      (select best_streak from users where id = ${userId}) as best_streak,
      (select count(*)::int from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and verified and actual_sec >= 600) as focus_sessions,
      (select coalesce(sum(actual_sec), 0)::int from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed') as focus_seconds,
      (select count(*)::int from xp_transactions where user_id = ${userId} and reason = 'weekly_goal') as weekly_goals,
      (select count(*)::int from xp_transactions where user_id = ${userId} and reason = 'daily_bonus') as perfect_days,
      (select count(*)::int from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and focus_verified and due_date is not null and completed_day <= due_date) as on_time,
      (select xp_lifetime from users where id = ${userId}) as xp_lifetime,
      (select count(*)::int from projects where user_id = ${userId} and completed_at is not null) as projects_completed`;
  return s;
}

export function achievementProgress(criteria: { type: string; count: number }, s: Awaited<ReturnType<typeof achievementStats>>, level: number) {
  const v =
    criteria.type === "tasks_completed" ? s.tasks_completed :
    criteria.type === "streak" ? s.best_streak :
    criteria.type === "focus_sessions" ? s.focus_sessions :
    criteria.type === "focus_hours" ? Math.floor(s.focus_seconds / 3600) :
    criteria.type === "weekly_goal" ? s.weekly_goals :
    criteria.type === "perfect_day" ? s.perfect_days :
    criteria.type === "on_time_tasks" ? s.on_time :
    criteria.type === "level" ? level :
    criteria.type === "projects_completed" ? s.projects_completed : 0;
  return Math.min(v, criteria.count);
}

export async function evaluateAchievements(tx: Tx, userId: string, today: string, reward: Reward) {
  const cfg = await getConfig();
  const locked = await tx<AchievementRow[]>`
    select a.id, a.name, a.icon, a.criteria, a.xp_reward, a.tier_required from achievements a
    where a.active and not exists (select 1 from user_achievements ua where ua.user_id = ${userId} and ua.achievement_id = a.id)`;
  if (!locked.length) return;
  const [stats, tier] = await Promise.all([achievementStats(tx, userId), getTier(userId, tx)]);
  const level = levelInfo(stats.xp_lifetime, cfg.levels).level;
  for (const a of locked) {
    if (tierRank(tier) < tierRank(a.tier_required)) continue;
    if (achievementProgress(a.criteria, stats, level) < a.criteria.count) continue;
    const ins = await tx`insert into user_achievements (user_id, achievement_id) values (${userId}, ${a.id}) on conflict do nothing returning achievement_id`;
    if (!ins.length) continue;
    reward.achievements.push({ id: a.id, name: a.name, icon: a.icon, xp: a.xp_reward });
    await awardXp(tx, userId, a.xp_reward, "achievement", `ach:${a.id}`, { day: today, label: `Achievement: ${a.name}`, reward });
    await notify(tx, userId, { type: "achievement", title: `Achievement unlocked: ${a.name}`, body: a.xp_reward ? `+${a.xp_reward} XP` : "", link: "/app/profile#achievements", dedupeKey: `ach:${a.id}` });
  }
}

type Participation = {
  id: string; challenge_id: string; window_start: string; window_end: string; status: string; progress: number;
  name: string; metric: string; metric_param: string | null; target: number;
};

export async function challengeProgress(db: Db, userId: string, p: Pick<Participation, "window_start" | "window_end" | "metric" | "metric_param">, today: string, dailyGoal: number) {
  const end = p.window_end < today ? p.window_end : today;
  const start = p.window_start;
  if (end < start) return 0;
  switch (p.metric) {
    case "tasks_completed": {
      const [r] = await db<{ v: number }[]>`select count(*)::int as v from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and focus_verified and completed_day between ${start} and ${end}`;
      return r.v;
    }
    case "active_days": {
      const [r] = await db<{ v: number }[]>`select count(*)::int as v from activity_days where user_id = ${userId} and day between ${start} and ${end} and (tasks_completed > 0 or focus_seconds > 0)`;
      return r.v;
    }
    case "goal_days": {
      const [r] = await db<{ v: number }[]>`
        select count(*)::int as v from (
          select completed_day from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and focus_verified and completed_day between ${start} and ${end}
          group by completed_day having count(*) >= ${dailyGoal}) d`;
      return r.v;
    }
    case "focus_minutes": {
      const [r] = await db<{ v: number }[]>`select coalesce(sum(actual_sec), 0)::int / 60 as v from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and local_day between ${start} and ${end}`;
      return r.v;
    }
    case "focus_sessions": {
      const [r] = await db<{ v: number }[]>`select count(*)::int as v from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and verified and actual_sec >= 600 and local_day between ${start} and ${end}`;
      return r.v;
    }
    case "projects_completed": {
      const [r] = await db<{ v: number }[]>`select count(*)::int as v from projects where user_id = ${userId} and completed_at is not null and completed_at >= ${start}::date and completed_at < ${end}::date + 1`;
      return r.v;
    }
    case "weekend_tasks": {
      const [r] = await db<{ v: number }[]>`select count(*)::int as v from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and focus_verified and completed_day between ${start} and ${end} and extract(dow from completed_day) in (0, 6)`;
      return r.v;
    }
    case "category_days": {
      const [r] = await db<{ v: number }[]>`
        select count(distinct t.completed_day)::int as v from tasks t join categories c on c.id = t.category_id
        where t.user_id = ${userId} and t.status = 'completed' and t.focus_verified and t.completed_day between ${start} and ${end} and lower(c.name) = lower(${p.metric_param ?? ""})`;
      return r.v;
    }
  }
  return 0;
}

/** Recomputes progress for the user's active challenges; marks completions and expiries. */
export async function updateChallenges(db: Db, userId: string, today: string, reward?: Reward) {
  const [u] = await db<{ daily_goal: number }[]>`select daily_goal from users where id = ${userId}`;
  const parts = await db<Participation[]>`
    select cp.id::text as id, cp.challenge_id, cp.window_start::text as window_start, cp.window_end::text as window_end, cp.status, cp.progress,
           c.name, c.metric, c.metric_param, c.target
    from challenge_participants cp join challenges c on c.id = cp.challenge_id
    where cp.user_id = ${userId} and cp.status = 'active'`;
  for (const p of parts) {
    const progress = await challengeProgress(db, userId, p, today, u?.daily_goal ?? 3);
    if (progress >= p.target) {
      await db`update challenge_participants set progress = ${progress}, status = 'completed', completed_at = now() where id = ${p.id} and status = 'active'`;
      reward?.challengesCompleted.push(p.name);
      await notify(db, userId, { type: "challenge", title: `Challenge complete: ${p.name}`, body: "Claim your XP reward on the Challenges page.", link: "/app/challenges", dedupeKey: `challenge-done:${p.id}` });
    } else if (today > p.window_end) {
      await db`update challenge_participants set progress = ${progress}, status = 'expired' where id = ${p.id} and status = 'active'`;
    } else if (progress !== p.progress) {
      await db`update challenge_participants set progress = ${progress} where id = ${p.id}`;
    }
  }
}

// ---------------------------------------------------------------- Focus Bet
type BetRow = { id: string; user_id: string; stake: number; target: number; created_at: Date; week_start: string };

/** Sessions that count toward a bet: finished, verified, at least 10 minutes, ended after the bet was placed, inside its week. */
export async function betProgress(db: Db | Tx, bet: Pick<BetRow, "user_id" | "created_at" | "week_start">, tz: string) {
  const [{ n }] = await db<{ n: number }[]>`
    select count(*)::int as n from focus_sessions
    where user_id = ${bet.user_id} and kind = 'focus' and status = 'completed' and verified and actual_sec >= 600
      and ended_at >= ${bet.created_at} and (ended_at at time zone ${tz})::date < ${addDays(bet.week_start, 7)}::date`;
  return n;
}

/** Pays a bet whose target is reached: the stake back (balance only, it was never lifetime XP) plus the same again as new XP. */
async function payBetIfWon(tx: Tx, user: LockedUser, week: string, reward?: Reward) {
  const [bet] = await tx<BetRow[]>`
    select id, user_id, stake, target, created_at, week_start::text as week_start from focus_bets
    where user_id = ${user.id} and week_start = ${week} and status = 'active' for update`;
  if (!bet || (await betProgress(tx, bet, user.timezone)) < bet.target) return false;
  await tx`update focus_bets set status = 'won', settled_at = now() where id = ${bet.id}`;
  await tx`insert into xp_transactions (user_id, amount, reason, ref_key, competitive, meta)
           values (${user.id}, ${bet.stake}, 'bet_refund', ${`bet-refund:${bet.id}`}, false, ${tx.json({ bet: bet.id } as never)})`;
  await tx`update users set xp_balance = xp_balance + ${bet.stake} where id = ${user.id}`;
  await awardXp(tx, user.id, bet.stake, "bet_win", `bet-win:${bet.id}`, { competitive: false, meta: { bet: bet.id, target: bet.target }, label: "Focus Bet won", reward });
  await notify(tx, user.id, { type: "xp", title: `Focus Bet won: +${bet.stake * 2} XP back`, body: `You finished ${bet.target} focus sessions. Your ${bet.stake} XP stake came back doubled.`, link: "/app/xp", dedupeKey: `bet-win:${bet.id}` });
  return true;
}

/** Called after every verified focus session: pays this week's bet the moment its target is reached. */
export async function checkFocusBet(tx: Tx, user: LockedUser, reward: Reward) {
  await payBetIfWon(tx, user, weekStart(localDay(user.timezone)), reward);
}

/** Daily job: a bet whose week is over is won (if a late session reached it) or lost (the stake was taken when it was placed). */
export async function settleFocusBets() {
  const rows = await sql<{ id: string; user_id: string; stake: number; target: number; week_start: string; timezone: string }[]>`
    select b.id, b.user_id, b.stake, b.target, b.week_start::text as week_start, u.timezone
    from focus_bets b join users u on u.id = b.user_id where b.status = 'active'`;
  let won = 0, lost = 0;
  for (const b of rows) {
    if (localDay(b.timezone) < addDays(b.week_start, 7)) continue;
    await sql.begin(async (tx) => {
      const user = await lockUser(tx, b.user_id);
      if (await payBetIfWon(tx, user, b.week_start)) { won++; return; }
      const done = await tx`update focus_bets set status = 'lost', settled_at = now() where id = ${b.id} and status = 'active' returning 1`;
      if (!done.length) return;
      await notify(tx, b.user_id, { type: "xp", title: "Focus Bet lost", body: `The week ended before ${b.target} focus sessions, so the ${b.stake} XP stake is gone. Try a smaller target next week.`, link: "/app/xp", dedupeKey: `bet-lost:${b.id}` });
      lost++;
    });
  }
  return { won, lost };
}
