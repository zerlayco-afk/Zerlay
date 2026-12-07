"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql, type Db } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { notify } from "@/lib/server/notify";
import { act } from "./result";

const uuid = z.uuid("Invalid id.");
const MAX_CLASSES = 30, MAX_MEMBERS = 200, MAX_ASSIGNMENTS = 300, MAX_PENDING_REQUESTS = 20;

async function ownClass(db: Db, userId: string, classId: string, opts: { lock?: boolean } = {}) {
  const [c] = opts.lock
    ? await db<{ id: string; name: string; archived: boolean }[]>`select id, name, archived_at is not null as archived from classes where id = ${classId} and teacher_id = ${userId} for update`
    : await db<{ id: string; name: string; archived: boolean }[]>`select id, name, archived_at is not null as archived from classes where id = ${classId} and teacher_id = ${userId}`;
  if (!c) throw new ActionError("Class not found.");
  return c;
}

async function freshCode(db: Db): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const [taken] = await db`select 1 from classes where code = ${code}`;
    if (!taken) return code;
  }
  throw new ActionError("Couldn’t create a class code. Please try again.");
}

const refresh = (classId?: string) => { revalidatePath("/app/classes"); if (classId) revalidatePath(`/app/classes/${classId}`); };

/* ------------------------------------------------------------------ teacher: classes */
const ClassInput = z.object({
  name: z.string().trim().min(1, "Name the class.").max(80, "Keep the class name under 80 characters."),
  subject: z.string().trim().max(60).default(""),
});

export async function createClass(input: z.input<typeof ClassInput>) {
  return act(async () => {
    const u = await actionUser();
    if (u.is_demo) throw new ActionError("Demo accounts can’t create classes. Create a free account first.");
    if (u.account_type !== "teacher") throw new ActionError("Only teacher accounts can create classes. Switch your account type to Teacher in Settings.");
    const v = ClassInput.parse(input);
    const id = await sql.begin(async (tx) => {
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from classes where teacher_id = ${u.id} and archived_at is null`;
      if (n >= MAX_CLASSES) throw new ActionError("You can run up to 30 active classes. Archive one first.");
      const [row] = await tx<{ id: string }[]>`insert into classes (teacher_id, name, subject, code) values (${u.id}, ${v.name}, ${v.subject}, ${await freshCode(tx)}) returning id`;
      return row.id;
    });
    refresh();
    return { id };
  });
}

export async function updateClass(classId: string, input: { name: string; subject: string; joiningOpen: boolean }) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId);
    const v = ClassInput.extend({ joiningOpen: z.boolean() }).parse(input);
    await ownClass(sql, u.id, id);
    await sql`update classes set name = ${v.name}, subject = ${v.subject}, joining_open = ${v.joiningOpen} where id = ${id}`;
    refresh(id);
    return null;
  });
}

export async function newClassCode(classId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId);
    const code = await sql.begin(async (tx) => {
      await ownClass(tx, u.id, id, { lock: true });
      const c = await freshCode(tx);
      await tx`update classes set code = ${c} where id = ${id}`;
      return c;
    });
    refresh(id);
    return { code };
  });
}

export async function setClassArchived(classId: string, archived: boolean) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId);
    await ownClass(sql, u.id, id);
    await sql`update classes set archived_at = ${archived ? sql`now()` : null}, joining_open = ${!archived} where id = ${id}`;
    refresh(id);
    return null;
  });
}

/** Deletes the class and its assignments. Students keep the tasks and decks they already received. */
export async function deleteClass(classId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId);
    await ownClass(sql, u.id, id);
    await sql`delete from classes where id = ${id}`;
    refresh();
    return null;
  });
}

/* ------------------------------------------------------------------ joining */
export async function joinClass(rawCode: string) {
  return act(async () => {
    const u = await actionUser();
    if (u.is_demo) throw new ActionError("Demo accounts can’t join classes. Create a free account first.");
    const code = z.string().trim().regex(/^\d{6}$/, "Class codes have 6 digits.").parse(rawCode.replace(/\s/g, ""));
    // Slows down guessing codes: 10 tries per hour.
    if (!(await rateLimit(`join-class:${u.id}`, 10, 3600))) throw new ActionError("Too many attempts. Try again in an hour.");
    const r = await sql.begin(async (tx) => {
      const [c] = await tx<{ id: string; name: string; teacher_id: string; joining_open: boolean; archived: boolean }[]>`
        select id, name, teacher_id, joining_open, archived_at is not null as archived from classes where code = ${code}`;
      if (!c || c.archived) throw new ActionError("No class with this code. Check it with your teacher.");
      if (c.teacher_id === u.id) throw new ActionError("You teach this class.");
      if (!c.joining_open) throw new ActionError("This class isn’t accepting new students right now. Ask your teacher.");
      const [already] = await tx<{ status: string }[]>`select status from class_members where class_id = ${c.id} and user_id = ${u.id}`;
      if (already) throw new ActionError(already.status === "active" ? "You’re already in this class." : "Your request is waiting for the teacher’s approval.");
      const [{ pending }] = await tx<{ pending: number }[]>`select count(*)::int as pending from class_members where user_id = ${u.id} and status = 'pending'`;
      if (pending >= MAX_PENDING_REQUESTS) throw new ActionError("You have too many requests waiting. Wait for teachers to answer.");
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from class_members where class_id = ${c.id}`;
      if (n >= MAX_MEMBERS) throw new ActionError("This class is full.");
      await tx`insert into class_members (class_id, user_id, status) values (${c.id}, ${u.id}, 'pending')`;
      await notify(tx, c.teacher_id, { type: "class", title: `New join request: ${c.name}`, body: `${u.display_name} wants to join. Approve or decline on the class page.`, link: `/app/classes/${c.id}`, dedupeKey: `join:${c.id}:${u.id}` });
      return { id: c.id, name: c.name };
    });
    refresh(r.id);
    return r;
  });
}

export async function leaveClass(classId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId);
    const [r] = await sql`delete from class_members where class_id = ${id} and user_id = ${u.id} returning class_id`;
    if (!r) throw new ActionError("Class not found.");
    refresh(id);
    return null;
  });
}

/* ------------------------------------------------------------------ teacher: students */
/** Gives a student their copy of each assignment: a task in their task list or a copy of the deck. Safe to repeat. */
async function deliver(tx: Db, a: { id: string; kind: string; title: string; instructions: string; due_date: string | null; estimate_min: number | null; source_deck_id: string | null }, className: string, userIds: string[]) {
  for (const uid of userIds) {
    if (a.kind === "task") {
      const description = `${a.instructions ? `${a.instructions}\n\n` : ""}From your class: ${className}`.slice(0, 2000);
      await tx`
        insert into tasks (user_id, title, priority, difficulty, due_date, estimate_min, ai_target_min, description, assignment_id)
        values (${uid}, ${a.title.slice(0, 160)}, 'high', 'medium', ${a.due_date}, ${a.estimate_min}, ${a.estimate_min}, ${description}, ${a.id})
        on conflict (assignment_id, user_id) where assignment_id is not null do nothing`;
    } else if (a.kind === "deck" && a.source_deck_id) {
      const [copy] = await tx<{ id: string }[]>`
        insert into flashcard_decks (user_id, title, subject, assignment_id)
        select ${uid}, left(${a.title}, 80), d.subject, ${a.id} from flashcard_decks d where d.id = ${a.source_deck_id}
        on conflict (assignment_id, user_id) where assignment_id is not null do nothing returning id`;
      if (copy) await tx`insert into flashcards (deck_id, user_id, front, back) select ${copy.id}, ${uid}, front, back from flashcards where deck_id = ${a.source_deck_id} order by created_at limit 1000`;
    }
  }
}

export async function approveMember(classId: string, userId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId), sid = uuid.parse(userId);
    await sql.begin(async (tx) => {
      const c = await ownClass(tx, u.id, id, { lock: true });
      const [m] = await tx`update class_members set status = 'active', approved_at = now() where class_id = ${id} and user_id = ${sid} and status = 'pending' returning user_id`;
      if (!m) throw new ActionError("This request is no longer waiting.");
      const list = await tx<{ id: string; kind: string; title: string; instructions: string; due_date: string | null; estimate_min: number | null; source_deck_id: string | null }[]>`
        select id, kind, title, instructions, due_date::text as due_date, estimate_min, source_deck_id from class_assignments where class_id = ${id}`;
      for (const a of list) await deliver(tx, a, c.name, [sid]);
      await notify(tx, sid, { type: "class", title: `You joined ${c.name}`, body: "Your teacher approved your request. Assignments are in your task list.", link: `/app/classes/${id}`, dedupeKey: `joined:${id}:${sid}` });
    });
    refresh(id);
    return null;
  });
}

/** Declines a request or removes a student. Tasks and decks the student already received stay theirs. */
export async function removeMember(classId: string, userId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId), sid = uuid.parse(userId);
    await ownClass(sql, u.id, id);
    const [r] = await sql`delete from class_members where class_id = ${id} and user_id = ${sid} returning user_id`;
    if (!r) throw new ActionError("Student not found in this class.");
    refresh(id);
    return null;
  });
}

/* ------------------------------------------------------------------ teacher: assignments */
const AssignmentInput = z.object({
  kind: z.enum(["task", "deck", "test"]),
  title: z.string().trim().min(1, "Give the assignment a title.").max(120, "Keep the title under 120 characters."),
  instructions: z.string().trim().max(1000, "Keep instructions under 1,000 characters.").default(""),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  estimateMin: z.number().int().min(5).max(480).nullable().default(null),
  deckId: z.uuid().nullable().default(null),
  testId: z.uuid().nullable().default(null),
});

export async function createAssignment(classId: string, input: z.input<typeof AssignmentInput>) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(classId);
    const v = AssignmentInput.parse(input);
    const delivered = await sql.begin(async (tx) => {
      const c = await ownClass(tx, u.id, id, { lock: true });
      if (c.archived) throw new ActionError("This class is archived. Restore it to add assignments.");
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from class_assignments where class_id = ${id}`;
      if (n >= MAX_ASSIGNMENTS) throw new ActionError("A class can have up to 300 assignments. Delete old ones first.");
      if (v.kind === "deck") {
        if (!v.deckId) throw new ActionError("Choose one of your decks.");
        const [d] = await tx`select 1 from flashcard_decks d where d.id = ${v.deckId} and d.user_id = ${u.id} and d.assignment_id is null and exists (select 1 from flashcards f where f.deck_id = d.id)`;
        if (!d) throw new ActionError("Deck not found, or it has no cards.");
      }
      if (v.kind === "test") {
        if (!v.testId) throw new ActionError("Choose one of your tests.");
        const [t] = await tx`select 1 from practice_tests where id = ${v.testId} and user_id = ${u.id}`;
        if (!t) throw new ActionError("Test not found.");
      }
      const [a] = await tx<{ id: string }[]>`
        insert into class_assignments (class_id, kind, title, instructions, due_date, estimate_min, source_deck_id, test_id)
        values (${id}, ${v.kind}, ${v.title}, ${v.instructions}, ${v.dueDate}, ${v.kind === "task" ? v.estimateMin : null}, ${v.kind === "deck" ? v.deckId : null}, ${v.kind === "test" ? v.testId : null}) returning id`;
      const students = (await tx<{ user_id: string }[]>`select user_id from class_members where class_id = ${id} and status = 'active'`).map((s) => s.user_id);
      await deliver(tx, { id: a.id, kind: v.kind, title: v.title, instructions: v.instructions, due_date: v.dueDate, estimate_min: v.estimateMin, source_deck_id: v.deckId }, c.name, students);
      for (const sid of students) await notify(tx, sid, { type: "class", title: `New assignment: ${v.title}`, body: `From ${c.name}.`, link: `/app/classes/${id}`, dedupeKey: `assign:${a.id}:${sid}` });
      return students.length;
    });
    refresh(id);
    revalidatePath("/app", "layout");
    return { delivered };
  });
}

/** Deletes an assignment. Untouched assigned tasks leave students' lists; started or finished tasks and decks stay. */
export async function deleteAssignment(assignmentId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = uuid.parse(assignmentId);
    const classId = await sql.begin(async (tx) => {
      const [a] = await tx<{ class_id: string }[]>`select a.class_id from class_assignments a join classes c on c.id = a.class_id where a.id = ${id} and c.teacher_id = ${u.id} for update of a`;
      if (!a) throw new ActionError("Assignment not found.");
      await tx`delete from tasks where assignment_id = ${id} and status <> 'completed' and time_spent_sec = 0`; // never drop work a student already started
      await tx`delete from class_assignments where id = ${id}`;
      return a.class_id;
    });
    refresh(classId);
    return null;
  });
}
