import "server-only";
import { sql, type Db } from "./db";

export type ClassRole = "teacher" | "student";

export async function myClasses(userId: string) {
  const [teaching, enrolled] = await Promise.all([
    sql<{ id: string; name: string; subject: string; code: string; joining_open: boolean; archived: boolean; students: number; pending: number; assignments: number }[]>`
      select c.id, c.name, c.subject, c.code, c.joining_open, c.archived_at is not null as archived,
        (select count(*)::int from class_members m where m.class_id = c.id and m.status = 'active') as students,
        (select count(*)::int from class_members m where m.class_id = c.id and m.status = 'pending') as pending,
        (select count(*)::int from class_assignments a where a.class_id = c.id) as assignments
      from classes c where c.teacher_id = ${userId} order by c.archived_at nulls first, c.created_at desc`,
    sql<{ id: string; name: string; subject: string; teacher: string; status: "pending" | "active"; archived: boolean; open: number }[]>`
      select c.id, c.name, c.subject, t.display_name as teacher, m.status, c.archived_at is not null as archived,
        (select count(*)::int from class_assignments a
           left join tasks k on k.assignment_id = a.id and k.user_id = ${userId}
           where a.class_id = c.id and a.kind = 'task' and coalesce(k.status, 'pending') <> 'completed') as open
      from class_members m join classes c on c.id = m.class_id join users t on t.id = c.teacher_id
      where m.user_id = ${userId} order by m.requested_at desc`,
  ]);
  return { teaching, enrolled };
}

export async function roleIn(userId: string, classId: string, db: Db = sql): Promise<ClassRole | null> {
  const [r] = await db<{ role: ClassRole }[]>`
    select 'teacher' as role from classes where id = ${classId} and teacher_id = ${userId}
    union all
    select 'student' from class_members where class_id = ${classId} and user_id = ${userId} and status = 'active'
    limit 1`;
  return r?.role ?? null;
}

export type Assignment = { id: string; kind: "task" | "deck" | "test" | "homework"; title: string; topic: string; instructions: string; due_date: string | null; estimate_min: number | null; test_id: string | null; source_deck_id: string | null; created_at: Date };

/**
 * Teacher view. Progress comes only from what the assignment created: the assigned task's status,
 * the student's copy of the assigned deck, and attempts made for the assignment. Nothing else.
 */
export async function teacherClass(userId: string, classId: string) {
  const [c] = await sql<{ id: string; name: string; subject: string; code: string; joining_open: boolean; archived: boolean; code_expires_at: Date | null; code_expired: boolean }[]>`
    select id, name, subject, code, joining_open, archived_at is not null as archived, code_expires_at, coalesce(code_expires_at <= now(), false) as code_expired
    from classes where id = ${classId} and teacher_id = ${userId}`;
  if (!c) return null;
  const [members, assignments, tasks, decks, tests, attempts, submissions, announcements] = await Promise.all([
    sql<{ user_id: string; display_name: string; username: string; status: "pending" | "active"; requested_at: Date }[]>`
      select m.user_id, u.display_name, u.username, m.status, m.requested_at from class_members m join users u on u.id = m.user_id
      where m.class_id = ${classId} order by m.status desc, u.display_name`,
    sql<Assignment[]>`select id, kind, title, topic, instructions, due_date::text as due_date, estimate_min, test_id, source_deck_id, created_at from class_assignments where class_id = ${classId} order by created_at desc`,
    sql<{ assignment_id: string; user_id: string; done: boolean }[]>`
      select k.assignment_id, k.user_id, k.status = 'completed' as done from tasks k join class_assignments a on a.id = k.assignment_id where a.class_id = ${classId}`,
    sql<{ assignment_id: string; user_id: string; total: number; studied: number; mastered: number }[]>`
      select d.assignment_id, d.user_id, count(f.id)::int as total,
        count(f.id) filter (where f.repetitions > 0 or f.lapses > 0)::int as studied,
        count(f.id) filter (where f.interval_days >= 21)::int as mastered
      from flashcard_decks d join class_assignments a on a.id = d.assignment_id left join flashcards f on f.deck_id = d.id
      where a.class_id = ${classId} group by d.assignment_id, d.user_id`,
    sql<{ assignment_id: string; user_id: string; best: number; tries: number }[]>`
      select p.assignment_id, p.user_id, max(round(100.0 * p.score / nullif(p.total, 0)))::int as best, count(*)::int as tries
      from practice_attempts p join class_assignments a on a.id = p.assignment_id where a.class_id = ${classId} group by p.assignment_id, p.user_id`,
    sql<{ assignment_id: string; user_id: string; pct: number; day: string }[]>`
      select p.assignment_id, p.user_id, round(100.0 * p.score / nullif(p.total, 0))::int as pct, p.finished_at::date::text as day
      from practice_attempts p join class_assignments a on a.id = p.assignment_id where a.class_id = ${classId} order by p.finished_at`,
    sql<{ assignment_id: string; user_id: string; body: string | null; submitted_at: Date | null; feedback: string | null; score: number | null; feedback_at: Date | null }[]>`
      select s.assignment_id, s.user_id, s.body, s.submitted_at, s.feedback, s.score, s.feedback_at
      from class_submissions s join class_assignments a on a.id = s.assignment_id
      join class_members m on m.class_id = a.class_id and m.user_id = s.user_id and m.status = 'active'
      where a.class_id = ${classId}`,
    sql<{ id: string; body: string; created_at: Date }[]>`select id, body, created_at from class_announcements where class_id = ${classId} order by created_at desc limit 50`,
  ]);
  return { ...c, members, assignments, announcements, submissions, progress: { tasks, decks, tests, attempts } };
}

/** Student view: the class, its assignments and only this student's own progress on them. */
/**
 * Class league: this week's study points (flashcard answers + 10 per finished practice test) of active members
 * who opted in. Nobody appears without choosing to; the teacher is not listed.
 */
export async function classLeague(classId: string, userId: string, tz: string, monday: string) {
  return sql<{ display_name: string; points: number; me: boolean; rank: number }[]>`
    with since as (select (${monday}::date::timestamp at time zone ${tz}) as t),
    members as (select user_id from class_members where class_id = ${classId} and status = 'active' and league_opt_in),
    pts as (
      select user_id, count(*)::int as p from flashcard_reviews where reviewed_at >= (select t from since) and user_id in (select user_id from members) group by user_id
      union all
      select user_id, 10 * count(*)::int from practice_attempts where finished_at >= (select t from since) and user_id in (select user_id from members) group by user_id)
    select u.display_name, coalesce(sum(p.p), 0)::int as points, u.id = ${userId} as me, rank() over (order by coalesce(sum(p.p), 0) desc)::int as rank
    from members m join users u on u.id = m.user_id left join pts p on p.user_id = m.user_id
    group by u.id, u.display_name order by rank, u.display_name limit 50`;
}

export async function studentClass(userId: string, classId: string, week?: { tz: string; monday: string }) {
  const [c] = await sql<{ id: string; name: string; subject: string; teacher: string; status: "pending" | "active"; archived: boolean; league_opt_in: boolean }[]>`
    select c.id, c.name, c.subject, t.display_name as teacher, m.status, c.archived_at is not null as archived, m.league_opt_in
    from class_members m join classes c on c.id = m.class_id join users t on t.id = c.teacher_id
    where m.class_id = ${classId} and m.user_id = ${userId}`;
  if (!c) return null;
  if (c.status !== "active") return { ...c, assignments: [], announcements: [], league: [] };
  const [assignments, announcements, league] = await Promise.all([
    sql<(Assignment & { task_id: string | null; task_done: boolean | null; deck_id: string | null; deck_total: number | null; deck_studied: number | null; best: number | null;
      sub_body: string | null; submitted_at: Date | null; feedback: string | null; score: number | null; feedback_at: Date | null })[]>`
      select a.id, a.kind, a.title, a.topic, a.instructions, a.due_date::text as due_date, a.estimate_min, a.test_id, a.source_deck_id, a.created_at,
        k.id as task_id, k.status = 'completed' as task_done, d.id as deck_id,
        (select count(*)::int from flashcards f where f.deck_id = d.id) as deck_total,
        (select count(*)::int from flashcards f where f.deck_id = d.id and (f.repetitions > 0 or f.lapses > 0)) as deck_studied,
        (select max(round(100.0 * p.score / nullif(p.total, 0)))::int from practice_attempts p where p.assignment_id = a.id and p.user_id = ${userId}) as best,
        s.body as sub_body, s.submitted_at, s.feedback, s.score, s.feedback_at
      from class_assignments a
      left join tasks k on k.assignment_id = a.id and k.user_id = ${userId}
      left join flashcard_decks d on d.assignment_id = a.id and d.user_id = ${userId}
      left join class_submissions s on s.assignment_id = a.id and s.user_id = ${userId}
      where a.class_id = ${classId} order by a.due_date asc nulls last, a.created_at desc`,
    sql<{ id: string; body: string; created_at: Date }[]>`select id, body, created_at from class_announcements where class_id = ${classId} order by created_at desc limit 20`,
    week ? classLeague(classId, userId, week.tz, week.monday) : Promise.resolve([]),
  ]);
  return { ...c, assignments, announcements, league };
}

/** Teacher's own decks and tests that can be assigned. */
export async function assignable(userId: string) {
  const [decks, tests] = await Promise.all([
    sql<{ id: string; title: string; cards: number }[]>`
      select d.id, d.title, (select count(*)::int from flashcards f where f.deck_id = d.id) as cards from flashcard_decks d
      where d.user_id = ${userId} and d.assignment_id is null order by d.updated_at desc`,
    sql<{ id: string; title: string; count: number }[]>`select id, title, jsonb_array_length(questions)::int as count from practice_tests where user_id = ${userId} order by created_at desc`,
  ]);
  return { decks: decks.filter((d) => d.cards > 0), tests };
}

/** Gives a student their copy of each assignment: a task in their task list or a copy of the deck. Safe to repeat. */
export async function deliver(tx: Db, a: { id: string; kind: string; title: string; instructions: string; due_date: string | null; estimate_min: number | null; source_deck_id: string | null }, className: string, userIds: string[]) {
  for (const uid of userIds) {
    if (a.kind === "task" || a.kind === "homework") {
      const note = a.kind === "homework" ? `Submit your answer on the class page. From your class: ${className}` : `From your class: ${className}`;
      const description = `${a.instructions ? `${a.instructions}\n\n` : ""}${note}`.slice(0, 2000);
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
