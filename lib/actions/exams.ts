"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { localDay } from "@/lib/server/time";
import { getEntitlements, requireFeature } from "@/lib/server/entitlements";
import { rebalance, topicPlan } from "@/lib/study/readiness";
import { act } from "./result";

const ExamInput = z.object({
  title: z.string().trim().min(1, "Name the exam.").max(80, "Keep the exam name under 80 characters."),
  subject: z.string().trim().max(60).default(""),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the exam date."),
  deckId: z.uuid().nullable().default(null),
  topics: z.array(z.string().trim().min(1).max(60, "Keep each topic under 60 characters.")).max(30, "Up to 30 topics per exam.").default([]),
  level: z.enum(["new", "some", "confident"]).default("some"),
  minutesPerDay: z.number().int().min(10, "Plan at least 10 minutes a day.").max(300, "Plan at most 5 hours a day.").default(45),
});

/** "Cells, Genetics; Ecology" → ["Cells", "Genetics", "Ecology"] (deduplicated, order kept). */
const topicList = (xs: string[]) => [...new Map(xs.flatMap((x) => x.split(/[,;\n]/)).map((x) => x.trim()).filter(Boolean).map((x) => [x.toLowerCase(), x.slice(0, 60)])).values()].slice(0, 30);

export async function createExam(input: z.input<typeof ExamInput>) {
  return act(async () => {
    const u = await actionUser();
    const v = ExamInput.parse(input);
    if (v.level !== "some" || v.minutesPerDay !== 45) await requireFeature(u.id, "study_plans", "A personalised study plan (your level and minutes per day)");
    const today = localDay(u.timezone);
    if (v.examDate < today) throw new ActionError("The exam date is in the past.");
    if (v.examDate > `${Number(today.slice(0, 4)) + 2}${today.slice(4)}`) throw new ActionError("Pick a date within the next two years.");
    if (v.deckId) {
      const [d] = await sql`select id from flashcard_decks where id = ${v.deckId} and user_id = ${u.id}`;
      if (!d) throw new ActionError("Deck not found.");
    }
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from exams where user_id = ${u.id}`;
    if (n >= 50) throw new ActionError("You can track up to 50 exams. Delete old ones first.");
    await sql`insert into exams (user_id, title, subject, exam_date, deck_id, topics, level, minutes_per_day) values (${u.id}, ${v.title}, ${v.subject}, ${v.examDate}, ${v.deckId}, ${sql.json(topicList(v.topics) as never)}, ${v.level}, ${v.minutesPerDay})`;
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

const MARKER = (examId: string) => `Study plan for exam ${examId}`;

/**
 * Adds one study task per day until the exam (up to 30): topics spread over the days, new deck cards finished a day
 * early, mock tests near the exam, review days at the end. Running it again doesn't duplicate tasks.
 */
export async function addExamTasks(id: string) {
  return act(async () => {
    const u = await actionUser();
    const examId = z.uuid().parse(id);
    const { plan } = await getEntitlements(u.id);
    const created = await sql.begin(async (tx) => {
      const [e] = await tx<{ title: string; exam_date: string; deck_id: string | null; topics: string[]; level: "new" | "some" | "confident"; minutes_per_day: number }[]>`
        select title, exam_date::text as exam_date, deck_id, topics, level, minutes_per_day from exams where id = ${examId} and user_id = ${u.id} for update`;
      if (!e) throw new ActionError("Exam not found.");
      const marker = MARKER(examId);
      const [{ n: existing }] = await tx<{ n: number }[]>`select count(*)::int as n from tasks where user_id = ${u.id} and description = ${marker} and status = 'pending'`;
      if (existing) throw new ActionError("The study plan for this exam is already in your tasks.");
      const [{ n: newCards }] = e.deck_id ? await tx<{ n: number }[]>`select count(*)::int as n from flashcards where deck_id = ${e.deck_id} and repetitions = 0 and lapses = 0` : [{ n: 0 }];
      const days = topicPlan({ today: localDay(u.timezone), examDate: e.exam_date, topics: Array.isArray(e.topics) ? e.topics : [], newCards, level: e.level, minutesPerDay: e.minutes_per_day, max: plan.planDays });
      if (!days.length) throw new ActionError("There are no study days left before this exam.");
      for (const d of days) {
        const parts = [
          d.review ? "review all topics" : d.topics.length ? `study ${d.topics.join(", ")}` : "",
          d.newCards ? `learn ${d.newCards} new cards` : "",
          e.deck_id ? "review due cards" : "",
          d.mock ? "take a mock test" : "",
        ].filter(Boolean);
        const title = `${e.title}: ${(parts.length ? parts : ["review your notes"]).join(", ")}`.slice(0, 160);
        await tx`insert into tasks (user_id, title, priority, difficulty, due_date, estimate_min, ai_target_min, description) values (${u.id}, ${title}, 'high', 'medium', ${d.day}, ${Math.min(240, d.minutes)}, ${Math.min(240, d.minutes) || null}, ${marker})`;
      }
      return days.length;
    });
    revalidatePath("/app", "layout");
    return { created };
  });
}

/** Moves this exam's unfinished plan tasks from past days to the next days (at most 1 extra per day), never past the day before the exam. */
export async function rebalanceExam(id: string) {
  return act(async () => {
    const u = await actionUser();
    const examId = z.uuid().parse(id);
    await requireFeature(u.id, "adaptive_revision", "Rebalancing a study plan");
    const today = localDay(u.timezone);
    const moved = await sql.begin(async (tx) => {
      const [e] = await tx<{ exam_date: string }[]>`select exam_date::text as exam_date from exams where id = ${examId} and user_id = ${u.id} for update`;
      if (!e) throw new ActionError("Exam not found.");
      if (e.exam_date <= today) throw new ActionError("This exam is today or already over.");
      const missed = await tx<{ id: string; due: string }[]>`
        select id, due_date::text as due from tasks where user_id = ${u.id} and description = ${MARKER(examId)} and status = 'pending' and due_date < ${today}`;
      const plan = rebalance(missed, { today, examDate: e.exam_date, perDay: 1 });
      for (const [taskId, day] of plan) await tx`update tasks set due_date = ${day}, updated_at = now() where id = ${taskId} and user_id = ${u.id}`;
      return plan.size;
    });
    if (!moved) throw new ActionError("Nothing to move: no missed plan tasks.");
    revalidatePath("/app", "layout");
    return { moved };
  });
}
