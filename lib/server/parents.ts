import "server-only";
import { sql } from "./db";
import { addDays, localDay, weekStart } from "./time";

export type ParentLink = { id: string; code: string | null; status: "invited" | "pending" | "active"; expires_at: Date; other: string | null };

/** The student's own parent links (invites not yet used, requests to approve, active parents). */
export async function studentLinks(studentId: string) {
  return sql<ParentLink[]>`
    select l.id, case when l.status = 'invited' then l.code end as code, l.status, l.expires_at, p.display_name as other
    from parent_links l left join users p on p.id = l.parent_id
    where l.student_id = ${studentId} and (l.status in ('pending', 'active') or (l.status = 'invited' and l.expires_at > now()))
    order by l.created_at desc`;
}

/** The parent's linked students (active) and requests still waiting for the student. */
export async function parentLinks(parentId: string) {
  return sql<{ id: string; student_id: string; status: "pending" | "active"; name: string; timezone: string }[]>`
    select l.id, l.student_id, l.status, s.display_name as name, s.timezone
    from parent_links l join users s on s.id = l.student_id
    where l.parent_id = ${parentId} and l.status in ('pending', 'active') order by s.display_name`;
}

/**
 * What a linked parent may see about one student: study consistency, assignment completion, deadlines and this week's
 * numbers. Returns null unless the link is active. Never task titles, notes, tutor chats, AI history or test answers.
 */
export async function parentSummary(parentId: string, studentId: string) {
  const [link] = await sql<{ timezone: string; name: string }[]>`
    select s.timezone, s.display_name as name from parent_links l join users s on s.id = l.student_id
    where l.parent_id = ${parentId} and l.student_id = ${studentId} and l.status = 'active'`;
  if (!link) return null;
  const today = localDay(link.timezone);
  const from14 = addDays(today, -13), monday = weekStart(today);
  const [days, [assign], deadlines, exams, [week]] = await Promise.all([
    sql<{ day: string; focus: number; reviews: number; tasks: number }[]>`
      select d::date::text as day,
        (select coalesce(sum(actual_sec), 0)::int / 60 from focus_sessions where user_id = ${studentId} and kind = 'focus' and status = 'completed' and local_day = d::date) as focus,
        (select count(*)::int from flashcard_reviews where user_id = ${studentId} and (reviewed_at at time zone ${link.timezone})::date = d::date) as reviews,
        (select count(*)::int from tasks where user_id = ${studentId} and parent_id is null and status = 'completed' and completed_day = d::date) as tasks
      from generate_series(${from14}::date, ${today}::date, interval '1 day') d`,
    sql<{ total: number; done: number; overdue: number }[]>`
      select count(*)::int as total,
        count(*) filter (where k.status = 'completed' or s.submitted_at is not null)::int as done,
        count(*) filter (where a.due_date < ${today}::date and coalesce(k.status, '') <> 'completed' and s.submitted_at is null)::int as overdue
      from class_assignments a
      join class_members m on m.class_id = a.class_id and m.user_id = ${studentId} and m.status = 'active'
      left join tasks k on k.assignment_id = a.id and k.user_id = ${studentId}
      left join class_submissions s on s.assignment_id = a.id and s.user_id = ${studentId}
      where a.kind in ('task', 'homework')`,
    sql<{ title: string; class_name: string; due_date: string; done: boolean }[]>`
      select a.title, c.name as class_name, a.due_date::text as due_date, (k.status = 'completed' or s.submitted_at is not null) is true as done
      from class_assignments a join classes c on c.id = a.class_id
      join class_members m on m.class_id = a.class_id and m.user_id = ${studentId} and m.status = 'active'
      left join tasks k on k.assignment_id = a.id and k.user_id = ${studentId}
      left join class_submissions s on s.assignment_id = a.id and s.user_id = ${studentId}
      where a.due_date between ${today}::date and ${addDays(today, 14)}::date order by a.due_date limit 10`,
    sql<{ title: string; exam_date: string }[]>`select title, exam_date::text as exam_date from exams where user_id = ${studentId} and exam_date between ${today}::date and ${addDays(today, 60)}::date order by exam_date limit 5`,
    sql<{ focus: number; tasks: number; tests: number; avg: number | null }[]>`
      select (select coalesce(sum(actual_sec), 0)::int / 60 from focus_sessions where user_id = ${studentId} and kind = 'focus' and status = 'completed' and local_day >= ${monday}::date) as focus,
        (select count(*)::int from tasks where user_id = ${studentId} and parent_id is null and status = 'completed' and completed_day >= ${monday}::date) as tasks,
        (select count(*)::int from practice_attempts where user_id = ${studentId} and (finished_at at time zone ${link.timezone})::date >= ${monday}::date) as tests,
        (select round(avg(100.0 * score / nullif(total, 0)))::int from practice_attempts where user_id = ${studentId} and (finished_at at time zone ${link.timezone})::date >= ${monday}::date) as avg`,
  ]);
  return { name: link.name, today, days, active: days.filter((d) => d.focus || d.reviews || d.tasks).length, assign, deadlines, exams, week };
}
