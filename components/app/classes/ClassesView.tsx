"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, School } from "lucide-react";
import { Alert, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Pill } from "@/components/app/ui";
import { createClass, joinClass } from "@/lib/actions/classes";

type Teaching = { id: string; name: string; subject: string; code: string; joining_open: boolean; archived: boolean; students: number; pending: number; assignments: number };
type Enrolled = { id: string; name: string; subject: string; teacher: string; status: "pending" | "active"; archived: boolean; open: number };

type Edu = { school: string | null; active: boolean; maxClasses: number; maxStudents: number };

export function ClassesView({ teaching, enrolled, demo, teacher, edu }: { teaching: Teaching[]; enrolled: Enrolled[]; demo: boolean; teacher: boolean; edu: Edu | null }) {
  const t = useTranslations("classes");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [code, setCode] = useState("");
  const [f, setF] = useState({ name: "", subject: "" });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {msg ? <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("joinT")} subtitle={t("joinB")} />
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await joinClass(code); if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; } setMsg({ tone: "success", text: t("requested", { name: r.data.name }) }); setCode(""); router.refresh(); }); }}>
            <Field label={t("code")} htmlFor="cl-code" className="flex-1"><Input id="cl-code" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} className="font-mono tracking-[0.3em]" disabled={demo} /></Field>
            <Button type="submit" loading={pending} disabled={demo || code.replace(/\s/g, "").length !== 6}>{t("join")}</Button>
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("createT")} subtitle={t("createB")} />
          {teacher ? (
            <form className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await createClass(f); if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; } router.push(`/app/classes/${r.data.id}`); }); }}>
              <Field label={t("name")} htmlFor="cl-name"><Input id="cl-name" required maxLength={80} placeholder={t("namePh")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} disabled={demo} /></Field>
              <Field label={t("subject")} htmlFor="cl-subject"><Input id="cl-subject" maxLength={60} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} disabled={demo} /></Field>
              <Button type="submit" loading={pending} disabled={demo}>{t("create")}</Button>
            </form>
          ) : (
            <p className="text-[14px] text-muted">{t("teacherOnly")} <Link href="/app/settings#account-type" className="text-violet-3 underline">{t("switchType")}</Link></p>
          )}
        </Card>
      </div>
      {demo ? <p className="mt-3 text-[13px] text-muted">{t("demo")}</p> : null}
      {edu ? (
        <Link href="/app/school" data-testid="edu-banner" className="mt-5 flex items-center gap-3 rounded-2xl border border-violet/30 bg-violet/[0.06] px-4 py-3 transition-colors hover:border-violet/50">
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-fg">ZERLAY EDU{edu.school ? ` · ${edu.school}` : ""}</span>
            <span className="block text-[13px] text-fg-2">{edu.active ? t("eduOn", { classes: edu.maxClasses, students: edu.maxStudents }) : edu.school ? t("eduEnded", { classes: edu.maxClasses, students: edu.maxStudents }) : t("eduOff", { classes: edu.maxClasses, students: edu.maxStudents })}</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-violet-3" aria-hidden="true" />
        </Link>
      ) : null}

      {teaching.length === 0 && enrolled.length === 0 ? (
        <div className="mt-6"><EmptyState icon={<School className="size-6" aria-hidden="true" />} title={t("emptyT")} body={t("emptyB")} /></div>
      ) : null}
      {teaching.length ? (
        <section className="mt-6" aria-labelledby="h-teach">
          <h2 id="h-teach" className="mb-3 text-[15px] font-semibold text-fg">{t("teaching")}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {teaching.map((c) => (
              <li key={c.id}>
                <Link href={`/app/classes/${c.id}`} className="block h-full rounded-2xl border border-line bg-ink-900 p-5 transition-colors hover:border-violet/40">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-[15px] font-semibold text-fg">{c.name}</p>
                    {c.archived ? <Pill>{t("archived")}</Pill> : c.pending ? <Pill tone="orange">{t("pendingN", { n: c.pending })}</Pill> : null}
                  </div>
                  {c.subject ? <p className="text-[13px] text-muted">{c.subject}</p> : null}
                  <p className="mt-3 text-[13px] text-fg-2">{t("teachMeta", { students: c.students, assignments: c.assignments })}</p>
                  <p className="mt-1 font-mono text-[13px] tracking-[0.25em] text-muted">{c.code}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {enrolled.length ? (
        <section className="mt-6" aria-labelledby="h-enrolled">
          <h2 id="h-enrolled" className="mb-3 text-[15px] font-semibold text-fg">{t("enrolled")}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {enrolled.map((c) => (
              <li key={c.id}>
                <Link href={`/app/classes/${c.id}`} className="block h-full rounded-2xl border border-line bg-ink-900 p-5 transition-colors hover:border-violet/40">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-[15px] font-semibold text-fg">{c.name}</p>
                    {c.status === "pending" ? <Pill tone="orange">{t("waiting")}</Pill> : c.archived ? <Pill>{t("archived")}</Pill> : c.open ? <Pill tone="violet">{t("openN", { n: c.open })}</Pill> : null}
                  </div>
                  <p className="text-[13px] text-muted">{t("teacher", { name: c.teacher })}{c.subject ? ` · ${c.subject}` : ""}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
