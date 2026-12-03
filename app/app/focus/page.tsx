import type { Metadata } from "next";
import { Timer, Flame, Clock3 } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { addDays, localDay } from "@/lib/server/time";
import { Card, CardHeader, PageHeader, EmptyState } from "@/components/app/ui";
import { BarChart } from "@/components/app/charts";
import { FocusRunner } from "@/components/app/focus/FocusRunner";
import { FocusPrefs } from "@/components/app/focus/FocusPrefs";
import type { FocusSession } from "@/lib/actions/focus";
import { fmtDateTime } from "@/lib/format";
import { focusTiers, getConfig } from "@/lib/server/config";

export const metadata: Metadata = { title: "Focus Mode" };

export default async function FocusPage({ searchParams }: { searchParams: Promise<{ task?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = localDay(user.timezone);
  // A session whose timer ran out while the user was away is completed by the timer on this page (with its XP).
  const [[active], [prefsRow], tasks, history, perDay] = await Promise.all([
    sql<FocusSession[]>`
      select f.id, f.task_id, t.title as task_title, f.kind, f.planned_sec, f.started_at::text as started_at, f.paused_at::text as paused_at, f.paused_sec, f.status, now()::text as server_now
      from focus_sessions f left join tasks t on t.id = f.task_id where f.user_id = ${user.id} and f.status in ('running','paused') order by f.started_at desc limit 1`,
    sql<{ focus_prefs: { focus: number; short: number; long: number; sound?: boolean } }[]>`select focus_prefs from users where id = ${user.id}`,
    sql<{ id: string; title: string }[]>`select id, title from tasks where user_id = ${user.id} and parent_id is null and status = 'pending' order by due_date asc nulls last, created_at desc limit 50`,
    sql<{ id: string; kind: string; actual_sec: number; started_at: string; title: string | null; verified: boolean; xp: number }[]>`
      select f.id, f.kind, f.actual_sec, coalesce(f.ended_at, f.started_at)::text as started_at, t.title, f.verified, f.xp from focus_sessions f left join tasks t on t.id = f.task_id
      where f.user_id = ${user.id} and f.status = 'completed' order by coalesce(f.ended_at, f.started_at) desc limit 15`,
    sql<{ day: string; sec: number; n: number }[]>`
      select local_day::text as day, sum(actual_sec)::int as sec, count(*)::int as n from focus_sessions
      where user_id = ${user.id} and kind = 'focus' and status = 'completed' and local_day >= ${addDays(today, -6)} group by local_day`,
  ]);
  const map = new Map(perDay.map((d) => [d.day, d]));
  const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i - 6); return { day: d, min: Math.round((map.get(d)?.sec ?? 0) / 60), n: map.get(d)?.n ?? 0 }; });
  const todayStats = week[6];
  const weekMin = week.reduce((a, d) => a + d.min, 0);
  const prefs = prefsRow?.focus_prefs ?? { focus: 25, short: 5, long: 15 };
  const preTask = tasks.find((t) => t.id === sp.task);

  return (
    <>
      <PageHeader title="Focus Mode" subtitle="One task, one timer. Breaks are part of the plan." actions={<FocusPrefs prefs={prefs} />} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-7" aria-label="Timer">
          <FocusRunner key={active?.id ?? "idle"} initial={active ?? null} prefs={prefs} tiers={focusTiers((await getConfig()).xp)} tasks={preTask ? [preTask, ...tasks.filter((t) => t.id !== preTask.id)] : tasks} />
        </Card>
        <div className="flex flex-col gap-4 lg:col-span-5">
        <div className="grid grid-cols-3 gap-3">
          {[[Timer, "Today", `${todayStats.min} min`], [Flame, "Sessions", String(todayStats.n)], [Clock3, "This week", weekMin < 60 ? `${weekMin} min` : `${Math.round(weekMin / 6) / 10} h`]].map(([I, l, v]) => {
            const C = I as typeof Timer;
            return <Card key={l as string} className="p-4"><p className="flex items-center gap-1.5 whitespace-nowrap text-[12px] text-muted"><C className="size-3.5 shrink-0 text-violet-3" />{l as string}</p><p className="mt-1.5 text-lg font-semibold tabular-nums">{v as string}</p></Card>;
          })}
        </div>
        <Card className="flex flex-1 flex-col p-5" aria-labelledby="fw">
          <CardHeader id="fw" title="Focus minutes, last 7 days" />
          <div className="flex flex-1 flex-col"><BarChart fill label="Focus minutes per day" highlight={6} height={130} data={week.map((d) => ({ label: new Date(`${d.day}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" }), value: d.min, title: d.day }))} /></div>
        </Card>
        </div>
        <Card className="p-5 lg:col-span-12" aria-labelledby="fh">
          <CardHeader id="fh" title="Session history" subtitle="XP is paid for sessions whose timer finished. Ended-early sessions still count as focus time." action={<a href="/app/xp" className="text-[13px] text-violet-3 hover:underline">XP history →</a>} />
          {history.length === 0 ? <EmptyState icon={<Timer className="size-5" />} title="No sessions yet" body="Start a 25-minute focus session. When the timer finishes, it’s saved and you earn XP." /> : (
            <ul className="divide-y divide-line">
              {history.map((h) => (
                <li key={h.id} className="flex flex-col gap-0.5 py-2.5 text-[13.5px] sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0 truncate">{h.kind === "break" ? "Break" : h.title ?? "Focus session"}</span>
                  <span className="shrink-0 text-[12.5px] text-muted sm:text-right sm:text-[13.5px]">
                    {Math.round(h.actual_sec / 60)} min · {fmtDateTime(h.started_at, user.timezone)}
                    {h.kind === "focus" ? (h.xp > 0 ? <span className="ml-2 font-medium text-violet-3">+{h.xp} XP</span> : <span className="ml-2 text-subtle">{h.verified ? "No XP" : "Ended early"}</span>) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
