"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Layers } from "lucide-react";
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, ProgressBar } from "@/components/app/ui";
import { reviewCard } from "@/lib/actions/flashcards";
import { useFeedback } from "@/components/app/RewardProvider";
import { preview, type Grade } from "@/lib/study/srs";

type StudyCard = { id: string; front: string; back: string; ease: number; intervalDays: number; repetitions: number; lapses: number };
const GRADES: { g: Grade; key: "again" | "hard" | "good" | "easy"; variant: "danger" | "secondary" | "primary" }[] = [
  { g: 0, key: "again", variant: "danger" },
  { g: 1, key: "hard", variant: "secondary" },
  { g: 2, key: "good", variant: "primary" },
  { g: 3, key: "easy", variant: "secondary" },
];

export function StudySession({ cards, deckTitle }: { cards: StudyCard[]; deckTitle: string | null }) {
  const t = useTranslations("cards");
  const { reward: feedback } = useFeedback();
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const total = cards.length;
  const card = cards[i];

  const answer = useCallback(async (g: Grade) => {
    if (!card || !shown || busy) return;
    setBusy(true);
    setError(null);
    const r = await reviewCard(card.id, g);
    setBusy(false);
    if (!r.ok) { setError(r.error || t("session.error")); return; } // the card stays so the answer can be retried
    if (r.data?.reward) feedback(r.data.reward); // study points for every 20 reviews
    if (g === 0) setAgain((n) => n + 1);
    setShown(false);
    setI((n) => n + 1);
  }, [card, shown, busy, t, feedback]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === " " && !shown && card) { e.preventDefault(); setShown(true); }
      else if (shown && ["1", "2", "3", "4"].includes(e.key)) { e.preventDefault(); void answer((Number(e.key) - 1) as Grade); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, card, answer]);

  const title = deckTitle ? `${t("session.title")}: ${deckTitle}` : t("session.title");

  if (total === 0) {
    return (
      <>
        <PageHeader title={title} />
        <EmptyState icon={<Layers className="size-6" aria-hidden="true" />} title={t("session.emptyT")} body={t("session.emptyB")} action={<ButtonLink href="/app/flashcards" variant="secondary">{t("session.backDecks")}</ButtonLink>} />
      </>
    );
  }

  if (!card) {
    return (
      <>
        <PageHeader title={title} />
        <Card className="mx-auto max-w-xl p-8 text-center">
          <CheckCircle2 className="mx-auto size-10 text-green" aria-hidden="true" />
          <h2 className="mt-3 font-display text-[22px] font-semibold text-fg">{t("session.doneT")}</h2>
          <p className="mt-2 text-[14.5px] text-fg-2">{t("session.doneB", { n: total })}</p>
          {again > 0 ? <p className="mt-1 text-[14px] text-muted">{t("session.again10", { n: again })}</p> : null}
          <div className="mt-6"><ButtonLink href="/app/flashcards">{t("session.backDecks")}</ButtonLink></div>
        </Card>
      </>
    );
  }

  const pv = preview(card, new Date());
  const label = (g: Grade) => (g === 0 ? t("session.min", { n: pv[0].minutes }) : t("session.day", { n: pv[g].days }));

  return (
    <>
      <PageHeader title={title} subtitle={t("session.progress", { done: i, total })} />
      <div className="mx-auto max-w-xl">
        <ProgressBar value={(i / total) * 100} label={t("session.progress", { done: i, total })} />
        <Card className="mt-4 p-6 sm:p-8">
          <p className="whitespace-pre-wrap break-words text-center text-[19px] font-medium leading-relaxed text-fg" aria-live="polite">{card.front}</p>
          {shown ? (
            <>
              <hr className="my-5 border-line" />
              <p className="whitespace-pre-wrap break-words text-center text-[16px] leading-relaxed text-fg-2" aria-live="polite">{card.back}</p>
            </>
          ) : null}
        </Card>
        {error ? <div className="mt-3"><Alert tone="error">{error}</Alert></div> : null}
        <div className="mt-4">
          {!shown ? (
            <Button className="w-full" size="lg" onClick={() => setShown(true)}>{t("session.show")}</Button>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GRADES.map(({ g, key, variant }) => (
                <Button key={g} variant={variant} disabled={busy} onClick={() => void answer(g)} className="flex-col !py-2.5">
                  <span>{t(`session.${key}`)}</span>
                  <span className="text-[12px] font-normal opacity-80">{label(g)}</span>
                </Button>
              ))}
            </div>
          )}
          <p className="mt-3 hidden text-center text-[12.5px] text-muted sm:block">{t("session.keys")}</p>
        </div>
      </div>
    </>
  );
}
