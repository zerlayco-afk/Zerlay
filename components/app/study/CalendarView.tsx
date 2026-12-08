"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { moveTask } from "@/lib/actions/tasks";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Alert, Button, Card, Input, PageHeader } from "@/components/app/ui";

type Data = { tasks: { day: string; id: string; title: string; done: boolean; cls: boolean }[]; exams: { day: string; id: string; title: string }[]; cards: { day: string; n: number }[]; focus: { day: string; min: number }[] };

const shift = (month: string, n: number) => { const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

export function CalendarView({ month, today, data }: { month: string; today: string; data: Data }) {
  const t = useTranslations("study.calendar");
  const locale = useLocale();
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const key = (d: number) => `${month}-${String(d).padStart(2, "0")}`;
  const [sel, setSel] = useState(today.startsWith(month) ? today : key(1));
  const by = (day: string) => ({ tasks: data.tasks.filter((x) => x.day === day), exams: data.exams.filter((x) => x.day === day), cards: data.cards.find((x) => x.day === day)?.n ?? 0, focus: data.focus.find((x) => x.day === day)?.min ?? 0 });
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState<Record<string, string>>({});
  const move = (id: string, day: string) => start(async () => {
    setMsg(null);
    const r = await moveTask(id, day);
    if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
    setMsg({ tone: "success", text: t("moved", { date: new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" }) }) });
    setSel(day); router.refresh();
  });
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
              <button key={d} type="button" onClick={() => setSel(d)} aria-label={label} aria-pressed={sel === d} data-day={d}
                onDragOver={(e) => { if (e.dataTransfer.types.includes("text/zerlay-task")) { e.preventDefault(); setOver(d); } }}
                onDragLeave={() => setOver((o) => (o === d ? null : o))}
                onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/zerlay-task"); if (id) move(id, d); }}
                className={`flex min-h-[52px] flex-col items-center rounded-lg border p-1 text-[12.5px] transition-colors sm:min-h-[68px] ${over === d ? "border-violet bg-violet/20" : sel === d ? "border-violet/50 bg-violet/10" : "border-line hover:border-line-strong"} ${d === today ? "font-semibold text-violet-3" : "text-fg"}`}>
                {i + 1}
                <span className="mt-auto flex gap-0.5">
                  {x.exams.length ? <span className="size-1.5 rounded-full bg-z-orange" /> : null}
                  {x.tasks.length ? <span className="size-1.5 rounded-full bg-fg/50" /> : null}
                  {x.cards ? <span className="size-1.5 rounded-full bg-z-green" /> : null}
                  {x.focus ? <span className="size-1.5 rounded-full bg-cyan-400" /> : null}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-4 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-z-orange" />{t("legendExam")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-fg/50" />{t("legendTask")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-z-green" />{t("legendCards")}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-cyan-400" />{t("legendFocus")}</span>
        </p>
        <p className="mt-1.5 text-[12px] text-subtle">{t("dragHint")}</p>
      </Card>
      <Card className="mt-4 p-5" aria-live="polite">
        <h2 className="mb-2 text-[15px] font-semibold text-fg">{new Date(`${sel}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</h2>
        {msg ? <div className="mb-3"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}
        {!s.exams.length && !s.tasks.length && !s.cards && !s.focus ? <p className="text-[14px] text-muted">{t("nothing")}</p> : (
          <ul className="space-y-1.5 text-[14px]">
            {s.focus ? <li className="text-fg-2" data-testid="day-focus">{t("focusMin", { n: s.focus })}</li> : null}
            {s.exams.map((x) => <li key={x.id}><Link href="/app/study/exams" className="font-medium text-z-orange hover:underline">{t("exam", { title: x.title })}</Link></li>)}
            {s.cards ? <li><Link href="/app/flashcards" className="text-fg-2 hover:underline">{t("cardsDue", { n: s.cards })}</Link></li> : null}
            {s.tasks.map((x) => x.done ? <li key={x.id} className="text-muted line-through"><Link href="/app/tasks" className="hover:underline">{x.title}</Link></li> : (
              <li key={x.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/zerlay-task", x.id); e.dataTransfer.effectAllowed = "move"; }}
                className="flex cursor-grab flex-wrap items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-fg active:cursor-grabbing" data-task={x.id}>
                <Link href="/app/tasks" className="min-w-0 flex-1 truncate hover:underline">{x.title}</Link>
                {x.cls ? <span className="rounded-full bg-violet/12 px-2 py-0.5 text-[11.5px] text-violet-3">{t("classTag")}</span> : null}
                <form className="flex w-full items-center gap-1.5 sm:w-auto" onSubmit={(e) => { e.preventDefault(); const day = moveTo[x.id]; if (day) move(x.id, day); }}>
                  <Input type="date" aria-label={t("moveTo", { title: x.title })} value={moveTo[x.id] ?? ""} onChange={(e) => setMoveTo({ ...moveTo, [x.id]: e.target.value })} className="!h-8 min-w-0 flex-1 !py-0 text-[12.5px] sm:!w-auto sm:flex-none" />
                  <Button type="submit" size="sm" variant="secondary" disabled={!moveTo[x.id] || pending}>{t("move")}</Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
