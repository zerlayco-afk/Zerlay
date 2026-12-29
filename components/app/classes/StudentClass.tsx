"use client";

import { fmtDay } from "@/lib/i18n/locale";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, CheckCircle2, Megaphone, MessageSquareText } from "lucide-react";
import { Alert, Button, ButtonLink, Card, CardHeader, PageHeader, Pill, Textarea, Toggle } from "@/components/app/ui";
import { leaveClass, setLeagueOptIn, submitHomework } from "@/lib/actions/classes";
import { useFeedback } from "@/components/app/RewardProvider";

type Kind = "task" | "deck" | "test" | "homework";
type A = {
  id: string; kind: Kind; title: string; topic: string; instructions: string; due_date: string | null; test_id: string | null;
  task_id: string | null; task_done: boolean | null; deck_id: string | null; deck_total: number | null; deck_studied: number | null; best: number | null;
  sub_body: string | null; submitted_at: string | null; feedback: string | null; score: number | null; feedback_at: string | null;
};
type Data = { id: string; name: string; subject: string; teacher: string; status: "pending" | "active"; archived: boolean; league_opt_in: boolean; assignments: A[]; announcements: { id: string; body: string; created_at: string }[]; league: { display_name: string; points: number; me: boolean; rank: number }[] };
export const kindTone = (k: Kind) => (k === "task" ? "blue" : k === "deck" ? "green" : k === "homework" ? "orange" : "violet") as "blue" | "green" | "orange" | "violet";

function isDone(a: A) {
  if (a.kind === "task") return Boolean(a.task_done);
  if (a.kind === "test") return a.best !== null;
  if (a.kind === "homework") return a.submitted_at !== null;
  return !!a.deck_total && a.deck_studied === a.deck_total;
}

function Homework({ a, disabled }: { a: A; disabled: boolean }) {
  const t = useTranslations("classes");
  const router = useRouter();
  const { reward: feedback } = useFeedback();
  const [open, setOpen] = useState(!a.submitted_at);
  const [text, setText] = useState(a.sub_body ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <Button size="sm" variant="secondary" className="mt-2" onClick={() => setOpen(true)}>{t("hw.edit")}</Button>;
  return (
    <form className="mt-2 w-full space-y-2" onSubmit={(e) => { e.preventDefault(); setErr(null); start(async () => { const r = await submitHomework(a.id, text); if (!r.ok) { setErr(r.error); return; } if (r.data?.reward) feedback(r.data.reward); setOpen(false); router.refresh(); }); }}>
      {err ? <Alert tone="error">{err}</Alert> : null}
      <label htmlFor={`hw-${a.id}`} className="sr-only">{t("hw.answer")}</label>
      <Textarea id={`hw-${a.id}`} rows={4} maxLength={10000} placeholder={t("hw.placeholder")} value={text} onChange={(e) => setText(e.target.value)} disabled={disabled} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending} disabled={disabled || !text.trim()}>{a.submitted_at ? t("hw.resubmit") : t("hw.submit")}</Button>
        {a.submitted_at ? <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>{t("hw.cancel")}</Button> : null}
      </div>
    </form>
  );
}

export function StudentClass({ data }: { data: Data }) {
  const t = useTranslations("classes");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const fmt = (d: string) => d.length === 10
    ? fmtDay(d, locale, {})
    : fmtDay(d, locale, {});
  const leave = () => { if (confirm(data.status === "pending" ? t("cancelConfirm") : t("leaveConfirm"))) start(async () => { const r = await leaveClass(data.id); if (r.ok) router.push("/app/classes"); }); };
  const today = new Date().toISOString().slice(0, 10);
  const done = data.assignments.filter(isDone).length;
  const scores = data.assignments.map((a) => (a.kind === "test" ? a.best : a.score)).filter((x): x is number => x !== null);
  const overdue = data.assignments.filter((a) => !isDone(a) && a.due_date && a.due_date < today).length;

  return (
    <>
      <Link href="/app/classes" className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{t("back")}</Link>
      <PageHeader title={data.name} subtitle={`${t("teacher", { name: data.teacher })}${data.subject ? ` · ${data.subject}` : ""}`}
        actions={<Button variant="secondary" size="sm" loading={pending} onClick={leave}>{data.status === "pending" ? t("cancelRequest") : t("leave")}</Button>} />
      {data.status === "pending" ? (
        <Card className="p-6 text-center"><p className="text-[15px] font-medium text-fg">{t("waitingT")}</p><p className="mt-1 text-[14px] text-muted">{t("waitingB")}</p></Card>
      ) : (
        <>
          <div className="mb-5 grid gap-5 lg:grid-cols-[1fr_1.3fr]">
            <Card className="p-5 sm:p-6" aria-labelledby="my-perf">
              <CardHeader id="my-perf" title={t("me.title")} subtitle={t("me.subtitle")} />
              <ul className="grid grid-cols-3 gap-2 text-center">
                <li className="rounded-xl border border-line p-3"><p className="font-display text-[22px] font-semibold text-fg">{data.assignments.length ? Math.round((100 * done) / data.assignments.length) : 0}%</p><p className="text-[12px] text-muted">{t("me.done", { n: done, total: data.assignments.length })}</p></li>
                <li className="rounded-xl border border-line p-3"><p className="font-display text-[22px] font-semibold text-fg">{scores.length ? `${Math.round(scores.reduce((s, x) => s + x, 0) / scores.length)}%` : "–"}</p><p className="text-[12px] text-muted">{t("me.avg")}</p></li>
                <li className="rounded-xl border border-line p-3"><p className={`font-display text-[22px] font-semibold ${overdue ? "text-z-orange" : "text-fg"}`}>{overdue}</p><p className="text-[12px] text-muted">{t("me.overdue")}</p></li>
              </ul>
            </Card>
            <Card className="p-5 sm:p-6" aria-labelledby="ann-s">
              <CardHeader id="ann-s" title={t("ann.title")} />
              {data.announcements.length ? (
                <ul className="max-h-64 space-y-3 overflow-y-auto">
                  {data.announcements.map((n) => (
                    <li key={n.id} className="flex gap-2.5"><Megaphone className="mt-0.5 size-4 shrink-0 text-violet-3" aria-hidden="true" /><div className="min-w-0"><p className="whitespace-pre-wrap break-words text-[14px] text-fg">{n.body}</p><p className="text-[12px] text-muted">{fmt(n.created_at)}</p></div></li>
                  ))}
                </ul>
              ) : <p className="text-[14px] text-muted">{t("ann.none")}</p>}
            </Card>
          </div>

          <Card className="p-5 sm:p-6">
            <CardHeader title={t("assignmentsT", { n: data.assignments.length })} />
            {!data.assignments.length ? <p className="text-[14px] text-muted">{t("noAssignmentsStudent")}</p> : (
              <ul className="divide-y divide-line">
                {data.assignments.map((a) => {
                  const d = isDone(a);
                  return (
                    <li key={a.id} className="flex flex-wrap items-start gap-3 py-3" data-assignment={a.title}>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-[14.5px] font-medium text-fg">{d ? <CheckCircle2 className="size-4 text-z-green" aria-label={t("done")} /> : null}{a.title}</p>
                        {a.instructions ? <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] text-fg-2">{a.instructions}</p> : null}
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                          <Pill tone={kindTone(a.kind)}>{t(`kinds.${a.kind}`)}</Pill>
                          {a.topic ? <span>{a.topic}</span> : null}
                          {a.due_date ? <span className={!d && a.due_date < today ? "text-z-orange" : ""}>{t("dueOn", { date: fmt(a.due_date) })}</span> : null}
                          {a.kind === "test" && a.best !== null ? <span>{t("bestScore", { pct: a.best })}</span> : null}
                          {a.kind === "task" ? <span>{a.task_id ? (a.task_done ? t("done") : t("inYourTasks")) : t("taskRemoved")}</span> : null}
                          {a.kind === "homework" ? <span>{a.submitted_at ? t("hw.submittedOn", { date: fmt(a.submitted_at) }) : t("hw.notSubmitted")}</span> : null}
                          {a.kind === "deck" && a.deck_total ? <span>{t("deckProgress", { studied: a.deck_studied ?? 0, total: a.deck_total })}</span> : null}
                        </p>
                        {a.kind === "homework" && a.submitted_at && a.sub_body ? <p className="mt-2 line-clamp-4 whitespace-pre-wrap break-words rounded-lg bg-fg/[0.04] px-3 py-2 text-[13.5px] text-fg-2">{a.sub_body}</p> : null}
                        {a.feedback || a.score !== null ? (
                          <div className="mt-2 rounded-lg border border-violet/30 bg-violet/[0.06] px-3 py-2" data-testid="feedback">
                            <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg"><MessageSquareText className="size-3.5 text-violet-3" aria-hidden="true" />{t("fb.fromTeacher")}{a.score !== null ? <span className="ml-1 text-fg-2">· {t("fb.score", { n: a.score })}</span> : null}</p>
                            {a.feedback ? <p className="mt-1 whitespace-pre-wrap break-words text-[13.5px] text-fg-2">{a.feedback}</p> : null}
                          </div>
                        ) : null}
                        {a.kind === "homework" && !data.archived ? <Homework a={a} disabled={data.archived} /> : null}
                      </div>
                      {a.kind === "task" && a.task_id && !a.task_done ? <ButtonLink size="sm" variant="secondary" href="/app/tasks">{t("openTasks")}</ButtonLink> : null}
                      {a.kind === "deck" && a.deck_id ? <ButtonLink size="sm" variant="secondary" href={`/app/flashcards/${a.deck_id}`}>{t("openDeck")}</ButtonLink> : null}
                      {a.kind === "test" && a.test_id && !data.archived ? <ButtonLink size="sm" href={`/app/study/tests/${a.test_id}?a=${a.id}`}>{a.best !== null ? t("retake") : t("takeTest")}</ButtonLink> : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="mt-5 p-5 sm:p-6" aria-labelledby="league-h" data-testid="class-league">
            <CardHeader id="league-h" title={t("league.title")} subtitle={t("league.subtitle")} />
            <Toggle checked={data.league_opt_in} disabled={pending} onChange={(v) => start(async () => { await setLeagueOptIn(data.id, v); router.refresh(); })} label={t("league.optIn")} />
            {data.league.length ? (
              <ol className="mt-3 divide-y divide-line text-[14px]">
                {data.league.map((r) => (
                  <li key={`${r.rank}-${r.display_name}`} className={`flex items-center gap-3 py-2 ${r.me ? "font-semibold" : ""}`}>
                    <span className="w-6 text-right tabular-nums text-muted">{r.rank}</span>
                    <span className="min-w-0 flex-1 truncate text-fg">{r.me ? t("league.you") : r.display_name}</span>
                    <span className="tabular-nums text-fg-2">{t("league.points", { n: r.points })}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-3 text-[13.5px] text-muted">{t("league.empty")}</p>}
            <p className="mt-3 text-[12px] text-muted">{t("league.how")}</p>
          </Card>
          <p className="mt-4 rounded-xl border border-line bg-fg/[0.03] px-4 py-3 text-[13px] text-fg-2" role="note">{t("privacyStudent")}</p>
        </>
      )}
    </>
  );
}
