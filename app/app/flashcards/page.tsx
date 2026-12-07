import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { listDecks, reviewStats } from "@/lib/server/flashcards";
import { localDay } from "@/lib/server/time";
import { reviewStreak } from "@/lib/study/streak";
import { DecksView } from "@/components/app/flashcards/DecksView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("cards"))("title") };
}

export default async function FlashcardsPage() {
  const user = await requireUser();
  const [decks, stats] = await Promise.all([listDecks(user.id), reviewStats(user.id)]);
  const streak = reviewStreak(stats.days, localDay(user.timezone));
  return <DecksView decks={decks.map((d) => ({ id: d.id, title: d.title, subject: d.subject, total: d.total, due: d.due, mastered: d.mastered }))} today={stats.today} week={stats.week} streak={streak} />;
}
