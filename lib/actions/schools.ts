"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql, type Db } from "@/lib/server/db";
import { ActionError, actionUser, noAccount } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { notify } from "@/lib/server/notify";
import { EDU_TRIAL_DAYS, SCHOOL_MAX_TEACHERS } from "@/lib/server/config";
import { deliver } from "@/lib/server/classes";
import { mySchool, type TemplateItem } from "@/lib/server/schools";
import { localDay } from "@/lib/server/time";
import { act } from "./result";

const uuid = z.uuid("Invalid id.");
const SchoolName = z.string().trim().min(2, "Name the school (at least 2 characters).").max(100, "Keep the school name under 100 characters.");
const MAX_TEMPLATES = 100, MAX_ITEMS = 100, MAX_ASSIGNMENTS = 300;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I, so codes are easy to read out loud

const refresh = () => { revalidatePath("/app/school"); revalidatePath("/app/classes", "layout"); };

async function freshInvite(db: Db): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = Array.from({ length: 8 }, () => CODE_CHARS[randomInt(0, CODE_CHARS.length)]).join("");
    const [taken] = await db`select 1 from schools where invite_code = ${code}`;
    if (!taken) return code;
  }
  throw new ActionError("Couldn’t create an invite code. Please try again.");
}

async function teacherOnly() {
  const u = await actionUser();
  if (noAccount(u)) throw new ActionError("Guest and demo accounts can’t use ZERLAY EDU. Create a free account first.");
  if (u.account_type !== "teacher") throw new ActionError("ZERLAY EDU is for teacher accounts. Switch your account type to Teacher in Settings.");
  return u;
}

async function ownerSchool(db: Db, userId: string) {
  const [s] = await db<{ id: string }[]>`select school_id as id from school_members where user_id = ${userId} and role = 'owner'`;
  if (!s) throw new ActionError("Only the school’s owner can do this.");
  return s.id;
}

/** Creates a school with a free 30-day ZERLAY EDU trial. One school (and one trial) per owner. */
export async function createSchool(name: string) {
  return act(async () => {
    const u = await teacherOnly();
    const n = SchoolName.parse(name);
    if (!(await rateLimit(`school-create:${u.id}`, 5, 3600))) throw new ActionError("Too many attempts. Try again in an hour.");
    await sql.begin(async (tx) => {
      const [inSchool] = await tx`select 1 from school_members where user_id = ${u.id}`;
      if (inSchool) throw new ActionError("You’re already in a school. Leave it first.");
      const [owned] = await tx`select 1 from schools where owner_id = ${u.id}`;
      if (owned) throw new ActionError("You’ve already used your free trial.");
      const [s] = await tx<{ id: string }[]>`
        insert into schools (name, owner_id, invite_code, trial_ends_at, active_until)
        values (${n}, ${u.id}, ${await freshInvite(tx)}, now() + make_interval(days => ${EDU_TRIAL_DAYS}), now() + make_interval(days => ${EDU_TRIAL_DAYS}))
        returning id`;
      await tx`insert into school_members (school_id, user_id, role) values (${s.id}, ${u.id}, 'owner')`;
    });
    refresh();
    return null;
  });
}

/** A teacher joins a school with its 8-character invite code. */
export async function joinSchool(rawCode: string) {
  return act(async () => {
    const u = await teacherOnly();
    const code = z.string().regex(/^[A-Z0-9]{8}$/, "School invite codes have 8 letters and digits.").parse(rawCode.replace(/[\s-]/g, "").toUpperCase());
    if (!(await rateLimit(`school-join:${u.id}`, 10, 3600))) throw new ActionError("Too many attempts. Try again in an hour.");
    const school = await sql.begin(async (tx) => {
      const [inSchool] = await tx`select 1 from school_members where user_id = ${u.id}`;
      if (inSchool) throw new ActionError("You’re already in a school. Leave it first.");
      const [s] = await tx<{ id: string; name: string; owner_id: string }[]>`select id, name, owner_id from schools where invite_code = ${code} for update`;
      if (!s) throw new ActionError("No school with this invite code. Check it with your school.");
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from school_members where school_id = ${s.id}`;
      if (n >= SCHOOL_MAX_TEACHERS) throw new ActionError(`A school can have up to ${SCHOOL_MAX_TEACHERS} teachers.`);
      await tx`insert into school_members (school_id, user_id, role) values (${s.id}, ${u.id}, 'teacher')`;
      await notify(tx, s.owner_id, { type: "class", title: `${u.display_name} joined ${s.name}`, body: "A new teacher joined your school on ZERLAY EDU.", link: "/app/school", dedupeKey: `school-join:${s.id}:${u.id}` });
      return { name: s.name };
    });
    refresh();
    return school;
  });
}

/** A teacher (not the owner) leaves their school. Their classes stay; their templates stop being shared. */
export async function leaveSchool() {
  return act(async () => {
    const u = await actionUser();
    await sql.begin(async (tx) => {
      const [m] = await tx<{ role: string }[]>`select role from school_members where user_id = ${u.id}`;
      if (!m) throw new ActionError("You’re not in a school.");
      if (m.role === "owner") throw new ActionError("The owner can’t leave the school.");
      await tx`delete from school_members where user_id = ${u.id}`;
      await tx`update class_templates set school_id = null, shared = false where owner_id = ${u.id}`;
    });
    refresh();
    return null;
  });
}

export async function removeSchoolTeacher(userId: string) {
  return act(async () => {
    const u = await actionUser();
    const tid = uuid.parse(userId);
    if (tid === u.id) throw new ActionError("The owner can’t leave the school.");
    await sql.begin(async (tx) => {
      const sid = await ownerSchool(tx, u.id);
      const [r] = await tx`delete from school_members where school_id = ${sid} and user_id = ${tid} and role = 'teacher' returning user_id`;
      if (!r) throw new ActionError("Teacher not found in your school.");
      await tx`update class_templates set school_id = null, shared = false where owner_id = ${tid}`;
    });
    refresh();
    return null;
  });
}

export async function renameSchool(name: string) {
  return act(async () => {
    const u = await actionUser();
    const n = SchoolName.parse(name);
    const sid = await ownerSchool(sql, u.id);
    await sql`update schools set name = ${n} where id = ${sid}`;
    refresh();
    return null;
  });
}

/** New invite code; the old one stops working. Teachers already in the school stay. */
export async function newSchoolInvite() {
  return act(async () => {
    const u = await actionUser();
    const code = await sql.begin(async (tx) => {
      const sid = await ownerSchool(tx, u.id);
      const c = await freshInvite(tx);
      await tx`update schools set invite_code = ${c} where id = ${sid}`;
      return c;
    });
    refresh();
    return { code };
  });
}

/* ------------------------------------------------------------------ class templates */
async function requireEdu(db: Db, userId: string) {
  const s = await mySchool(userId, db);
  if (!s?.active) throw new ActionError("Class templates are part of ZERLAY EDU. Start a free trial for your school first.");
  return s;
}

const TemplateInput = z.object({
  name: z.string().trim().min(1, "Name the template.").max(80, "Keep the template name under 80 characters."),
  shared: z.boolean().default(false),
});

/** Saves the class's tasks and homework (not decks or tests) as a template. Due dates become “days after you apply it”. */
export async function saveClassTemplate(classId: string, input: z.input<typeof TemplateInput>) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId);
    const v = TemplateInput.parse(input);
    const r = await sql.begin(async (tx) => {
      const school = await requireEdu(tx, u.id);
      const [c] = await tx<{ subject: string }[]>`select subject from classes where id = ${id} and teacher_id = ${u.id}`;
      if (!c) throw new ActionError("Class not found.");
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from class_templates where owner_id = ${u.id}`;
      if (n >= MAX_TEMPLATES) throw new ActionError(`You can keep up to ${MAX_TEMPLATES} templates. Delete old ones first.`);
      const rows = await tx<(TemplateItem & { skipped: boolean })[]>`
        select kind, title, topic, instructions, estimate_min, kind not in ('task', 'homework') as skipped,
          case when due_date is null then null else greatest(0, least(365, due_date - created_at::date)) end as due_in_days
        from class_assignments where class_id = ${id} order by coalesce(due_date, created_at::date), created_at`;
      const items: TemplateItem[] = rows.filter((x) => !x.skipped).slice(0, MAX_ITEMS)
        .map(({ kind, title, topic, instructions, estimate_min, due_in_days }) => ({ kind, title, topic, instructions, estimate_min, due_in_days }));
      if (!items.length) throw new ActionError("This class has no tasks or homework to save yet.");
      await tx`insert into class_templates (owner_id, school_id, name, subject, shared, items) values (${u.id}, ${school.id}, ${v.name}, ${c.subject}, ${v.shared}, ${tx.json(items as never)})`;
      return { saved: items.length, skipped: rows.filter((x) => x.skipped).length };
    });
    refresh();
    return r;
  });
}

/** Adds a template's tasks and homework to one of the teacher's classes and gives every student their copy. */
export async function applyClassTemplate(templateId: string, classId: string) {
  return act(async () => {
    const u = await actionUser();
    const tid = uuid.parse(templateId), id = uuid.parse(classId);
    const added = await sql.begin(async (tx) => {
      const school = await requireEdu(tx, u.id);
      const [t] = await tx<{ items: TemplateItem[] }[]>`
        select items from class_templates where id = ${tid} and (owner_id = ${u.id} or (shared and school_id = ${school.id}))`;
      if (!t) throw new ActionError("Template not found.");
      const [c] = await tx<{ name: string; archived: boolean }[]>`select name, archived_at is not null as archived from classes where id = ${id} and teacher_id = ${u.id} for update`;
      if (!c) throw new ActionError("Class not found.");
      if (c.archived) throw new ActionError("This class is archived. Restore it to add assignments.");
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from class_assignments where class_id = ${id}`;
      if (n + t.items.length > MAX_ASSIGNMENTS) throw new ActionError("A class can have up to 300 assignments. Delete old ones first.");
      const students = (await tx<{ user_id: string }[]>`select user_id from class_members where class_id = ${id} and status = 'active'`).map((s) => s.user_id);
      const today = localDay(u.timezone);
      for (const it of t.items) {
        const kind = it.kind === "homework" ? "homework" : "task";
        const title = String(it.title ?? "").slice(0, 120) || "Task";
        const topic = String(it.topic ?? "").slice(0, 60), instructions = String(it.instructions ?? "").slice(0, 1000);
        const est = Number.isInteger(it.estimate_min) && it.estimate_min! >= 5 && it.estimate_min! <= 480 ? it.estimate_min : null;
        const days = Number.isInteger(it.due_in_days) ? Math.max(0, Math.min(365, it.due_in_days!)) : null;
        const [a] = await tx<{ id: string; due_date: string | null }[]>`
          insert into class_assignments (class_id, kind, title, topic, instructions, due_date, estimate_min)
          values (${id}, ${kind}, ${title}, ${topic}, ${instructions}, ${days === null ? null : sql`${today}::date + ${days}::int`}, ${est})
          returning id, due_date::text as due_date`;
        await deliver(tx, { id: a.id, kind, title, instructions, due_date: a.due_date, estimate_min: est, source_deck_id: null }, c.name, students);
      }
      for (const sid of students) await notify(tx, sid, { type: "class", title: `${t.items.length} new assignments: ${c.name}`, body: "They’re in your task list.", link: `/app/classes/${id}`, dedupeKey: `tpl:${tid}:${id}:${sid}:${Date.now()}` });
      return t.items.length;
    });
    revalidatePath(`/app/classes/${id}`);
    revalidatePath("/app", "layout");
    return { added };
  });
}

export async function deleteClassTemplate(templateId: string) {
  return act(async () => {
    const u = await actionUser();
    const [r] = await sql`delete from class_templates where id = ${uuid.parse(templateId)} and owner_id = ${u.id} returning id`;
    if (!r) throw new ActionError("Template not found.");
    refresh();
    return null;
  });
}

export async function setTemplateShared(templateId: string, shared: boolean) {
  return act(async () => {
    const u = await actionUser();
    const school = await requireEdu(sql, u.id);
    const [r] = await sql`update class_templates set shared = ${z.boolean().parse(shared)}, school_id = ${school.id} where id = ${uuid.parse(templateId)} and owner_id = ${u.id} returning id`;
    if (!r) throw new ActionError("Template not found.");
    refresh();
    return null;
  });
}
