import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { aiConfigured } from "@/lib/server/ai";
import { deckOptions, listTests, noteOptions, testsThisWeek, weakTopicsFor } from "@/lib/server/study";
import { getEntitlements } from "@/lib/server/entitlements";
import { TestsView } from "@/components/app/study/TestsView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.tests"))("title") };
}

export default async function TestsPage() {
  const user = await requireUser();
  const [tests, decks, notes, weak, ent, used] = await Promise.all([listTests(user.id), deckOptions(user.id), noteOptions(user.id), weakTopicsFor(user.id), getEntitlements(user.id), testsThisWeek(user.id)]);
  return <TestsView ai={aiConfigured()} demo={user.is_demo} decks={decks} notes={notes} weak={weak.map((w) => w.topic)}
    plan={{ name: ent.plan.name, weekly: ent.plan.testsWeekly, used, doc: ent.has("doc_tests"), weak: ent.has("weak_topics") }}
    tests={tests.map((t) => ({ id: t.id, title: t.title, subject: t.subject, source: t.source, count: t.count, attempts: t.attempts, best: t.best }))} />;
}
