import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { teacherClass } from "@/lib/server/classes";
import { localDay } from "@/lib/server/time";
import { classStats, toCsv } from "@/lib/classes/stats";

export const dynamic = "force-dynamic";

/**
 * CSV report of one class for its teacher only (anyone else gets 404, the same as a missing class).
 * Contains assignment results only: status, score and the teacher's own feedback. No private student data.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const c = await teacherClass(user.id, id);
  if (!c) return new Response("Not found", { status: 404 });

  const sp = new URL(req.url).searchParams;
  const date = (k: string) => { const v = sp.get(k); return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
  const uuidOr = (k: string) => { const v = sp.get(k); return v && z.uuid().safeParse(v).success ? v : null; };
  const students = c.members.filter((m) => m.status === "active");
  const today = localDay(user.timezone);
  const assignments = c.assignments.map((a) => ({ ...a, created_at: new Date(a.created_at).toISOString() }));
  const rows = {
    tasks: c.progress.tasks, decks: c.progress.decks, attempts: c.progress.attempts,
    submissions: c.submissions.map((s) => ({ assignment_id: s.assignment_id, user_id: s.user_id, submitted: !!s.submitted_at, score: s.score })),
  };
  const st = classStats(assignments, students, rows, today, { assignment: uuidOr("assignment"), student: uuidOr("student"), from: date("from"), to: date("to") });

  const out: (string | number | null)[][] = [["Student", "Username", "Assignment", "Type", "Topic", "Due", "Status", "Score %", "Feedback"]];
  for (const s of st.students) {
    for (const a of st.assignments) {
      const cell = st.cell(a.id, s.user_id);
      const fb = c.submissions.find((x) => x.assignment_id === a.id && x.user_id === s.user_id)?.feedback ?? "";
      out.push([s.display_name, (s as { username?: string }).username ?? "", a.title, a.kind, a.topic, a.due_date, cell.done ? "done" : cell.overdue ? "overdue" : cell.started ? "started" : "not started", cell.score, fb]);
    }
  }
  out.push([]);
  out.push(["Class completion %", st.completion, "Average score %", st.avgScore]);
  const name = c.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "class";
  return new Response("﻿" + toCsv(out), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="zerlay-${encodeURIComponent(name)}-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
