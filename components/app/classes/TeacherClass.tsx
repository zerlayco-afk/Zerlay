"use client";

import { fmtDay } from "@/lib/i18n/locale";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Check, Copy, Download, Megaphone, Trash2, X } from "lucide-react";
import { Alert, Button, Card, CardHeader, Field, Input, PageHeader, Pill, Select, Textarea, Toggle } from "@/components/app/ui";
import {
  approveMember, createAssignment, deleteAnnouncement, deleteAssignment, deleteClass, giveFeedback, newClassCode, postAnnouncement,
  removeMember, setClassArchived, updateClass,
} from "@/lib/actions/classes";
import { classStats, type Kind } from "@/lib/classes/stats";
import { kindTone } from "./StudentClass";
import { ClassTemplates, type TemplateOption } from "./ClassTemplates";

type Member = { user_id: string; display_name: string; username: string; status: "pending" | "active" };
type A = { id: string; kind: Kind; title: string; topic: string; instructions: string; due_date: string | null; estimate_min: number | null; test_id: string | null; created_at: string };
type Sub = { assignment_id: string; user_id: string; body: string | null; submitted_at: string | null; feedback: string | null; score: number | null; feedback_at: string | null };
type Data = {
  id: string; name: string; subject: string; code: string; joining_open: boolean; archived: boolean; code_expires_at: string | null; code_expired: boolean;
  members: Member[]; assignments: A[]; announcements: { id: string; body: string; created_at: string }[]; submissions: Sub[];
  progress: {
    tasks: { assignment_id: string; user_id: string; done: boolean }[];
    decks: { assignment_id: string; user_id: string; total: number; studied: number; mastered: number }[];
    tests: { assignment_id: string; user_id: string; best: number; tries: number }[];
    attempts: { assignment_id: string; user_id: string; pct: number; day: string }[];
  };
};
type Options = { decks: { id: string; title: string; cards: number }[]; tests: { id: string; title: string; count: number }[] };
type R = { ok: true; data: unknown } | { ok: false; error: string };
type Tab = "overview" | "assign" | "progress" | "students";

function FeedbackRow({ a, s, sub, onSaved }: { a: A; s: Member; sub: Sub | undefined; onSaved: (r: R) => void }) {
  const t = useTranslations("classes");
  const [fb, setFb] = useState(sub?.feedback ?? "");
  const [score, setScore] = useState(sub?.score?.toString() ?? "");
  const [pending, start] = useTransition();
  return (
    <li className="py-3" data-student={s.display_name}>
      <p className="text-[14px] font-medium text-fg">{s.display_name}
        {a.kind === "homework" ? <span className="ml-2 text-[12.5px] font-normal text-muted">{sub?.submitted_at ? t("hw.submitted") : t("hw.notSubmitted")}</span> : null}
      </p>
      {a.kind === "homework" && sub?.body ? <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-fg/[0.04] px-3 py-2 text-[13.5px] text-fg-2">{sub.body}</p> : null}
      <form className="mt-2 grid gap-2 sm:grid-cols-[1fr_96px_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); start(async () => onSaved(await giveFeedback(a.id, s.user_id, { feedback: fb, score: score === "" ? null : Number(score) }) as R)); }}>
        <Field label={t("fb.label")} htmlFor={`fb-${a.id}-${s.user_id}`}><Textarea id={`fb-${a.id}-${s.user_id}`} rows={2} maxLength={2000} value={fb} onChange={(e) => setFb(e.target.value)} /></Field>
        <Field label={t("fb.scoreLabel")} htmlFor={`sc-${a.id}-${s.user_id}`}><Input id={`sc-${a.id}-${s.user_id}`} type="number" min={0} max={100} inputMode="numeric" value={score} onChange={(e) => setScore(e.target.value)} /></Field>
        <Button type="submit" size="sm" loading={pending} disabled={!fb.trim() && score === ""}>{sub?.feedback_at ? t("fb.update") : t("fb.send")}</Button>
      </form>
    </li>
  );
}

export function TeacherClass({ data, options, edu, templates }: { data: Data; options: Options; edu: boolean; templates: TemplateOption[] }) {
  const t = useTranslations("classes");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<Tab>("overview");
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [expiry, setExpiry] = useState("0");
  const [ann, setAnn] = useState("");
  const [flt, setFlt] = useState({ assignment: "", student: "", from: "", to: "" });
  const [f, setF] = useState({ kind: "task" as Kind, title: "", topic: "", instructions: "", dueDate: "", estimateMin: "30", deckId: options.decks[0]?.id ?? "", testId: options.tests[0]?.id ?? "" });
  const run = (fn: () => Promise<R>, ok?: (d: unknown) => string, after?: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
    setMsg(ok ? { tone: "success", text: ok(r.data) } : null);
    after?.();
    router.refresh();
  });
  const requests = data.members.filter((m) => m.status === "pending");
  const students = useMemo(() => data.members.filter((m) => m.status === "active"), [data.members]);
  const today = new Date().toISOString().slice(0, 10);
  const rows = useMemo(() => ({
    tasks: data.progress.tasks, decks: data.progress.decks, attempts: data.progress.attempts,
    submissions: data.submissions.map((s) => ({ assignment_id: s.assignment_id, user_id: s.user_id, submitted: !!s.submitted_at, score: s.score })),
  }), [data]);
  const st = useMemo(() => classStats(data.assignments, students, rows, today, { assignment: flt.assignment || null, student: flt.student || null, from: flt.from || null, to: flt.to || null }), [data.assignments, students, rows, today, flt]);
  const fmt = (d: string) => d.length === 10
    ? fmtDay(d, locale, {})
    : fmtDay(d, locale, {});
  const pct = (n: number | null) => (n === null ? "–" : `${n}%`);
  const cellText = (a: A, uid: string) => {
    const c = st.cell(a.id, uid);
    if (a.kind === "deck") { const x = data.progress.decks.find((p) => p.assignment_id === a.id && p.user_id === uid); return { text: x ? t("deckProgress", { studied: x.studied, total: x.total }) : "—", c }; }
    if (a.kind === "test") return { text: c.score !== null ? `${c.score}%` : t("notTaken"), c };
    if (a.kind === "homework") return { text: c.done ? (c.score !== null ? `${t("hw.submitted")} · ${c.score}` : t("hw.submitted")) : t("hw.notSubmitted"), c };
    return { text: c.done ? t("done") : t("notDone"), c };
  };
  const exportHref = `/app/classes/${data.id}/export?${new URLSearchParams(Object.entries(flt).filter(([, v]) => v)).toString()}`;
  const reviewA = data.assignments.find((a) => a.id === flt.assignment);

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: t("tabs.overview") }, { id: "assign", label: t("tabs.assign") },
    { id: "progress", label: t("tabs.progress") }, { id: "students", label: t("tabs.students", { n: students.length }) },
  ];

  return (
    <>
      <Link href="/app/classes" className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{t("back")}</Link>
      <PageHeader title={data.name} subtitle={<span className="inline-flex flex-wrap items-center gap-2">{data.subject ? <span>{data.subject}</span> : null}<Pill tone="violet">{t("youTeach")}</Pill>{data.archived ? <Pill>{t("archived")}</Pill> : null}</span>} />
      <nav aria-label={t("tabs.label")} className="-mx-1 mb-5 overflow-x-auto pb-1">
        <ul className="flex min-w-max gap-1 px-1" role="tablist">
          {tabs.map((x) => (
            <li key={x.id} role="presentation">
              <button type="button" role="tab" aria-selected={tab === x.id} onClick={() => { setTab(x.id); setMsg(null); }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors ${tab === x.id ? "bg-violet/12 font-medium text-fg" : "text-muted hover:bg-fg/[0.05] hover:text-fg"}`}>
                {x.label}{x.id === "overview" && requests.length ? <span className="rounded-full bg-z-orange/15 px-1.5 text-[11px] text-z-orange">{requests.length}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {msg ? <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}

      {tab === "overview" ? (
        <>
          <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
            <Card className="p-5 sm:p-6">
              <CardHeader title={t("codeT")} subtitle={t("codeB")} />
              <div className="flex flex-wrap items-center gap-3">
                <p className={`font-mono text-[30px] font-semibold tracking-[0.3em] ${data.code_expired ? "text-muted line-through" : "text-fg"}`} aria-label={t("codeAria", { code: data.code.split("").join(" ") })}>{data.code}</p>
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(data.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}><Copy className="size-3.5" aria-hidden="true" />{copied ? t("copied") : t("copy")}</Button>
              </div>
              <p className={`mt-1 text-[12.5px] ${data.code_expired ? "text-z-orange" : "text-muted"}`} data-testid="code-expiry">
                {data.code_expired ? t("expiry.expired") : data.code_expires_at ? t("expiry.until", { date: fmt(data.code_expires_at) }) : t("expiry.never")}
              </p>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label={t("expiry.label")} htmlFor="code-exp"><Select id="code-exp" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                  {["0", "1", "7", "30"].map((d) => <option key={d} value={d}>{d === "0" ? t("expiry.optNever") : t("expiry.optDays", { n: Number(d) })}</option>)}
                </Select></Field>
                <Button variant="secondary" onClick={() => run(() => newClassCode(data.id, Number(expiry)) as Promise<R>, () => t("newCodeDone"))}>{t("newCode")}</Button>
              </div>
              <Toggle checked={data.joining_open} disabled={data.archived || pending} onChange={(v) => run(() => updateClass(data.id, { name: data.name, subject: data.subject, joiningOpen: v }) as Promise<R>)} label={t("joining")} description={t("joiningHint")} />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => run(() => setClassArchived(data.id, !data.archived) as Promise<R>)}>{data.archived ? t("restore") : t("archive")}</Button>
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
                      <Button size="sm" onClick={() => run(() => approveMember(data.id, m.user_id) as Promise<R>, () => t("approved", { name: m.display_name }))}><Check className="size-3.5" aria-hidden="true" />{t("approve")}</Button>
                      <Button size="sm" variant="ghost" aria-label={`${t("decline")}: ${m.display_name}`} onClick={() => run(() => removeMember(data.id, m.user_id) as Promise<R>)}><X className="size-3.5" aria-hidden="true" /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="mt-5 p-5 sm:p-6" aria-labelledby="ann-t">
            <CardHeader id="ann-t" title={t("ann.title")} subtitle={t("ann.teacherB")} />
            {!data.archived ? (
              <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => postAnnouncement(data.id, ann) as Promise<R>, () => t("ann.posted"), () => setAnn("")); }}>
                <Field label={t("ann.label")} htmlFor="ann-body"><Textarea id="ann-body" rows={2} maxLength={2000} value={ann} onChange={(e) => setAnn(e.target.value)} placeholder={t("ann.placeholder")} /></Field>
                <Button type="submit" size="sm" loading={pending} disabled={!ann.trim()}><Megaphone className="size-3.5" aria-hidden="true" />{t("ann.post")}</Button>
              </form>
            ) : null}
            {data.announcements.length ? (
              <ul className="mt-4 divide-y divide-line">
                {data.announcements.map((n) => (
                  <li key={n.id} className="flex items-start gap-3 py-2.5">
                    <div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words text-[14px] text-fg">{n.body}</p><p className="text-[12px] text-muted">{fmt(n.created_at)}</p></div>
                    <Button size="sm" variant="ghost" aria-label={t("ann.delete")} onClick={() => { if (confirm(t("ann.deleteConfirm"))) run(() => deleteAnnouncement(n.id) as Promise<R>); }}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-[14px] text-muted">{t("ann.none")}</p>}
          </Card>
        </>
      ) : null}

      {tab === "assign" ? (
        data.archived ? <Card className="p-6"><p className="text-[14px] text-muted">{t("archivedNoAssign")}</p></Card> : (
          <>
            <Card className="p-5 sm:p-6">
              <CardHeader title={t("assignT")} subtitle={t("assignB")} />
              <form className="space-y-3" onSubmit={(e) => {
                e.preventDefault();
                const withTime = f.kind === "task" || f.kind === "homework";
                run(() => createAssignment(data.id, { kind: f.kind, title: f.title, topic: f.topic, instructions: f.instructions, dueDate: f.dueDate || null, estimateMin: withTime && f.estimateMin ? Number(f.estimateMin) : null, deckId: f.kind === "deck" ? f.deckId || null : null, testId: f.kind === "test" ? f.testId || null : null }) as Promise<R>,
                  (d) => t("assigned", { n: (d as { delivered: number }).delivered }), () => setF({ ...f, title: "", topic: "", instructions: "", dueDate: "" }));
              }}>
                <div role="radiogroup" aria-label={t("kind")} className="flex flex-wrap gap-2">
                  {(["task", "homework", "deck", "test"] as const).map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={f.kind === k} onClick={() => setF({ ...f, kind: k })}
                      className={`h-9 rounded-full border px-4 text-[13px] ${f.kind === k ? "border-violet/50 bg-violet/12 font-medium text-fg" : "border-line text-fg-2 hover:border-line-strong"}`}>{t(`kinds.${k}`)}</button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label={t("aTitle")} htmlFor="as-title" className="lg:col-span-2"><Input id="as-title" required maxLength={120} placeholder={t(`aTitlePh.${f.kind}`)} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
                  <Field label={t("topic")} htmlFor="as-topic" hint={t("topicHint")}><Input id="as-topic" maxLength={60} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} /></Field>
                  <Field label={t("due")} htmlFor="as-due"><Input id="as-due" type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
                  {f.kind === "task" || f.kind === "homework" ? <Field label={t("estimate")} htmlFor="as-est"><Select id="as-est" value={f.estimateMin} onChange={(e) => setF({ ...f, estimateMin: e.target.value })}>{["15", "30", "45", "60", "90", "120"].map((m) => <option key={m} value={m}>{t("minutes", { n: Number(m) })}</option>)}</Select></Field> : null}
                  {f.kind === "deck" ? <Field label={t("deck")} htmlFor="as-deck">{options.decks.length ? <Select id="as-deck" value={f.deckId} onChange={(e) => setF({ ...f, deckId: e.target.value })}>{options.decks.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.cards})</option>)}</Select> : <p className="text-[13px] text-muted">{t("noDecks")} <Link href="/app/flashcards" className="text-violet-3 underline">{t("makeDeck")}</Link></p>}</Field> : null}
                  {f.kind === "test" ? <Field label={t("test")} htmlFor="as-test">{options.tests.length ? <Select id="as-test" value={f.testId} onChange={(e) => setF({ ...f, testId: e.target.value })}>{options.tests.map((x) => <option key={x.id} value={x.id}>{x.title} ({x.count})</option>)}</Select> : <p className="text-[13px] text-muted">{t("noTests")} <Link href="/app/study/tests" className="text-violet-3 underline">{t("makeTest")}</Link></p>}</Field> : null}
                </div>
                <Field label={t("instructions")} htmlFor="as-instr"><Textarea id="as-instr" rows={2} maxLength={1000} value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} /></Field>
                <p className="text-[12.5px] text-muted">{t(`kindHint.${f.kind}`)}</p>
                <Button type="submit" loading={pending} disabled={(f.kind === "deck" && !options.decks.length) || (f.kind === "test" && !options.tests.length)}>{t("assign")}</Button>
              </form>
            </Card>
            <Card className="mt-5 p-5 sm:p-6">
              <CardHeader title={t("assignmentsT", { n: data.assignments.length })} />
              {!data.assignments.length ? <p className="text-[14px] text-muted">{t("noAssignments")}</p> : (
                <ul className="divide-y divide-line">
                  {data.assignments.map((a) => {
                    const pa = st.perAssignment.find((x) => x.id === a.id);
                    return (
                      <li key={a.id} className="flex items-start gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-medium text-fg">{a.title}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted"><Pill tone={kindTone(a.kind)}>{t(`kinds.${a.kind}`)}</Pill>{a.topic ? <span>{a.topic}</span> : null}{a.due_date ? <span>{t("dueOn", { date: fmt(a.due_date) })}</span> : null}{pa && students.length ? <span>{t("stats.doneShort", { pct: pa.completion ?? 0 })}</span> : null}</p>
                        </div>
                        <Button size="sm" variant="ghost" aria-label={`${t("deleteA")}: ${a.title}`} onClick={() => { if (confirm(t("deleteAConfirm"))) run(() => deleteAssignment(a.id) as Promise<R>); }}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            <ClassTemplates classId={data.id} className={data.name} edu={edu} templates={templates} />
          </>
        )
      ) : null}

      {tab === "progress" ? (
        <>
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("stats.title")} subtitle={t("privacyTeacher")} action={<a href={exportHref} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] text-fg hover:border-violet/40" download><Download className="size-3.5" aria-hidden="true" />{t("stats.export")}</a>} />
            <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label={t("stats.filters")}>
              <Field label={t("stats.fAssignment")} htmlFor="f-a"><Select id="f-a" value={flt.assignment} onChange={(e) => setFlt({ ...flt, assignment: e.target.value })}><option value="">{t("stats.all")}</option>{data.assignments.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</Select></Field>
              <Field label={t("stats.fStudent")} htmlFor="f-s"><Select id="f-s" value={flt.student} onChange={(e) => setFlt({ ...flt, student: e.target.value })}><option value="">{t("stats.all")}</option>{students.map((s) => <option key={s.user_id} value={s.user_id}>{s.display_name}</option>)}</Select></Field>
              <Field label={t("stats.fFrom")} htmlFor="f-from"><Input id="f-from" type="date" value={flt.from} onChange={(e) => setFlt({ ...flt, from: e.target.value })} /></Field>
              <Field label={t("stats.fTo")} htmlFor="f-to"><Input id="f-to" type="date" value={flt.to} onChange={(e) => setFlt({ ...flt, to: e.target.value })} /></Field>
            </div>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <li className="rounded-xl border border-line p-3"><p className="text-[12.5px] text-muted">{t("stats.completion")}</p><p className="mt-1 font-display text-[22px] font-semibold text-fg" data-testid="st-completion">{pct(st.completion)}</p></li>
              <li className="rounded-xl border border-line p-3"><p className="text-[12.5px] text-muted">{t("stats.avg")}</p><p className="mt-1 font-display text-[22px] font-semibold text-fg" data-testid="st-avg">{pct(st.avgScore)}</p></li>
              <li className="rounded-xl border border-line p-3"><p className="text-[12.5px] text-muted">{t("stats.overdueStudents")}</p><p className={`mt-1 font-display text-[22px] font-semibold ${st.overdueList.length ? "text-z-orange" : "text-fg"}`}>{st.overdueList.length}</p></li>
              <li className="rounded-xl border border-line p-3"><p className="text-[12.5px] text-muted">{t("stats.hardest")}</p><p className="mt-1 truncate text-[15px] font-semibold text-fg" data-testid="st-hardest">{st.topics.find((x) => x.avgScore !== null)?.topic ?? "–"}</p></li>
            </ul>
            {st.trend.length > 1 ? (
              <div className="mt-4">
                <h3 className="mb-2 text-[13px] font-medium text-fg-2">{t("stats.trend")}</h3>
                <ol className="flex items-end gap-2 overflow-x-auto pb-1" aria-label={t("stats.trend")}>
                  {st.trend.map((w) => (
                    <li key={w.week} className="flex min-w-[44px] flex-col items-center gap-1 text-[11px] text-muted">
                      <span className="text-fg-2">{w.avg}%</span>
                      <span className="w-6 rounded-t bg-violet-2/80" style={{ height: `${Math.max(4, w.avg * 0.8)}px` }} aria-hidden="true" />
                      <span>{fmt(w.week)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </Card>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <CardHeader title={t("stats.topicsT")} subtitle={t("stats.topicsB")} />
              {st.topics.length ? (
                <ol className="space-y-2 text-[14px]">
                  {st.topics.slice(0, 6).map((x) => (
                    <li key={x.topic} className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate text-fg">{x.topic}</span><span className="shrink-0 text-fg-2">{t("stats.topicLine", { avg: pct(x.avgScore), done: pct(x.completion) })}</span></li>
                  ))}
                </ol>
              ) : <p className="text-[14px] text-muted">{t("noAssignments")}</p>}
            </Card>
            <Card className="p-5 sm:p-6">
              <CardHeader title={t("stats.overdueT")} />
              {st.overdueList.length ? (
                <ul className="space-y-1.5 text-[14px]" data-testid="overdue-list">
                  {st.overdueList.map((s) => <li key={s.user_id} className="flex justify-between gap-3"><span className="truncate text-fg">{s.name}</span><span className="text-z-orange">{t("stats.overdueN", { n: s.overdue })}</span></li>)}
                </ul>
              ) : <p className="text-[14px] text-muted">{t("stats.noOverdue")}</p>}
            </Card>
          </div>

          <Card className="mt-5 p-5 sm:p-6">
            <CardHeader title={t("progressT")} />
            {!st.assignments.length || !st.students.length ? <p className="text-[14px] text-muted">{!students.length ? t("noStudents") : t("noAssignments")}</p> : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[520px] border-separate border-spacing-0 text-[13px]">
                  <thead>
                    <tr>
                      <th scope="col" className="sticky left-0 bg-ink-900 px-2 py-2 text-left font-medium text-muted">{t("student")}</th>
                      {st.assignments.map((a) => <th key={a.id} scope="col" className="max-w-[160px] px-2 py-2 text-left font-medium text-fg-2"><span className="line-clamp-2">{a.title}</span></th>)}
                      <th scope="col" className="px-2 py-2 text-left font-medium text-muted">{t("stats.completion")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {st.students.map((s) => (
                      <tr key={s.user_id}>
                        <th scope="row" className="sticky left-0 border-t border-line bg-ink-900 px-2 py-2 text-left font-medium text-fg">{s.display_name}</th>
                        {st.assignments.map((a) => { const x = cellText(a as A, s.user_id); return <td key={a.id} className={`border-t border-line px-2 py-2 ${x.c.done ? "text-z-green" : x.c.overdue ? "text-z-orange" : "text-fg-2"}`}>{x.text}</td>; })}
                        <td className="border-t border-line px-2 py-2 text-fg">{pct(st.perStudent.find((p) => p.user_id === s.user_id)?.completion ?? null)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-5 p-5 sm:p-6" aria-labelledby="review-h">
            <CardHeader id="review-h" title={t("fb.title")} subtitle={reviewA ? reviewA.title : t("fb.pick")} />
            {reviewA ? (
              students.length ? (
                <ul className="divide-y divide-line">
                  {(flt.student ? students.filter((s) => s.user_id === flt.student) : students).map((s) => (
                    <FeedbackRow key={`${reviewA.id}:${s.user_id}`} a={reviewA} s={s} sub={data.submissions.find((x) => x.assignment_id === reviewA.id && x.user_id === s.user_id)}
                      onSaved={(r) => { if (!r.ok) setMsg({ tone: "error", text: r.error }); else { setMsg({ tone: "success", text: t("fb.saved", { name: s.display_name }) }); router.refresh(); } }} />
                  ))}
                </ul>
              ) : <p className="text-[14px] text-muted">{t("noStudents")}</p>
            ) : null}
          </Card>
        </>
      ) : null}

      {tab === "students" ? (
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("studentsT", { n: students.length })} />
          {!students.length ? <p className="text-[14px] text-muted">{t("noStudents")}</p> : (
            <ul className="divide-y divide-line">
              {students.map((s) => {
                const ps = st.perStudent.find((p) => p.user_id === s.user_id);
                return (
                  <li key={s.user_id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-fg">{s.display_name}</span><span className="text-[12.5px] text-muted">@{s.username}{ps ? ` · ${t("stats.studentLine", { done: pct(ps.completion), avg: pct(ps.avgScore), overdue: ps.overdue })}` : ""}</span></span>
                    <Button size="sm" variant="ghost" onClick={() => { if (confirm(t("removeConfirm", { name: s.display_name }))) run(() => removeMember(data.id, s.user_id) as Promise<R>); }}>{t("remove")}</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}
    </>
  );
}
