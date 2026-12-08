"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, History, TrendingDown, TrendingUp } from "lucide-react";
import { ButtonLink, Card, CardHeader, EmptyState, PageHeader } from "@/components/app/ui";
import { LineChart } from "@/components/app/charts";
import type { TopicStat } from "@/lib/study/progress";

type Attempt = { id: string; testId: string; title: string; day: string; score: number; total: number; at: string };

export function TestHistory({ attempts, chart, trend, topics, weak, average }: {
  attempts: Attempt[]; chart: { day: string; pct: number }[]; trend: { first: number; last: number; change: number } | null;
  topics: TopicStat[]; weak: string[]; average: number | null;
}) {
  const t = useTranslations("study.history");
  const locale = useLocale();
  const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <Link href="/app/study/tests" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{t("back")}</Link>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {!attempts.length ? (
        <Card className="p-6"><EmptyState icon={<History className="size-6" aria-hidden="true" />} title={t("emptyT")} body={t("emptyB")} action={<ButtonLink href="/app/study/tests">{t("toTests")}</ButtonLink>} /></Card>
      ) : (
        <>
          <ul className="mb-5 grid gap-3 sm:grid-cols-3">
            <li className="rounded-2xl border border-line p-4"><p className="text-[12.5px] text-muted">{t("attempts")}</p><p className="mt-1 font-display text-[24px] font-semibold text-fg" data-testid="h-attempts">{attempts.length}</p></li>
            <li className="rounded-2xl border border-line p-4"><p className="text-[12.5px] text-muted">{t("average")}</p><p className="mt-1 font-display text-[24px] font-semibold text-fg" data-testid="h-average">{average === null ? "–" : `${average}%`}</p></li>
            <li className="rounded-2xl border border-line p-4"><p className="text-[12.5px] text-muted">{t("improvement")}</p>
              <p className="mt-1 flex items-center gap-1.5 font-display text-[24px] font-semibold text-fg" data-testid="h-trend">
                {trend ? <>{trend.change >= 0 ? <TrendingUp className="size-5 text-z-green" aria-hidden="true" /> : <TrendingDown className="size-5 text-z-orange" aria-hidden="true" />}{trend.change > 0 ? "+" : ""}{trend.change}</> : "–"}
              </p>
              <p className="text-[12px] text-muted">{trend ? t("trendB", { first: trend.first, last: trend.last }) : t("trendNone")}</p>
            </li>
          </ul>

          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <Card className="p-5 sm:p-6">
              <CardHeader title={t("chartT")} subtitle={t("chartB")} />
              {chart.length >= 2 ? <LineChart label={t("chartT")} data={chart.map((c) => ({ label: fmtDay(c.day), value: c.pct }))} format={(n) => `${n}%`} /> : <p className="text-[14px] text-muted">{t("chartNone")}</p>}
            </Card>
            <Card className="p-5 sm:p-6" aria-labelledby="h-weak">
              <CardHeader id="h-weak" title={t("weakT")} subtitle={t("weakB")} />
              {weak.length ? (
                <>
                  <ul className="mb-3 flex flex-wrap gap-2" data-testid="h-weak-list">{weak.map((w) => <li key={w} className="rounded-full bg-z-orange/10 px-3 py-1 text-[13px] text-fg">{w}</li>)}</ul>
                  <div className="flex flex-wrap gap-2">
                    <ButtonLink size="sm" href="/app/study/tests#weak">{t("practiseWeak")}</ButtonLink>
                    <ButtonLink size="sm" variant="secondary" href="/app/study/tutor">{t("askTutor")}</ButtonLink>
                  </div>
                </>
              ) : <p className="text-[14px] text-muted">{t("noWeak")}</p>}
            </Card>
          </div>

          {topics.length ? (
            <Card className="mt-5 p-5 sm:p-6">
              <CardHeader title={t("topicsT")} subtitle={t("topicsB")} />
              <ul className="space-y-2" data-testid="h-topics">
                {topics.map((x) => (
                  <li key={x.topic} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(80px,240px)_52px] text-[13.5px]">
                    <span className="truncate text-fg" title={x.topic}>{x.topic}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-fg/[0.08]"><span className={`block h-full rounded-full ${x.pct < 60 ? "bg-z-orange" : x.pct < 80 ? "bg-violet" : "bg-z-green"}`} style={{ width: `${x.pct}%` }} /></span>
                    <span className="text-right text-fg-2">{x.pct}%</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card className="mt-5 p-5 sm:p-6">
            <CardHeader title={t("listT")} />
            <ul className="divide-y divide-line">
              {attempts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2.5 text-[14px]">
                  <Link href={`/app/study/tests/${a.testId}`} className="min-w-0 flex-1 truncate text-fg hover:underline">{a.title}</Link>
                  <span className="shrink-0 text-[12.5px] text-muted">{fmtDay(a.day)}</span>
                  <span className="w-20 shrink-0 text-right font-medium text-fg">{a.total ? `${Math.round((100 * a.score) / a.total)}%` : t("selfChecked")}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </>
  );
}
