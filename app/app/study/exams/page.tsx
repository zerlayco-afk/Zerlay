import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { deckOptions, listExams } from "@/lib/server/study";
import { localDay } from "@/lib/server/time";
import { examPlan } from "@/lib/study/exam";
import { ExamsView } from "@/components/app/study/ExamsView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.exams"))("title") };
}

export default async function ExamsPage() {
  const user = await requireUser();
  const today = localDay(user.timezone);
  const [exams, decks] = await Promise.all([listExams(user.id), deckOptions(user.id)]);
  return <ExamsView today={today} decks={decks.map((d) => ({ id: d.id, title: d.title }))}
    exams={exams.map((e) => ({ id: e.id, title: e.title, subject: e.subject, date: e.exam_date, deckId: e.deck_id, deckTitle: e.deck_title, total: e.total_cards, newCards: e.new_cards, due: e.due_cards, plan: examPlan({ today, examDate: e.exam_date, newCards: e.new_cards, dueToday: e.due_cards }) }))} />;
}
