import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { parentLinks, parentSummary } from "@/lib/server/parents";
import { ParentView } from "@/components/app/parent/ParentView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("parent"))("title") };
}

/** Optional parent portal: summaries of linked students only (the student approved and can revoke at any time). */
export default async function ParentPage() {
  const user = await requireUser();
  const links = await parentLinks(user.id);
  const summaries = await Promise.all(links.filter((l) => l.status === "active").map(async (l) => ({ linkId: l.id, ...(await parentSummary(user.id, l.student_id))! })));
  return <ParentView demo={user.is_demo} waiting={links.filter((l) => l.status === "pending").map((l) => ({ id: l.id, name: l.name }))} students={JSON.parse(JSON.stringify(summaries.filter((s) => s.name)))} />;
}
