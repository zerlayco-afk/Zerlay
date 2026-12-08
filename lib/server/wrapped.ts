import "server-only";
import { sql } from "./db";
import { periodRange, summarize, type Period, type SessionRow } from "@/lib/study/wrapped";

/**
 * Data for the study recap. Only the signed-in user's own rows; nothing here is shared.
 * Study time = finished focus sessions (status 'completed'), the same number the analytics page uses.
 * Subject of a session = the task's category, else its class subject, else its project, else none.
 */
export async function wrappedData(userId: string, tz: string, today: string, period: Period) {
  const [first] = await sql<{ day: string }[]>`
    select coalesce(min(local_day), ${today}::date)::text as day from focus_sessions where user_id = ${userId} and kind = 'focus'`;
  const r = periodRange(period, today, first.day);
  const [rows, [prev], [started], [tasks], [cards], cardSubjects, [tests], [xp]] = await Promise.all([
    sql<SessionRow[]>`
      select f.local_day::text as day, f.actual_sec as sec,
        extract(hour from f.started_at at time zone ${tz})::int as hour,
        coalesce(nullif(c.name, ''), nullif(cl.subject, ''), nullif(p.name, ''), '') as subject
      from focus_sessions f
      left join tasks t on t.id = f.task_id
      left join categories c on c.id = t.category_id
      left join projects p on p.id = t.project_id
      left join class_assignments a on a.id = t.assignment_id
      left join classes cl on cl.id = a.class_id
      where f.user_id = ${userId} and f.kind = 'focus' and f.status = 'completed' and f.actual_sec > 0
        and f.local_day between ${r.from} and ${r.to}`,
    r.prevFrom
      ? sql<{ sec: number; sessions: number }[]>`
          select coalesce(sum(actual_sec), 0)::int as sec, count(*)::int as sessions from focus_sessions
          where user_id = ${userId} and kind = 'focus' and status = 'completed' and actual_sec > 0 and local_day between ${r.prevFrom} and ${r.prevTo}`
      : Promise.resolve([null]),
    sql<{ n: number }[]>`
      select count(*)::int as n from focus_sessions
      where user_id = ${userId} and kind = 'focus' and status in ('completed', 'abandoned') and local_day between ${r.from} and ${r.to}`,
    sql<{ n: number }[]>`
      select count(*)::int as n from tasks
      where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day between ${r.from} and ${r.to}`,
    sql<{ n: number; days: number }[]>`
      select count(*)::int as n, count(distinct (reviewed_at at time zone ${tz})::date)::int as days from flashcard_reviews
      where user_id = ${userId} and (reviewed_at at time zone ${tz})::date between ${r.from} and ${r.to}`,
    sql<{ subject: string; n: number }[]>`
      select coalesce(nullif(d.subject, ''), d.title) as subject, count(*)::int as n
      from flashcard_reviews v join flashcards c on c.id = v.card_id join flashcard_decks d on d.id = c.deck_id
      where v.user_id = ${userId} and (v.reviewed_at at time zone ${tz})::date between ${r.from} and ${r.to}
      group by 1 order by 2 desc, 1 limit 3`,
    sql<{ n: number; score: number; total: number; best: number | null }[]>`
      select count(*)::int as n, coalesce(sum(score), 0)::int as score, coalesce(sum(total), 0)::int as total,
        max(round(100.0 * score / nullif(total, 0)))::int as best
      from practice_attempts where user_id = ${userId} and (finished_at at time zone ${tz})::date between ${r.from} and ${r.to}`,
    sql<{ xp: number }[]>`
      select coalesce(sum(amount), 0)::int as xp from xp_transactions
      where user_id = ${userId} and amount > 0 and (created_at at time zone ${tz})::date between ${r.from} and ${r.to}`,
  ]);
  const summary = summarize(rows, r.from, r.to);
  return {
    range: r,
    summary,
    prev: prev ? { sec: prev.sec, sessions: prev.sessions } : null,
    started: started.n,
    tasksDone: tasks.n,
    cards: { reviews: cards.n, days: cards.days, top: cardSubjects },
    tests: { attempts: tests.n, avg: tests.total ? Math.round((100 * tests.score) / tests.total) : null, best: tests.best },
    xp: xp.xp,
  };
}
export type WrappedData = Awaited<ReturnType<typeof wrappedData>>;
