import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { myClasses } from "@/lib/server/classes";
import { ClassesView } from "@/components/app/classes/ClassesView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("classes"))("title") };
}

export default async function ClassesPage() {
  const user = await requireUser();
  const { teaching, enrolled } = await myClasses(user.id);
  return <ClassesView teaching={teaching} enrolled={enrolled} demo={user.is_demo} teacher={user.account_type === "teacher"} />;
}
