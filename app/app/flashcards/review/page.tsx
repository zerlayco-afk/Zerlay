import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { dueCards, getDeck } from "@/lib/server/flashcards";
import { StudySession } from "@/components/app/flashcards/StudySession";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("cards"))("session.title") };
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ deck?: string }> }) {
  const user = await requireUser();
  const { deck } = await searchParams;
  const deckId = deck && z.uuid().safeParse(deck).success ? deck : null;
  const owned = deckId ? await getDeck(user.id, deckId) : null;
  const cards = await dueCards(user.id, owned ? owned.id : null);
  return (
    <StudySession
      deckTitle={owned?.title ?? null}
      cards={cards.map((c) => ({ id: c.id, front: c.front, back: c.back, ease: c.ease, intervalDays: c.interval_days, repetitions: c.repetitions, lapses: c.lapses }))}
    />
  );
}
