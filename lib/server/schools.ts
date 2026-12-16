import "server-only";
import { sql, type Db } from "./db";
import { TEACHER_EDU, TEACHER_FREE } from "./config";

export type TeacherLimits = { edu: boolean; maxClasses: number; maxStudents: number };

/** Class and student limits for a teacher: higher while their school has ZERLAY EDU (trial or arranged). */
export async function teacherLimits(db: Db, userId: string): Promise<TeacherLimits> {
  const [r] = await db<{ ok: boolean }[]>`
    select true as ok from school_members m join schools s on s.id = m.school_id where m.user_id = ${userId} and s.active_until > now()`;
  return r ? { edu: true, ...TEACHER_EDU } : { edu: false, ...TEACHER_FREE };
}

export const classLimitMessage = (l: TeacherLimits) => l.edu
  ? `You can run up to ${l.maxClasses} active classes. Archive one first.`
  : `A free teacher account can run up to ${l.maxClasses} active classes. Archive one first, or start a ZERLAY EDU trial for your school.`;

export const studentLimitMessage = (l: TeacherLimits) => l.edu
  ? `This class is full: up to ${l.maxStudents} students.`
  : `This class is full: up to ${l.maxStudents} students on a free teacher account. ZERLAY EDU raises the limit.`;

export type SchoolInfo = {
  id: string; name: string; role: "owner" | "teacher"; invite_code: string | null; owner: string;
  trial_ends_at: Date; active_until: Date; active: boolean; on_trial: boolean; teachers: number;
};

/** The school this teacher belongs to, or null. The invite code is shown to the owner only. */
export async function mySchool(userId: string, db: Db = sql): Promise<SchoolInfo | null> {
  const [s] = await db<SchoolInfo[]>`
    select s.id, s.name, m.role, case when m.role = 'owner' then s.invite_code end as invite_code, o.display_name as owner,
      s.trial_ends_at, s.active_until, s.active_until > now() as active, s.active_until = s.trial_ends_at as on_trial,
      (select count(*)::int from school_members x where x.school_id = s.id) as teachers
    from school_members m join schools s on s.id = m.school_id join users o on o.id = s.owner_id
    where m.user_id = ${userId}`;
  return s ?? null;
}

export async function schoolTeachers(schoolId: string) {
  return sql<{ user_id: string; display_name: string; username: string; role: "owner" | "teacher"; joined_at: Date; classes: number }[]>`
    select m.user_id, u.display_name, u.username, m.role, m.joined_at,
      (select count(*)::int from classes c where c.teacher_id = m.user_id and c.archived_at is null) as classes
    from school_members m join users u on u.id = m.user_id where m.school_id = ${schoolId}
    order by m.role = 'owner' desc, u.display_name`;
}

export type ReportRow = {
  class_id: string; class_name: string; subject: string; teacher: string; students: number; assignments: number;
  tasks_total: number; tasks_done: number; hw_expected: number; hw_submitted: number; avg_test: number | null; focus_min_30: number;
};

/**
 * School report: one row per active class of the school's teachers. Totals per class only, never a single student's data.
 * Counts only what classes assigned (assigned tasks, homework, tests and focus time on assigned tasks).
 */
export async function schoolReport(schoolId: string) {
  return sql<ReportRow[]>`
    with cls as (
      select c.id, c.name, c.subject, u.display_name as teacher
      from classes c join school_members m on m.user_id = c.teacher_id and m.school_id = ${schoolId} join users u on u.id = c.teacher_id
      where c.archived_at is null),
    act as (select cm.class_id, cm.user_id from class_members cm join cls on cls.id = cm.class_id where cm.status = 'active')
    select cls.id as class_id, cls.name as class_name, cls.subject, cls.teacher,
      (select count(*)::int from act where act.class_id = cls.id) as students,
      (select count(*)::int from class_assignments a where a.class_id = cls.id) as assignments,
      (select count(*)::int from tasks k join class_assignments a on a.id = k.assignment_id join act on act.class_id = a.class_id and act.user_id = k.user_id where a.class_id = cls.id) as tasks_total,
      (select count(*)::int from tasks k join class_assignments a on a.id = k.assignment_id join act on act.class_id = a.class_id and act.user_id = k.user_id where a.class_id = cls.id and k.status = 'completed') as tasks_done,
      ((select count(*)::int from class_assignments a where a.class_id = cls.id and a.kind = 'homework') * (select count(*)::int from act where act.class_id = cls.id)) as hw_expected,
      (select count(*)::int from class_submissions s join class_assignments a on a.id = s.assignment_id join act on act.class_id = a.class_id and act.user_id = s.user_id
         where a.class_id = cls.id and a.kind = 'homework' and s.submitted_at is not null) as hw_submitted,
      (select round(avg(b.best))::int from (
         select max(100.0 * p.score / nullif(p.total, 0)) as best from practice_attempts p join class_assignments a on a.id = p.assignment_id
         join act on act.class_id = a.class_id and act.user_id = p.user_id where a.class_id = cls.id group by p.assignment_id, p.user_id) b) as avg_test,
      (select coalesce(sum(f.actual_sec), 0)::int / 60 from focus_sessions f join tasks k on k.id = f.task_id join class_assignments a on a.id = k.assignment_id
         join act on act.class_id = a.class_id and act.user_id = f.user_id
         where a.class_id = cls.id and f.status = 'completed' and f.kind = 'focus' and f.started_at > now() - interval '30 days') as focus_min_30
    from cls order by cls.teacher, cls.name`;
}

export type TemplateItem = { kind: "task" | "homework"; title: string; topic: string; instructions: string; estimate_min: number | null; due_in_days: number | null };
export type Template = { id: string; name: string; subject: string; shared: boolean; mine: boolean; owner: string; items: TemplateItem[]; created_at: Date };

/** Templates this teacher can use: their own, plus ones shared in their school while it has EDU. */
export async function templatesFor(userId: string, db: Db = sql) {
  return db<Template[]>`
    select t.id, t.name, t.subject, t.shared, t.owner_id = ${userId} as mine, u.display_name as owner, t.items, t.created_at
    from class_templates t join users u on u.id = t.owner_id
    where t.owner_id = ${userId}
       or (t.shared and t.school_id is not null and t.school_id = (select school_id from school_members where user_id = ${userId}))
    order by t.owner_id = ${userId} desc, t.created_at desc limit 200`;
}
