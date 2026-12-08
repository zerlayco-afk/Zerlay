import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { getEntitlements } from "@/lib/server/entitlements";
import { aiConfigured } from "@/lib/server/ai";
import { tutorHistory } from "@/lib/server/study";
import { TutorChat } from "@/components/app/study/TutorChat";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.tutor"))("title") };
}

export default async function TutorPage() {
  const user = await requireUser();
  const [history, ent] = await Promise.all([tutorHistory(user.id), getEntitlements(user.id)]);
  return <TutorChat history={history} ai={aiConfigured()} demo={user.is_demo} advanced={ent.has("tutor_advanced")} />;
}
