"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Check, Copy, Trash2, X } from "lucide-react";
import { Alert, Button, Card, CardHeader, Field, Input, PageHeader, Pill, Select, Textarea, Toggle } from "@/components/app/ui";
import { approveMember, createAssignment, deleteAssignment, deleteClass, newClassCode, removeMember, setClassArchived, updateClass } from "@/lib/actions/classes";

type Member = { user_id: string; display_name: string; username: string; status: "pending" | "active" };
type A = { id: string; kind: "task" | "deck" | "test"; title: string; instructions: string; due_date: string | null; estimate_min: number | null; test_id: string | null };
type Data = {
  id: string; name: string; subject: string; code: string; joining_open: boolean; archived: boolean; members: Member[]; assignments: A[];
  progress: { tasks: { assignment_id: string; user_id: string; done: boolean }[]; decks: { assignment_id: string; user_id: string; total: number; studied: number; mastered: number }[]; tests: { assignment_id: string; user_id: string; best: number; tries: number }[] };
};
type Options = { decks: { id: string; title: string; cards: number }[]; tests: { id: string; title: string; count: number }[] };
type R = { ok: true; data: unknown } | { ok: false; error: string };

export function TeacherClass({ data, options }: { data: Data; options: Options }) {
  const t = useTranslations("classes");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [f, setF] = useState({ kind: "task" as A["kind"], title: "", instructions: "", dueDate: "", estimateMin: "30", deckId: options.decks[0]?.id ?? "", testId: options.tests[0]?.id ?? "" });
  const run = (fn: () => Promise<R>, ok?: (d: unknown) => string, after?: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
    setMsg(ok ? { tone: "success", text: ok(r.data) } : null);
    after?.();
    router.refresh();
  });
  const requests = data.members.filter((m) => m.status === "pending");
  const students = data.members.filter((m) => m.status === "active");

  const cell = (a: A, uid: string): { text: string; good: boolean | null } => {
    if (a.kind === "task") { const x = data.progress.tasks.find((p) => p.assignment_id === a.id && p.user_id === uid); return x ? { text: x.done ? t("done") : t("notDone"), good: x.done } : { text: "—", good: null }; }
    if (a.kind === "deck") { const x = data.progress.decks.find((p) => p.assignment_id === a.id && p.user_id === uid); return x ? { text: t("deckProgress", { studied: x.studied, total: x.total }), good: x.total > 0 && x.studied === x.total } : { text: "—", good: null }; }
    const x = data.progress.tests.find((p) => p.assignment_id === a.id && p.user_id === uid);
    return x ? { text: `${x.best}%`, good: x.best >= 70 } : { text: t("notTaken"), good: false };
  };
  const summary = (a: A) => {
    if (!students.length) return "";
    const good = students.filter((s) => cell(a, s.user_id).good).length;
    return t("summary", { n: good, total: students.length });
  };
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <Link href="/app/classes" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{t("back")}</Link>
      <PageHeader title={data.name} subtitle={<span className="inline-flex flex-wrap items-center gap-2">{data.subject ? <span>{data.subject}</span> : null}<Pill tone="violet">{t("youTeach")}</Pill>{data.archived ? <Pill>{t("archived")}</Pill> : null}</span>} />
      {msg ? <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("codeT")} subtitle={t("codeB")} />
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-mono text-[30px] font-semibold tracking-[0.3em] text-fg" aria-label={t("codeAria", { code: data.code.split("").join(" ") })}>{data.code}</p>
            <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(data.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}><Copy className="size-3.5" aria-hidden="true" />{copied ? t("copied") : t("copy")}</Button>
            <Button size="sm" variant="ghost" onClick={() => run(() => newClassCode(data.id), () => t("newCodeDone"))}>{t("newCode")}</Button>
          </div>
          <Toggle checked={data.joining_open} disabled={data.archived || pending} onChange={(v) => run(() => updateClass(data.id, { name: data.name, subject: data.subject, joiningOpen: v }))} label={t("joining")} description={t("joiningHint")} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => run(() => setClassArchived(data.id, !data.archived))}>{data.archived ? t("restore") : t("archive")}</Button>
            <Button size="sm" variant="danger" onClick={() => { if (confirm(t("deleteConfirm"))) start(async () => { const r = await deleteClass(data.id); if (r.ok) router.push("/app/classes"); else setMsg({ tone: "error", text: r.error }); }); }}>{t("delete")}</Button>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <CardHeader title={t("requestsT", { n: requests.length })} subtitle={t("requestsB")} />
          {requests.length === 0 ? <p className="text-[14px] text-muted">{t("noRequests")}</p> : (
            <ul className="divide-y divide-line">
              {requests.map((m) => (
                <li key={m.user_id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-fg">{m.display_name}</span><span className="text-[12.5px] text-muted">@{m.username}</span></span>
                  <Button size="sm" onClick={() => run(() => approveMember(data.id, m.user_id), () => t("approved", { name: m.display_name }))}><Check className="size-3.5" aria-hidden="true" />{t("approve")}</Button>
                  <Button size="sm" variant="ghost" aria-label={`${t("decline")}: ${m.display_name}`} onClick={() => run(() => removeMember(data.id, m.user_id))}><X className="size-3.5" aria-hidden="true" /></Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {!data.archived ? (
        <Card className="mt-5 p-5 sm:p-6">
          <CardHeader title={t("assignT")} subtitle={t("assignB")} />
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            run(() => createAssignment(data.id, { kind: f.kind, title: f.title, instructions: f.instructions, dueDate: f.dueDate || null, estimateMin: f.kind === "task" && f.estimateMin ? Number(f.estimateMin) : null, deckId: f.kind === "deck" ? f.deckId || null : null, testId: f.kind === "test" ? f.testId || null : null }),
              (d) => t("assigned", { n: (d as { delivered: number }).delivered }), () => setF({ ...f, title: "", instructions: "", dueDate: "" }));
          }}>
            <div role="radiogroup" aria-label={t("kind")} className="flex flex-wrap gap-2">
              {(["task", "deck", "test"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={f.kind === k} onClick={() => setF({ ...f, kind: k })}
                  className={`h-9 rounded-full border px-4 text-[13px] ${f.kind === k ? "border-violet/50 bg-violet/12 font-medium text-fg" : "border-line text-fg-2 hover:border-line-strong"}`}>{t(`kinds.${k}`)}</button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t("aTitle")} htmlFor="as-title" className="lg:col-span-2"><Input id="as-title" required maxLength={120} placeholder={t(`aTitlePh.${f.kind}`)} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
              <Field label={t("due")} htmlFor="as-due"><Input id="as-due" type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
              {f.kind === "task" ? <Field label={t("estimate")} htmlFor="as-est"><Select id="as-est" value={f.estimateMin} onChange={(e) => setF({ ...f, estimateMin: e.target.value })}>{["15", "30", "45", "60", "90", "120"].map((m) => <option key={m} value={m}>{t("minutes", { n: Number(m) })}</option>)}</Select></Field> : null}
              {f.kind === "deck" ? <Field label={t("deck")} htmlFor="as-deck">{options.decks.length ? <Select id="as-deck" value={f.deckId} onChange={(e) => setF({ ...f, deckId: e.target.value })}>{options.decks.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.cards})</option>)}</Select> : <p className="text-[13px] text-muted">{t("noDecks")} <Link href="/app/flashcards" className="text-violet-3 underline">{t("makeDeck")}</Link></p>}</Field> : null}
              {f.kind === "test" ? <Field label={t("test")} htmlFor="as-test">{options.tests.length ? <Select id="as-test" value={f.testId} onChange={(e) => setF({ ...f, testId: e.target.value })}>{options.tests.map((x) => <option key={x.id} value={x.id}>{x.title} ({x.count})</option>)}</Select> : <p className="text-[13px] text-muted">{t("noTests")} <Link href="/app/study/tests" className="text-violet-3 underline">{t("makeTest")}</Link></p>}</Field> : null}
            </div>
            <Field label={t("instructions")} htmlFor="as-instr"><Textarea id="as-instr" rows={2} maxLength={1000} value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} /></Field>
            <p className="text-[12.5px] text-muted">{t(`kindHint.${f.kind}`)}</p>
            <Button type="submit" loading={pending} disabled={(f.kind === "deck" && !options.decks.length) || (f.kind === "test" && !options.tests.length)}>{t("assign")}</Button>
          </form>
        </Card>
      ) : null}

      <Card className="mt-5 p-5 sm:p-6">
        <CardHeader title={t("progressT")} subtitle={t("privacyTeacher")} />
        {!data.assignments.length || !students.length ? <p className="text-[14px] text-muted">{!students.length ? t("noStudents") : t("noAssignments")}</p> : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[520px] border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 bg-ink-900 px-2 py-2 text-left font-medium text-muted">{t("student")}</th>
                  {data.assignments.map((a) => <th key={a.id} scope="col" className="max-w-[160px] px-2 py-2 text-left font-medium text-fg-2"><span className="line-clamp-2">{a.title}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.user_id}>
                    <th scope="row" className="sticky left-0 border-t border-line bg-ink-900 px-2 py-2 text-left font-medium text-fg">{s.display_name}</th>
                    {data.assignments.map((a) => { const c = cell(a, s.user_id); return <td key={a.id} className={`border-t border-line px-2 py-2 ${c.good ? "text-z-green" : c.good === false ? "text-fg-2" : "text-muted"}`}>{c.text}</td>; })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("assignmentsT", { n: data.assignments.length })} />
          {!data.assignments.length ? <p className="text-[14px] text-muted">{t("noAssignments")}</p> : (
            <ul className="divide-y divide-line">
              {data.assignments.map((a) => (
                <li key={a.id} className="flex items-start gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-fg">{a.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted"><Pill tone={a.kind === "task" ? "blue" : a.kind === "deck" ? "green" : "violet"}>{t(`kinds.${a.kind}`)}</Pill>{a.due_date ? <span>{t("dueOn", { date: fmt(a.due_date) })}</span> : null}<span>{summary(a)}</span></p>
                  </div>
                  <Button size="sm" variant="ghost" aria-label={`${t("deleteA")}: ${a.title}`} onClick={() => { if (confirm(t("deleteAConfirm"))) run(() => deleteAssignment(a.id)); }}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("studentsT", { n: students.length })} />
          {!students.length ? <p className="text-[14px] text-muted">{t("noStudents")}</p> : (
            <ul className="divide-y divide-line">
              {students.map((s) => (
                <li key={s.user_id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-fg">{s.display_name}</span><span className="text-[12.5px] text-muted">@{s.username}</span></span>
                  <Button size="sm" variant="ghost" onClick={() => { if (confirm(t("removeConfirm", { name: s.display_name }))) run(() => removeMember(data.id, s.user_id)); }}>{t("remove")}</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
