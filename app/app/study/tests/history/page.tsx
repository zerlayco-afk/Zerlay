import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { testHistory } from "@/lib/server/study";
import { improvement, topicBreakdown, weakTopics } from "@/lib/study/progress";
import { TestHistory } from "@/components/app/study/TestHistory";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.history"))("title") };
}

/** The student's own test history: scores over time, improvement, results by topic and weak topics. Private. */
export default async function TestHistoryPage() {
  const user = await requireUser();
  const rows = await testHistory(user.id);
  const results = (r: (typeof rows)[number]) => (Array.isArray(r.results) ? r.results : []);
  const scored = rows.filter((r) => r.total > 0);
  const points = scored.map((r) => ({ day: r.day, pct: Math.round((100 * r.score) / r.total) }));
  return (
    <TestHistory
      attempts={rows.slice(0, 50).map((r) => ({ id: r.id, testId: r.test_id, title: r.title, day: r.day, score: r.score, total: r.total, at: r.finished_at.toISOString() }))}
      chart={[...scored].reverse().slice(-20).map((r) => ({ day: r.day, pct: Math.round((100 * r.score) / r.total) }))}
      trend={improvement(points)}
      topics={topicBreakdown(rows.slice(0, 20).flatMap((r) => results(r).filter((x) => (x.topic ?? "").trim())))}
      weak={weakTopics(rows.slice(0, 20).map((r) => ({ results: results(r) }))).map((w) => w.topic)}
      average={points.length ? Math.round(points.reduce((s, p) => s + p.pct, 0) / points.length) : null}
    />
  );
}
