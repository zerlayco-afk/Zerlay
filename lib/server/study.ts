import "server-only";
import { sql } from "./db";
import { publicQuestions, type PublicQuestion, type Question } from "@/lib/study/offline";

export type TestRow = { id: string; title: string; subject: string; source: "ai" | "deck"; count: number; attempts: number; best: number | null; created_at: Date };

export async function listTests(userId: string): Promise<TestRow[]> {
  return sql<TestRow[]>`
    select t.id, t.title, t.subject, t.source, jsonb_array_length(t.questions)::int as count,
      (select count(*)::int from practice_attempts a where a.test_id = t.id and a.user_id = ${userId}) as attempts,
      (select max(round(100.0 * a.score / a.total))::int from practice_attempts a where a.test_id = t.id and a.user_id = ${userId}) as best,
      t.created_at
    from practice_tests t where t.user_id = ${userId} order by t.created_at desc limit 200`;
}

/** A test for taking: the owner's own, or one assigned to a class the user actively belongs to. Answers stripped. */
export async function testForTaking(userId: string, testId: string, assignmentId: string | null): Promise<{ id: string; title: string; source: "ai" | "deck"; questions: PublicQuestion[]; mine: boolean } | null> {
  const rows = assignmentId
    ? await sql<{ id: string; title: string; source: "ai" | "deck"; questions: Question[]; user_id: string }[]>`
        select t.id, a.title, t.source, t.questions, t.user_id from class_assignments a join practice_tests t on t.id = a.test_id
        join class_members m on m.class_id = a.class_id and m.user_id = ${userId} and m.status = 'active'
        join classes c on c.id = a.class_id and c.archived_at is null
        where a.id = ${assignmentId} and t.id = ${testId}`
    : await sql<{ id: string; title: string; source: "ai" | "deck"; questions: Question[]; user_id: string }[]>`
        select id, title, source, questions, user_id from practice_tests where id = ${testId} and user_id = ${userId}`;
  const t = rows[0];
  return t ? { id: t.id, title: t.title, source: t.source, questions: publicQuestions(t.questions), mine: t.user_id === userId } : null;
}

export async function attemptsFor(userId: string, testId: string) {
  return sql<{ id: string; score: number; total: number; graded_by: "ai" | "match"; finished_at: Date }[]>`
    select id, score, total, graded_by, finished_at from practice_attempts where test_id = ${testId} and user_id = ${userId} order by finished_at desc limit 10`;
}

export type NotesRow = { id: string; title: string; summary: string; source: "ai" | "offline"; created_at: Date };
export async function listNotes(userId: string) {
  return sql<NotesRow[]>`select id, title, left(summary, 220) as summary, source, created_at from study_notes where user_id = ${userId} order by created_at desc limit 200`;
}
export async function getNotes(userId: string, id: string) {
  const [n] = await sql<{ id: string; title: string; source_text: string; summary: string; key_points: string[]; terms: { term: string; definition: string }[]; source: "ai" | "offline"; created_at: Date }[]>`
    select id, title, source_text, summary, key_points, terms, source, created_at from study_notes where id = ${id} and user_id = ${userId}`;
  return n ?? null;
}

export async function tutorHistory(userId: string) {
  return sql<{ id: string; role: "user" | "assistant"; content: string; subject: string }[]>`
    select id::text, role, content, subject from (select * from tutor_messages where user_id = ${userId} order by id desc limit 60) h order by id`;
}

export async function deckOptions(userId: string) {
  return sql<{ id: string; title: string; cards: number }[]>`
    select d.id, d.title, (select count(*)::int from flashcards c where c.deck_id = d.id) as cards
    from flashcard_decks d where d.user_id = ${userId} order by d.updated_at desc`;
}

/* ------------------------------------------------------------------ exams, calendar, league */
export type ExamRow = { id: string; title: string; subject: string; exam_date: string; deck_id: string | null; deck_title: string | null; new_cards: number; due_cards: number; total_cards: number };
export async function listExams(userId: string): Promise<ExamRow[]> {
  return sql<ExamRow[]>`
    select e.id, e.title, e.subject, e.exam_date::text as exam_date, e.deck_id, d.title as deck_title,
      coalesce((select count(*)::int from flashcards c where c.deck_id = e.deck_id and c.repetitions = 0 and c.lapses = 0), 0) as new_cards,
      coalesce((select count(*)::int from flashcards c where c.deck_id = e.deck_id and c.due_at <= now()), 0) as due_cards,
      coalesce((select count(*)::int from flashcards c where c.deck_id = e.deck_id), 0) as total_cards
    from exams e left join flashcard_decks d on d.id = e.deck_id
    where e.user_id = ${userId} order by e.exam_date`;
}

/** Everything with a date in one month, in the user's time zone. */
export async function calendarMonth(userId: string, tz: string, from: string, to: string) {
  const [tasks, exams, cards] = await Promise.all([
    sql<{ day: string; id: string; title: string; done: boolean }[]>`
      select due_date::text as day, id, title, status = 'completed' as done from tasks
      where user_id = ${userId} and parent_id is null and due_date between ${from} and ${to} order by due_date, created_at`,
    sql<{ day: string; id: string; title: string }[]>`select exam_date::text as day, id, title from exams where user_id = ${userId} and exam_date between ${from} and ${to}`,
    sql<{ day: string; n: number }[]>`
      select greatest((due_at at time zone ${tz})::date, (now() at time zone ${tz})::date)::text as day, count(*)::int as n
      from flashcards where user_id = ${userId} and (due_at at time zone ${tz})::date <= ${to}::date
      group by 1`, // overdue cards count as due today
  ]);
  return { tasks, exams, cards: cards.filter((c) => c.day >= from && c.day <= to) };
}

/**
 * Weekly study league: points = flashcard answers + 10 per finished practice test, Monday to now.
 * Only people with a public profile appear (top 20), plus the viewer wherever they rank.
 */
export async function studyLeague(userId: string, tz: string, monday: string) {
  return sql<{ id: string; display_name: string; username: string; points: number; me: boolean; rank: number }[]>`
    with since as (select (${monday}::date::timestamp at time zone ${tz}) as t), pts as (
      select user_id, count(*)::int as p from flashcard_reviews where reviewed_at >= (select t from since) group by user_id
      union all
      select user_id, 10 * count(*)::int from practice_attempts where finished_at >= (select t from since) group by user_id
    ), tot as (select user_id, sum(p)::int as points from pts group by user_id)
    , ranked as (
      select u.id, u.display_name, u.username, coalesce(t.points, 0) as points, u.id = ${userId} as me,
        rank() over (order by coalesce(t.points, 0) desc)::int as rank
      from users u left join tot t on t.user_id = u.id
      where u.id = ${userId} or (u.is_public and not u.is_demo and t.points > 0))
    select * from ranked where rank <= 20 or me order by rank, username limit 21`;
}
