import "server-only";
import { sql, type Tx, type Db } from "./db";
import { ActionError } from "./auth";
import { focusXpFor, getConfig, levelInfo, taskFocusTarget, tierRank, type Tier } from "./config";
import { getTier } from "./entitlements";
import { notify } from "./notify";
import { addDays, diffDays, localDay, weekStart } from "./time";
import { DAILY_NAME_EN, dailyPicks, dailyProgress, type DailyCounts } from "@/lib/game/daily";
import { LEGENDARY_IDS } from "@/lib/game/galaxy-items";
import { PLANET_IDS, planetBonus } from "@/lib/game/planets";
import { applyMultipliers, capRoom, longestDayRun, coverMissedDays, highestStep, payableFocusMinutes, restoresLeft, testBasePoints, flashPointsFor, PLAN_BONUS, REWARD_RULES, type PlanTier } from "@/lib/game/rewards";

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
    /** Part of xp that came from the galaxy multiplier and plan bonus (spendable only). */
    bonus: number;
    /** Minutes the tab was hidden when that reduced the payout (0 = paid in full). */
    idleMinutes: number;
    level: number; levelName: string; nextName: string | null; toNext: number; progressBefore: number; progressAfter: number;
  };
};

export const emptyReward = (): Reward => ({ xp: 0, items: [], levelUp: null, achievements: [], challengesCompleted: [], capped: false });

type LockedUser = {
  id: string; timezone: string; xp_balance: number; xp_lifetime: number; current_streak: number; best_streak: number;
  last_active_day: string | null; daily_goal: number; weekly_goal: number; streak_freezes: number;
  streak_restore_month: string | null; streak_restores_used: number;
};

/** Locks the user's row for the rest of the transaction so XP updates are serialized. */
export async function lockUser(tx: Tx, userId: string): Promise<LockedUser> {
  const [u] = await tx<LockedUser[]>`
    select id, timezone, xp_balance, xp_lifetime, current_streak, best_streak, last_active_day::text as last_active_day, daily_goal, weekly_goal, streak_freezes,
      streak_restore_month, streak_restores_used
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
  opts: { competitive?: boolean; meta?: Record<string, unknown>; day?: string; label?: string; reward?: Reward; lifetime?: boolean } = {},
): Promise<boolean> {
  if (amount <= 0) return false;
  // Guests earn no XP: every reward needs a real account (one check here covers every source).
  const [g] = await tx<{ is_guest: boolean }[]>`select is_guest from users where id = ${userId}`;
  if (!g || g.is_guest) return false;
  const rows = await tx`
    insert into xp_transactions (user_id, amount, reason, ref_key, competitive, meta)
    values (${userId}, ${amount}, ${reason}, ${refKey}, ${opts.competitive ?? true}, ${tx.json((opts.meta ?? {}) as never)})
    on conflict (user_id, ref_key) do nothing returning id`;
  if (!rows.length) return false;
  // Galaxy/plan bonuses are spendable only: they never raise xp_lifetime (levels) or daily activity XP.
  if (opts.lifetime === false) await tx`update users set xp_balance = xp_balance + ${amount} where id = ${userId}`;
  else await tx`update users set xp_balance = xp_balance + ${amount}, xp_lifetime = xp_lifetime + ${amount} where id = ${userId}`;
  if (opts.day && opts.lifetime !== false) {
    await tx`insert into activity_days (user_id, day, xp_earned) values (${userId}, ${opts.day}, ${amount})
             on conflict (user_id, day) do update set xp_earned = activity_days.xp_earned + ${amount}`;
  }
  if (opts.reward) {
    opts.reward.xp += amount;
    opts.reward.items.push({ label: opts.label ?? reason, xp: amount });
  }
  return true;
}

/** Ledger reasons that count as study points (they share the daily base cap and get galaxy/plan bonuses). */
export const STUDY_REASONS = ["focus_session", "practice_test", "flashcards", "homework", "homework_feedback", "daily_challenge"] as const;
export type StudyReason = (typeof STUDY_REASONS)[number];

/** The user's highest galaxy multiplier (Starter Planet = 1). */
export async function galaxyMultiplier(db: Db | Tx, userId: string): Promise<{ id: string; multiplier: number }> {
  const rows = await db<{ galaxy_id: string }[]>`select galaxy_id from user_galaxies where user_id = ${userId}`;
  const top = highestStep(rows.map((r) => r.galaxy_id));
  return { id: top.id, multiplier: top.multiplier };
}

/** Bonus from the Solar System bodies the user owns (fraction, 0.07 = +7 %). */
export async function ownedPlanetBonus(db: Db | Tx, userId: string): Promise<number> {
  const rows = await db<{ item_id: string }[]>`select distinct item_id from galaxy_inventory where user_id = ${userId} and item_id = any(${PLANET_IDS as string[]})`;
  return planetBonus(rows.map((r) => r.item_id));
}

/**
 * Pays study points: the base (competitive, counts for levels and leaderboards, capped per day) and,
 * on top, the galaxy + plan bonus as a separate non-competitive row that only adds to the balance.
 * Idempotent by refKey (the bonus uses "<refKey>:bonus"). Returns what was actually paid.
 */
export async function awardStudyPoints(
  tx: Tx, userId: string, reason: StudyReason, base: number, refKey: string,
  opts: { day: string; label: string; meta?: Record<string, unknown>; reward?: Reward },
): Promise<{ base: number; bonus: number; capped: boolean } | null> {
  if (base <= 0) return null;
  const [{ earned }] = await tx<{ earned: number }[]>`
    select coalesce(sum(amount), 0)::int as earned from xp_transactions
    where user_id = ${userId} and competitive and amount > 0 and reason in ${tx([...STUDY_REASONS])} and meta->>'day' = ${opts.day}`;
  const room = capRoom(earned);
  const paidBase = Math.min(base, room);
  if (paidBase <= 0) { if (opts.reward) opts.reward.capped = true; return { base: 0, bonus: 0, capped: true }; }
  const g = await galaxyMultiplier(tx, userId);
  const tier = (await getTier(userId, tx)) as PlanTier;
  const pb = await ownedPlanetBonus(tx, userId);
  const m = applyMultipliers(paidBase, g.multiplier, tier, pb);
  const meta = { ...(opts.meta ?? {}), day: opts.day, galaxy: g.id, multiplier: g.multiplier, tier, planBonus: PLAN_BONUS[tier] ?? 0, planetBonus: pb };
  const ok = await awardXp(tx, userId, m.base, reason, refKey, { day: opts.day, meta: { ...meta, bonus: m.bonus }, label: opts.label, reward: opts.reward });
  if (!ok) return null;
  if (m.bonus > 0) {
    await awardXp(tx, userId, m.bonus, "study_bonus", `${refKey}:bonus`, {
      competitive: false, lifetime: false, meta: { ...meta, base: m.base, of: refKey, source: reason },
      label: `Galaxy ×${g.multiplier}${PLAN_BONUS[tier] ? ` · plan +${Math.round(PLAN_BONUS[tier] * 100)}%` : ""}${pb ? ` · planets +${Math.round(pb * 1000) / 10}%` : ""}`, reward: opts.reward,
    });
  }
  if (paidBase < base && opts.reward) opts.reward.capped = true;
  return { base: m.base, bonus: m.bonus, capped: paidBase < base };
}

/**
 * Runs a study-points award in its own locked transaction (tests, flashcards, homework) and returns
 * the reward for the client. The callback gets the user's local day.
 */
export async function withStudyReward(userId: string, cb: (tx: Tx, today: string, reward: Reward) => Promise<void>): Promise<Reward> {
  return sql.begin(async (tx) => {
    const user = await lockUser(tx, userId);
    const cfg = await getConfig();
    const before = levelInfo(user.xp_lifetime, cfg.levels).level;
    const reward = emptyReward();
    const today = localDay(user.timezone);
    await cb(tx, today, reward);
    await galaxyExtras(tx, userId, today, reward);
    await evaluateAchievements(tx, userId, today, reward);
    await finalizeReward(tx, userId, before, reward);
    return reward;
  });
}

/** Practice test: first attempt at each test per day, at most REWARD_RULES.testsPerDay a day. */
export async function awardPracticeTest(userId: string, testId: string, score: number, total: number) {
  const base = testBasePoints(score, total);
  if (base <= 0) return null;
  return withStudyReward(userId, async (tx, today, reward) => {
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from xp_transactions where user_id = ${userId} and reason = 'practice_test' and meta->>'day' = ${today}`;
    if (n >= REWARD_RULES.testsPerDay) { reward.capped = true; return; }
    await awardStudyPoints(tx, userId, "practice_test", base, `test:${testId}:${today}`, { day: today, label: "Practice test", meta: { test: testId, score, total }, reward });
  });
}

/**
 * Flashcards: called inside reviewCard's transaction right after the review row is written. A review
 * counts only if it came at least REWARD_RULES.flashMinGapSec after the previous one; every 20th counted
 * review of the day pays 5 base points, up to 60 a day.
 */
export async function awardFlashReview(tx: Tx, userId: string, reviewId: number): Promise<Reward | null> {
  const user = await lockUser(tx, userId);
  const today = localDay(user.timezone);
  const [prev] = await tx<{ gap: number | null }[]>`
    select extract(epoch from (select reviewed_at from flashcard_reviews where id = ${reviewId}) - max(reviewed_at))::float as gap
    from flashcard_reviews where user_id = ${userId} and id <> ${reviewId}`;
  const counted = prev?.gap == null || prev.gap >= REWARD_RULES.flashMinGapSec;
  if (!counted) return null;
  await tx`update flashcard_reviews set counted = true where id = ${reviewId}`;
  const [{ n }] = await tx<{ n: number }[]>`
    select count(*)::int as n from flashcard_reviews
    where user_id = ${userId} and counted and (reviewed_at at time zone ${user.timezone})::date = ${today}::date`;
  const pts = flashPointsFor(n);
  const cfg = await getConfig();
  const before = levelInfo(user.xp_lifetime, cfg.levels).level;
  const reward = emptyReward();
  if (pts > 0) await awardStudyPoints(tx, userId, "flashcards", pts, `flash:${today}:${n / REWARD_RULES.flashBlock}`, { day: today, label: `${n} flashcards reviewed`, meta: { reviews: n }, reward });
  // The flashcard daily challenge can finish on any counted review, not only on every 20th.
  await galaxyExtras(tx, userId, today, reward);
  if (pts <= 0 && reward.xp === 0) return null;
  await evaluateAchievements(tx, userId, today, reward);
  await finalizeReward(tx, userId, before, reward);
  return reward;
}

/** Homework: 20 base points once per assignment when submitted (answers shorter than 20 characters don't count). */
export async function awardHomeworkSubmit(userId: string, assignmentId: string, length: number) {
  if (length < 20) return null;
  return withStudyReward(userId, async (tx, today, reward) => {
    await awardStudyPoints(tx, userId, "homework", REWARD_RULES.homeworkSubmit, `hw:${assignmentId}`, { day: today, label: "Homework submitted", meta: { assignment: assignmentId }, reward });
  });
}

/** Homework: +10 base points once per assignment when the teacher scores it 70 or more (only if it was submitted). */
export async function awardHomeworkFeedback(studentId: string, assignmentId: string, score: number | null) {
  if (score == null || score < REWARD_RULES.homeworkGoodScore) return null;
  return withStudyReward(studentId, async (tx, today, reward) => {
    const [sub] = await tx`select 1 from class_submissions where assignment_id = ${assignmentId} and user_id = ${studentId} and submitted_at is not null`;
    if (!sub) return;
    await awardStudyPoints(tx, studentId, "homework_feedback", REWARD_RULES.homeworkGood, `hw-good:${assignmentId}`, { day: today, label: "Homework well done", meta: { assignment: assignmentId, score }, reward });
  });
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
        insert into tasks (user_id, project_id, category_id, title, description, priority, difficulty, due_date, estimate_min, ai_target_min, recurrence, recurrence_source)
        select user_id, project_id, category_id, title, description, priority, difficulty, ${next}, estimate_min, ai_target_min, recurrence, id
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
  const [s] = await tx<{ kind: string; planned_sec: number; elapsed: number; task_id: string | null; task_title: string | null; active_pings: number | null }[]>`
    select f.kind, f.planned_sec, f.task_id, t.title as task_title, f.active_pings,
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
  let xp = 0, bonus = 0, idleMin = 0;
  if (s.kind === "focus" && actual >= 60) {
    if (s.task_id) await tx`update tasks set time_spent_sec = time_spent_sec + ${actual} where id = ${s.task_id} and user_id = ${userId}`;
    await tx`insert into activity_days (user_id, day, focus_seconds) values (${userId}, ${today}, ${actual})
             on conflict (user_id, day) do update set focus_seconds = activity_days.focus_seconds + ${actual}`;
    if (finished) {
      // Anti-idle: sessions started with tracking (active_pings not null) pay only for the minutes the tab
      // was active when too few "tab active" signals arrived. Older sessions keep the old rule.
      const plannedMin = Math.floor(s.planned_sec / 60);
      const pay = s.active_pings == null ? { minutes: plannedMin, full: true, idleMin: 0 } : payableFocusMinutes(plannedMin, s.active_pings);
      if (!pay.full) idleMin = pay.idleMin;
      const tierXp = focusXpFor(cfg.xp, pay.minutes);
      if (tierXp > 0) {
        const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from xp_transactions where user_id = ${userId} and reason = 'focus_session' and meta->>'day' = ${today}`;
        if (n >= cfg.xp.focusXpPerDay) reward.capped = true;
        else {
          const minutes = Math.round(s.planned_sec / 60);
          const paid = await awardStudyPoints(tx, userId, "focus_session", tierXp, `focus:${sessionId}`, {
            day: today, meta: { session: sessionId, minutes, task: s.task_id, ...(pay.full ? {} : { activeMinutes: pay.minutes, idleMinutes: pay.idleMin }) },
            label: `Focus session · ${minutes} min`, reward,
          });
          if (paid) { xp = paid.base + paid.bonus; bonus = paid.bonus; }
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
      minutes: Math.round(actual / 60), plannedMinutes: Math.round(s.planned_sec / 60), finished, xp, bonus, idleMinutes: idleMin, capped: reward.capped, task: s.task_title,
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
    // Missed days are covered first by the free monthly restores, then by bought Streak Freezes.
    const freeLeft = restoresLeft(today, user.streak_restore_month, user.streak_restores_used);
    const cover = missed > 0 && user.current_streak > 0 ? coverMissedDays(missed, freeLeft, user.streak_freezes) : null;
    const frozen = cover !== null;
    const current = gap === 1 || frozen ? user.current_streak + 1 : gap !== null && gap <= 0 ? user.current_streak : 1;
    if (cover && cover.free > 0) {
      const month = today.slice(0, 7);
      const usedNow = (user.streak_restore_month === month ? user.streak_restores_used : 0) + cover.free;
      await tx`update users set streak_restore_month = ${month}, streak_restores_used = ${usedNow} where id = ${user.id}`;
      user.streak_restore_month = month; user.streak_restores_used = usedNow;
      await notify(tx, user.id, { type: "xp", title: `Streak restored: your ${current}-day streak is safe`, body: `${cover.free === 1 ? "A free restore covered the day" : `${cover.free} free restores covered the days`} you missed. ${restoresLeft(today, month, usedNow)} free restores left this month.`, link: "/app/xp", dedupeKey: `restore:${today}` });
    }
    if (cover && cover.freezes > 0) {
      await tx`update users set streak_freezes = streak_freezes - ${cover.freezes} where id = ${user.id}`;
      user.streak_freezes -= cover.freezes;
      await notify(tx, user.id, { type: "xp", title: `Streak Freeze used: your ${current}-day streak is safe`, body: `${cover.freezes === 1 ? "One freeze covered the day" : `${cover.freezes} freezes covered the ${cover.freezes} days`} you missed. ${user.streak_freezes} left.`, link: "/app/xp", dedupeKey: `freeze:${today}` });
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

  await galaxyExtras(tx, user.id, today, reward);
  await evaluateAchievements(tx, user.id, today, reward);
  await updateChallenges(tx, user.id, today, reward);
}

// ---------------------------------------------------------------- Galaxy Rewards: daily challenges, collectibles

/** Today's counts for the daily challenges, from verified rows in the user's local day. */
export async function dailyCounts(db: Db | Tx, userId: string, today: string, timezone: string): Promise<DailyCounts> {
  const min = REWARD_RULES.testMinQuestions;
  const [c] = await db<{ fs: number; fm: number; t: number; t80: number; fr: number }[]>`
    select
      (select count(*)::int from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and verified and local_day = ${today}) as fs,
      (select coalesce(sum(actual_sec), 0)::int / 60 from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and verified and local_day = ${today}) as fm,
      (select count(*)::int from practice_attempts where user_id = ${userId} and total >= ${min} and (finished_at at time zone ${timezone})::date = ${today}::date) as t,
      (select count(*)::int from practice_attempts where user_id = ${userId} and total >= ${min} and score * 10 >= total * 8 and (finished_at at time zone ${timezone})::date = ${today}::date) as t80,
      (select count(*)::int from flashcard_reviews where user_id = ${userId} and counted and (reviewed_at at time zone ${timezone})::date = ${today}::date) as fr`;
  return { focus_sessions: c.fs, focus_minutes: c.fm, tests: c.t, test80: c.t80, flash_reviews: c.fr };
}

/**
 * Pays today's finished daily challenges (once each) and hands out collectibles whose milestone is
 * reached. Idempotent: daily_challenges_done has one row per user, day and challenge; collectibles use
 * the inventory ref key "collect:<item>".
 */
export async function galaxyExtras(tx: Tx, userId: string, today: string, reward: Reward) {
  const [u] = await tx<{ timezone: string }[]>`select timezone from users where id = ${userId}`;
  const counts = await dailyCounts(tx, userId, today, u.timezone);
  for (const c of dailyPicks(today)) {
    if (!dailyProgress(c, counts).done) continue;
    const ins = await tx`insert into daily_challenges_done (user_id, day, challenge_id) values (${userId}, ${today}, ${c.id}) on conflict do nothing returning 1`;
    if (!ins.length) continue;
    const ref = `daily-ch:${today}:${c.id}`;
    await awardStudyPoints(tx, userId, "daily_challenge", c.base, ref, { day: today, label: `Daily challenge: ${DAILY_NAME_EN[c.id] ?? c.id}`, meta: { challenge: c.id }, reward });
    await tx`update daily_challenges_done set xp_tx_id = (select id from xp_transactions where user_id = ${userId} and ref_key = ${ref})
      where user_id = ${userId} and day = ${today} and challenge_id = ${c.id}`;
    reward.challengesCompleted.push(DAILY_NAME_EN[c.id] ?? c.id);
  }
  await grantCollectibles(tx, userId);
}

/** Collectibles are never sold; each is earned once for a milestone (texts in galaxy.items.collect-*). */
export async function grantCollectibles(tx: Tx, userId: string) {
  const [m] = await tx<{ best: number; galaxies: number; tests: number; daily: number }[]>`
    select
      (select coalesce(best_streak, 0)::int from users where id = ${userId}) as best,
      (select count(*)::int from user_galaxies where user_id = ${userId}) as galaxies,
      (select count(*)::int from practice_attempts where user_id = ${userId}) as tests,
      (select count(*)::int from daily_challenges_done where user_id = ${userId}) as daily`;
  const earned: [string, boolean, string][] = [
    ["collect-streak-flame", m.best >= 7, "Streak Flame"],
    ["collect-first-galaxy", m.galaxies >= 1, "First Light"],
    ["collect-scholar-owl", m.tests >= 50, "Scholar Owl"],
    ["collect-challenge-comet", m.daily >= 30, "Challenge Comet"],
  ];
  for (const [item, ok, name] of earned) {
    if (!ok) continue;
    const ins = await tx`insert into galaxy_inventory (user_id, item_id, source, ref_key) values (${userId}, ${item}, 'collectible', ${`collect:${item}`})
      on conflict (user_id, ref_key) do nothing returning 1`;
    if (ins.length) await notify(tx, userId, { type: "xp", title: `New collectible: ${name}`, body: "It’s in your galaxy collection. Place it on your map.", link: "/app/galaxy#collection", dedupeKey: `collect:${item}` });
  }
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
    galaxies: number; items: number; legendary: number; study_seconds: number; daily_challenges: number;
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
      (select count(*)::int from projects where user_id = ${userId} and completed_at is not null) as projects_completed,
      (select count(*)::int from user_galaxies where user_id = ${userId}) as galaxies,
      (select count(distinct item_id)::int from galaxy_inventory where user_id = ${userId}) as items,
      (select count(*)::int from galaxy_inventory where user_id = ${userId} and item_id = any(${LEGENDARY_IDS})) as legendary,
      (select coalesce(sum(actual_sec), 0)::int from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and verified) as study_seconds,
      (select count(*)::int from daily_challenges_done where user_id = ${userId}) as daily_challenges`;
  const days = await db<{ d: string }[]>`
    select distinct (a.finished_at at time zone u.timezone)::date::text as d from practice_attempts a join users u on u.id = a.user_id where a.user_id = ${userId}`;
  return { ...s, test_days: longestDayRun(days.map((r) => r.d)) };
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
    criteria.type === "projects_completed" ? s.projects_completed :
    criteria.type === "galaxies" ? s.galaxies :
    criteria.type === "items" ? s.items :
    criteria.type === "legendary" ? s.legendary :
    criteria.type === "study_hours" ? Math.floor(s.study_seconds / 3600) :
    criteria.type === "test_days" ? s.test_days :
    criteria.type === "daily_challenges" ? s.daily_challenges : 0;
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
    // Achievements that need a paid plan pay spendable XP only: no leaderboard or level advantage from money.
    const paid = tierRank(a.tier_required) > tierRank("free");
    await awardXp(tx, userId, a.xp_reward, "achievement", `ach:${a.id}`, { day: today, label: `Achievement: ${a.name}`, reward, ...(paid ? { competitive: false, lifetime: false } : {}) });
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
