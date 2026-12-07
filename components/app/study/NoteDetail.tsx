"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { Alert, Button, Card, CardHeader, PageHeader } from "@/components/app/ui";
import { deleteNotes, suggestCards } from "@/lib/actions/study";
import { SourceBadge } from "./AiBadge";
import { CardPicker } from "./CardPicker";

type Note = { id: string; title: string; text: string; summary: string; keyPoints: string[]; terms: { term: string; definition: string }[]; source: "ai" | "offline" };

export function NoteDetail({ note, decks, ai }: { note: Note; decks: { id: string; title: string; cards: number }[]; ai: boolean }) {
  const t = useTranslations("study.notes");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<{ cards: { front: string; back: string }[]; source: "ai" | "offline" } | null>(null);
  const [showText, setShowText] = useState(false);

  const fromTerms = note.terms.map((x) => ({ front: x.term, back: x.definition }));

  return (
    <>
      <Link href="/app/study/notes" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" aria-hidden="true" />{t("back")}</Link>
      <PageHeader title={note.title} subtitle={<SourceBadge source={note.source} />}
        actions={<Button variant="danger" onClick={() => { if (confirm(t("deleteConfirm"))) start(async () => { const r = await deleteNotes(note.id); if (r.ok) router.push("/app/study/notes"); else setError(r.error); }); }}>{t("delete")}</Button>} />
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 sm:p-6">
          <CardHeader title={t("summary")} />
          <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-fg">{note.summary || t("noSummary")}</p>
          {note.keyPoints.length ? (<>
            <h2 className="mb-2 mt-5 text-[14px] font-medium text-fg">{t("keyPoints")}</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[14px] text-fg-2">{note.keyPoints.map((k, i) => <li key={i}>{k}</li>)}</ul>
          </>) : null}
          <button type="button" className="mt-5 text-[13px] text-violet-3 underline" aria-expanded={showText} onClick={() => setShowText((v) => !v)}>{showText ? t("hideText") : t("showText")}</button>
          {showText ? <p className="mt-2 whitespace-pre-wrap rounded-xl bg-fg/[0.03] p-3 text-[13px] text-fg-2">{note.text}</p> : null}
        </Card>
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("terms")} />
            {note.terms.length ? <dl className="space-y-2 text-[14px]">{note.terms.map((x, i) => <div key={i}><dt className="font-medium text-fg">{x.term}</dt><dd className="text-fg-2">{x.definition}</dd></div>)}</dl> : <p className="text-[13.5px] text-muted">{t("noTerms")}</p>}
          </Card>
          <Card className="p-5 sm:p-6">
            <CardHeader title={t("toCards")} subtitle={ai ? t("toCardsAi") : t("toCardsOffline")} />
            {suggested ? <CardPicker initial={suggested.cards} source={suggested.source} decks={decks} defaultTitle={note.title.slice(0, 80)} onDone={(deckId) => router.push(`/app/flashcards/${deckId}`)} /> : (
              <div className="flex flex-wrap gap-2">
                <Button loading={pending} onClick={() => start(async () => { setError(null); const r = await suggestCards({ text: note.text, count: 15 }); if (!r.ok) { setError(r.error); return; } setSuggested(r.data); })}>{ai ? t("suggestAi") : t("suggestOffline")}</Button>
                {fromTerms.length ? <Button variant="secondary" onClick={() => setSuggested({ cards: fromTerms, source: note.source })}>{t("useTerms", { n: fromTerms.length })}</Button> : null}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
