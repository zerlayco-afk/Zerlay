"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { CalendarClock, Trash2 } from "lucide-react";
import { Alert, Button, ButtonLink, Card, CardHeader, EmptyState, Field, Input, PageHeader, Pill, Select } from "@/components/app/ui";

type Level = "new" | "some" | "confident";
import { PlanLock } from "@/components/app/PlanLock";
import { addExamTasks, createExam, deleteExam, rebalanceExam } from "@/lib/actions/exams";
import type { ExamPhase } from "@/lib/study/exam";

type Exam = { id: string; title: string; subject: string; date: string; deckId: string | null; deckTitle: string | null; total: number; newCards: number; due: number; plan: { daysLeft: number; phase: ExamPhase; newPerDay: number; target: number; testEvery: number } ; topics: string[]; level: Level; minutes: number; planPending: number; planMissed: number; tests: number; readiness: number | null };

export function ExamsView({ exams, decks, today, personal = true, adaptive = true }: { exams: Exam[]; decks: { id: string; title: string }[]; today: string; personal?: boolean; adaptive?: boolean }) {
  const t = useTranslations("study.exams");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [f, setF] = useState({ title: "", subject: "", examDate: "", deckId: "", topics: "", level: "some" as Level, minutesPerDay: 45 });
  const run = (fn: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, ok?: (d: unknown) => string) => start(async () => {
    const r = await fn();
    if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
    setMsg(ok ? { tone: "success", text: ok(r.data) } : null);
    router.refresh();
  });
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {msg ? <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}
      <Card className="mb-5 p-5 sm:p-6">
        <CardHeader title={t("add")} />
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_160px_170px_1fr_auto] lg:items-end" onSubmit={(e) => { e.preventDefault(); run(() => createExam({ title: f.title, subject: f.subject, examDate: f.examDate, deckId: f.deckId || null, topics: f.topics.trim() ? [f.topics] : [], level: f.level, minutesPerDay: f.minutesPerDay }), () => t("added")); setF({ title: "", subject: "", examDate: "", deckId: "", topics: "", level: "some", minutesPerDay: 45 }); }}>
          <Field label={t("name")} htmlFor="ex-title"><Input id="ex-title" required maxLength={80} placeholder={t("namePh")} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label={t("subject")} htmlFor="ex-subject"><Input id="ex-subject" maxLength={60} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
          <Field label={t("date")} htmlFor="ex-date"><Input id="ex-date" type="date" required min={today} value={f.examDate} onChange={(e) => setF({ ...f, examDate: e.target.value })} /></Field>
          <Field label={t("deck")} htmlFor="ex-deck"><Select id="ex-deck" value={f.deckId} onChange={(e) => setF({ ...f, deckId: e.target.value })}><option value="">{t("noDeck")}</option>{decks.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</Select></Field>
          <Field label={t("topics")} htmlFor="ex-topics" hint={t("topicsHint")} className="sm:col-span-2 lg:col-span-2"><Input id="ex-topics" maxLength={1200} placeholder={t("topicsPh")} value={f.topics} onChange={(e) => setF({ ...f, topics: e.target.value })} /></Field>
          <Field label={t("level")} htmlFor="ex-level"><Select id="ex-level" value={f.level} disabled={!personal} onChange={(e) => setF({ ...f, level: e.target.value as Level })}>{(["new", "some", "confident"] as const).map((l) => <option key={l} value={l}>{t(`levels.${l}`)}</option>)}</Select></Field>
          <Field label={t("minutes")} htmlFor="ex-min"><Select id="ex-min" value={f.minutesPerDay} disabled={!personal} onChange={(e) => setF({ ...f, minutesPerDay: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((n) => <option key={n} value={n}>{t("minPerDay", { n })}</option>)}</Select></Field>
          {!personal ? <PlanLock plan="Silver" className="sm:col-span-2 lg:col-span-3" /> : null}
          <Button type="submit" loading={pending} className="sm:col-span-2 sm:justify-self-start sm:px-8 lg:col-span-1 lg:px-4">{t("save")}</Button>
        </form>
      </Card>
      {exams.length === 0 ? <EmptyState icon={<CalendarClock className="size-6" aria-hidden="true" />} title={t("emptyT")} body={t("emptyB")} /> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {exams.map((e) => (
            <li key={e.id}>
              <Card className="h-full p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-[16px] font-semibold text-fg">{e.title}</h2>
                    <p className="text-[13px] text-muted">{fmt(e.date)}{e.subject ? ` · ${e.subject}` : ""}</p>
                  </div>
                  <Pill tone={e.plan.phase === "past" ? "neutral" : e.plan.daysLeft <= 3 ? "orange" : "violet"}>{e.plan.phase === "past" ? t("past") : e.plan.daysLeft === 0 ? t("today") : t("daysLeft", { n: e.plan.daysLeft })}</Pill>
                </div>
                {e.plan.phase !== "past" ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-line p-3 text-center"><p className="font-display text-[26px] font-semibold text-fg" data-testid="countdown">{e.plan.daysLeft}</p><p className="text-[12px] text-muted">{t("daysToGo")}</p></div>
                    <div className="rounded-xl border border-line p-3 text-center">
                      <p className={`font-display text-[26px] font-semibold ${e.readiness === null ? "text-muted" : e.readiness >= 75 ? "text-z-green" : e.readiness >= 45 ? "text-fg" : "text-z-orange"}`} data-testid="readiness">{e.readiness === null ? "–" : `${e.readiness}%`}</p>
                      <p className="text-[12px] text-muted">{t("readiness")}</p>
                    </div>
                    <p className="col-span-2 text-[12px] text-muted">{e.readiness === null ? t("readinessNone") : t("readinessFrom", { cards: e.total, tests: e.tests })}</p>
                  </div>
                ) : null}
                {e.topics.length ? <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t("topics")}>{e.topics.map((x) => <li key={x} className="rounded-full bg-fg/[0.06] px-2.5 py-0.5 text-[12.5px] text-fg-2">{x}</li>)}</ul> : null}
                {e.plan.phase !== "past" && e.planMissed ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-z-orange/10 px-3 py-2 text-[13px] text-fg" data-testid="missed">
                    <span className="flex-1">{t("missed", { n: e.planMissed })}</span>
                    {adaptive ? <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => rebalanceExam(e.id), (d) => t("moved", { n: (d as { moved: number }).moved }))}>{t("rebalance")}</Button> : <PlanLock plan="Gold" />}
                  </div>
                ) : null}
                {e.plan.phase !== "past" ? (
                  <div className="mt-3 space-y-1.5 text-[13.5px] text-fg-2">
                    <p className="font-medium text-fg">{t(`phase.${e.plan.phase}`)}</p>
                    {e.deckId ? (<>
                      <p>{t("todayTarget", { n: e.plan.target, due: e.due, fresh: e.plan.newPerDay })}</p>
                      <p className="text-muted">{t("deckInfo", { deck: e.deckTitle ?? "", total: e.total, fresh: e.newCards })}</p>
                    </>) : <p className="text-muted">{t("linkDeck")}</p>}
                    <p className="text-muted">{t("testEvery", { n: e.plan.testEvery })} · {t("minPerDay", { n: e.minutes })} · {t(`levels.${e.level}`)}</p>
                  </div>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  {e.deckId && e.due + e.plan.newPerDay > 0 && e.plan.phase !== "past" ? <ButtonLink size="sm" href={`/app/flashcards/review?deck=${e.deckId}`}>{t("studyNow")}</ButtonLink> : null}
                  {e.plan.phase !== "past" && !e.planPending ? <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => addExamTasks(e.id), (d) => t("tasksAdded", { n: (d as { created: number }).created }))}>{t("addTasks")}</Button> : null}
                  <Link href="/app/study/tests" className="inline-flex h-8 items-center px-2 text-[13px] text-violet-3 hover:underline">{t("makeTest")}</Link>
                  <Button size="sm" variant="ghost" aria-label={`${t("delete")}: ${e.title}`} onClick={() => run(() => deleteExam(e.id))}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
