import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarCheck, CheckCircle2, Clock, Crown, Flame, Hourglass, Layers, ListChecks, Timer, TrendingDown, TrendingUp, Trophy, Zap } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { localDay } from "@/lib/server/time";
import { intlLocale } from "@/lib/i18n/locale";
import { wrappedData } from "@/lib/server/wrapped";
import { PERIODS, heatmapDays, monthTotals, pctChange, type Period } from "@/lib/study/wrapped";
import { ButtonLink, Card, CardHeader, EmptyState, PageHeader } from "@/components/app/ui";
import { BarChart } from "@/components/app/charts";
import { WrappedStory, type Slide } from "@/components/app/study/WrappedStory";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("wrapped"))("title") };
}
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export default async function WrappedPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const user = await requireUser();
  const requested = (await searchParams).p as Period;
  const period: Period = PERIODS.includes(requested) ? requested : "30d";
  const [t, tan, locale] = await Promise.all([getTranslations("wrapped"), getTranslations("an"), getLocale()]);
  const loc = intlLocale(locale);
  const today = localDay(user.timezone);
  const d = await wrappedData(user.id, user.timezone, today, period);
  const s = d.summary;

  const num = (n: number, max = 0) => n.toLocaleString(loc, { maximumFractionDigits: max });
  const hoursN = Math.round((s.totalSec / 3600) * 10) / 10;
  const dur = (sec: number) => {
    const m = Math.round(sec / 60), h = Math.floor(m / 60), r = m % 60;
    return h === 0 ? t("dur.m", { m }) : r === 0 ? t("dur.h", { h: num(h) }) : t("dur.hm", { h: num(h), m: r });
  };
  const date = (day: string, year = false) => new Date(day + "T12:00:00Z").toLocaleDateString(loc, { day: "numeric", month: "short", year: year ? "numeric" : undefined, timeZone: "UTC" });
  const hour = (h: number) => new Date(Date.UTC(2020, 0, 1, h)).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  const wdLong = (i: number) => tan(`wd.long.${WD[i]}`);
  const subjectName = (x: string) => (x ? x : t("subjects.none"));
  const periodL = t(`period.${period}`);
  const named = s.subjects.filter((x) => x.subject !== "");
  const top = named[0] ?? null;
  const change = d.prev ? pctChange(s.totalSec, d.prev.sec) : null;
  const multiYear = d.range.from.slice(0, 4) !== d.range.to.slice(0, 4);

  const tabs = (
    <nav aria-label={t("period.label")} className="-mx-1 mb-5 overflow-x-auto pb-1">
      <ul className="flex min-w-max gap-1 px-1">
        {PERIODS.map((p) => (
          <li key={p}>
            <Link href={`/app/study/wrapped?p=${p}`} aria-current={p === period ? "page" : undefined}
              className={`inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] transition-colors ${p === period ? "border-violet/50 bg-violet/12 font-medium text-fg" : "border-line text-muted hover:text-fg"}`}>
              {t(`period.${p}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );

  if (s.sessions === 0) {
    return (
      <>
        <PageHeader title={t("title")} subtitle={t("subtitle")} />
        {tabs}
        <EmptyState icon={<Hourglass className="size-6" />} title={t("emptyT")} body={t("emptyB")} action={<ButtonLink href="/app/focus">{t("emptyCta")}</ButtonLink>} />
      </>
    );
  }

  // Story slides: the same numbers as the page, one at a time.
  const slides: Slide[] = [
    { kicker: t("story.intro"), big: periodL, sub: `${date(d.range.from, true)} – ${date(d.range.to, true)}` },
    { kicker: t("story.studied"), big: t("hours", { n: hoursN }), sub: t("heroSub", { sessions: s.sessions, days: s.activeDays }) },
  ];
  if (top) slides.push({ kicker: t("story.subject"), big: top.subject, sub: t("story.subjectSub", { share: top.share, dur: dur(top.sec) }) });
  if (s.timeOfDay && s.peakHour !== null && s.topWeekday !== null)
    slides.push({ kicker: t("story.time"), big: t(`when.${s.timeOfDay}`), sub: t("story.timeSub", { hour: hour(s.peakHour), day: wdLong(s.topWeekday) }) });
  if (s.longest)
    slides.push({ kicker: t("story.records"), big: dur(s.longest.sec), sub: t("story.recordsSub", { date: date(s.longest.day), streak: t("stats.streakV", { n: s.streak.length }) }) });
  if (d.cards.reviews || d.tests.attempts)
    slides.push({ kicker: t("cards.title"), big: t("story.cardsBig", { n: d.cards.reviews }), sub: t("story.cardsSub", { tests: d.tests.attempts }) });
  const summary = t("story.summaryText", { period: periodL, hours: t("hours", { n: hoursN }), sessions: s.sessions }) + (top ? t("story.summaryTop", { subject: top.subject }) : "");
  slides.push({ kicker: t("story.summary"), big: t("hours", { n: hoursN }), sub: summary });

  const stats: [typeof Timer, string, string, string?][] = [
    [ListChecks, t("stats.sessions"), num(s.sessions)],
    [Clock, t("stats.avg"), dur(s.avgSec)],
    [Trophy, t("stats.longest"), s.longest ? dur(s.longest.sec) : "–", s.longest ? date(s.longest.day, multiYear) : undefined],
    [CalendarCheck, t("stats.bestDay"), s.bestDay ? dur(s.bestDay.sec) : "–", s.bestDay ? date(s.bestDay.day, multiYear) : undefined],
    [Flame, t("stats.streak"), t("stats.streakV", { n: s.streak.length }), s.streak.from && s.streak.length > 1 ? `${date(s.streak.from)} – ${date(s.streak.to!)}` : undefined],
    [Timer, t("stats.finish"), d.started ? `${Math.round((100 * s.sessions) / d.started)}%` : "–", t("stats.finishV", { done: s.sessions, all: d.started })],
    [CheckCircle2, t("stats.tasks"), num(d.tasksDone)],
    [Zap, t("stats.xp"), num(d.xp)],
  ];

  const heat = heatmapDays(s.perDay, d.range.from, d.range.to);
  const weeks: typeof heat[] = [];
  for (let k = 0; k < heat.length; k += 7) weeks.push(heat.slice(k, k + 7));
  const maxMin = Math.max(1, ...heat.map((h) => h.value));
  const shade = (v: number) => (v < 0 ? "transparent" : v === 0 ? "var(--color-line)" : `color-mix(in srgb, var(--color-violet-2) ${Math.round((0.25 + 0.75 * (v / maxMin)) * 100)}%, transparent)`);
  const months = period === "year" || period === "all" ? monthTotals(s.perDay, d.range.from, d.range.to) : null;
  const monthL = (m: string) => new Date(m + "-15T12:00:00Z").toLocaleDateString(loc, { month: "short", year: months && months.length > 12 ? "2-digit" : undefined, timeZone: "UTC" });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")}
        actions={<WrappedStory slides={slides} summary={summary}
          labels={{ play: t("play"), label: t("story.label"), close: t("story.close"), next: t("story.next"), back: t("story.back"), copy: t("story.copy"), copied: t("story.copied"), step: t("story.step") }} />} />
      {tabs}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="relative overflow-hidden p-6 lg:col-span-2">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-violet/20 blur-3xl" />
          <p className="text-[13px] font-medium uppercase tracking-[0.1em] text-muted">{periodL} · {t("studied")}</p>
          <p className="mt-2 font-display text-[52px] font-semibold leading-none text-fg sm:text-[64px]" data-testid="wrapped-hours">{t("hours", { n: hoursN })}</p>
          <p className="mt-3 text-[15px] text-fg-2">{t("heroSub", { sessions: s.sessions, days: s.activeDays })}</p>
          {d.prev ? (
            <p className="mt-3 text-[13.5px]">
              {change === null ? <span className="text-muted">{t("prevNone")}</span> : (
                <span className={`inline-flex items-center gap-1 ${change >= 0 ? "text-z-green" : "text-z-orange"}`}>
                  {change >= 0 ? <TrendingUp className="size-4" aria-hidden="true" /> : <TrendingDown className="size-4" aria-hidden="true" />}
                  {t(change >= 0 ? "vsUp" : "vsDown", { pct: Math.abs(change) })}
                </span>
              )}
            </p>
          ) : null}
        </Card>
        <Card className="p-6">
          <p className="text-[13px] font-medium uppercase tracking-[0.1em] text-muted">{t("story.subject")}</p>
          {top ? (
            <>
              <p className="mt-2 flex items-center gap-2 break-words font-display text-[30px] font-semibold leading-tight text-fg" data-testid="wrapped-top"><Crown className="size-6 shrink-0 text-yellow-500" aria-hidden="true" />{top.subject}</p>
              <p className="mt-2 text-[14px] text-fg-2">{t("story.subjectSub", { share: top.share, dur: dur(top.sec) })}</p>
            </>
          ) : <p className="mt-2 text-[14px] text-muted">{t("subjects.hint")}</p>}
          {s.timeOfDay && s.peakHour !== null ? (
            <p className="mt-5 border-t border-line pt-4 text-[14px] text-fg-2"><span className="font-medium text-fg">{t(`when.${s.timeOfDay}`)}</span> · {t("when.peak", { hour: hour(s.peakHour) })}</p>
          ) : null}
        </Card>
      </div>

      <Card className="mt-5 p-5">
        <CardHeader title={t("stats.title")} />
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map(([Icon, label, value, hint]) => (
            <li key={label} className="rounded-xl border border-line p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-muted"><Icon className="size-3.5" aria-hidden="true" />{label}</p>
              <p className="mt-1.5 font-display text-[22px] font-semibold leading-tight text-fg">{value}</p>
              {hint ? <p className="mt-0.5 text-[12px] text-subtle">{hint}</p> : null}
            </li>
          ))}
        </ul>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title={t("subjects.title")} subtitle={t("subjects.subtitle")} />
          <ol className="space-y-3">
            {s.subjects.slice(0, 8).map((x, k) => (
              <li key={x.subject || "_none"}>
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className={`min-w-0 truncate ${x.subject ? "font-medium text-fg" : "text-muted"}`}>{x.subject && k === 0 ? "1. " : ""}{subjectName(x.subject)}</span>
                  <span className="shrink-0 text-fg-2">{dur(x.sec)} · {x.share}%</span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-line" aria-hidden="true">
                  <div className={`h-2 rounded-full ${x.subject ? "bg-violet-2" : "bg-fg/25"}`} style={{ width: `${Math.max(2, x.share)}%` }} />
                </div>
                <p className="mt-1 text-[12px] text-subtle">{t("subjects.sessions", { n: x.sessions })}</p>
              </li>
            ))}
          </ol>
          {s.subjects.some((x) => x.subject === "") ? <p className="mt-4 text-[12.5px] text-muted">{t("subjects.hint")}</p> : null}
        </Card>

        <Card className="p-5">
          <CardHeader title={t("when.title")} subtitle={s.topWeekday !== null ? t("when.day", { day: wdLong(s.topWeekday) }) : undefined} />
          <h3 className="mb-2 text-[13px] font-medium text-fg-2">{t("when.weekdays")} · {t("activity.unit")}</h3>
          <BarChart label={t("when.weekdays")} height={120} highlight={s.topWeekday ?? undefined}
            format={(n) => num(n)}
            data={s.weekdays.map((sec, k) => ({ label: tan(`wd.short.${WD[k]}`), value: Math.round(sec / 60), title: dur(sec) }))} />
          <h3 className="mb-2 mt-5 text-[13px] font-medium text-fg-2">{t("when.hours")} · {t("activity.unit")}</h3>
          <BarChart label={t("when.hours")} height={120} highlight={s.peakHour ?? undefined}
            format={(n) => num(n)}
            data={s.hours.map((sec, h) => ({ label: h % 6 === 0 ? hour(h) : "", value: Math.round(sec / 60), title: `${hour(h)}: ${dur(sec)}` }))} />
        </Card>
      </div>

      <Card className="mt-5 p-5">
        <CardHeader title={t("activity.title")} subtitle={t("activity.subtitle")} />
        <figure aria-label={t("activity.subtitle")} className="min-w-0">
          <div className="overflow-x-auto pb-1">
            <div className="mx-auto grid w-fit gap-1" style={{ gridTemplateRows: "repeat(7, auto)", gridTemplateColumns: `28px repeat(${weeks.length}, ${weeks.length <= 6 ? 34 : weeks.length <= 14 ? 22 : 13}px)` }}>
              {[0, 2, 4].map((k) => <span key={k} className="self-center text-[10.5px] leading-4 text-subtle" style={{ gridColumn: 1, gridRow: k + 1 }}>{tan(`wd.short.${WD[k]}`)}</span>)}
              {weeks.map((w, wi) => w.map((h, di) => (
                <span key={h.day} title={h.value >= 0 ? t("activity.cell", { day: date(h.day, multiYear), n: h.value }) : undefined}
                  className="aspect-square w-full rounded-[3px]" style={{ gridColumn: wi + 2, gridRow: di + 1, background: shade(h.value) }} />
              )))}
            </div>
          </div>
          <figcaption className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-subtle">
            <span className="sr-only">{t("heroSub", { sessions: s.sessions, days: s.activeDays })}</span>
            {t("activity.less")}{[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f} aria-hidden="true" className="size-[11px] rounded-[3px]" style={{ background: shade(f * maxMin) }} />)}{t("activity.more")}
          </figcaption>
        </figure>
        {months && months.length > 1 ? (
          <>
            <h3 className="mb-2 mt-6 text-[13px] font-medium text-fg-2">{t("activity.months")}</h3>
            <BarChart label={t("activity.months")} height={130} format={(n) => num(n)}
              data={months.map((m) => ({ label: monthL(m.month), value: m.min, title: `${monthL(m.month)}: ${dur(m.min * 60)}` }))} />
          </>
        ) : null}
      </Card>

      <Card className="mt-5 p-5">
        <CardHeader title={t("cards.title")} />
        {d.cards.reviews || d.tests.attempts ? (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <li className="rounded-xl border border-line p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-muted"><Layers className="size-3.5" aria-hidden="true" />{t("cards.reviews")}</p>
              <p className="mt-1.5 font-display text-[22px] font-semibold text-fg">{num(d.cards.reviews)}</p>
              <p className="mt-0.5 text-[12px] text-subtle">{t("cards.days", { n: d.cards.days })}</p>
            </li>
            <li className="rounded-xl border border-line p-3.5">
              <p className="text-[12.5px] text-muted">{t("cards.topT")}</p>
              <p className="mt-1.5 break-words text-[14.5px] font-medium text-fg">{d.cards.top.length ? d.cards.top.map((c) => c.subject).join(", ") : "–"}</p>
            </li>
            <li className="rounded-xl border border-line p-3.5">
              <p className="text-[12.5px] text-muted">{t("cards.tests")}</p>
              <p className="mt-1.5 font-display text-[22px] font-semibold text-fg">{num(d.tests.attempts)}</p>
            </li>
            <li className="rounded-xl border border-line p-3.5">
              <p className="text-[12.5px] text-muted">{t("cards.avg")}</p>
              <p className="mt-1.5 font-display text-[22px] font-semibold text-fg">{d.tests.avg === null ? "–" : `${d.tests.avg}%`}</p>
              {d.tests.best !== null ? <p className="mt-0.5 text-[12px] text-subtle">{t("cards.best", { n: d.tests.best })}</p> : null}
            </li>
          </ul>
        ) : <p className="text-[14px] text-muted">{t("cards.none")}</p>}
      </Card>
      <p className="mt-4 text-[12.5px] text-muted">{t("how")}</p>
    </>
  );
}
