import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { aiConfigured } from "@/lib/server/ai";
import { deckOptions, getNotes } from "@/lib/server/study";
import { NoteDetail } from "@/components/app/study/NoteDetail";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.notes"))("title") };
}

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser();
  const n = await getNotes(user.id, id);
  if (!n) notFound();
  const decks = await deckOptions(user.id);
  return <NoteDetail ai={aiConfigured() && !user.is_demo} decks={decks}
    note={{ id: n.id, title: n.title, text: n.source_text, summary: n.summary, keyPoints: n.key_points, terms: n.terms, source: n.source }} />;
}
