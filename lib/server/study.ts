import "server-only";
import { sql } from "./db";
import { weakTopics, type StoredResult } from "@/lib/study/progress";
import { publicQuestions, type PublicQuestion, type Question } from "@/lib/study/offline";

export type TestSource = "ai" | "deck" | "text";
export type TestRow = { id: string; title: string; subject: string; source: TestSource; count: number; attempts: number; best: number | null; created_at: Date };

export async function listTests(userId: string): Promise<TestRow[]> {
  return sql<TestRow[]>`
    select t.id, t.title, t.subject, t.source, jsonb_array_length(t.questions)::int as count,
      (select count(*)::int from practice_attempts a where a.test_id = t.id and a.user_id = ${userId}) as attempts,
      (select max(round(100.0 * a.score / nullif(a.total, 0)))::int from practice_attempts a where a.test_id = t.id and a.user_id = ${userId}) as best,
      t.created_at
    from practice_tests t where t.user_id = ${userId} order by t.created_at desc limit 200`;
}

/** A test for taking: the owner's own, or one assigned to a class the user actively belongs to. Answers stripped. */
export async function testForTaking(userId: string, testId: string, assignmentId: string | null): Promise<{ id: string; title: string; source: TestSource; questions: PublicQuestion[]; mine: boolean; timeLimit: number | null } | null> {
  const rows = assignmentId
    ? await sql<{ id: string; title: string; source: TestSource; questions: Question[]; user_id: string; time_limit_min: number | null }[]>`
        select t.id, a.title, t.source, t.questions, t.user_id, t.time_limit_min from class_assignments a join practice_tests t on t.id = a.test_id
        join class_members m on m.class_id = a.class_id and m.user_id = ${userId} and m.status = 'active'
        join classes c on c.id = a.class_id and c.archived_at is null
        where a.id = ${assignmentId} and t.id = ${testId}`
    : await sql<{ id: string; title: string; source: TestSource; questions: Question[]; user_id: string; time_limit_min: number | null }[]>`
        select id, title, source, questions, user_id, time_limit_min from practice_tests where id = ${testId} and user_id = ${userId}`;
  const t = rows[0];
  return t ? { id: t.id, title: t.title, source: t.source, questions: publicQuestions(t.questions), mine: t.user_id === userId, timeLimit: t.time_limit_min } : null;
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

export async function noteOptions(userId: string) {
  return sql<{ id: string; title: string }[]>`select id, title from study_notes where user_id = ${userId} order by created_at desc limit 100`;
}

/** Everything the test history page needs: attempts (own only) with per-question results, oldest first. */
export async function testHistory(userId: string) {
  return sql<{ id: string; test_id: string; title: string; score: number; total: number; results: { correct: boolean; pending?: boolean; topic?: string }[]; day: string; finished_at: Date }[]>`
    select a.id, a.test_id, coalesce(t.title, 'Test') as title, a.score, a.total, a.results, a.finished_at::date::text as day, a.finished_at
    from practice_attempts a left join practice_tests t on t.id = a.test_id
    where a.user_id = ${userId} order by a.finished_at desc limit 200`;
}

/** Practice tests the user made in the last 7 days (the weekly plan allowance counts these). */
export async function testsThisWeek(userId: string) {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from practice_tests where user_id = ${userId} and created_at > now() - interval '7 days'`;
  return n;
}

/** Weak topics from the user's last 20 attempts (same rule as the tutor and "my weak topics" tests). */
export async function weakTopicsFor(userId: string) {
  const rows = await sql<{ results: StoredResult[] }[]>`select results from practice_attempts where user_id = ${userId} order by finished_at desc limit 20`;
  return weakTopics(rows.map((r) => ({ results: Array.isArray(r.results) ? r.results : [] })));
}

/**
 * Readiness inputs per exam, from the user's own data only: recent practice-test scores (last 30 days) on tests whose
 * title, subject or question topics match the exam's subject or topics, and which exam topics those tests covered.
 */
export async function examTestData(userId: string, exams: { id: string; subject: string; title: string; topics: string[] }[]) {
  const rows = await sql<{ title: string; subject: string; score: number; total: number; results: StoredResult[] }[]>`
    select coalesce(t.title, '') as title, coalesce(t.subject, '') as subject, a.score, a.total, a.results
    from practice_attempts a left join practice_tests t on t.id = a.test_id
    where a.user_id = ${userId} and a.finished_at > now() - interval '30 days' and a.total > 0 order by a.finished_at desc limit 100`;
  const low = (x: string) => x.trim().toLowerCase();
  return new Map(exams.map((e) => {
    const keys = [e.subject, ...e.topics].map(low).filter((k) => k.length >= 2);
    const topics = new Set(e.topics.map(low));
    const covered = new Set<string>();
    const pcts: number[] = [];
    for (const r of rows) {
      const qTopics = (Array.isArray(r.results) ? r.results : []).map((x) => low(x.topic ?? "")).filter(Boolean);
      const hay = [low(r.title), low(r.subject), ...qTopics];
      if (!keys.length || !keys.some((k) => hay.some((h) => h.includes(k)))) continue;
      pcts.push(Math.round((100 * r.score) / r.total));
      for (const q of qTopics) for (const tp of topics) if (q.includes(tp) || tp.includes(q)) covered.add(tp);
      for (const tp of topics) if (low(r.title).includes(tp)) covered.add(tp);
    }
    return [e.id, { pcts: pcts.slice(0, 10), covered: covered.size }];
  }));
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
export type ExamRow = { id: string; title: string; subject: string; exam_date: string; deck_id: string | null; deck_title: string | null; new_cards: number; due_cards: number; total_cards: number; learned_cards: number; topics: string[]; level: "new" | "some" | "confident"; minutes_per_day: number; plan_pending: number; plan_missed: number };
export async function listExams(userId: string, today: string): Promise<ExamRow[]> {
  return sql<ExamRow[]>`
    select e.id, e.title, e.subject, e.exam_date::text as exam_date, e.deck_id, d.title as deck_title,
      coalesce((select count(*)::int from flashcards c where c.deck_id = e.deck_id and c.repetitions = 0 and c.lapses = 0), 0) as new_cards,
      coalesce((select count(*)::int from flashcards c where c.deck_id = e.deck_id and c.due_at <= now()), 0) as due_cards,
      coalesce((select count(*)::int from flashcards c where c.deck_id = e.deck_id), 0) as total_cards,
      coalesce((select count(*)::int from flashcards c where c.deck_id = e.deck_id and c.repetitions >= 2), 0) as learned_cards,
      e.topics, e.level, e.minutes_per_day,
      (select count(*)::int from tasks t where t.user_id = e.user_id and t.description = 'Study plan for exam ' || e.id and t.status = 'pending') as plan_pending,
      (select count(*)::int from tasks t where t.user_id = e.user_id and t.description = 'Study plan for exam ' || e.id and t.status = 'pending' and t.due_date < ${today}) as plan_missed
    from exams e left join flashcard_decks d on d.id = e.deck_id
    where e.user_id = ${userId} order by e.exam_date`;
}

/** Everything with a date in one month, in the user's time zone. */
export async function calendarMonth(userId: string, tz: string, from: string, to: string) {
  const [tasks, exams, cards, focus] = await Promise.all([
    sql<{ day: string; id: string; title: string; done: boolean; cls: boolean }[]>`
      select due_date::text as day, id, title, status = 'completed' as done, assignment_id is not null as cls from tasks
      where user_id = ${userId} and parent_id is null and due_date between ${from} and ${to} order by due_date, created_at`,
    sql<{ day: string; id: string; title: string }[]>`select exam_date::text as day, id, title from exams where user_id = ${userId} and exam_date between ${from} and ${to}`,
    sql<{ day: string; n: number }[]>`
      select greatest((due_at at time zone ${tz})::date, (now() at time zone ${tz})::date)::text as day, count(*)::int as n
      from flashcards where user_id = ${userId} and (due_at at time zone ${tz})::date <= ${to}::date
      group by 1`, // overdue cards count as due today
    sql<{ day: string; min: number }[]>`
      select local_day::text as day, (sum(actual_sec) / 60)::int as min from focus_sessions
      where user_id = ${userId} and kind = 'focus' and status = 'completed' and local_day between ${from} and ${to} group by 1 having sum(actual_sec) >= 60`,
  ]);
  return { tasks, exams, focus, cards: cards.filter((c) => c.day >= from && c.day <= to) };
}

/** Streak league: current streak in days. Public, non-demo profiles with a streak (top 20), plus the viewer. */
export async function streakLeague(userId: string) {
  return sql<{ id: string; display_name: string; points: number; me: boolean; rank: number }[]>`
    with ranked as (
      select id, display_name, current_streak as points, id = ${userId} as me, rank() over (order by current_streak desc)::int as rank
      from users where id = ${userId} or (is_public and not is_demo and not is_guest and current_streak > 0))
    select * from ranked where rank <= 20 or me order by rank, display_name limit 21`;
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
      where u.id = ${userId} or (u.is_public and not u.is_demo and not u.is_guest and t.points > 0))
    select * from ranked where rank <= 20 or me order by rank, username limit 21`;
}
