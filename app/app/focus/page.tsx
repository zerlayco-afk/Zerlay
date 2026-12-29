import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { intlLocale } from "@/lib/i18n/locale";
import { Timer, Flame, Clock3 } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { addDays, localDay } from "@/lib/server/time";
import { Card, CardHeader, PageHeader, EmptyState } from "@/components/app/ui";
import { BarChart } from "@/components/app/charts";
import { FocusRunner } from "@/components/app/focus/FocusRunner";
import { FocusPrefs } from "@/components/app/focus/FocusPrefs";
import { ShieldPanel } from "@/components/app/focus/ShieldPanel";
import { getShieldList, listShieldDevices } from "@/lib/server/shield";
import type { FocusSession } from "@/lib/actions/focus";
import { fmtDateTime } from "@/lib/format";
import { focusTiers, getConfig } from "@/lib/server/config";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("focus"))("title") };
}

export default async function FocusPage({ searchParams }: { searchParams: Promise<{ task?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = localDay(user.timezone);
  // A session whose timer ran out while the user was away is completed by the timer on this page (with its XP).
  const [[active], [prefsRow], tasks, history, perDay, shieldList, shieldDevs] = await Promise.all([
    sql<FocusSession[]>`
      select f.id, f.task_id, t.title as task_title, f.kind, f.planned_sec, f.started_at::text as started_at, f.paused_at::text as paused_at, f.paused_sec, f.status, f.shield, now()::text as server_now
      from focus_sessions f left join tasks t on t.id = f.task_id where f.user_id = ${user.id} and f.status in ('running','paused') order by f.started_at desc limit 1`,
    sql<{ focus_prefs: { focus: number; short: number; long: number; sound?: boolean } }[]>`select focus_prefs from users where id = ${user.id}`,
    sql<{ id: string; title: string }[]>`select id, title from tasks where user_id = ${user.id} and parent_id is null and status = 'pending' order by due_date asc nulls last, created_at desc limit 50`,
    sql<{ id: string; kind: string; actual_sec: number; started_at: string; title: string | null; verified: boolean; xp: number }[]>`
      select f.id, f.kind, f.actual_sec, coalesce(f.ended_at, f.started_at)::text as started_at, t.title, f.verified, f.xp from focus_sessions f left join tasks t on t.id = f.task_id
      where f.user_id = ${user.id} and f.status = 'completed' order by coalesce(f.ended_at, f.started_at) desc limit 15`,
    sql<{ day: string; sec: number; n: number }[]>`
      select local_day::text as day, sum(actual_sec)::int as sec, count(*)::int as n from focus_sessions
      where user_id = ${user.id} and kind = 'focus' and status = 'completed' and local_day >= ${addDays(today, -6)} group by local_day`,
    getShieldList(user.id),
    listShieldDevices(user.id),
  ]);
  const map = new Map(perDay.map((d) => [d.day, d]));
  const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i - 6); return { day: d, min: Math.round((map.get(d)?.sec ?? 0) / 60), n: map.get(d)?.n ?? 0 }; });
  const todayStats = week[6];
  const weekMin = week.reduce((a, d) => a + d.min, 0);
  const prefs = prefsRow?.focus_prefs ?? { focus: 25, short: 5, long: 15 };
  const preTask = tasks.find((t) => t.id === sp.task);
  const [t, locale] = await Promise.all([getTranslations("focus"), getLocale()]);
  const loc = intlLocale(locale);

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={<FocusPrefs prefs={prefs} />} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="lg:col-span-7" aria-label={t("timer")}>
          <FocusRunner prefsDialog key={active?.id ?? "idle"} initial={active ?? null} prefs={prefs} tiers={focusTiers((await getConfig()).xp)} shield={{ enabled: shieldList.enabled, count: shieldList.domains.length }} tasks={preTask ? [preTask, ...tasks.filter((x) => x.id !== preTask.id)] : tasks} />
        </section>
        <div className="flex flex-col gap-4 lg:col-span-5">
        <div className="grid grid-cols-3 gap-3">
          {[[Timer, t("today"), t("min", { n: todayStats.min })], [Flame, t("sessions"), String(todayStats.n)], [Clock3, t("week"), weekMin < 60 ? t("min", { n: weekMin }) : t("hours", { n: (Math.round(weekMin / 6) / 10).toLocaleString(loc) })]].map(([I, l, v]) => {
            const C = I as typeof Timer;
            return <Card key={l as string} className="p-4"><p className="flex items-center gap-1.5 whitespace-nowrap text-[12px] text-muted"><C className="size-3.5 shrink-0 text-violet-3" />{l as string}</p><p className="mt-1.5 text-lg font-semibold tabular-nums">{v as string}</p></Card>;
          })}
        </div>
        <Card className="flex flex-1 flex-col p-5" aria-labelledby="fw">
          <CardHeader id="fw" title={t("chart")} />
          <div className="flex flex-1 flex-col"><BarChart fill label={t("chartLabel")} highlight={6} height={130} data={week.map((d) => ({ label: new Date(`${d.day}T12:00:00Z`).toLocaleDateString(loc, { weekday: "short", timeZone: "UTC" }), value: d.min, title: d.day }))} /></div>
        </Card>
        </div>
        <ShieldPanel initial={shieldList} devices={shieldDevs} active={!!active?.shield && active.status === "running"} />
        <Card className="p-5 lg:col-span-12" aria-labelledby="fh">
          <CardHeader id="fh" title={t("history")} subtitle={t("historySub")} action={<a href="/app/xp" className="text-[13px] text-violet-3 hover:underline">{t("xpHistory")}</a>} />
          {history.length === 0 ? <EmptyState icon={<Timer className="size-5" />} title={t("noSessions")} body={t("noSessionsBody")} /> : (
            <ul className="divide-y divide-line">
              {history.map((h) => (
                <li key={h.id} className="flex flex-col gap-0.5 py-2.5 text-[13.5px] sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0 truncate">{h.kind === "break" ? t("break") : h.title ?? t("focusSession")}</span>
                  <span className="shrink-0 text-[12.5px] text-muted sm:text-right sm:text-[13.5px]">
                    {t("min", { n: Math.round(h.actual_sec / 60) })} · {fmtDateTime(h.started_at, user.timezone, loc)}
                    {h.kind === "focus" ? (h.xp > 0 ? <span className="ml-2 font-medium text-violet-3">+{h.xp} XP</span> : <span className="ml-2 text-subtle">{h.verified ? t("noXp") : t("endedEarly")}</span>) : null}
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
