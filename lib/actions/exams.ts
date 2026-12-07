"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { localDay } from "@/lib/server/time";
import { examSchedule } from "@/lib/study/exam";
import { act } from "./result";

const ExamInput = z.object({
  title: z.string().trim().min(1, "Name the exam.").max(80, "Keep the exam name under 80 characters."),
  subject: z.string().trim().max(60).default(""),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the exam date."),
  deckId: z.uuid().nullable().default(null),
});

export async function createExam(input: z.input<typeof ExamInput>) {
  return act(async () => {
    const u = await actionUser();
    const v = ExamInput.parse(input);
    const today = localDay(u.timezone);
    if (v.examDate < today) throw new ActionError("The exam date is in the past.");
    if (v.examDate > `${Number(today.slice(0, 4)) + 2}${today.slice(4)}`) throw new ActionError("Pick a date within the next two years.");
    if (v.deckId) {
      const [d] = await sql`select id from flashcard_decks where id = ${v.deckId} and user_id = ${u.id}`;
      if (!d) throw new ActionError("Deck not found.");
    }
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from exams where user_id = ${u.id}`;
    if (n >= 50) throw new ActionError("You can track up to 50 exams. Delete old ones first.");
    await sql`insert into exams (user_id, title, subject, exam_date, deck_id) values (${u.id}, ${v.title}, ${v.subject}, ${v.examDate}, ${v.deckId})`;
    revalidatePath("/app/study", "layout");
    return null;
  });
}

export async function deleteExam(id: string) {
  return act(async () => {
    const u = await actionUser();
    const [r] = await sql`delete from exams where id = ${z.uuid().parse(id)} and user_id = ${u.id} returning id`;
    if (!r) throw new ActionError("Exam not found.");
    revalidatePath("/app/study", "layout");
    return null;
  });
}

/** Adds one study task per day until the exam (up to 14). Running it again doesn't duplicate tasks. */
export async function addExamTasks(id: string) {
  return act(async () => {
    const u = await actionUser();
    const examId = z.uuid().parse(id);
    const created = await sql.begin(async (tx) => {
      const [e] = await tx<{ title: string; exam_date: string; deck_id: string | null }[]>`select title, exam_date::text as exam_date, deck_id from exams where id = ${examId} and user_id = ${u.id} for update`;
      if (!e) throw new ActionError("Exam not found.");
      const marker = `Study plan for exam ${examId}`;
      const [{ n: existing }] = await tx<{ n: number }[]>`select count(*)::int as n from tasks where user_id = ${u.id} and description = ${marker} and status = 'pending'`;
      if (existing) throw new ActionError("The study plan for this exam is already in your tasks.");
      const [{ n: newCards }] = e.deck_id ? await tx<{ n: number }[]>`select count(*)::int as n from flashcards where deck_id = ${e.deck_id} and repetitions = 0 and lapses = 0` : [{ n: 0 }];
      const days = examSchedule({ today: localDay(u.timezone), examDate: e.exam_date, newCards });
      if (!days.length) throw new ActionError("There are no study days left before this exam.");
      for (const d of days) {
        const parts = [d.newCards ? `learn ${d.newCards} new cards` : "", e.deck_id ? "review due cards" : "review your notes", d.test ? "take a practice test" : ""].filter(Boolean);
        const title = `${e.title}: ${parts.join(", ")}`.slice(0, 160);
        const est = Math.min(120, 10 + Math.ceil(d.newCards * 1.5) + (d.test ? 15 : 0));
        await tx`insert into tasks (user_id, title, priority, difficulty, due_date, estimate_min, description) values (${u.id}, ${title}, 'high', 'medium', ${d.day}, ${est}, ${marker})`;
      }
      return days.length;
    });
    revalidatePath("/app", "layout");
    return { created };
  });
}
