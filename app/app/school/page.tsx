import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { EDU_TRIAL_DAYS, TEACHER_EDU, TEACHER_FREE } from "@/lib/server/config";
import { mySchool, schoolReport, schoolTeachers, templatesFor } from "@/lib/server/schools";
import { site } from "@/lib/site";
import { SchoolView } from "@/components/app/school/SchoolView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("school"))("title") };
}

export default async function SchoolPage() {
  const user = await requireUser();
  const school = await mySchool(user.id);
  const [teachers, report, templates, [used]] = await Promise.all([
    school ? schoolTeachers(school.id) : Promise.resolve([]),
    school?.role === "owner" ? schoolReport(school.id) : Promise.resolve([]),
    school ? templatesFor(user.id) : Promise.resolve([]),
    sql<{ x: number }[]>`select 1 as x from schools where owner_id = ${user.id}`,
  ]);
  return (
    <SchoolView
      data={JSON.parse(JSON.stringify({ school, teachers, report, templates: templates.map(({ items, ...t }) => ({ ...t, count: items.length })) }))}
      me={user.id} teacher={user.account_type === "teacher"} demo={user.is_demo} trialUsed={!!used}
      limits={{ free: TEACHER_FREE, edu: TEACHER_EDU, trialDays: EDU_TRIAL_DAYS }} email={site.email} tz={user.timezone}
    />
  );
}
