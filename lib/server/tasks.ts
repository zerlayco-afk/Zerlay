import "server-only";
import { sql } from "./db";
import { addDays } from "./time";
import { getConfig, taskFocusTarget } from "./config";

export type TaskView = "today" | "upcoming" | "overdue" | "nodate" | "completed" | "all";

export type TaskRow = {
  id: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  difficulty: "easy" | "medium" | "difficult";
  due_date: string | null;
  estimate_min: number | null;
  recurrence: string;
  status: "pending" | "completed";
  completed_day: string | null;
  project_id: string | null;
  project_name: string | null;
  project_color: string | null;
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  time_spent_sec: number;
  focus_verified: boolean;
  focus_target_min: number;
  focus_required_sec: number;
  subtasks_total: number;
  subtasks_done: number;
  created_at: string;
};

export type SubtaskRow = { id: string; parent_id: string; title: string; status: "pending" | "completed" };

export async function listTasks(userId: string, today: string, opts: { view?: TaskView; projectId?: string | null; q?: string | null; limit?: number } = {}) {
  const view = opts.view ?? "all";
  const q = opts.q?.trim() ? `%${opts.q.trim().replace(/[%_]/g, "")}%` : null;
  const rows = await sql<TaskRow[]>`
    select t.id, t.title, t.description, t.priority, t.difficulty, t.due_date::text as due_date, t.estimate_min, t.recurrence, t.status,
           t.completed_day::text as completed_day, t.project_id, p.name as project_name, p.color as project_color,
           t.category_id, c.name as category_name, c.color as category_color, t.time_spent_sec, t.focus_verified, t.ai_target_min, t.created_at::text as created_at,
           (select count(*)::int from tasks s where s.parent_id = t.id) as subtasks_total,
           (select count(*)::int from tasks s where s.parent_id = t.id and s.status = 'completed') as subtasks_done
    from tasks t
    left join projects p on p.id = t.project_id
    left join categories c on c.id = t.category_id
    where t.user_id = ${userId} and t.parent_id is null
      ${opts.projectId ? sql`and t.project_id = ${opts.projectId}` : sql``}
      ${q ? sql`and (t.title ilike ${q} or t.description ilike ${q})` : sql``}
      ${view === "today" ? sql`and ((t.status = 'pending' and t.due_date <= ${today}) or (t.status = 'completed' and t.completed_day = ${today}))` : sql``}
      ${view === "upcoming" ? sql`and t.status = 'pending' and t.due_date > ${today}` : sql``}
      ${view === "overdue" ? sql`and t.status = 'pending' and t.due_date < ${today}` : sql``}
      ${view === "nodate" ? sql`and t.status = 'pending' and t.due_date is null` : sql``}
      ${view === "completed" ? sql`and t.status = 'completed'` : sql``}
    order by
      ${view === "completed" ? sql`t.completed_at desc` : sql`(t.status = 'completed'), t.due_date asc nulls last, case t.priority when 'high' then 0 when 'medium' then 1 else 2 end, t.created_at desc`}
    limit ${opts.limit ?? 300}`;
  const rules = (await getConfig()).xp;
  return rows.map((r) => {
    const { targetMin, requiredSec } = taskFocusTarget(rules, r.difficulty, (r as TaskRow & { ai_target_min: number | null }).ai_target_min);
    return { ...r, focus_target_min: targetMin, focus_required_sec: requiredSec };
  });
}

export async function listSubtasks(userId: string, parentIds: string[]) {
  if (!parentIds.length) return [];
  return sql<SubtaskRow[]>`
    select id, parent_id, title, status from tasks where user_id = ${userId} and parent_id = any(${parentIds}) order by created_at`;
}

export async function taskCounts(userId: string, today: string) {
  const [r] = await sql<{ today: number; upcoming: number; overdue: number; nodate: number; completed: number; all: number }[]>`
    select
      count(*) filter (where (status = 'pending' and due_date <= ${today}) or (status = 'completed' and completed_day = ${today}))::int as today,
      count(*) filter (where status = 'pending' and due_date > ${today})::int as upcoming,
      count(*) filter (where status = 'pending' and due_date < ${today})::int as overdue,
      count(*) filter (where status = 'pending' and due_date is null)::int as nodate,
      count(*) filter (where status = 'completed')::int as completed,
      count(*)::int as all
    from tasks where user_id = ${userId} and parent_id is null`;
  return r;
}

export async function listProjects(userId: string) {
  return sql<{ id: string; name: string; color: string; archived: boolean; completed: boolean; total: number; done: number }[]>`
    select p.id, p.name, p.color, p.archived_at is not null as archived, p.completed_at is not null as completed,
      (select count(*)::int from tasks t where t.project_id = p.id and t.parent_id is null) as total,
      (select count(*)::int from tasks t where t.project_id = p.id and t.parent_id is null and t.status = 'completed') as done
    from projects p where p.user_id = ${userId} order by p.archived_at nulls first, p.created_at`;
}

export async function listCategories(userId: string) {
  return sql<{ id: string; name: string; color: string }[]>`select id, name, color from categories where user_id = ${userId} order by name`;
}

export async function weekCompletion(userId: string, today: string) {
  const start = addDays(today, -6);
  const rows = await sql<{ day: string; n: number }[]>`
    select completed_day::text as day, count(*)::int as n from tasks
    where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day between ${start} and ${today}
    group by completed_day`;
  const map = new Map(rows.map((r) => [r.day, r.n]));
  return Array.from({ length: 7 }, (_, i) => { const d = addDays(start, i); return { day: d, n: map.get(d) ?? 0 }; });
}
