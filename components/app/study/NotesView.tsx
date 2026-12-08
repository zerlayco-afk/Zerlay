"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { NotebookPen } from "lucide-react";
import { Alert, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Textarea } from "@/components/app/ui";
import { PdfPicker } from "./PdfPicker";
import { PlanLock } from "@/components/app/PlanLock";
import { createNotes } from "@/lib/actions/study";
import { AiStatus, SourceBadge } from "./AiBadge";

export function NotesView({ notes, ai, demo, pdf = true }: { notes: { id: string; title: string; summary: string; source: "ai" | "offline" }[]; ai: boolean; demo: boolean; pdf?: boolean }) {
  const t = useTranslations("study.notes");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <AiStatus ai={ai} demo={demo} />
      <Card className="p-5 sm:p-6">
        <CardHeader title={t("newT")} subtitle={ai && !demo ? t("newAi") : t("newOffline")} />
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => { setError(null); const r = await createNotes({ title, text }); if (!r.ok) { setError(r.error); return; } router.push(`/app/study/notes/${r.data.id}`); }); }}>
          <Field label={t("name")} htmlFor="n-title"><Input id="n-title" maxLength={120} placeholder={t("namePh")} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label={t("text")} htmlFor="n-text" hint={t("textHint", { n: text.length })}><Textarea id="n-text" rows={8} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          {pdf ? <PdfPicker id="n-pdf" onText={(x) => setText(x.slice(0, 20000))} /> : <PlanLock plan="Gold" />}
          {error ? <Alert tone="error">{error}</Alert> : null}
          <Button type="submit" loading={pending} disabled={text.trim().length < 80}>{pending ? t("making") : t("make")}</Button>
        </form>
      </Card>
      <Card className="mt-5 p-5 sm:p-6">
        <CardHeader title={t("yours")} />
        {notes.length === 0 ? <EmptyState icon={<NotebookPen className="size-6" aria-hidden="true" />} title={t("emptyT")} body={t("emptyB")} /> : (
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className="py-3">
                <Link href={`/app/study/notes/${n.id}`} className="block hover:underline">
                  <p className="flex flex-wrap items-center gap-2 text-[14px] font-medium text-fg">{n.title} <SourceBadge source={n.source} /></p>
                  <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
