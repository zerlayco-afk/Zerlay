import { getUser } from "@/lib/server/auth";
import { mySchool, schoolReport } from "@/lib/server/schools";
import { localDay } from "@/lib/server/time";
import { toCsv } from "@/lib/classes/stats";

export const dynamic = "force-dynamic";

/** CSV of the school report for the school's owner only. Class totals only, no single student's data. */
export async function GET() {
  const user = await getUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  const school = await mySchool(user.id);
  if (!school || school.role !== "owner") return new Response("Not found", { status: 404 });
  const rows = await schoolReport(school.id);
  const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);
  const out: (string | number | null)[][] = [["Teacher", "Class", "Subject", "Students", "Assignments", "Assigned tasks done %", "Homework submitted %", "Average test score %", "Focus minutes on assigned tasks (30 days)"]];
  for (const r of rows) out.push([r.teacher, r.class_name, r.subject, r.students, r.assignments, pct(r.tasks_done, r.tasks_total), pct(r.hw_submitted, r.hw_expected), r.avg_test, r.focus_min_30]);
  const today = localDay(user.timezone);
  const name = school.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "school";
  return new Response("﻿" + toCsv(out), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="zerlay-${encodeURIComponent(name)}-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
