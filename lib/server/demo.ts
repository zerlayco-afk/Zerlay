import "server-only";
import { randomBytes } from "node:crypto";
import { sql, hasDatabase, type Tx } from "./db";
import { hashPassword } from "./auth";
import { focusXpFor, getConfig } from "./config";
import { addDays, localDay } from "./time";

export const DEMO_HOURS = 24;

/** True when the live demo can start: a database is configured and answers within 2.5 s. */
export async function demoAvailable(): Promise<boolean> {
  if (!hasDatabase()) return false;
  try {
    await Promise.race([sql`select 1`, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500))]);
    return true;
  } catch {
    return false;
  }
}
const MAX_ACTIVE_DEMOS = 500;

// The demo's sample data in the visitor's language (ru/az are drafts that still need a native speaker's review).
const DEMO_TEXT = {
  en: {
    name: "Demo Student", goals: ["Score 7.0 on the IELTS", "Launch my side project"], ielts: "IELTS prep", side: "Side project",
    essay: "Write IELTS essay: Task 2 practice",
    essaySteps: ["Read the prompt and underline the question", "Outline 2 body paragraphs (10 min)", "Write the first draft (25 min)", "Check grammar and word count"],
    vocab: "Vocabulary: 20 new words", reply: "Reply to the landing page feedback", listening: "Listening test: section 3",
    design: "Design the signup screen", designSteps: ["Sketch 3 layouts", "Pick one and build it in Figma"],
    book: "Book the IELTS test date", history: "Finish the history reading", plan: "Plan next week",
    done: ["Reading test: passage 1", "Set up the project repository", "Speaking practice with a friend", "Write the product one-liner", "Grammar drill: conditionals", "Clean up my study desk", "Vocabulary: 20 words"],
  },
  ru: {
    name: "Демо-студент", goals: ["Сдать IELTS на 7.0", "Запустить свой проект"], ielts: "Подготовка к IELTS", side: "Свой проект",
    essay: "Эссе IELTS: практика Task 2",
    essaySteps: ["Прочитать задание и подчеркнуть вопрос", "Набросать план двух абзацев (10 мин)", "Написать черновик (25 мин)", "Проверить грамматику и объём"],
    vocab: "Словарь: 20 новых слов", reply: "Ответить на отзывы о лендинге", listening: "Аудирование: часть 3",
    design: "Сделать дизайн экрана регистрации", designSteps: ["Набросать 3 варианта", "Выбрать один и собрать в Figma"],
    book: "Записаться на дату экзамена IELTS", history: "Дочитать материал по истории", plan: "Спланировать следующую неделю",
    done: ["Чтение: текст 1", "Создать репозиторий проекта", "Разговорная практика с другом", "Описать продукт одной фразой", "Грамматика: условные предложения", "Разобрать учебный стол", "Словарь: 20 слов"],
  },
  az: {
    name: "Demo tələbə", goals: ["IELTS-dən 7.0 almaq", "Öz layihəmi işə salmaq"], ielts: "IELTS hazırlığı", side: "Öz layihəm",
    essay: "IELTS esse: Task 2 məşqi",
    essaySteps: ["Tapşırığı oxu və sualın altını cız", "İki abzasın planını qur (10 dəq)", "Qaralamanı yaz (25 dəq)", "Qrammatikanı və söz sayını yoxla"],
    vocab: "Lüğət: 20 yeni söz", reply: "Lendinq haqqında rəylərə cavab ver", listening: "Dinləmə testi: 3-cü hissə",
    design: "Qeydiyyat ekranının dizaynını hazırla", designSteps: ["3 variant çək", "Birini seç və Figma-da qur"],
    book: "IELTS imtahan tarixinə yazıl", history: "Tarix materialını oxuyub bitir", plan: "Gələn həftəni planla",
    done: ["Oxu testi: 1-ci mətn", "Layihə repozitoriyasını qur", "Dostla danışıq məşqi", "Məhsulu bir cümlə ilə təsvir et", "Qrammatika: şərt cümlələri", "Dərs masamı səliqəyə sal", "Lüğət: 20 söz"],
  },
};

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
  const T = DEMO_TEXT[locale === "ru" || locale === "az" ? locale : "en"];

  return sql.begin(async (tx) => {
    const [u] = await tx<{ id: string }[]>`
      insert into users (email, password_hash, username, display_name, timezone, locale, role, is_demo, demo_expires_at, email_verified_at, onboarded_at, onboarding, daily_goal, weekly_goal)
      values (${`demo-${id}@demo.zerlay.app`}, ${hash}, ${`demo_${id}`}, ${T.name}, ${timezone}, ${locale}, 'user', true, now() + ${`${DEMO_HOURS} hours`}::interval, now(), now(),
        ${tx.json({ role: "student", goals: T.goals, challenges: ["procrastination", "starting"], workDays: [1, 2, 3, 4, 5, 6], dayStart: "08:00", dayEnd: "22:00", preferredHours: "morning", priorities: ["studies", "business"], planStyle: "light" } as never)}, 3, 15)
      returning id`;
    const uid = u.id;
    await tx`insert into subscriptions (user_id) values (${uid})`;

    const [ielts] = await tx<{ id: string }[]>`insert into projects (user_id, name, color) values (${uid}, ${T.ielts}, 'violet') returning id`;
    const [side] = await tx<{ id: string }[]>`insert into projects (user_id, name, color) values (${uid}, ${T.side}, 'blue') returning id`;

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
    const essay = await task({ title: T.essay, project: ielts.id, priority: "high", difficulty: "difficult", due: today, est: 45, spent: 1500,
      steps: T.essaySteps });
    await task({ title: T.vocab, project: ielts.id, priority: "medium", difficulty: "easy", due: today, est: 15 });
    await task({ title: T.reply, project: side.id, priority: "low", difficulty: "easy", due: today, est: 10 });
    await task({ title: T.listening, project: ielts.id, priority: "medium", due: addDays(today, 1), est: 30 });
    await task({ title: T.design, project: side.id, priority: "high", difficulty: "difficult", due: addDays(today, 2), est: 60, steps: T.designSteps });
    await task({ title: T.book, priority: "high", difficulty: "easy", due: addDays(today, 4), est: 10 });
    await task({ title: T.history, priority: "medium", due: addDays(today, -1), est: 40 }); // overdue
    await task({ title: T.plan, difficulty: "easy", est: 15 });

    // Done earlier this week
    const doneList: [string, number, string | undefined][] = [
      [T.done[0], 0, ielts.id], [T.done[1], 1, side.id], [T.done[2], 1, ielts.id],
      [T.done[3], 2, side.id], [T.done[4], 3, ielts.id], [T.done[5], 4, undefined], [T.done[6], 5, ielts.id],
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
