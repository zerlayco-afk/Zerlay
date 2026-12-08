import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { getEntitlements } from "@/lib/server/entitlements";
import { deckOptions, examTestData, listExams } from "@/lib/server/study";
import { readiness } from "@/lib/study/readiness";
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
  const [exams, decks, ent] = await Promise.all([listExams(user.id, today), deckOptions(user.id), getEntitlements(user.id)]);
  const tests = await examTestData(user.id, exams.map((e) => ({ id: e.id, subject: e.subject, title: e.title, topics: Array.isArray(e.topics) ? e.topics : [] })));
  return <ExamsView today={today} personal={ent.has("study_plans")} adaptive={ent.has("adaptive_revision")} decks={decks.map((d) => ({ id: d.id, title: d.title }))}
    exams={exams.map((e) => ({ id: e.id, title: e.title, subject: e.subject, date: e.exam_date, deckId: e.deck_id, deckTitle: e.deck_title, total: e.total_cards, newCards: e.new_cards, due: e.due_cards, plan: examPlan({ today, examDate: e.exam_date, newCards: e.new_cards, dueToday: e.due_cards }),
      topics: Array.isArray(e.topics) ? e.topics : [], level: e.level, minutes: e.minutes_per_day, planPending: e.plan_pending, planMissed: e.plan_missed,
      tests: tests.get(e.id)?.pcts.length ?? 0,
      readiness: readiness({ cardsLearned: e.learned_cards, cardsTotal: e.total_cards, testPcts: tests.get(e.id)?.pcts ?? [], topicsTotal: Array.isArray(e.topics) ? e.topics.length : 0, topicsTested: tests.get(e.id)?.covered ?? 0 }) }))} />;
}
