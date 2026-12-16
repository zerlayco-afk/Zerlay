import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { myClasses } from "@/lib/server/classes";
import { mySchool, teacherLimits } from "@/lib/server/schools";
import { sql } from "@/lib/server/db";
import { ClassesView } from "@/components/app/classes/ClassesView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("classes"))("title") };
}

export default async function ClassesPage() {
  const user = await requireUser();
  const teacher = user.account_type === "teacher";
  const [{ teaching, enrolled }, school, limits] = await Promise.all([myClasses(user.id), teacher ? mySchool(user.id) : null, teacher ? teacherLimits(sql, user.id) : null]);
  const edu = teacher && limits ? { school: school?.name ?? null, active: limits.edu, maxClasses: limits.maxClasses, maxStudents: limits.maxStudents } : null;
  return <ClassesView teaching={teaching} enrolled={enrolled} demo={user.is_demo} teacher={teacher} edu={edu} />;
}
