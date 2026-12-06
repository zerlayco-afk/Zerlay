import "server-only";
import { randomBytes } from "node:crypto";
import { sql, type Tx } from "./db";
import { hashPassword } from "./auth";
import { focusXpFor, getConfig } from "./config";
import { addDays, localDay } from "./time";

export const DEMO_HOURS = 24;
const MAX_ACTIVE_DEMOS = 500;

/**
 * Creates a real, fully working account filled with a believable week of activity, so visitors can try every
 * feature without signing up. Demo accounts expire after DEMO_HOURS and are removed by the daily job.
 * They never appear on leaderboards, search or public profiles. All XP below is written through the ledger,
 * so the balance always equals the sum of its transactions.
 */
export async function createDemoAccount(timezone: string, locale = "en") {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from users where is_demo`;
  if (n >= MAX_ACTIVE_DEMOS) return null;
  const cfg = await getConfig();
  const id = randomBytes(4).toString("hex");
  const hash = await hashPassword(randomBytes(24).toString("base64url"));
  const today = localDay(timezone);

  return sql.begin(async (tx) => {
    const [u] = await tx<{ id: string }[]>`
      insert into users (email, password_hash, username, display_name, timezone, locale, role, is_demo, demo_expires_at, email_verified_at, onboarded_at, onboarding, daily_goal, weekly_goal)
      values (${`demo-${id}@demo.zerlay.app`}, ${hash}, ${`demo_${id}`}, 'Demo Student', ${timezone}, ${locale}, 'user', true, now() + ${`${DEMO_HOURS} hours`}::interval, now(), now(),
        ${tx.json({ role: "student", goals: ["Score 7.0 on the IELTS", "Launch my side project"], challenges: ["procrastination", "starting"], workDays: [1, 2, 3, 4, 5, 6], dayStart: "08:00", dayEnd: "22:00", preferredHours: "morning", priorities: ["studies", "business"], planStyle: "light" } as never)}, 3, 15)
      returning id`;
    const uid = u.id;
    await tx`insert into subscriptions (user_id) values (${uid})`;

    const [ielts] = await tx<{ id: string }[]>`insert into projects (user_id, name, color) values (${uid}, 'IELTS prep', 'violet') returning id`;
    const [side] = await tx<{ id: string }[]>`insert into projects (user_id, name, color) values (${uid}, 'Side project', 'blue') returning id`;

    const task = async (t: { title: string; project?: string; priority?: string; difficulty?: string; due?: string | null; est?: number; doneDay?: string; spent?: number; steps?: string[]; desc?: string }) => {
      const done = Boolean(t.doneDay);
      const [row] = await tx<{ id: string }[]>`
        insert into tasks (user_id, project_id, title, description, priority, difficulty, due_date, estimate_min, status, completed_at, completed_day, time_spent_sec, focus_verified)
        values (${uid}, ${t.project ?? null}, ${t.title}, ${t.desc ?? ""}, ${t.priority ?? "medium"}, ${t.difficulty ?? "medium"}, ${t.due ?? null}, ${t.est ?? null},
          ${done ? "completed" : "pending"}, ${done ? new Date(`${t.doneDay}T15:00:00Z`) : null}, ${t.doneDay ?? null}, ${t.spent ?? 0}, ${done && (t.spent ?? 0) >= 1200})
        returning id`;
      for (const s of t.steps ?? []) await tx`insert into tasks (user_id, parent_id, title, status, created_at) values (${uid}, ${row.id}, ${s}, 'pending', clock_timestamp())`;
      return row.id;
    };

    // Today and the week ahead
    const essay = await task({ title: "Write IELTS essay: Task 2 practice", project: ielts.id, priority: "high", difficulty: "difficult", due: today, est: 45, spent: 1500,
      steps: ["Read the prompt and underline the question", "Outline 2 body paragraphs (10 min)", "Write the first draft (25 min)", "Check grammar and word count"] });
    await task({ title: "Vocabulary: 20 new words", project: ielts.id, priority: "medium", difficulty: "easy", due: today, est: 15 });
    await task({ title: "Reply to the landing page feedback", project: side.id, priority: "low", difficulty: "easy", due: today, est: 10 });
    await task({ title: "Listening test: section 3", project: ielts.id, priority: "medium", due: addDays(today, 1), est: 30 });
    await task({ title: "Design the signup screen", project: side.id, priority: "high", difficulty: "difficult", due: addDays(today, 2), est: 60, steps: ["Sketch 3 layouts", "Pick one and build it in Figma"] });
    await task({ title: "Book the IELTS test date", priority: "high", difficulty: "easy", due: addDays(today, 4), est: 10 });
    await task({ title: "Finish the history reading", priority: "medium", due: addDays(today, -1), est: 40 }); // overdue
    await task({ title: "Plan next week", difficulty: "easy", est: 15 });

    // Done earlier this week
    const doneList: [string, number, string | undefined][] = [
      ["Reading test: passage 1", 0, ielts.id], ["Set up the project repository", 1, side.id], ["Speaking practice with a friend", 1, ielts.id],
      ["Write the product one-liner", 2, side.id], ["Grammar drill: conditionals", 3, ielts.id], ["Clean up my study desk", 4, undefined], ["Vocabulary: 20 words", 5, ielts.id],
    ];
    for (const [title, ago, project] of doneList) await task({ title, project, doneDay: addDays(today, -ago), spent: 1500, est: 25 });

    // A week of finished focus sessions, each paid through the ledger exactly like a real one.
    const sessions: [number, number][] = [[6, 25], [5, 25], [5, 60], [4, 25], [3, 10], [2, 25], [2, 25], [1, 60], [0, 25]];
    const days = new Map<string, { focus: number; xp: number; tasks: number }>();
    for (const [ago, min] of sessions) {
      const day = addDays(today, -ago);
      const xp = focusXpFor(cfg.xp, min);
      const end = new Date(`${day}T${String(9 + (min % 5)).padStart(2, "0")}:30:00Z`);
      const [s] = await tx<{ id: string }[]>`
        insert into focus_sessions (user_id, task_id, kind, planned_sec, started_at, ended_at, actual_sec, status, local_day, verified, xp)
        values (${uid}, ${ago === 0 ? essay : null}, 'focus', ${min * 60}, ${new Date(end.getTime() - min * 60_000)}, ${end}, ${min * 60}, 'completed', ${day}, true, ${xp})
        returning id`;
      await ledger(tx, uid, xp, "focus_session", `focus:${s.id}`, { session: s.id, minutes: min, day }, end);
      const d = days.get(day) ?? { focus: 0, xp: 0, tasks: 0 };
      d.focus += min * 60; d.xp += xp; days.set(day, d);
    }
    for (const [, ago] of doneList) { const day = addDays(today, -ago); const d = days.get(day) ?? { focus: 0, xp: 0, tasks: 0 }; d.tasks++; days.set(day, d); }

    // Two early achievements, with their real XP.
    const achs = await tx<{ id: string; xp: number }[]>`select id, xp_reward as xp from achievements where id in ('first-step', 'first-focus')`;
    for (const a of achs) {
      await tx`insert into user_achievements (user_id, achievement_id, unlocked_at) values (${uid}, ${a.id}, ${new Date(`${addDays(today, -6)}T12:00:00Z`)})`;
      if (a.xp > 0) await ledger(tx, uid, a.xp, "achievement", `ach:${a.id}`, { achievement: a.id }, new Date(`${addDays(today, -6)}T12:00:00Z`));
      const d = days.get(addDays(today, -6))!; d.xp += a.xp;
    }

    for (const [day, d] of days) {
      await tx`insert into activity_days (user_id, day, tasks_completed, focus_seconds, xp_earned) values (${uid}, ${day}, ${d.tasks}, ${d.focus}, ${d.xp})`;
    }
    const [{ total }] = await tx<{ total: number }[]>`select coalesce(sum(amount), 0)::int as total from xp_transactions where user_id = ${uid}`;
    await tx`update users set xp_balance = ${total}, xp_lifetime = ${total}, current_streak = 7, best_streak = 7, last_active_day = ${today}, streak_freezes = 1 where id = ${uid}`;
    return uid;
  });
}

async function ledger(tx: Tx, userId: string, amount: number, reason: string, refKey: string, meta: Record<string, unknown>, at: Date) {
  if (amount <= 0) return;
  await tx`insert into xp_transactions (user_id, amount, reason, ref_key, competitive, meta, created_at)
           values (${userId}, ${amount}, ${reason}, ${refKey}, true, ${tx.json(meta as never)}, ${at})`;
}

/** Daily job: removes expired demo accounts (everything they own is deleted with them). */
export async function cleanupDemoAccounts() {
  const rows = await sql`delete from users where is_demo and demo_expires_at < now() returning 1`;
  return { removed: rows.length };
}
