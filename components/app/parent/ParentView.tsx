"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { CalendarClock, ShieldCheck } from "lucide-react";
import { Alert, Button, Card, CardHeader, Field, Input, PageHeader } from "@/components/app/ui";
import { acceptParentCode, revokeParentLink } from "@/lib/actions/parents";

type Student = {
  linkId: string; name: string; today: string; active: number;
  days: { day: string; focus: number; reviews: number; tasks: number }[];
  assign: { total: number; done: number; overdue: number };
  deadlines: { title: string; class_name: string; due_date: string; done: boolean }[];
  exams: { title: string; exam_date: string }[];
  week: { focus: number; tasks: number; tests: number; avg: number | null };
};

export function ParentView({ students, waiting, demo }: { students: Student[]; waiting: { id: string; name: string }[]; demo: boolean }) {
  const t = useTranslations("parent");
  const locale = useLocale();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const date = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const submit = () => start(async () => {
    setMsg(null);
    const r = await acceptParentCode(code);
    if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
    setCode(""); setMsg({ tone: "success", text: t("sent") }); router.refresh();
  });
  const remove = (id: string, name: string) => { if (confirm(t("removeConfirm", { name }))) start(async () => { await revokeParentLink(id); router.refresh(); }); };

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.6fr]">
        <div className={`space-y-5 ${students.length ? "order-2 lg:order-1" : ""}`}>
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("joinT")} subtitle={t("joinB")} />
            {msg ? <div className="mb-3"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <Field label={t("code")} htmlFor="p-code" className="min-w-0 flex-1">
                <Input id="p-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} autoComplete="off" placeholder="ABCD2345" className="font-mono tracking-[0.15em]" disabled={demo} />
              </Field>
              <Button type="submit" loading={pending} disabled={demo || code.replace(/[\s-]/g, "").length !== 8}>{t("link")}</Button>
            </form>
            {waiting.length ? <ul className="mt-3 space-y-1 text-[13px] text-muted" data-testid="parent-waiting">{waiting.map((w) => <li key={w.id}>{t("waiting", { name: w.name })}</li>)}</ul> : null}
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-fg"><ShieldCheck className="size-4 text-z-green" aria-hidden="true" />{t("privacyT")}</h2>
            <p className="text-[13px] text-fg-2">{t("privacyB")}</p>
          </Card>
        </div>
        <div className={`space-y-5 ${students.length ? "order-1 lg:order-2" : ""}`}>
          {students.length === 0 ? <Card className="p-6 text-center text-[14px] text-muted">{t("none")}</Card> : students.map((s) => (
            <Card key={s.linkId} className="p-5 sm:p-6" data-testid="parent-student">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[17px] font-semibold text-fg">{s.name}</h2>
                <Button size="sm" variant="ghost" onClick={() => remove(s.linkId, s.name)}>{t("remove")}</Button>
              </div>
              <section aria-label={t("consistency")}>
                <p className="mb-1.5 text-[13px] font-medium text-fg">{t("consistency")} <span className="font-normal text-muted" data-testid="p-active">{t("activeDays", { n: s.active })}</span></p>
                <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1" role="img" aria-label={t("activeDays", { n: s.active })}>
                  {s.days.map((d) => {
                    const lvl = d.focus >= 60 ? 3 : d.focus >= 20 || d.reviews >= 20 ? 2 : d.focus || d.reviews || d.tasks ? 1 : 0;
                    return <span key={d.day} title={`${date(d.day)}: ${t("dayTip", { focus: d.focus, reviews: d.reviews, tasks: d.tasks })}`} className={`h-6 rounded-[5px] ${["bg-fg/[0.06]", "bg-z-green/30", "bg-z-green/60", "bg-z-green"][lvl]}`} />;
                  })}
                </div>
              </section>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="p-week">
                {[[t("wFocus"), t("min", { n: s.week.focus })], [t("wTasks"), String(s.week.tasks)], [t("wTests"), String(s.week.tests)], [t("wAvg"), s.week.avg === null ? "–" : `${s.week.avg}%`]].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-line px-3 py-2.5"><dt className="text-[12px] text-muted">{k}</dt><dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-fg">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-4 text-[13.5px] text-fg-2" data-testid="p-assign">{s.assign.total ? t("assign", { done: s.assign.done, total: s.assign.total }) : t("noAssign")}{s.assign.overdue ? <span className="ml-1 text-z-orange">{t("overdue", { n: s.assign.overdue })}</span> : null}</p>
              <h3 className="mt-4 mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-fg"><CalendarClock className="size-3.5" aria-hidden="true" />{t("deadlines")}</h3>
              {s.deadlines.length || s.exams.length ? (
                <ul className="space-y-1 text-[13.5px]" data-testid="p-deadlines">
                  {s.exams.map((e) => <li key={e.title + e.exam_date} className="flex justify-between gap-3"><span className="min-w-0 truncate text-fg">{t("exam", { title: e.title })}</span><span className="shrink-0 text-muted">{date(e.exam_date)}</span></li>)}
                  {s.deadlines.map((d) => <li key={d.title + d.due_date} className="flex justify-between gap-3"><span className={`min-w-0 truncate ${d.done ? "text-muted line-through" : "text-fg"}`}>{d.title} <span className="text-muted">· {d.class_name}</span></span><span className="shrink-0 text-muted">{date(d.due_date)}</span></li>)}
                </ul>
              ) : <p className="text-[13.5px] text-muted">{t("noDeadlines")}</p>}
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
