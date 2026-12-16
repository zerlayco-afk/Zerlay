import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { localDay, weekStart } from "@/lib/server/time";
import { assignable, studentClass, teacherClass } from "@/lib/server/classes";
import { TeacherClass } from "@/components/app/classes/TeacherClass";
import { mySchool, templatesFor } from "@/lib/server/schools";
import { StudentClass } from "@/components/app/classes/StudentClass";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("classes"))("title") };
}

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser();
  const asTeacher = await teacherClass(user.id, id);
  if (asTeacher) {
    const [options, school] = await Promise.all([assignable(user.id), mySchool(user.id)]);
    const templates = school?.active ? (await templatesFor(user.id)).map((x) => ({ id: x.id, name: x.name, mine: x.mine, owner: x.owner, count: x.items.length })) : [];
    return <TeacherClass data={JSON.parse(JSON.stringify(asTeacher))} options={options} edu={!!school?.active} templates={templates} />;
  }
  const asStudent = await studentClass(user.id, id, { tz: user.timezone, monday: weekStart(localDay(user.timezone)) });
  if (!asStudent) notFound(); // not a member: looks the same as a missing class
  return <StudentClass data={JSON.parse(JSON.stringify(asStudent))} />;
}
