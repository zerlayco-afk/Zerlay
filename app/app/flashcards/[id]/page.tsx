import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { getDeck, listCards } from "@/lib/server/flashcards";
import { DeckView } from "@/components/app/flashcards/DeckView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("cards"))("title") };
}

export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser();
  const deck = await getDeck(user.id, id);
  if (!deck) notFound(); // someone else's deck looks exactly like a missing one
  const cards = await listCards(user.id, id);
  const now = Date.now();
  return <DeckView deck={deck} cards={cards.map((c) => ({ id: c.id, front: c.front, back: c.back, status: c.status, dueAt: c.due_at.toISOString(), due: c.due_at.getTime() <= now }))} />;
}
