"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { Alert, Button, Card, Input, PageHeader } from "@/components/app/ui";
import { submitAttempt } from "@/lib/actions/study";
import type { PublicQuestion } from "@/lib/study/offline";
import { SourceBadge } from "./AiBadge";

type Result = { correct: boolean; answer: string; explanation: string; feedback: string };

export function TestRunner({ test, attempts, assignmentId }: { test: { id: string; title: string; source: "ai" | "deck"; questions: PublicQuestion[]; mine: boolean }; attempts: { id: string; score: number; total: number; gradedBy: "ai" | "match"; at: string }[]; assignmentId: string | null }) {
  const t = useTranslations("study.tests");
  const locale = useLocale();
  const [answers, setAnswers] = useState<(number | string | null)[]>(() => test.questions.map(() => null));
  const [result, setResult] = useState<{ score: number; total: number; results: Result[]; gradedBy: "ai" | "match" } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const answered = answers.filter((a) => a !== null && a !== "").length;
  const set = (i: number, v: number | string) => setAnswers((a) => a.map((x, j) => (j === i ? v : x)));

  const submit = () => start(async () => {
    setError(null);
    const r = await submitAttempt({ testId: test.id, answers, assignmentId });
    if (!r.ok) { setError(r.error); return; }
    setResult(r.data);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  return (
    <>
      <Link href={assignmentId ? "/app/classes" : "/app/study/tests"} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{assignmentId ? t("backClass") : t("back")}</Link>
      <PageHeader title={test.title} subtitle={<span className="inline-flex items-center gap-2"><SourceBadge source={test.source} />{t("qCount", { n: test.questions.length })}</span>} />
      {result ? (
        <Card className="mb-5 p-5 sm:p-6" aria-live="polite">
          <p className="font-display text-[26px] font-semibold text-fg">{t("score", { score: result.score, total: result.total, pct: Math.round((100 * result.score) / result.total) })}</p>
          <p className="mt-1 text-[13px] text-muted">{result.gradedBy === "ai" ? t("gradedAi") : t("gradedMatch")}</p>
          <Button className="mt-4" variant="secondary" onClick={() => { setResult(null); setAnswers(test.questions.map(() => null)); }}>{t("retry")}</Button>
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
                  {q.type === "mcq" ? (
                    <div className="grid gap-2">
                      {q.options.map((o, j) => (
                        <label key={j} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-[14px] ${answers[i] === j ? "border-violet/50 bg-violet/10" : "border-line hover:border-line-strong"}`}>
                          <input type="radio" name={`q${i}`} className="mt-1 accent-[var(--color-violet)]" checked={answers[i] === j} onChange={() => set(i, j)} />
                          <span className="break-words"><span className="mr-1.5 font-medium text-muted">{String.fromCharCode(65 + j)}.</span>{o}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <Input aria-label={t("yourAnswer", { n: i + 1 })} maxLength={1000} placeholder={t("typeAnswer")} value={typeof answers[i] === "string" ? (answers[i] as string) : ""} onChange={(e) => set(i, e.target.value)} />
                  )}
                </fieldset>
                {r ? (
                  <div className={`mt-3 rounded-xl px-3 py-2.5 text-[13.5px] ${r.correct ? "bg-z-green/10" : "bg-z-orange/10"}`}>
                    <p className="flex items-center gap-1.5 font-medium text-fg">
                      {r.correct ? <CheckCircle2 className="size-4 text-z-green" aria-hidden="true" /> : <XCircle className="size-4 text-z-orange" aria-hidden="true" />}
                      {r.correct ? t("right") : t("wrong", { answer: r.answer })}
                    </p>
                    {r.feedback ? <p className="mt-1 text-fg-2">{r.feedback}</p> : null}
                    {r.explanation ? <p className="mt-1 text-fg-2">{r.explanation}</p> : null}
                  </div>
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
            {attempts.map((x) => <li key={x.id}>{new Date(x.at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}: {x.score}/{x.total}</li>)}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
