import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { getEntitlements } from "@/lib/server/entitlements";
import { aiConfigured } from "@/lib/server/ai";
import { listNotes } from "@/lib/server/study";
import { NotesView } from "@/components/app/study/NotesView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.notes"))("title") };
}

export default async function NotesPage() {
  const user = await requireUser();
  const [notes, ent] = await Promise.all([listNotes(user.id), getEntitlements(user.id)]);
  return <NotesView pdf={ent.has("doc_tests")} ai={aiConfigured()} demo={user.is_demo} notes={notes.map((n) => ({ id: n.id, title: n.title, summary: n.summary, source: n.source }))} />;
}
