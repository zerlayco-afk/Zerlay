"use client";

import { fmtDay } from "@/lib/i18n/locale";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, CheckCircle2, Clock, HelpCircle, XCircle } from "lucide-react";
import { Alert, Button, Card, Input, PageHeader, Textarea } from "@/components/app/ui";
import { submitAttempt } from "@/lib/actions/study";
import { useFeedback } from "@/components/app/RewardProvider";
import type { PublicQuestion } from "@/lib/study/offline";
import { topicBreakdown } from "@/lib/study/progress";
import { SourceBadge } from "./AiBadge";

type Result = { correct: boolean; pending?: boolean; answer: string; explanation: string; feedback: string; topic?: string };
type Test = { id: string; title: string; source: "ai" | "deck" | "text"; questions: PublicQuestion[]; mine: boolean; timeLimit: number | null };

export function TestRunner({ test, attempts, assignmentId }: { test: Test; attempts: { id: string; score: number; total: number; gradedBy: "ai" | "match"; at: string }[]; assignmentId: string | null }) {
  const t = useTranslations("study.tests");
  const { reward: feedback } = useFeedback();
  const locale = useLocale();
  const [answers, setAnswers] = useState<(number | string | null)[]>(() => test.questions.map(() => null));
  const [result, setResult] = useState<{ score: number; total: number; pending?: number; results: Result[]; gradedBy: "ai" | "match" } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [left, setLeft] = useState<number | null>(test.timeLimit ? test.timeLimit * 60 : null);
  const [timedOut, setTimedOut] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const answered = answers.filter((a) => a !== null && a !== "").length;
  const set = (i: number, v: number | string) => setAnswers((a) => a.map((x, j) => (j === i ? v : x)));

  const submit = useCallback(() => start(async () => {
    setError(null);
    const r = await submitAttempt({ testId: test.id, answers: answersRef.current, assignmentId });
    if (!r.ok) { setError(r.error); return; }
    setResult(r.data);
    if (r.data.reward) feedback(r.data.reward);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }), [test.id, assignmentId, feedback]);

  // Optional timer (a practice aid in the browser): when it reaches zero the answers so far are submitted.
  useEffect(() => {
    if (left === null || result) return;
    if (left <= 0) { setTimedOut(true); submit(); return; }
    const id = setTimeout(() => setLeft((s) => (s === null ? s : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [left, result, submit]);

  const restart = () => { setResult(null); setTimedOut(false); setAnswers(test.questions.map(() => null)); setLeft(test.timeLimit ? test.timeLimit * 60 : null); };
  const topics = result ? topicBreakdown(result.results.map((r, i) => ({ ...r, topic: r.topic || test.questions[i]?.topic })), t("general")) : [];
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <>
      <Link href={assignmentId ? "/app/classes" : "/app/study/tests"} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{assignmentId ? t("backClass") : t("back")}</Link>
      <PageHeader title={test.title} subtitle={<span className="inline-flex items-center gap-2"><SourceBadge source={test.source} />{t("qCount", { n: test.questions.length })}{test.timeLimit ? <span>· {t("minutes", { n: test.timeLimit })}</span> : null}</span>} />
      {left !== null && !result ? (
        <div className={`sticky top-2 z-10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13.5px] font-medium shadow-sm ${left <= 60 ? "border-z-orange/50 bg-z-orange/10 text-z-orange" : "border-line bg-ink-900 text-fg"}`} role="timer" aria-label={t("timeLeft")} data-testid="timer">
          <Clock className="size-4" aria-hidden="true" />{mmss(Math.max(0, left))}
        </div>
      ) : null}
      {result ? (
        <Card className="mb-5 p-5 sm:p-6" aria-live="polite">
          {timedOut ? <p className="mb-2 text-[13px] font-medium text-z-orange">{t("timeUp")}</p> : null}
          <p className="font-display text-[26px] font-semibold text-fg" data-testid="score">{result.total ? t("score", { score: result.score, total: result.total, pct: Math.round((100 * result.score) / result.total) }) : t("nothingScored")}</p>
          {result.pending ? <p className="mt-1 text-[13px] text-fg-2" data-testid="pending-note">{t("pendingNote", { n: result.pending })}</p> : null}
          <p className="mt-1 text-[13px] text-muted">{result.gradedBy === "ai" ? t("gradedAi") : t("gradedMatch")}</p>
          {topics.length > 1 || (topics.length === 1 && topics[0].topic !== t("general")) ? (
            <div className="mt-4">
              <h2 className="mb-1.5 text-[13.5px] font-medium text-fg">{t("byTopic")}</h2>
              <ul className="space-y-1.5" data-testid="by-topic">
                {topics.map((x) => (
                  <li key={x.topic} className="grid grid-cols-[minmax(0,1fr)_120px_48px] items-center gap-2 text-[13px]">
                    <span className="truncate text-fg">{x.topic}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-fg/[0.08]"><span className={`block h-full rounded-full ${x.pct < 60 ? "bg-z-orange" : "bg-z-green"}`} style={{ width: `${x.pct}%` }} /></span>
                    <span className="text-right text-fg-2">{x.correct}/{x.total}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={restart}>{t("retry")}</Button>
            {test.mine ? <Link href="/app/study/tests/history" className="inline-flex h-10 items-center rounded-lg px-3 text-[13.5px] text-violet-3 hover:underline">{t("historyLink")}</Link> : null}
          </div>
        </Card>
      ) : null}
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}
      <ol className="space-y-4">
        {test.questions.map((q, i) => {
          const r = result?.results[i];
          return (
            <li key={i}>
              <Card className="p-5">
                <fieldset disabled={Boolean(result) || pending}>
                  <legend className="mb-3 flex gap-2 text-[15px] font-medium text-fg"><span className="text-muted">{i + 1}.</span><span className="whitespace-pre-wrap break-words">{q.prompt}</span></legend>
                  {q.topic ? <p className="-mt-1.5 mb-3 text-[12px] text-muted">{q.topic}</p> : null}
                  {q.type === "mcq" ? (
                    <div className="grid gap-2">
                      {q.options.map((o, j) => (
                        <label key={j} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-[14px] ${answers[i] === j ? "border-violet/50 bg-violet/10" : "border-line hover:border-line-strong"}`}>
                          <input type="radio" name={`q${i}`} className="mt-1 accent-[var(--color-violet)]" checked={answers[i] === j} onChange={() => set(i, j)} />
                          <span className="break-words"><span className="mr-1.5 font-medium text-muted">{String.fromCharCode(65 + j)}.</span>{o}</span>
                        </label>
                      ))}
                    </div>
                  ) : q.type === "tf" ? (
                    <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
                      {[t("true"), t("false")].map((label, j) => (
                        <label key={j} className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[14px] ${answers[i] === j ? "border-violet/50 bg-violet/10 font-medium" : "border-line hover:border-line-strong"}`}>
                          <input type="radio" name={`q${i}`} className="accent-[var(--color-violet)]" checked={answers[i] === j} onChange={() => set(i, j)} />{label}
                        </label>
                      ))}
                    </div>
                  ) : q.type === "written" ? (
                    <Textarea aria-label={t("yourAnswer", { n: i + 1 })} rows={5} maxLength={4000} placeholder={t("writeAnswer")} value={typeof answers[i] === "string" ? (answers[i] as string) : ""} onChange={(e) => set(i, e.target.value)} />
                  ) : (
                    <Input aria-label={t("yourAnswer", { n: i + 1 })} maxLength={1000} placeholder={t("typeAnswer")} value={typeof answers[i] === "string" ? (answers[i] as string) : ""} onChange={(e) => set(i, e.target.value)} />
                  )}
                </fieldset>
                {r ? (
                  r.pending ? (
                    <div className="mt-3 rounded-xl bg-fg/[0.05] px-3 py-2.5 text-[13.5px]" data-testid="self-check">
                      <p className="flex items-center gap-1.5 font-medium text-fg"><HelpCircle className="size-4 text-violet-3" aria-hidden="true" />{t("selfCheck")}</p>
                      <p className="mt-1 whitespace-pre-wrap text-fg-2">{t("modelAnswer", { answer: r.answer })}</p>
                      {r.explanation ? <p className="mt-1 text-fg-2">{r.explanation}</p> : null}
                    </div>
                  ) : (
                    <div className={`mt-3 rounded-xl px-3 py-2.5 text-[13.5px] ${r.correct ? "bg-z-green/10" : "bg-z-orange/10"}`}>
                      <p className="flex items-center gap-1.5 font-medium text-fg">
                        {r.correct ? <CheckCircle2 className="size-4 text-z-green" aria-hidden="true" /> : <XCircle className="size-4 text-z-orange" aria-hidden="true" />}
                        {r.correct ? t("right") : t("wrong", { answer: q.type === "tf" ? (r.answer === "True" ? t("true") : t("false")) : r.answer })}
                      </p>
                      {r.feedback ? <p className="mt-1 text-fg-2">{r.feedback}</p> : null}
                      {r.explanation ? <p className="mt-1 text-fg-2">{r.explanation}</p> : null}
                    </div>
                  )
                ) : null}
              </Card>
            </li>
          );
        })}
      </ol>
      {!result ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={submit} loading={pending} disabled={answered === 0}>{t("submit")}</Button>
          <span className="text-[13px] text-muted">{t("answered", { n: answered, total: test.questions.length })}</span>
        </div>
      ) : null}
      {attempts.length ? (
        <Card className="mt-6 p-5">
          <h2 className="mb-2 text-[14px] font-medium text-fg">{t("history")}</h2>
          <ul className="space-y-1 text-[13.5px] text-fg-2">
            {attempts.map((x) => <li key={x.id}>{fmtDay(x.at, locale, { time: true })}: {x.total ? `${x.score}/${x.total}` : "–"}</li>)}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
