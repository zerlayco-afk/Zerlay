import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getEntitlements } from "@/lib/server/entitlements";
import { ExecutionView } from "@/components/app/focus/ExecutionView";
import { getShieldList } from "@/lib/server/shield";
import { focusTiers, getConfig, taskFocusTarget } from "@/lib/server/config";
import type { FocusSession } from "@/lib/actions/focus";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("exec"))("title") };
}

export default async function ExecutePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [task] = await sql<{ id: string; title: string; description: string; status: string; estimate_min: number | null; time_spent_sec: number; due_date: string | null; difficulty: string; priority: string; ai_target_min: number | null; focus_verified: boolean }[]>`
    select id, title, description, status, estimate_min, time_spent_sec, due_date::text as due_date, difficulty, priority, ai_target_min, focus_verified
    from tasks where id = ${id} and user_id = ${user.id} and parent_id is null`;
  if (!task) notFound();
  const [ent, subtasks, [session], [prefs]] = await Promise.all([
    getEntitlements(user.id),
    sql<{ id: string; title: string; status: string; estimate_min: number | null }[]>`select id, title, status, estimate_min from tasks where parent_id = ${id} and user_id = ${user.id} order by created_at`,
    sql<FocusSession[]>`
      select f.id, f.task_id, t.title as task_title, f.kind, f.planned_sec, f.started_at::text as started_at, f.paused_at::text as paused_at, f.paused_sec, f.status, f.shield, now()::text as server_now
      from focus_sessions f left join tasks t on t.id = f.task_id where f.user_id = ${user.id} and f.status in ('running','paused') and (f.task_id = ${id} or f.kind = 'break') order by f.started_at desc limit 1`,
    sql<{ focus_prefs: { focus: number; short: number; long: number; sound?: boolean } }[]>`select focus_prefs from users where id = ${user.id}`,
  ]);
  const rules = (await getConfig()).xp;
  const sl = await getShieldList(user.id);
  const { targetMin, requiredSec } = taskFocusTarget(rules, task.difficulty, task.ai_target_min);
  // The timer starts at the time the task still needs (the AI's or the user's estimate minus what is already done).
  const planMin = task.ai_target_min ?? task.estimate_min;
  const doneMin = Math.floor(task.time_spent_sec / 60);
  // When the coach timed each step, the timer starts at the length of the next unfinished step instead.
  const stepMin = subtasks.find((s) => s.status !== "completed")?.estimate_min ?? null;
  const suggestMin = stepMin ? Math.min(240, stepMin) : planMin && planMin > doneMin ? Math.min(240, planMin - doneMin) : null;
  return <ExecutionView suggestMin={suggestMin} task={task} subtasks={subtasks} session={session ?? null} prefs={prefs.focus_prefs} adaptive={ent.has("ai_coach_advanced")} tiers={focusTiers(rules)} shield={{ enabled: sl.enabled, count: sl.domains.length }}
    focusGoal={{ targetMin, requiredSec, verified: task.focus_verified, fromAi: !!task.ai_target_min }} />;
}
