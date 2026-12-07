"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { Alert, Button, ButtonLink, Card, CardHeader, Field, Input, PageHeader, Pill, Textarea, type PillTone } from "@/components/app/ui";
import { addCard, addCardsBulk, deleteCard, deleteDeck, updateCard, updateDeck } from "@/lib/actions/flashcards";

type CardRow = { id: string; front: string; back: string; status: "new" | "learning" | "review" | "mastered"; dueAt: string; due: boolean };
const TONE: Record<CardRow["status"], PillTone> = { new: "blue", learning: "orange", review: "violet", mastered: "green" };

export function DeckView({ deck, cards }: { deck: { id: string; title: string; subject: string }; cards: CardRow[] }) {
  const t = useTranslations("cards");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [card, setCard] = useState({ front: "", back: "" });
  const [bulk, setBulk] = useState("");
  const [editing, setEditing] = useState<{ id: string; front: string; back: string } | null>(null);
  const [renaming, setRenaming] = useState<{ title: string; subject: string } | null>(null);
  const due = cards.filter((c) => c.due).length;

  const run = (fn: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, ok?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
      setMsg(ok ? { tone: "success", text: ok } : null);
      after?.();
      router.refresh();
    });

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });

  return (
    <>
      <Link href="/app/flashcards" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{t("backAll")}</Link>
      {renaming ? (
        <Card className="mb-6 p-5">
          <form className="grid gap-3 sm:grid-cols-[1fr_200px_auto_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); run(() => updateDeck(deck.id, renaming), t("saved"), () => setRenaming(null)); }}>
            <Field label={t("deckName")} htmlFor="rn-title"><Input id="rn-title" required maxLength={80} value={renaming.title} onChange={(e) => setRenaming({ ...renaming, title: e.target.value })} /></Field>
            <Field label={t("subject")} htmlFor="rn-subject"><Input id="rn-subject" maxLength={60} value={renaming.subject} onChange={(e) => setRenaming({ ...renaming, subject: e.target.value })} /></Field>
            <Button type="submit" loading={pending}>{t("save")}</Button>
            <Button variant="ghost" onClick={() => setRenaming(null)}>{t("cancel")}</Button>
          </form>
        </Card>
      ) : (
        <PageHeader title={deck.title} subtitle={deck.subject || undefined}
          actions={<>
            {due > 0 ? <ButtonLink href={`/app/flashcards/review?deck=${deck.id}`}>{t("study", { n: due })}</ButtonLink> : <Button disabled>{t("studyNone")}</Button>}
            <Button variant="secondary" onClick={() => setRenaming({ title: deck.title, subject: deck.subject })}>{t("rename")}</Button>
            <Button variant="danger" onClick={() => { if (confirm(t("deleteConfirm"))) run(() => deleteDeck(deck.id), undefined, () => router.push("/app/flashcards")); }}>{t("deleteDeck")}</Button>
          </>} />
      )}

      {msg ? <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("addCard")} />
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => addCard(deck.id, card), t("added"), () => setCard({ front: "", back: "" })); }}>
            <Field label={t("front")} htmlFor="c-front"><Textarea id="c-front" rows={2} required maxLength={500} placeholder={t("frontPh")} value={card.front} onChange={(e) => setCard({ ...card, front: e.target.value })} /></Field>
            <Field label={t("answer")} htmlFor="c-back"><Textarea id="c-back" rows={3} required maxLength={1000} placeholder={t("answerPh")} value={card.back} onChange={(e) => setCard({ ...card, back: e.target.value })} /></Field>
            <Button type="submit" loading={pending}>{t("add")}</Button>
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("bulkT")} subtitle={t("bulkHint")} />
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await addCardsBulk(deck.id, bulk); if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; } setMsg({ tone: "success", text: t("bulkAdded", { n: r.data.added }) }); setBulk(""); router.refresh(); }); }}>
            <Textarea aria-label={t("bulkT")} rows={7} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"photosynthesis - light → sugar\nmitosis - cell division"} />
            <Button type="submit" variant="secondary" loading={pending} disabled={!bulk.trim()}>{t("bulkAdd")}</Button>
          </form>
        </Card>
      </div>

      <Card className="mt-5 p-5 sm:p-6">
        <CardHeader title={t("cardsT", { n: cards.length })} />
        {cards.length === 0 ? <p className="text-[14px] text-muted">{t("noCards")}</p> : (
          <ul className="divide-y divide-line">
            {cards.map((c) => (
              <li key={c.id} className="py-3">
                {editing?.id === c.id ? (
                  <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => updateCard(c.id, editing), t("saved"), () => setEditing(null)); }}>
                    <Textarea aria-label={t("front")} rows={2} maxLength={500} required value={editing.front} onChange={(e) => setEditing({ ...editing, front: e.target.value })} />
                    <Textarea aria-label={t("answer")} rows={2} maxLength={1000} required value={editing.back} onChange={(e) => setEditing({ ...editing, back: e.target.value })} />
                    <div className="flex gap-2"><Button size="sm" type="submit" loading={pending}>{t("save")}</Button><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{t("cancel")}</Button></div>
                  </form>
                ) : (
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[14px] font-medium text-fg">{c.front}</p>
                      <p className="mt-0.5 break-words text-[13.5px] text-fg-2">{c.back}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                        <Pill tone={TONE[c.status]}>{t(`status.${c.status}`)}</Pill>
                        <span>{c.due ? t("dueNow") : t("dueOn", { date: fmt(c.dueAt) })}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="ghost" aria-label={`${t("edit")}: ${c.front}`} onClick={() => setEditing({ id: c.id, front: c.front, back: c.back })}><Pencil className="size-3.5" aria-hidden="true" /></Button>
                      <Button size="sm" variant="ghost" aria-label={`${t("remove")}: ${c.front}`} onClick={() => run(() => deleteCard(c.id))}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
