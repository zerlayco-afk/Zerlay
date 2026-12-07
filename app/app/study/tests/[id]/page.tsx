import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { attemptsFor, testForTaking } from "@/lib/server/study";
import { TestRunner } from "@/components/app/study/TestRunner";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.tests"))("title") };
}

export default async function TestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string }> }) {
  const { id } = await params;
  const { a } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const assignmentId = a && z.uuid().safeParse(a).success ? a : null;
  const user = await requireUser();
  const test = await testForTaking(user.id, id, assignmentId);
  if (!test) notFound();
  const attempts = await attemptsFor(user.id, id);
  return <TestRunner test={test} assignmentId={assignmentId}
    attempts={attempts.map((x) => ({ id: x.id, score: x.score, total: x.total, gradedBy: x.graded_by, at: x.finished_at.toISOString() }))} />;
}
