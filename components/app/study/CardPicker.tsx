"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Select } from "@/components/app/ui";
import { saveCards } from "@/lib/actions/study";
import { SourceBadge } from "./AiBadge";

/** Lets the student check, edit and pick suggested cards before anything is saved. */
export function CardPicker({ initial, source, decks, defaultTitle, onDone }: { initial: { front: string; back: string }[]; source: "ai" | "offline"; decks: { id: string; title: string }[]; defaultTitle: string; onDone: (deckId: string) => void }) {
  const t = useTranslations("study.picker");
  const [cards, setCards] = useState(initial.map((c) => ({ ...c, on: true })));
  const [deck, setDeck] = useState<string>("new");
  const [title, setTitle] = useState(defaultTitle);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const picked = cards.filter((c) => c.on && c.front.trim() && c.back.trim());
  const edit = (i: number, p: Partial<(typeof cards)[number]>) => setCards((cs) => cs.map((c, j) => (j === i ? { ...c, ...p } : c)));

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-[13px] text-muted"><SourceBadge source={source} />{t("check")}</p>
      <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
        {cards.map((c, i) => (
          <li key={i} className={`rounded-xl border p-2.5 ${c.on ? "border-line-strong" : "border-line opacity-60"}`}>
            <label className="mb-1.5 flex items-center gap-2 text-[12.5px] text-muted"><input type="checkbox" checked={c.on} onChange={(e) => edit(i, { on: e.target.checked })} />{t("card", { n: i + 1 })}</label>
            <Input aria-label={t("front", { n: i + 1 })} value={c.front} maxLength={500} onChange={(e) => edit(i, { front: e.target.value })} className="mb-1.5" />
            <Input aria-label={t("back", { n: i + 1 })} value={c.back} maxLength={1000} onChange={(e) => edit(i, { back: e.target.value })} />
          </li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("deck")} htmlFor="pk-deck"><Select id="pk-deck" value={deck} onChange={(e) => setDeck(e.target.value)}><option value="new">{t("newDeck")}</option>{decks.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</Select></Field>
        {deck === "new" ? <Field label={t("deckName")} htmlFor="pk-title"><Input id="pk-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></Field> : null}
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Button loading={pending} disabled={!picked.length} onClick={() => start(async () => {
        setError(null);
        const r = await saveCards({ deckId: deck === "new" ? null : deck, newDeckTitle: title, cards: picked.map(({ front, back }) => ({ front, back })) });
        if (!r.ok) { setError(r.error); return; }
        onDone(r.data.deckId);
      })}>{t("save", { n: picked.length })}</Button>
    </div>
  );
}
