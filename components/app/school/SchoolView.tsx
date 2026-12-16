"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check, Copy, Download, GraduationCap, Trash2, X } from "lucide-react";
import { Alert, Button, Card, CardHeader, Field, Input, PageHeader, Pill, Toggle } from "@/components/app/ui";
import { fmtDay } from "@/lib/i18n/locale";
import {
  createSchool, deleteClassTemplate, joinSchool, leaveSchool, newSchoolInvite, removeSchoolTeacher, renameSchool, setTemplateShared,
} from "@/lib/actions/schools";

type School = {
  id: string; name: string; role: "owner" | "teacher"; invite_code: string | null; owner: string;
  trial_ends_at: string; active_until: string; active: boolean; on_trial: boolean; teachers: number;
};
type Teacher = { user_id: string; display_name: string; username: string; role: "owner" | "teacher"; classes: number };
type Row = {
  class_id: string; class_name: string; subject: string; teacher: string; students: number; assignments: number;
  tasks_total: number; tasks_done: number; hw_expected: number; hw_submitted: number; avg_test: number | null; focus_min_30: number;
};
type Tpl = { id: string; name: string; subject: string; shared: boolean; mine: boolean; owner: string; count: number };
type Limits = { free: { maxClasses: number; maxStudents: number }; edu: { maxClasses: number; maxStudents: number }; trialDays: number };
type R = { ok: true; data: unknown } | { ok: false; error: string };

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);

export function SchoolView({ data, me, teacher, demo, trialUsed, limits, email, tz }: {
  data: { school: School | null; teachers: Teacher[]; report: Row[]; templates: Tpl[] };
  me: string; teacher: boolean; demo: boolean; trialUsed: boolean; limits: Limits; email: string; tz: string;
}) {
  const t = useTranslations("school");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [rename, setRename] = useState(data.school?.name ?? "");
  const [copied, setCopied] = useState(false);
  const run = (fn: () => Promise<R>, ok?: (d: unknown) => string) => start(async () => {
    const r = await fn();
    if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
    setMsg(ok ? { tone: "success", text: ok(r.data) } : null);
    router.refresh();
  });
  const day = (v: string) => fmtDay(v, locale, { year: true }, tz);
  const s = data.school;
  const owner = s?.role === "owner";

  const header = <PageHeader title={t("title")} subtitle={t("subtitle")} />;
  const alert = msg ? <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null;
  const included = (
    <ul className="mt-3 space-y-2 text-[13.5px]">
      {[t("inc.limits", { classes: limits.edu.maxClasses, students: limits.edu.maxStudents }), t("inc.teachers"), t("inc.report"), t("inc.templates")].map((x) => (
        <li key={x} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" /><span className="text-fg-2">{x}</span></li>
      ))}
    </ul>
  );

  if (!teacher) {
    return (
      <>
        {header}
        <Card className="p-5 sm:p-6">
          <p className="text-[14px] text-fg-2">{t("teacherOnly")} <Link href="/app/settings#account-type" className="text-violet-3 underline">{t("switchType")}</Link></p>
        </Card>
      </>
    );
  }

  if (!s) {
    return (
      <>
        {header}
        {alert}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("startT", { days: limits.trialDays })} subtitle={t("startB", { classes: limits.free.maxClasses, students: limits.free.maxStudents })} />
            {included}
            {trialUsed ? <p className="mt-4 text-[13.5px] text-muted">{t("trialUsed")}</p> : (
              <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => createSchool(name) as Promise<R>, () => t("created", { days: limits.trialDays })); }}>
                <Field label={t("schoolName")} htmlFor="sc-name" className="min-w-[200px] flex-1"><Input id="sc-name" required minLength={2} maxLength={100} placeholder={t("schoolNamePh")} value={name} onChange={(e) => setName(e.target.value)} disabled={demo} /></Field>
                <Button type="submit" loading={pending} disabled={demo || name.trim().length < 2}>{t("start")}</Button>
              </form>
            )}
            <p className="mt-3 text-[12.5px] text-muted">{t("noCard")}</p>
          </Card>
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("joinT")} subtitle={t("joinB")} />
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => joinSchool(code) as Promise<R>, (d) => t("joined", { name: (d as { name: string }).name })); }}>
              <Field label={t("invite")} htmlFor="sc-code" className="min-w-[180px] flex-1"><Input id="sc-code" autoComplete="off" maxLength={9} placeholder="ABCD2345" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} className="font-mono tracking-[0.25em]" disabled={demo} /></Field>
              <Button type="submit" variant="secondary" loading={pending} disabled={demo || code.replace(/-/g, "").length !== 8}>{t("join")}</Button>
            </form>
          </Card>
        </div>
        {demo ? <p className="mt-3 text-[13px] text-muted">{t("demo")}</p> : null}
      </>
    );
  }

  const totals = data.report.reduce((a, r) => ({ students: a.students + r.students, done: a.done + r.tasks_done, total: a.total + r.tasks_total, sub: a.sub + r.hw_submitted, exp: a.exp + r.hw_expected, focus: a.focus + r.focus_min_30 }), { students: 0, done: 0, total: 0, sub: 0, exp: 0, focus: 0 });
  const mine = data.templates.filter((x) => x.mine), shared = data.templates.filter((x) => !x.mine);

  return (
    <>
      {header}
      {alert}
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card className="p-5 sm:p-6" aria-labelledby="sc-status">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="sc-status" className="break-words text-[17px] font-semibold text-fg">{s.name}</h2>
              <p className="text-[13px] text-muted">{owner ? t("youOwn") : t("ownedBy", { name: s.owner })} · {t("teachersN", { n: s.teachers })}</p>
            </div>
            {!s.active ? <Pill tone="orange">{t("ended")}</Pill> : s.on_trial ? <Pill tone="violet">{t("trial")}</Pill> : <Pill tone="green">{t("active")}</Pill>}
          </div>
          <p className="mt-3 text-[14px] text-fg-2" data-testid="edu-status">
            {!s.active ? t("endedB", { date: day(s.active_until), classes: limits.free.maxClasses, students: limits.free.maxStudents })
              : s.on_trial ? t("trialB", { date: day(s.active_until) }) : t("activeB", { date: day(s.active_until) })}
          </p>
          {s.active ? <p className="mt-1 text-[13px] text-muted">{t("limitsNow", { classes: limits.edu.maxClasses, students: limits.edu.maxStudents })}</p> : null}
          {owner ? <p className="mt-3 text-[13px] text-muted">{t("continue")} <a href={`mailto:${email}?subject=ZERLAY%20EDU`} className="text-violet-3 underline">{email}</a></p> : null}
          {owner ? (
            <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => renameSchool(rename) as Promise<R>, () => t("renamed")); }}>
              <Field label={t("schoolName")} htmlFor="sc-rename" className="min-w-[200px] flex-1"><Input id="sc-rename" required minLength={2} maxLength={100} value={rename} onChange={(e) => setRename(e.target.value)} /></Field>
              <Button type="submit" size="sm" variant="secondary" loading={pending} disabled={rename.trim() === s.name || rename.trim().length < 2}>{t("save")}</Button>
            </form>
          ) : (
            <Button className="mt-4" size="sm" variant="secondary" onClick={() => { if (confirm(t("leaveConfirm"))) run(() => leaveSchool() as Promise<R>); }}>{t("leave")}</Button>
          )}
        </Card>

        {owner && s.invite_code ? (
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("inviteT")} subtitle={t("inviteB")} />
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-mono text-[26px] font-semibold tracking-[0.25em] text-fg" data-testid="school-code">{s.invite_code}</p>
              <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(s.invite_code!).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}>
                {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}{copied ? t("copied") : t("copy")}
              </Button>
            </div>
            <Button className="mt-3" size="sm" variant="ghost" onClick={() => { if (confirm(t("newCodeConfirm"))) run(() => newSchoolInvite() as Promise<R>, () => t("newCodeDone")); }}>{t("newCode")}</Button>
          </Card>
        ) : null}
      </div>

      <Card className="mt-5 p-5 sm:p-6">
        <CardHeader title={t("teachersT", { n: data.teachers.length })} />
        <ul className="divide-y divide-line">
          {data.teachers.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium text-fg">{m.display_name}{m.user_id === me ? ` (${t("you")})` : ""}</span>
                <span className="text-[12.5px] text-muted">@{m.username} · {t("classesN", { n: m.classes })}</span>
              </span>
              {m.role === "owner" ? <Pill tone="violet">{t("owner")}</Pill> : owner ? (
                <Button size="sm" variant="ghost" aria-label={`${t("remove")}: ${m.display_name}`} onClick={() => { if (confirm(t("removeConfirm", { name: m.display_name }))) run(() => removeSchoolTeacher(m.user_id) as Promise<R>); }}><X className="size-3.5" aria-hidden="true" /></Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>

      {owner ? (
        <Card className="mt-5 p-5 sm:p-6" aria-labelledby="sc-report">
          <CardHeader id="sc-report" title={t("reportT")} subtitle={t("reportB")}
            action={data.report.length ? <a href="/app/school/export" download className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] text-fg hover:border-violet/40"><Download className="size-3.5" aria-hidden="true" />{t("export")}</a> : undefined} />
          {!data.report.length ? <p className="text-[14px] text-muted">{t("noClasses")}</p> : (
            <>
              <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[[t("r.classes"), data.report.length], [t("r.students"), totals.students], [t("r.tasksDone"), pct(totals.done, totals.total) === null ? "–" : `${pct(totals.done, totals.total)}%`], [t("r.focus"), totals.focus]].map(([l, v]) => (
                  <div key={l as string} className="rounded-xl border border-line px-3 py-2"><dt className="text-[12px] text-muted">{l}</dt><dd className="text-[18px] font-semibold tabular-nums text-fg">{v}</dd></div>
                ))}
              </dl>
              <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
                <table className="w-full min-w-[640px] text-left text-[13px]" data-testid="school-report">
                  <thead className="text-[12px] text-muted">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-2 pr-3 font-medium">{t("r.class")}</th>
                      <th scope="col" className="py-2 pr-3 font-medium">{t("r.teacher")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("r.students")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("r.tasksDone")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("r.homework")}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">{t("r.tests")}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t("r.focus")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.report.map((r) => {
                      const td = pct(r.tasks_done, r.tasks_total), hw = pct(r.hw_submitted, r.hw_expected);
                      return (
                        <tr key={r.class_id}>
                          <td className="py-2 pr-3"><span className="font-medium text-fg">{r.class_name}</span>{r.subject ? <span className="block text-[12px] text-muted">{r.subject}</span> : null}</td>
                          <td className="py-2 pr-3 text-fg-2">{r.teacher}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{r.students}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{td === null ? "–" : `${td}%`}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{hw === null ? "–" : `${hw}%`}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{r.avg_test === null ? "–" : `${r.avg_test}%`}</td>
                          <td className="py-2 text-right tabular-nums">{r.focus_min_30}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[12.5px] text-muted">{t("reportNote")}</p>
            </>
          )}
        </Card>
      ) : null}

      <Card className="mt-5 p-5 sm:p-6" aria-labelledby="sc-tpl">
        <CardHeader id="sc-tpl" title={t("tplT")} subtitle={t("tplB")} />
        {!mine.length && !shared.length ? <p className="text-[14px] text-muted">{t("tplNone")}</p> : null}
        {mine.length ? (
          <ul className="divide-y divide-line">
            {mine.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 py-2.5">
                <span className="min-w-0 basis-full sm:basis-auto sm:flex-1"><span className="block truncate text-[14px] font-medium text-fg">{x.name}</span><span className="text-[12.5px] text-muted">{t("tplItems", { n: x.count })}{x.subject ? ` · ${x.subject}` : ""}</span></span>
                <div className="min-w-0 flex-1 whitespace-nowrap sm:flex-none"><Toggle checked={x.shared} disabled={pending || !s.active} onChange={(v) => run(() => setTemplateShared(x.id, v) as Promise<R>)} label={t("tplShare")} /></div>
                <Button size="sm" variant="ghost" aria-label={`${t("tplDelete")}: ${x.name}`} onClick={() => { if (confirm(t("tplDeleteConfirm"))) run(() => deleteClassTemplate(x.id) as Promise<R>); }}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
              </li>
            ))}
          </ul>
        ) : null}
        {shared.length ? (
          <>
            <h3 className="mt-4 text-[13px] font-semibold text-fg">{t("tplShared")}</h3>
            <ul className="divide-y divide-line">
              {shared.map((x) => (
                <li key={x.id} className="py-2.5"><span className="block truncate text-[14px] font-medium text-fg">{x.name}</span><span className="text-[12.5px] text-muted">{t("tplBy", { name: x.owner })} · {t("tplItems", { n: x.count })}</span></li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="mt-3 flex items-center gap-1.5 text-[12.5px] text-muted"><GraduationCap className="size-3.5 shrink-0" aria-hidden="true" />{t("tplHow")} <Link href="/app/classes" className="text-violet-3 underline">{t("toClasses")}</Link></p>
      </Card>
    </>
  );
}
