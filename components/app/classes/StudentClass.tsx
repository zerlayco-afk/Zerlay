"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button, ButtonLink, Card, CardHeader, PageHeader, Pill } from "@/components/app/ui";
import { leaveClass } from "@/lib/actions/classes";

type A = { id: string; kind: "task" | "deck" | "test"; title: string; instructions: string; due_date: string | null; test_id: string | null; task_id: string | null; task_done: boolean | null; deck_id: string | null; best: number | null };
type Data = { id: string; name: string; subject: string; teacher: string; status: "pending" | "active"; archived: boolean; assignments: A[] };

export function StudentClass({ data }: { data: Data }) {
  const t = useTranslations("classes");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const leave = () => { if (confirm(data.status === "pending" ? t("cancelConfirm") : t("leaveConfirm"))) start(async () => { const r = await leaveClass(data.id); if (r.ok) router.push("/app/classes"); }); };

  return (
    <>
      <Link href="/app/classes" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{t("back")}</Link>
      <PageHeader title={data.name} subtitle={`${t("teacher", { name: data.teacher })}${data.subject ? ` · ${data.subject}` : ""}`}
        actions={<Button variant="ghost" loading={pending} onClick={leave}>{data.status === "pending" ? t("cancelRequest") : t("leave")}</Button>} />
      {data.status === "pending" ? (
        <Card className="p-6 text-center"><p className="text-[15px] font-medium text-fg">{t("waitingT")}</p><p className="mt-1 text-[14px] text-muted">{t("waitingB")}</p></Card>
      ) : (
        <>
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("assignmentsT", { n: data.assignments.length })} />
            {!data.assignments.length ? <p className="text-[14px] text-muted">{t("noAssignmentsStudent")}</p> : (
              <ul className="divide-y divide-line">
                {data.assignments.map((a) => {
                  const done = a.kind === "task" ? Boolean(a.task_done) : a.kind === "test" ? a.best !== null : false;
                  return (
                    <li key={a.id} className="flex flex-wrap items-start gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-[14.5px] font-medium text-fg">{done ? <CheckCircle2 className="size-4 text-z-green" aria-label={t("done")} /> : null}{a.title}</p>
                        {a.instructions ? <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] text-fg-2">{a.instructions}</p> : null}
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                          <Pill tone={a.kind === "task" ? "blue" : a.kind === "deck" ? "green" : "violet"}>{t(`kinds.${a.kind}`)}</Pill>
                          {a.due_date ? <span>{t("dueOn", { date: fmt(a.due_date) })}</span> : null}
                          {a.kind === "test" && a.best !== null ? <span>{t("bestScore", { pct: a.best })}</span> : null}
                          {a.kind === "task" ? <span>{a.task_id ? (a.task_done ? t("done") : t("inYourTasks")) : t("taskRemoved")}</span> : null}
                        </p>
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
          <p className="mt-4 rounded-xl border border-line bg-fg/[0.03] px-4 py-3 text-[13px] text-fg-2" role="note">{t("privacyStudent")}</p>
        </>
      )}
    </>
  );
}
