import "server-only";
import { sql } from "./db";

/** Top of the home page for students: what is due from classes, cards and the next exam. Own data only. */
export async function studentHome(userId: string, today: string) {
  const [[cards], assignments, [exam]] = await Promise.all([
    sql<{ n: number }[]>`select count(*)::int as n from flashcards where user_id = ${userId} and due_at <= now()`,
    sql<{ id: string; title: string; kind: "task" | "deck" | "test"; due_date: string | null; class_id: string; class_name: string; test_id: string | null }[]>`
      select a.id, a.title, a.kind, a.due_date::text as due_date, c.id as class_id, c.name as class_name, a.test_id
      from class_assignments a
      join classes c on c.id = a.class_id and c.archived_at is null
      join class_members m on m.class_id = a.class_id and m.user_id = ${userId} and m.status = 'active'
      left join tasks k on k.assignment_id = a.id and k.user_id = ${userId}
      where (a.due_date is null or a.due_date >= ${today}::date - 7)
        and not (a.kind = 'task' and k.status = 'completed')
        and not (a.kind = 'test' and exists (select 1 from practice_attempts p where p.assignment_id = a.id and p.user_id = ${userId}))
      order by a.due_date nulls last, a.created_at desc limit 4`,
    sql<{ title: string; exam_date: string; days: number }[]>`
      select title, exam_date::text as exam_date, (exam_date - ${today}::date)::int as days from exams
      where user_id = ${userId} and exam_date >= ${today}::date order by exam_date limit 1`,
  ]);
  return { dueCards: cards.n, assignments, exam: exam ?? null };
}

/** Top of the home page for teachers: classes, join requests and students' overdue assigned work (no private data). */
export async function teacherHome(userId: string, today: string) {
  const [[s], classes] = await Promise.all([
    sql<{ classes: number; students: number; pending: number; overdue: number }[]>`
      select
        (select count(*)::int from classes where teacher_id = ${userId} and archived_at is null) as classes,
        (select count(distinct m.user_id)::int from class_members m join classes c on c.id = m.class_id where c.teacher_id = ${userId} and c.archived_at is null and m.status = 'active') as students,
        (select count(*)::int from class_members m join classes c on c.id = m.class_id where c.teacher_id = ${userId} and c.archived_at is null and m.status = 'pending') as pending,
        (select count(*)::int from tasks k join class_assignments a on a.id = k.assignment_id join classes c on c.id = a.class_id
           join class_members m on m.class_id = c.id and m.user_id = k.user_id and m.status = 'active'
           where c.teacher_id = ${userId} and c.archived_at is null and k.status <> 'completed' and a.due_date < ${today}::date) as overdue`,
    sql<{ id: string; name: string; students: number; pending: number }[]>`
      select c.id, c.name,
        (select count(*)::int from class_members m where m.class_id = c.id and m.status = 'active') as students,
        (select count(*)::int from class_members m where m.class_id = c.id and m.status = 'pending') as pending
      from classes c where c.teacher_id = ${userId} and c.archived_at is null order by c.created_at desc limit 3`,
  ]);
  return { counts: s, classes };
}
