"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Flame, Layers, Plus } from "lucide-react";
import { Alert, Button, ButtonLink, Card, EmptyState, Field, Input, PageHeader, ProgressBar } from "@/components/app/ui";
import { createDeck } from "@/lib/actions/flashcards";

type Deck = { id: string; title: string; subject: string; total: number; due: number; mastered: number };

export function DecksView({ decks, today, week, streak }: { decks: Deck[]; today: number; week: number; streak: number }) {
  const t = useTranslations("cards");
  const router = useRouter();
  const [open, setOpen] = useState(decks.length === 0);
  const [form, setForm] = useState({ title: "", subject: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const due = decks.reduce((a, d) => a + d.due, 0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await createDeck(form);
      if (!r.ok) { setError(r.error); return; }
      router.push(`/app/flashcards/${r.data.id}`);
    });
  };

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")}
        actions={<>
          {due > 0 ? <ButtonLink href="/app/flashcards/review">{t("reviewAll", { n: due })}</ButtonLink> : null}
          <Button variant="secondary" onClick={() => setOpen((v) => !v)} aria-expanded={open}><Plus className="size-4" aria-hidden="true" />{t("newDeck")}</Button>
        </>} />

      <div className="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted" aria-live="polite">
        <span>{t("statsToday", { n: today })}</span>
        <span>{t("statsWeek", { n: week })}</span>
        {streak > 0 ? <span className="inline-flex items-center gap-1 text-z-orange"><Flame className="size-3.5" aria-hidden="true" />{t("statsStreak", { n: streak })}</span> : null}
      </div>

      {open ? (
        <Card className="mb-5 p-5 sm:p-6">
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
            <Field label={t("deckName")} htmlFor="deck-title"><Input id="deck-title" required maxLength={80} placeholder={t("deckNamePh")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label={t("subject")} htmlFor="deck-subject"><Input id="deck-subject" maxLength={60} placeholder={t("subjectPh")} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
            <Button type="submit" loading={pending}>{t("create")}</Button>
          </form>
          {error ? <div className="mt-3"><Alert tone="error">{error}</Alert></div> : null}
        </Card>
      ) : null}

      {decks.length === 0 ? (
        <EmptyState icon={<Layers className="size-6" aria-hidden="true" />} title={t("emptyT")} body={t("emptyB")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {decks.map((d) => (
            <li key={d.id}>
              <Link href={`/app/flashcards/${d.id}`} className="block h-full rounded-2xl border border-line bg-ink-900 p-5 transition hover:border-line-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet/25">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold text-fg">{d.title}</h2>
                    {d.subject ? <p className="mt-0.5 truncate text-[12.5px] text-muted">{d.subject}</p> : null}
                  </div>
                  {d.due > 0 ? <span className="shrink-0 rounded-full bg-violet/12 px-2 py-0.5 text-[11px] font-medium text-violet-3">{d.due}</span> : null}
                </div>
                <ProgressBar className="mt-4" value={d.total ? Math.round((d.mastered / d.total) * 100) : 0} tone="green" label={t("deckCounts", { total: d.total, due: d.due, mastered: d.mastered })} />
                <p className="mt-2 text-[12.5px] text-muted">{t("deckCounts", { total: d.total, due: d.due, mastered: d.mastered })}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
