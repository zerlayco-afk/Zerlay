"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { completeTask, completeProject, uncompleteTask, emptyReward, type Reward } from "@/lib/server/engine";
import { getEntitlements } from "@/lib/server/entitlements";
import { listSubtasks } from "@/lib/server/tasks";
import { localDay } from "@/lib/server/time";
import { act } from "./result";

const uuid = z.uuid("Invalid id.");
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.").nullable().optional();

const TaskInput = z.object({
  title: z.string().trim().min(1, "Give the task a title.").max(160, "Keep the title under 160 characters."),
  description: z.string().max(4000).optional().default(""),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  difficulty: z.enum(["easy", "medium", "difficult"]).default("medium"),
  dueDate: dateStr,
  estimateMin: z.coerce.number().int().min(1).max(1440).nullable().optional(),
  recurrence: z.enum(["none", "daily", "weekdays", "weekly", "monthly"]).default("none"),
  projectId: uuid.nullable().optional(),
  categoryId: uuid.nullable().optional(),
  subtasks: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
});
export type TaskInputT = z.input<typeof TaskInput>;

async function checkRecurrence(userId: string, recurrence: string) {
  if (recurrence === "weekdays" || recurrence === "monthly") {
    const ent = await getEntitlements(userId);
    if (!ent.has("custom_recurrence")) throw new ActionError("Weekday and monthly repeats are part of Gold. Daily and weekly repeats are free.");
  }
}

async function ownsRefs(userId: string, projectId?: string | null, categoryId?: string | null) {
  if (projectId) {
    const [p] = await sql`select 1 from projects where id = ${projectId} and user_id = ${userId}`;
    if (!p) throw new ActionError("Project not found.");
  }
  if (categoryId) {
    const [c] = await sql`select 1 from categories where id = ${categoryId} and user_id = ${userId}`;
    if (!c) throw new ActionError("Category not found.");
  }
}

function refresh() {
  revalidatePath("/app", "layout");
}

export async function createTask(input: TaskInputT) {
  return act(async () => {
    const u = await actionUser();
    const d = TaskInput.parse(input);
    await checkRecurrence(u.id, d.recurrence);
    await ownsRefs(u.id, d.projectId, d.categoryId);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from tasks where user_id = ${u.id} and status = 'pending'`;
    if (n >= 2000) throw new ActionError("You’ve reached the limit of 2,000 open tasks. Complete or delete some first.");
    const id = await sql.begin(async (tx) => {
      const [t] = await tx<{ id: string }[]>`
        insert into tasks (user_id, title, description, priority, difficulty, due_date, estimate_min, recurrence, project_id, category_id)
        values (${u.id}, ${d.title}, ${d.description}, ${d.priority}, ${d.difficulty}, ${d.dueDate ?? null}, ${d.estimateMin ?? null}, ${d.recurrence}, ${d.projectId ?? null}, ${d.categoryId ?? null})
        returning id`;
      for (const s of d.subtasks ?? []) {
        await tx`insert into tasks (user_id, parent_id, title, difficulty, project_id, created_at) values (${u.id}, ${t.id}, ${s}, 'easy', ${d.projectId ?? null}, clock_timestamp())`;
      }
      return t.id;
    });
    refresh();
    return { id };
  });
}

export async function updateTask(id: string, input: TaskInputT) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(id);
    const d = TaskInput.parse(input);
    await checkRecurrence(u.id, d.recurrence);
    await ownsRefs(u.id, d.projectId, d.categoryId);
    const res = await sql`
      update tasks set title = ${d.title}, description = ${d.description}, priority = ${d.priority}, difficulty = ${d.difficulty},
        postponed_count = postponed_count + ${postponeSql(d.dueDate ?? null, localDay(u.timezone))},
        due_date = ${d.dueDate ?? null}, estimate_min = ${d.estimateMin ?? null}, recurrence = ${d.recurrence},
        project_id = ${d.projectId ?? null}, category_id = ${d.categoryId ?? null}, updated_at = now()
      where id = ${id} and user_id = ${u.id} and parent_id is null`;
    if (!res.count) throw new ActionError("Task not found.");
    refresh();
    return null;
  });
}

/** 1 when the new due date postpones the task (a later date, or clearing a date that is today or past), else 0. Same rule as isPostpone(). */
const postponeSql = (to: string | null, today: string) =>
  sql`(case when due_date is null then 0 when ${to}::date is null then (case when due_date <= ${today}::date then 1 else 0 end) when ${to}::date > due_date then 1 else 0 end)`;

/** Moves a task to another day (calendar drag and drop or "Move to date"). Counts as postponing when the day is later. */
export async function moveTask(id: string, day: string) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(id);
    const to = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.").parse(day);
    const res = await sql`
      update tasks set postponed_count = postponed_count + ${postponeSql(to, localDay(u.timezone))}, due_date = ${to}, updated_at = now()
      where id = ${id} and user_id = ${u.id} and parent_id is null and status = 'pending'`;
    if (!res.count) throw new ActionError("Task not found.");
    refresh();
    return null;
  });
}

export async function deleteTask(id: string) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(id);
    const res = await sql`delete from tasks where id = ${id} and user_id = ${u.id}`;
    if (!res.count) throw new ActionError("Task not found.");
    refresh();
    return null;
  });
}

/** Completes or reopens a task. XP and bonuses are calculated on the server only. */
export async function setTaskDone(id: string, done: boolean) {
  return act<Reward>(async () => {
    const u = await actionUser();
    uuid.parse(id);
    const reward = await sql.begin(async (tx) => (done ? completeTask(tx, u.id, id) : (await uncompleteTask(tx, u.id, id), emptyReward())));
    refresh();
    return reward;
  });
}

export async function addSubtask(parentId: string, title: string) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(parentId);
    const t = z.string().trim().min(1, "Write the step first.").max(160).parse(title);
    const [p] = await sql<{ project_id: string | null }[]>`select project_id from tasks where id = ${parentId} and user_id = ${u.id} and parent_id is null`;
    if (!p) throw new ActionError("Task not found.");
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from tasks where parent_id = ${parentId}`;
    if (n >= 30) throw new ActionError("A task can have up to 30 subtasks.");
    const [s] = await sql<{ id: string }[]>`insert into tasks (user_id, parent_id, title, difficulty, project_id) values (${u.id}, ${parentId}, ${t}, 'easy', ${p.project_id}) returning id`;
    refresh();
    return { id: s.id };
  });
}

export async function getSubtasks(parentId: string) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(parentId);
    return listSubtasks(u.id, [parentId]);
  });
}

export async function renameSubtask(id: string, title: string) {
  return act(async () => {
    const u = await actionUser();
    const t = z.string().trim().min(1).max(160).parse(title);
    await sql`update tasks set title = ${t}, updated_at = now() where id = ${uuid.parse(id)} and user_id = ${u.id} and parent_id is not null`;
    refresh();
    return null;
  });
}

/* ---------------------------------------------------------------- projects */
const colors = ["violet", "blue", "green", "pink", "orange", "slate"] as const;
const ProjectInput = z.object({ name: z.string().trim().min(1, "Name your project.").max(60), color: z.enum(colors).default("violet") });

export async function createProject(input: z.input<typeof ProjectInput>) {
  return act(async () => {
    const u = await actionUser();
    const d = ProjectInput.parse(input);
    const ent = await getEntitlements(u.id);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from projects where user_id = ${u.id} and archived_at is null`;
    if (ent.plan.maxProjects !== null && n >= ent.plan.maxProjects) {
      throw new ActionError(`Your ${ent.plan.name} plan includes ${ent.plan.maxProjects} active projects. Archive one, or upgrade for more.`);
    }
    const [p] = await sql<{ id: string }[]>`insert into projects (user_id, name, color) values (${u.id}, ${d.name}, ${d.color}) returning id`;
    refresh();
    return { id: p.id };
  });
}

export async function updateProject(id: string, input: z.input<typeof ProjectInput> & { archived?: boolean }) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(id);
    const d = ProjectInput.parse(input);
    if (input.archived === false) {
      const ent = await getEntitlements(u.id);
      const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from projects where user_id = ${u.id} and archived_at is null`;
      if (ent.plan.maxProjects !== null && n >= ent.plan.maxProjects) throw new ActionError(`Your plan includes ${ent.plan.maxProjects} active projects. Archive another one first.`);
    }
    const res = await sql`
      update projects set name = ${d.name}, color = ${d.color},
        archived_at = ${input.archived === undefined ? sql`archived_at` : input.archived ? sql`now()` : null}
      where id = ${id} and user_id = ${u.id}`;
    if (!res.count) throw new ActionError("Project not found.");
    refresh();
    return null;
  });
}

export async function deleteProject(id: string, deleteTasks: boolean) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(id);
    await sql.begin(async (tx) => {
      if (deleteTasks) await tx`delete from tasks where project_id = ${id} and user_id = ${u.id}`;
      const res = await tx`delete from projects where id = ${id} and user_id = ${u.id}`;
      if (!res.count) throw new ActionError("Project not found.");
    });
    refresh();
    return null;
  });
}

/* ---------------------------------------------------------------- categories */
export async function createCategory(input: { name: string; color?: string }) {
  return act(async () => {
    const u = await actionUser();
    const name = z.string().trim().min(1, "Name the category.").max(30).parse(input.name);
    const color = z.enum(colors).default("blue").parse(input.color ?? "blue");
    const ent = await getEntitlements(u.id);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from categories where user_id = ${u.id}`;
    if (!ent.has("advanced_categories") && n >= 5) throw new ActionError("The Free plan includes 5 categories. Silver adds unlimited categories.");
    try {
      const [c] = await sql<{ id: string }[]>`insert into categories (user_id, name, color) values (${u.id}, ${name}, ${color}) returning id`;
      refresh();
      return { id: c.id };
    } catch (e) {
      if ((e as { code?: string }).code === "23505") throw new ActionError("You already have a category with that name.");
      throw e;
    }
  });
}

export async function deleteCategory(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`delete from categories where id = ${uuid.parse(id)} and user_id = ${u.id}`;
    refresh();
    return null;
  });
}

export async function markProjectComplete(id: string) {
  return act<Reward>(async () => {
    const u = await actionUser();
    uuid.parse(id);
    const reward = await sql.begin((tx) => completeProject(tx, u.id, id));
    refresh();
    return reward;
  });
}

/** Reopens a completed project. Project XP already earned stays and can't be earned again. */
export async function reopenProject(id: string) {
  return act(async () => {
    const u = await actionUser();
    uuid.parse(id);
    const ent = await getEntitlements(u.id);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from projects where user_id = ${u.id} and archived_at is null`;
    if (ent.plan.maxProjects !== null && n >= ent.plan.maxProjects) throw new ActionError(`Your plan includes ${ent.plan.maxProjects} active projects. Archive another one first.`);
    await sql`update projects set completed_at = null, archived_at = null where id = ${id} and user_id = ${u.id}`;
    refresh();
    return null;
  });
}
