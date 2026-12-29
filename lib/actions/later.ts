"use server";

import { sql } from "@/lib/server/db";
import { actionUser } from "@/lib/server/auth";
import { localDay } from "@/lib/server/time";
import { act } from "./result";
import { createTask } from "./tasks";

export type LaterTask = { id: string; title: string; overdue: boolean; today: boolean };

/** Unfinished tasks Later reminds you about: overdue first, then today's, then the most important undated ones. */
export async function laterTasks() {
  return act(async () => {
    const u = await actionUser();
    const today = localDay(u.timezone);
    const rows = await sql<{ id: string; title: string; due: string | null }[]>`
      select id, title, to_char(due_date, 'YYYY-MM-DD') as due from tasks
      where user_id = ${u.id} and parent_id is null and status = 'pending' and (due_date is null or due_date <= ${today})
      order by (due_date is null), due_date, case priority when 'high' then 0 when 'medium' then 1 else 2 end, created_at
      limit 3`;
    const [{ due }] = await sql<{ due: number }[]>`
      select count(*)::int as due from tasks
      where user_id = ${u.id} and parent_id is null and status = 'pending' and due_date <= ${today}`;
    const items: LaterTask[] = rows.map((r) => ({ id: r.id, title: r.title, overdue: !!r.due && r.due < today, today: r.due === today }));
    return { due, items };
  });
}

/** Adds a task for today, straight from Later's bubble. */
export async function laterAddTask(title: string) {
  const day = await act(async () => localDay((await actionUser()).timezone));
  if (!day.ok) return day;
  return createTask({ title, dueDate: day.data });
}
