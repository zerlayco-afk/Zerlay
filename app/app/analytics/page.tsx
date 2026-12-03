import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Hourglass, Percent, Timer, Flame, Trophy, Lock, TrendingUp, TrendingDown, Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { analytics } from "@/lib/server/analytics";
import { Card, CardHeader, PageHeader } from "@/components/app/ui";
import { BarChart, Heatmap, LineChart } from "@/components/app/charts";
import { ProgressBar } from "@/components/app/ui";

export const metadata: Metadata = { title: "Analytics" };
const RANGES = [7, 30, 90, 365];

function Locked({ plan, children }: { plan: string; children: React.ReactNode }) {
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="pointer-events-none select-none opacity-30 blur-[2px]" aria-hidden="true">{children}</div>
      <div className="absolute inset-0 grid place-items-center p-4 text-center">
        <div><Lock className="mx-auto size-5 text-yellow-500" /><p className="mt-2 text-[14px] font-medium">Included with {plan}</p><Link href="/pricing" className="text-[13px] text-violet-3 hover:underline">Compare plans</Link></div>
      </div>
    </Card>
  );
}

function Delta({ now, prev }: { now: number; prev: number }) {
  if (!prev && !now) return <span className="text-muted">no change</span>;
  if (!prev) return <span className="rounded-full bg-z-green/12 px-1.5 py-0.5 text-[11px] font-medium text-z-green">New</span>;
  const up = now >= prev;
  const pct = Math.round(((now - prev) / prev) * 100);
  return <span className={`inline-flex items-center gap-0.5 ${up ? "text-z-green" : "text-z-orange"}`}>{up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}{up ? "+" : ""}{pct}%</span>;
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const user = await requireUser();
  const shell = await getShell(user);
  const plan = shell.plan;
  const requested = Number((await searchParams).range) || 7;
  const days = RANGES.includes(requested) ? Math.min(requested, plan.analyticsDays) : 7;
  const a = await analytics(user.id, user.timezone, shell.today, days);
  const has = (f: string) => plan.features.includes(f as never);
  const s = a.summary;
  const fmtHour = (h: number) => new Date(Date.UTC(2020, 0, 1, h)).toLocaleTimeString(undefined, { hour: "numeric", timeZone: "UTC" });
  const kpis = [
    [CheckCircle2, "Tasks completed", String(s.completed), "text-z-green"],
    [Hourglass, "Pending now", `${s.pending}${s.overdue ? ` (${s.overdue} overdue)` : ""}`, "text-z-orange"],
    [Percent, "Completion rate", s.completionRate === null ? "–" : `${s.completionRate}%`, "text-z-blue", "Share of tasks due in this period that are done"],
    [Timer, "Focus", s.focusMinutes < 60 ? `${s.focusMinutes} min` : `${s.focusHours} h`, "text-z-pink", `${s.focusSessions} ${s.focusSessions === 1 ? "session" : "sessions"}`],
    [Hourglass, "Avg. completion", s.avgHours === null ? "–" : s.avgHours < 1 ? `${Math.max(1, Math.round(s.avgHours * 60))} min` : s.avgHours < 24 ? `${s.avgHours} h` : `${Math.round(s.avgHours / 24 * 10) / 10} days`, "text-violet-3", "From creating a task to finishing it"],
    [Flame, "Current streak", `${shell.streak} ${shell.streak === 1 ? "day" : "days"}`, "text-z-orange", `Best: ${user.best_streak} ${user.best_streak === 1 ? "day" : "days"}`],
  ] as const;

  return (
    <>
      <PageHeader title="Analytics" subtitle="Your real activity, no estimates. Use it to spot patterns, not to judge yourself."
        actions={
          <div className="flex rounded-xl border border-line p-1" role="group" aria-label="Date range">
            {RANGES.map((r) => {
              const allowed = r <= plan.analyticsDays;
              return allowed
                ? <Link key={r} href={`/app/analytics?range=${r}`} aria-current={days === r ? "true" : undefined} className={`rounded-lg px-3 py-1 text-[13px] ${days === r ? "bg-fg/[0.08] text-fg" : "text-muted hover:text-fg"}`}>{r === 365 ? "1 year" : `${r} days`}</Link>
                : <Link key={r} href="/pricing" className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[13px] text-subtle" title="Longer history needs a higher plan"><Lock className="size-3" />{r === 365 ? "1 year" : `${r} days`}</Link>;
            })}
          </div>
        } />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map(([I, l, v, c, hint]) => (
          <Card key={l} className="p-4">
            <p className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted"><I className={`size-3.5 shrink-0 ${c}`} /><span className="truncate">{l}</span></p>
            <p className="mt-1.5 text-lg font-semibold tabular-nums">{v}</p>
            {hint ? <p className="mt-0.5 text-[11px] text-subtle">{hint}</p> : null}
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7" aria-labelledby="a-prod">
          <CardHeader id="a-prod" title="Productivity" subtitle={`Tasks completed per ${a.bucket}`} />
          <BarChart label={`Tasks completed per ${a.bucket}`} data={a.tasksSeries} highlight={a.tasksSeries.length - 1} />
        </Card>
        <Card className="p-5 lg:col-span-5" aria-labelledby="a-xp">
          <CardHeader id="a-xp" title="XP earned" subtitle={`${a.xpCumulative.at(-1)?.value ?? 0} XP in this period, cumulative`} />
          <LineChart label="Cumulative XP earned" data={a.xpCumulative} />
        </Card>
        <Card className="p-5 lg:col-span-7" aria-labelledby="a-xpb">
          <CardHeader id="a-xpb" title={`XP per ${a.bucket}`} subtitle={a.bucket === "day" ? "Daily XP" : a.bucket === "week" ? "Weekly XP" : "Monthly XP"} />
          <BarChart label={`XP earned per ${a.bucket}`} data={a.xpPerBucket} highlight={a.xpPerBucket.length - 1} />
        </Card>
        <Card className="flex flex-col p-5 lg:col-span-5 lg:self-start" aria-labelledby="a-proj">
          <CardHeader id="a-proj" title="Project progress" subtitle="Top-level tasks done per project" />
          {a.projects.length === 0 ? (
            <div className="grid min-h-40 place-content-center justify-items-center gap-3 text-center">
              <p className="max-w-60 text-[13px] text-muted">No projects yet. Group related tasks into a project to track how far along it is.</p>
              <Link href="/app/projects" className="inline-flex h-9 items-center rounded-lg border border-line-strong px-3.5 text-[13px] text-fg-2 hover:bg-fg/[0.05]">Create a project</Link>
            </div>
          ) : (
            <ul className="space-y-3">{a.projects.map((p) => {
              const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
              return (
                <li key={p.id} className="text-[13px]">
                  <div className="flex justify-between gap-2"><Link href={`/app/projects/${p.id}`} className="truncate hover:underline">{p.name}</Link><span className="shrink-0 tabular-nums text-muted">{p.completed_at ? "Finished" : `${p.done}/${p.total}`}</span></div>
                  <ProgressBar value={p.completed_at ? 100 : pct} className="mt-1" tone={p.completed_at || pct === 100 ? "green" : "violet"} label={`${p.name} progress`} />
                </li>
              );
            })}</ul>
          )}
          {a.projects.length ? (
            <div className="pt-4">
              <Link href="/app/projects" className="flex items-center justify-between rounded-xl border border-dashed border-line-strong px-3.5 py-3 text-[13px] text-muted transition hover:border-violet/40 hover:text-fg">
                <span>{a.projects.filter((p) => p.completed_at).length} of {a.projects.length} {a.projects.length === 1 ? "project" : "projects"} finished</span><span aria-hidden="true">Manage →</span>
              </Link>
            </div>
          ) : null}
        </Card>
        <Card className="p-5 lg:col-span-7" aria-labelledby="a-heat">
          <CardHeader id="a-heat" title="Activity calendar" subtitle={`Each square is a day: tasks completed plus one per 25 minutes of focus. ${a.heatmap.filter((d) => d.value).length} active ${a.heatmap.filter((d) => d.value).length === 1 ? "day" : "days"} in this period.`} />
          <Heatmap days={a.heatmap} label="Activity calendar" unit="activity points" />
        </Card>
        <Card className="flex flex-col p-5 lg:col-span-5" aria-labelledby="a-days">
          <CardHeader id="a-days" title="Most productive days" subtitle={a.bestDay ? `You finish the most on ${({ Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" } as Record<string, string>)[a.bestDay] ?? a.bestDay}s.` : "Complete tasks to see your pattern."} />
          <BarChart fill label="Tasks completed by weekday" height={130} data={a.weekdays} highlight={a.weekdays.findIndex((w) => w.label === a.bestDay)} />
        </Card>
        <Card className="p-5 lg:col-span-7" aria-labelledby="a-ch">
          <CardHeader id="a-ch" title={<span className="inline-flex items-center gap-2"><Trophy className="size-4 text-z-orange" />Challenges</span>} />
          <dl className="space-y-2 text-[13.5px]">
            <div className="flex justify-between"><dt className="text-muted">Joined</dt><dd className="tabular-nums">{a.challenges.joined}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Completed</dt><dd className="tabular-nums text-z-green">{a.challenges.completed}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Expired</dt><dd className="tabular-nums">{a.challenges.expired}</dd></div>
          </dl>
        </Card>

        {has("weekly_reports") ? (
          <Card className="p-5 lg:col-span-5" aria-labelledby="a-week">
            <CardHeader id="a-week" title="Weekly report" subtitle="This week vs last week" />
            <dl className="space-y-2 text-[13.5px]">
              <div className="flex justify-between"><dt className="text-muted">Tasks</dt><dd className="flex items-baseline gap-1.5">{a.weekly.this_week} <span className="text-[12px]"><Delta now={a.weekly.this_week} prev={a.weekly.last_week} /></span></dd></div>
              <div className="flex justify-between"><dt className="text-muted">Focus</dt><dd className="flex items-baseline gap-1.5">{a.weekly.focus_this} min <span className="text-[12px]"><Delta now={a.weekly.focus_this} prev={a.weekly.focus_last} /></span></dd></div>
            </dl>
          </Card>
        ) : (
          <div className="lg:col-span-5"><Locked plan="Silver"><p className="h-24">Weekly report</p></Locked></div>
        )}

        {has("weekly_reports") ? (
          <Card className="p-5 lg:col-span-12" aria-labelledby="a-month">
            <CardHeader id="a-month" title="Monthly report" subtitle={new Date(`${shell.today}T12:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" }) + " so far, compared with last month"} />
            <dl className="grid grid-cols-2 gap-4 text-[13.5px] sm:grid-cols-5">
              <div><dt className="text-muted">Tasks completed</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.tasks} <span className="align-baseline text-[12px] font-normal"><Delta now={a.monthReport.tasks} prev={a.monthReport.tasks_last} /></span></dd></div>
              <div><dt className="text-muted">XP earned</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.xp} <span className="align-baseline text-[12px] font-normal"><Delta now={a.monthReport.xp} prev={a.monthReport.xp_last} /></span></dd></div>
              <div><dt className="text-muted">Focus</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.focus_min < 60 ? `${a.monthReport.focus_min} min` : `${Math.round(a.monthReport.focus_min / 6) / 10} h`}</dd></div>
              <div><dt className="text-muted">Projects finished</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.projects}</dd></div>
              <div><dt className="text-muted">Active days</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.active_days}</dd></div>
            </dl>
          </Card>
        ) : (
          <div className="lg:col-span-12"><Locked plan="Silver"><p className="h-20">Monthly report</p></Locked></div>
        )}

        {has("advanced_analytics") ? (
          <Card className="p-5 lg:col-span-12" aria-labelledby="a-adv">
            <CardHeader id="a-adv" title="Breakdown" subtitle={s.onTimeRate === null ? undefined : `${s.onTimeRate}% of tasks with a due date were finished on time.`} />
            <div className="grid gap-6 md:grid-cols-3">
              {[["By priority", a.breakdown.byPriority], ["By difficulty", a.breakdown.byDifficulty], ["By project", a.breakdown.byProject]].map(([title, rows]) => {
                const list = rows as { key: string; n: number }[];
                const max = Math.max(1, ...list.map((r) => r.n));
                return (
                  <div key={title as string}>
                    <p className="mb-2 text-[13px] font-medium">{title as string}</p>
                    {list.length ? <ul className="space-y-2">{list.map((r) => (
                      <li key={r.key} className="text-[12.5px]"><div className="flex justify-between"><span>{r.key[0].toUpperCase() + r.key.slice(1)}</span><span className="tabular-nums text-muted">{r.n}</span></div><div className="mt-1 h-1.5 rounded-full bg-fg/[0.08]"><div className="h-full rounded-full bg-violet" style={{ width: `${(r.n / max) * 100}%` }} /></div></li>
                    ))}</ul> : <p className="text-[12.5px] text-muted">No data yet.</p>}
                  </div>
                );
              })}
            </div>
          </Card>
        ) : <div className="lg:col-span-12"><Locked plan="Gold"><p className="h-28">Breakdown by priority, difficulty and project</p></Locked></div>}

        {has("insights") ? (
          <Card className="p-5 lg:col-span-12" aria-labelledby="a-ins">
            <CardHeader id="a-ins" title={<span className="inline-flex items-center gap-2"><Lightbulb className="size-4 text-yellow-500" />Insights</span>} subtitle="Patterns from your own data" />
            <ul className="space-y-2 text-[14px] text-fg-2">
              {a.peakHour !== null ? <li>You complete the most tasks around <strong className="text-fg">{fmtHour(a.peakHour)}</strong>. Protect that time for your hardest work.</li> : null}
              {a.bestDay ? <li><strong className="text-fg">{a.bestDay}</strong> is your strongest day. Schedule difficult tasks then.</li> : null}
              {s.avgSessionMin ? <li>Your average focus session is <strong className="text-fg">{s.avgSessionMin} minutes</strong>.{s.avgSessionMin < 20 ? " Try a 25-minute session to build depth." : " That’s a solid length for deep work."}</li> : null}
              {s.overdue ? <li>You have <strong className="text-fg">{s.overdue} overdue</strong> {s.overdue === 1 ? "task" : "tasks"}. Reschedule or shrink them so they stop weighing on you.</li> : null}
              {a.peakHour === null && !a.bestDay ? <li className="text-muted">Insights appear once you’ve completed a few tasks in this period.</li> : null}
            </ul>
          </Card>
        ) : null}
      </div>
      {days < requested ? <p className="mt-4 text-[13px] text-muted">Your {plan.name} plan shows up to {plan.analyticsDays} days of history. <Link href="/pricing" className="text-violet-3 hover:underline">See plans</Link></p> : null}
    </>
  );
}
