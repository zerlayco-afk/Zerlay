"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card, PageHeader } from "@/components/app/ui";

type Data = { tasks: { day: string; id: string; title: string; done: boolean }[]; exams: { day: string; id: string; title: string }[]; cards: { day: string; n: number }[] };

const shift = (month: string, n: number) => { const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

export function CalendarView({ month, today, data }: { month: string; today: string; data: Data }) {
  const t = useTranslations("study.calendar");
  const locale = useLocale();
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const key = (d: number) => `${month}-${String(d).padStart(2, "0")}`;
  const [sel, setSel] = useState(today.startsWith(month) ? today : key(1));
  const by = (day: string) => ({ tasks: data.tasks.filter((x) => x.day === day), exams: data.exams.filter((x) => x.day === day), cards: data.cards.find((x) => x.day === day)?.n ?? 0 });
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }));
  const title = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const s = by(sel);

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <Link href={`/app/study/calendar?m=${shift(month, -1)}`} aria-label={t("prev")} className="grid size-9 place-items-center rounded-lg hover:bg-fg/[0.05]"><ChevronLeft className="size-4" aria-hidden="true" /></Link>
          <h2 className="text-[15px] font-semibold capitalize text-fg">{title}</h2>
          <Link href={`/app/study/calendar?m=${shift(month, 1)}`} aria-label={t("next")} className="grid size-9 place-items-center rounded-lg hover:bg-fg/[0.05]"><ChevronRight className="size-4" aria-hidden="true" /></Link>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11.5px] text-muted" aria-hidden="true">{weekdays.map((w) => <div key={w} className="py-1">{w}</div>)}</div>
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={title}>
          {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = key(i + 1); const x = by(d);
            const label = [t("dayLabel", { date: new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" }) }), x.exams.length ? t("nExams", { n: x.exams.length }) : "", x.tasks.length ? t("nTasks", { n: x.tasks.length }) : "", x.cards ? t("nCards", { n: x.cards }) : ""].filter(Boolean).join(", ");
            return (
              <button key={d} type="button" onClick={() => setSel(d)} aria-label={label} aria-pressed={sel === d}
                className={`flex min-h-[52px] flex-col items-center rounded-lg border p-1 text-[12.5px] sm:min-h-[68px] ${sel === d ? "border-violet/50 bg-violet/10" : "border-line hover:border-line-strong"} ${d === today ? "font-semibold text-violet-3" : "text-fg"}`}>
                {i + 1}
                <span className="mt-auto flex gap-0.5">
                  {x.exams.length ? <span className="size-1.5 rounded-full bg-z-orange" /> : null}
                  {x.tasks.length ? <span className="size-1.5 rounded-full bg-violet" /> : null}
                  {x.cards ? <span className="size-1.5 rounded-full bg-z-green" /> : null}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-4 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-z-orange" />{t("legendExam")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-violet" />{t("legendTask")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-z-green" />{t("legendCards")}</span>
        </p>
      </Card>
      <Card className="mt-4 p-5" aria-live="polite">
        <h2 className="mb-2 text-[15px] font-semibold text-fg">{new Date(`${sel}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</h2>
        {!s.exams.length && !s.tasks.length && !s.cards ? <p className="text-[14px] text-muted">{t("nothing")}</p> : (
          <ul className="space-y-1.5 text-[14px]">
            {s.exams.map((x) => <li key={x.id}><Link href="/app/study/exams" className="font-medium text-z-orange hover:underline">{t("exam", { title: x.title })}</Link></li>)}
            {s.cards ? <li><Link href="/app/flashcards" className="text-fg-2 hover:underline">{t("cardsDue", { n: s.cards })}</Link></li> : null}
            {s.tasks.map((x) => <li key={x.id} className={x.done ? "text-muted line-through" : "text-fg"}><Link href="/app/tasks" className="hover:underline">{x.title}</Link></li>)}
          </ul>
        )}
      </Card>
    </>
  );
}
