import "server-only";
import { sql } from "./db";
import { notify } from "./notify";
import { addDays, localDay } from "./time";

/**
 * Creates deadline and overdue reminders when the user opens the app (no cron needed).
 * Dedupe keys make each reminder appear at most once per task per day, and a summary
 * is used when there are many, to avoid flooding the notification center.
 */
export async function ensureReminders(userId: string, timezone: string) {
  const today = localDay(timezone);
  const tomorrow = addDays(today, 1);
  const due = await sql<{ id: string; title: string; due_date: string }[]>`
    select id, title, due_date::text as due_date from tasks
    where user_id = ${userId} and parent_id is null and status = 'pending' and due_date between ${today} and ${tomorrow}
    order by due_date limit 6`;
  if (due.length > 3) {
    await notify(sql, userId, { type: "deadline", title: `${due.length} tasks due soon`, body: "Open Tasks to plan them.", link: "/app/tasks?view=today", dedupeKey: `deadline-sum:${today}` });
  } else {
    for (const t of due) {
      await notify(sql, userId, { type: "deadline", title: `Due ${t.due_date === today ? "today" : "tomorrow"}: ${t.title}`, link: "/app/tasks", dedupeKey: `deadline:${t.id}:${today}` });
    }
  }
  const [{ overdue }] = await sql<{ overdue: number }[]>`
    select count(*)::int as overdue from tasks where user_id = ${userId} and parent_id is null and status = 'pending' and due_date < ${today}`;
  if (overdue > 0) {
    await notify(sql, userId, { type: "task_reminder", title: `${overdue} overdue ${overdue === 1 ? "task" : "tasks"}`, body: "Pick one small step, or reschedule what no longer fits.", link: "/app/tasks?view=overdue", dedupeKey: `overdue:${today}` });
  }
}
