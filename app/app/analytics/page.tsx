import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { intlLocale } from "@/lib/i18n/locale";
import Link from "next/link";
import { CheckCircle2, Hourglass, Percent, Timer, Flame, Trophy, Lock, TrendingUp, TrendingDown, Lightbulb, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { analytics } from "@/lib/server/analytics";
import { Card, CardHeader, PageHeader } from "@/components/app/ui";
import { BarChart, Heatmap, LineChart } from "@/components/app/charts";
import { ProgressBar } from "@/components/app/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("an"))("title") };
}
const RANGES = [7, 30, 90, 365];

async function Locked({ plan, children }: { plan: string; children: React.ReactNode }) {
  const t = await getTranslations("an");
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="pointer-events-none select-none opacity-30 blur-[2px]" aria-hidden="true">{children}</div>
      <div className="absolute inset-0 grid place-items-center p-4 text-center">
        <div><Lock className="mx-auto size-5 text-yellow-500" /><p className="mt-2 text-[14px] font-medium">{t("included", { plan })}</p><Link href="/pricing" className="text-[13px] text-violet-3 hover:underline">{t("compare")}</Link></div>
      </div>
    </Card>
  );
}

async function Delta({ now, prev }: { now: number; prev: number }) {
  const t = await getTranslations("an");
  if (!prev && !now) return <span className="text-muted">{t("noChange")}</span>;
  if (!prev) return <span className="rounded-full bg-z-green/12 px-1.5 py-0.5 text-[11px] font-medium text-z-green">{t("new")}</span>;
  const up = now >= prev;
  const pct = Math.round(((now - prev) / prev) * 100);
  return <span className={`inline-flex items-center gap-0.5 ${up ? "text-z-green" : "text-z-orange"}`}>{up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}{up ? "+" : ""}{pct}%</span>;
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const user = await requireUser();
  const shell = await getShell(user);
  const plan = shell.plan;
  const requested = Number((await searchParams).range) || 7;
  const [t, tt, locale] = await Promise.all([getTranslations("an"), getTranslations("task"), getLocale()]);
  const loc = intlLocale(locale);
  const dec = (n: number) => n.toLocaleString(loc);
  const wdS = (k: string) => (t.has(`wd.short.${k}`) ? t(`wd.short.${k}`) : k);
  const wdL = (k: string) => (t.has(`wd.long.${k}`) ? t(`wd.long.${k}`) : k);
  const rangeL = (r: number) => (r === 365 ? t("year") : t("days", { n: r }));
  const days = RANGES.includes(requested) ? Math.min(requested, plan.analyticsDays) : 7;
  const a = await analytics(user.id, user.timezone, shell.today, days, loc);
  const b = t(`b.${a.bucket}`);
  const has = (f: string) => plan.features.includes(f as never);
  const s = a.summary;
  const fmtHour = (h: number) => new Date(Date.UTC(2020, 0, 1, h)).toLocaleTimeString(loc, { hour: "numeric", minute: locale === "en" ? undefined : "2-digit", timeZone: "UTC" });
  const kpis = [
    [CheckCircle2, t("kCompleted"), String(s.completed), "text-z-green"],
    [Hourglass, t("kPending"), s.overdue ? t("overdueP", { n: s.pending, o: s.overdue }) : String(s.pending), "text-z-orange"],
    [Percent, t("kRate"), s.completionRate === null ? "–" : `${s.completionRate}%`, "text-z-blue", t("kRateHint")],
    [Timer, t("kFocus"), s.focusMinutes < 60 ? t("min", { n: s.focusMinutes }) : t("h", { n: dec(s.focusHours) }), "text-z-pink", t("sessions", { n: s.focusSessions })],
    [Hourglass, t("kAvg"), s.avgHours === null ? "–" : s.avgHours < 1 ? t("min", { n: Math.max(1, Math.round(s.avgHours * 60)) }) : s.avgHours < 24 ? t("h", { n: dec(s.avgHours) }) : t("dFrac", { n: dec(Math.round(s.avgHours / 24 * 10) / 10) }), "text-violet-3", t("kAvgHint")],
    [Flame, t("kStreak"), t("dayN", { n: shell.streak }), "text-z-orange", t("best", { d: t("dayN", { n: user.best_streak }) })],
  ] as const;

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
          <Link href="/app/study/wrapped" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet/40 bg-violet/10 px-3 text-[13px] font-medium text-fg hover:bg-violet/15"><Sparkles className="size-3.5 text-violet-3" aria-hidden="true" />{t("wrappedLink")}</Link>
          <div className="flex rounded-xl border border-line p-1" role="group" aria-label={t("range")}>
            {RANGES.map((r) => {
              const allowed = r <= plan.analyticsDays;
              return allowed
                ? <Link key={r} href={`/app/analytics?range=${r}`} aria-current={days === r ? "true" : undefined} className={`inline-flex min-h-11 items-center rounded-lg px-3 py-1 text-[13px] sm:min-h-0 ${days === r ? "bg-fg/[0.08] text-fg" : "text-muted hover:text-fg"}`}>{rangeL(r)}</Link>
                : <Link key={r} href="/pricing" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 py-1 text-[13px] text-subtle sm:min-h-0" title={t("longer")}><Lock className="size-3" />{rangeL(r)}</Link>;
            })}
          </div>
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
          <CardHeader id="a-prod" title={t("prod")} subtitle={t("perBucket", { b })} />
          <BarChart label={t("perBucket", { b })} data={a.tasksSeries} highlight={a.tasksSeries.length - 1} />
        </Card>
        <Card className="p-5 lg:col-span-5" aria-labelledby="a-xp">
          <CardHeader id="a-xp" title={t("xp")} subtitle={t("xpSub", { xp: dec(a.xpCumulative.at(-1)?.value ?? 0) })} />
          <LineChart label={t("xpCum")} data={a.xpCumulative} />
        </Card>
        <Card className="p-5 lg:col-span-7" aria-labelledby="a-xpb">
          <CardHeader id="a-xpb" title={t("xpPer", { b })} subtitle={a.bucket === "day" ? t("xpDaily") : a.bucket === "week" ? t("xpWeekly") : t("xpMonthly")} />
          <BarChart label={t("xpPerL", { b })} data={a.xpPerBucket} highlight={a.xpPerBucket.length - 1} />
        </Card>
        <Card className="flex flex-col p-5 lg:col-span-5 lg:self-start" aria-labelledby="a-proj">
          <CardHeader id="a-proj" title={t("proj")} subtitle={t("projSub")} />
          {a.projects.length === 0 ? (
            <div className="grid min-h-40 place-content-center justify-items-center gap-3 text-center">
              <p className="max-w-60 text-[13px] text-muted">{t("noProj")}</p>
              <Link href="/app/projects" className="inline-flex h-9 items-center rounded-lg border border-line-strong px-3.5 text-[13px] text-fg-2 hover:bg-fg/[0.05]">{t("createProj")}</Link>
            </div>
          ) : (
            <ul className="space-y-3">{a.projects.map((p) => {
              const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
              return (
                <li key={p.id} className="text-[13px]">
                  <div className="flex justify-between gap-2"><Link href={`/app/projects/${p.id}`} className="truncate hover:underline">{p.name}</Link><span className="shrink-0 tabular-nums text-muted">{p.completed_at ? t("finished") : `${p.done}/${p.total}`}</span></div>
                  <ProgressBar value={p.completed_at ? 100 : pct} className="mt-1" tone={p.completed_at || pct === 100 ? "green" : "violet"} label={t("progressOf", { name: p.name })} />
                </li>
              );
            })}</ul>
          )}
          {a.projects.length ? (
            <div className="pt-4">
              <Link href="/app/projects" className="flex items-center justify-between rounded-xl border border-dashed border-line-strong px-3.5 py-3 text-[13px] text-muted transition hover:border-violet/40 hover:text-fg">
                <span>{t("projDone", { done: a.projects.filter((p) => p.completed_at).length, n: a.projects.length })}</span><span aria-hidden="true">{t("manage")}</span>
              </Link>
            </div>
          ) : null}
        </Card>
        <Card className="p-5 lg:col-span-7" aria-labelledby="a-heat">
          <CardHeader id="a-heat" title={t("heat")} subtitle={t("heatSub", { n: a.heatmap.filter((d) => d.value).length })} />
          <Heatmap days={a.heatmap} label={t("heat")} unit={t("points")} />
        </Card>
        <Card className="flex flex-col p-5 lg:col-span-5" aria-labelledby="a-days">
          <CardHeader id="a-days" title={t("bestDays")} subtitle={a.bestDay ? t("bestDaySub", { day: wdL(a.bestDay) }) : t("bestDayNone")} />
          <BarChart fill label={t("byWd")} height={130} data={a.weekdays.map((w) => ({ ...w, label: wdS(w.label) }))} highlight={a.weekdays.findIndex((w) => w.label === a.bestDay)} />
        </Card>
        <Card className="p-5 lg:col-span-7" aria-labelledby="a-ch">
          <CardHeader id="a-ch" title={<span className="inline-flex items-center gap-2"><Trophy className="size-4 text-z-orange" />{t("ch")}</span>} />
          <dl className="space-y-2 text-[13.5px]">
            <div className="flex justify-between"><dt className="text-muted">{t("joined")}</dt><dd className="tabular-nums">{a.challenges.joined}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">{t("completed")}</dt><dd className="tabular-nums text-z-green">{a.challenges.completed}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">{t("expired")}</dt><dd className="tabular-nums">{a.challenges.expired}</dd></div>
          </dl>
        </Card>

        {has("weekly_reports") ? (
          <Card className="p-5 lg:col-span-5" aria-labelledby="a-week">
            <CardHeader id="a-week" title={t("weekly")} subtitle={t("weeklySub")} />
            <dl className="space-y-2 text-[13.5px]">
              <div className="flex justify-between"><dt className="text-muted">{t("tasks")}</dt><dd className="flex items-baseline gap-1.5">{a.weekly.this_week} <span className="text-[12px]"><Delta now={a.weekly.this_week} prev={a.weekly.last_week} /></span></dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t("focus")}</dt><dd className="flex items-baseline gap-1.5">{t("min", { n: a.weekly.focus_this })} <span className="text-[12px]"><Delta now={a.weekly.focus_this} prev={a.weekly.focus_last} /></span></dd></div>
            </dl>
          </Card>
        ) : (
          <div className="lg:col-span-5"><Locked plan="Silver"><p className="h-24">{t("weekly")}</p></Locked></div>
        )}

        {has("weekly_reports") ? (
          <Card className="p-5 lg:col-span-12" aria-labelledby="a-month">
            <CardHeader id="a-month" title={t("monthly")} subtitle={t("monthlySub", { month: new Date(`${shell.today}T12:00:00Z`).toLocaleDateString(loc, { month: "long", year: "numeric", timeZone: "UTC" }) })} />
            <dl className="grid grid-cols-2 gap-4 text-[13.5px] sm:grid-cols-5">
              <div><dt className="text-muted">{t("mTasks")}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.tasks} <span className="align-baseline text-[12px] font-normal"><Delta now={a.monthReport.tasks} prev={a.monthReport.tasks_last} /></span></dd></div>
              <div><dt className="text-muted">{t("mXp")}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.xp} <span className="align-baseline text-[12px] font-normal"><Delta now={a.monthReport.xp} prev={a.monthReport.xp_last} /></span></dd></div>
              <div><dt className="text-muted">{t("focus")}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.focus_min < 60 ? t("min", { n: a.monthReport.focus_min }) : t("h", { n: dec(Math.round(a.monthReport.focus_min / 6) / 10) })}</dd></div>
              <div><dt className="text-muted">{t("mProj")}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.projects}</dd></div>
              <div><dt className="text-muted">{t("mActive")}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{a.monthReport.active_days}</dd></div>
            </dl>
          </Card>
        ) : (
          <div className="lg:col-span-12"><Locked plan="Silver"><p className="h-20">{t("monthly")}</p></Locked></div>
        )}

        {has("advanced_analytics") ? (
          <Card className="p-5 lg:col-span-12" aria-labelledby="a-adv">
            <CardHeader id="a-adv" title={t("breakdown")} subtitle={s.onTimeRate === null ? undefined : t("onTime", { pct: s.onTimeRate })} />
            <div className="grid gap-6 md:grid-cols-3">
              {[[t("byPrio"), a.breakdown.byPriority, "prio"], [t("byDiff"), a.breakdown.byDifficulty, "diff"], [t("byProj"), a.breakdown.byProject, ""]].map(([title, rows, ns]) => {
                const list = rows as { key: string; n: number }[];
                const max = Math.max(1, ...list.map((r) => r.n));
                return (
                  <div key={title as string}>
                    <p className="mb-2 text-[13px] font-medium">{title as string}</p>
                    {list.length ? <ul className="space-y-2">{list.map((r) => (
                      <li key={r.key} className="text-[12.5px]"><div className="flex justify-between"><span>{ns && tt.has(`${ns}.${r.key}`) ? tt(`${ns}.${r.key}`) : r.key[0].toUpperCase() + r.key.slice(1)}</span><span className="tabular-nums text-muted">{r.n}</span></div><div className="mt-1 h-1.5 rounded-full bg-fg/[0.08]"><div className="h-full rounded-full bg-violet" style={{ width: `${(r.n / max) * 100}%` }} /></div></li>
                    ))}</ul> : <p className="text-[12.5px] text-muted">{t("noData")}</p>}
                  </div>
                );
              })}
            </div>
          </Card>
        ) : <div className="lg:col-span-12"><Locked plan="Gold"><p className="h-28">{t("breakdownLocked")}</p></Locked></div>}

        {has("insights") ? (
          <Card className="p-5 lg:col-span-12" aria-labelledby="a-ins">
            <CardHeader id="a-ins" title={<span className="inline-flex items-center gap-2"><Lightbulb className="size-4 text-yellow-500" />{t("insights")}</span>} subtitle={t("insightsSub")} />
            <ul className="space-y-2 text-[14px] text-fg-2">
              {a.peakHour !== null ? <li>{t.rich("iPeak", { hour: fmtHour(a.peakHour), b: (c) => <strong className="text-fg">{c}</strong> })}</li> : null}
              {a.bestDay ? <li>{t.rich("iDay", { day: wdL(a.bestDay), b: (c) => <strong className="text-fg">{c}</strong> })}</li> : null}
              {s.avgSessionMin ? <li>{t.rich("iSession", { n: s.avgSessionMin, b: (c) => <strong className="text-fg">{c}</strong> })}{s.avgSessionMin < 20 ? t("iShort") : t("iGood")}</li> : null}
              {s.overdue ? <li>{t.rich("iOverdue", { n: s.overdue, b: (c) => <strong className="text-fg">{c}</strong> })}</li> : null}
              {a.peakHour === null && !a.bestDay ? <li className="text-muted">{t("iNone")}</li> : null}
            </ul>
          </Card>
        ) : null}
      </div>
      {days < requested ? <p className="mt-4 text-[13px] text-muted">{t("limit", { plan: plan.name, n: plan.analyticsDays })} <Link href="/pricing" className="text-violet-3 hover:underline">{t("seePlans")}</Link></p> : null}
    </>
  );
}
