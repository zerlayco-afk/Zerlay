"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert, Button, Card, CardHeader, Field, Input, Select, Toggle } from "@/components/app/ui";
import { applyClassTemplate, saveClassTemplate } from "@/lib/actions/schools";

export type TemplateOption = { id: string; name: string; mine: boolean; owner: string; count: number };
type R = { ok: true; data: unknown } | { ok: false; error: string };

/** Class templates (ZERLAY EDU): apply a saved set of tasks and homework, or save this class as a template. */
export function ClassTemplates({ classId, className, edu, templates }: { classId: string; className: string; edu: boolean; templates: TemplateOption[] }) {
  const t = useTranslations("school");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pick, setPick] = useState(templates[0]?.id ?? "");
  const [name, setName] = useState(className);
  const [shared, setShared] = useState(true);
  const run = (fn: () => Promise<R>, ok: (d: unknown) => string) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? { tone: "success", text: ok(r.data) } : { tone: "error", text: r.error });
    if (r.ok) router.refresh();
  });

  return (
    <Card className="mt-5 p-5 sm:p-6" aria-labelledby="tpl-t">
      <CardHeader id="tpl-t" title={t("tplT")} subtitle={edu ? t("tplClassB") : undefined} />
      {!edu ? (
        <p className="text-[14px] text-fg-2">{t("tplLocked")} <Link href="/app/school" className="text-violet-3 underline">{t("tplLockedLink")}</Link></p>
      ) : (
        <>
          {msg ? <div className="mb-3"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}
          <div className="grid gap-5 lg:grid-cols-2">
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (!pick) return; if (!confirm(t("applyConfirm"))) return; run(() => applyClassTemplate(pick, classId) as Promise<R>, (d) => t("applied", { n: (d as { added: number }).added })); }}>
              <h3 className="text-[13.5px] font-semibold text-fg">{t("applyT")}</h3>
              {templates.length ? (
                <>
                  <Field label={t("tplPick")} htmlFor="tpl-pick">
                    <Select id="tpl-pick" value={pick} onChange={(e) => setPick(e.target.value)}>
                      {templates.map((x) => <option key={x.id} value={x.id}>{x.name} ({t("tplItems", { n: x.count })}){x.mine ? "" : ` · ${x.owner}`}</option>)}
                    </Select>
                  </Field>
                  <Button type="submit" size="sm" loading={pending}>{t("apply")}</Button>
                </>
              ) : <p className="text-[13.5px] text-muted">{t("tplNoneYet")}</p>}
            </form>
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => saveClassTemplate(classId, { name, shared }) as Promise<R>, (d) => { const r = d as { saved: number; skipped: number }; return r.skipped ? t("savedSkipped", { n: r.saved, skipped: r.skipped }) : t("saved", { n: r.saved }); }); }}>
              <h3 className="text-[13.5px] font-semibold text-fg">{t("saveT")}</h3>
              <Field label={t("tplName")} htmlFor="tpl-name"><Input id="tpl-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Toggle checked={shared} onChange={setShared} label={t("tplShare")} description={t("tplShareB")} />
              <Button type="submit" size="sm" variant="secondary" loading={pending} disabled={!name.trim()}>{t("saveTpl")}</Button>
              <p className="text-[12.5px] text-muted">{t("saveNote")}</p>
            </form>
          </div>
        </>
      )}
    </Card>
  );
}
