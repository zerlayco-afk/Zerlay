/** Classroom analytics from assignment-derived rows only (pure, no database). */

export type Kind = "task" | "deck" | "test" | "homework";
export type SAssignment = { id: string; kind: Kind; title: string; topic: string; due_date: string | null; created_at: string };
export type Rows = {
  tasks: { assignment_id: string; user_id: string; done: boolean }[];
  decks: { assignment_id: string; user_id: string; total: number; studied: number; mastered: number }[];
  attempts: { assignment_id: string; user_id: string; pct: number; day: string }[];
  submissions: { assignment_id: string; user_id: string; submitted: boolean; score: number | null }[];
};
export type Filters = { assignment?: string | null; student?: string | null; from?: string | null; to?: string | null };

export type Cell = { done: boolean; started: boolean; score: number | null; overdue: boolean };

/** Status of one student on one assignment. Score: best test %, or the teacher's homework score. */
export function cellFor(a: SAssignment, uid: string, r: Rows, today: string): Cell {
  let done = false, started = false, score: number | null = null;
  if (a.kind === "task") {
    const x = r.tasks.find((t) => t.assignment_id === a.id && t.user_id === uid);
    done = !!x?.done; started = done;
  } else if (a.kind === "deck") {
    const x = r.decks.find((d) => d.assignment_id === a.id && d.user_id === uid);
    started = !!x && x.studied > 0; done = !!x && x.total > 0 && x.studied === x.total;
  } else if (a.kind === "test") {
    const xs = r.attempts.filter((t) => t.assignment_id === a.id && t.user_id === uid);
    done = xs.length > 0; started = done; score = xs.length ? Math.max(...xs.map((x) => x.pct)) : null;
  } else {
    const x = r.submissions.find((s) => s.assignment_id === a.id && s.user_id === uid);
    done = !!x?.submitted; started = done; score = x?.score ?? null;
  }
  return { done, started, score, overdue: !done && !!a.due_date && a.due_date < today };
}

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/** Monday (ISO) of the week containing `day`. */
export function weekOf(day: string): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function classStats(assignments: SAssignment[], students: { user_id: string; display_name: string }[], r: Rows, today: string, f: Filters = {}) {
  const as = assignments.filter((a) =>
    (!f.assignment || a.id === f.assignment) &&
    (!f.from || (a.due_date ?? a.created_at.slice(0, 10)) >= f.from) &&
    (!f.to || (a.due_date ?? a.created_at.slice(0, 10)) <= f.to));
  const ss = students.filter((s) => !f.student || s.user_id === f.student);
  const grid = new Map<string, Cell>();
  for (const a of as) for (const s of ss) grid.set(`${a.id}:${s.user_id}`, cellFor(a, s.user_id, r, today));
  const get = (a: string, s: string) => grid.get(`${a}:${s}`)!;

  const perAssignment = as.map((a) => {
    const cells = ss.map((s) => get(a.id, s.user_id));
    const scores = cells.map((c) => c.score).filter((x): x is number => x !== null);
    return { id: a.id, title: a.title, kind: a.kind, topic: a.topic, due_date: a.due_date,
      completion: cells.length ? Math.round((100 * cells.filter((c) => c.done).length) / cells.length) : null,
      avgScore: avg(scores), overdue: cells.filter((c) => c.overdue).length };
  });
  const perStudent = ss.map((s) => {
    const cells = as.map((a) => get(a.id, s.user_id));
    const scores = cells.map((c) => c.score).filter((x): x is number => x !== null);
    return { user_id: s.user_id, name: s.display_name,
      completion: cells.length ? Math.round((100 * cells.filter((c) => c.done).length) / cells.length) : null,
      avgScore: avg(scores), overdue: cells.filter((c) => c.overdue).length };
  });
  const all = [...grid.values()];
  const allScores = all.map((c) => c.score).filter((x): x is number => x !== null);

  // Topics (assignment topic, else its title) ranked hardest first: lowest average score, then lowest completion.
  const topicMap = new Map<string, { scores: number[]; done: number; total: number }>();
  for (const a of as) {
    const key = a.topic.trim() || a.title;
    const tm = topicMap.get(key) ?? { scores: [], done: 0, total: 0 };
    for (const s of ss) { const c = get(a.id, s.user_id); tm.total++; if (c.done) tm.done++; if (c.score !== null) tm.scores.push(c.score); }
    topicMap.set(key, tm);
  }
  const topics = [...topicMap.entries()]
    .map(([topic, v]) => ({ topic, avgScore: avg(v.scores), completion: v.total ? Math.round((100 * v.done) / v.total) : null }))
    .sort((x, y) => (x.avgScore ?? 101) - (y.avgScore ?? 101) || (x.completion ?? 101) - (y.completion ?? 101) || x.topic.localeCompare(y.topic));

  // Weekly average test score (attempts inside the filtered assignments/students), oldest first.
  const ids = new Set(as.map((a) => a.id)), sids = new Set(ss.map((s) => s.user_id));
  const weeks = new Map<string, number[]>();
  for (const t of r.attempts) if (ids.has(t.assignment_id) && sids.has(t.user_id) && (!f.from || t.day >= f.from) && (!f.to || t.day <= f.to)) {
    const w = weekOf(t.day); weeks.set(w, [...(weeks.get(w) ?? []), t.pct]);
  }
  const trend = [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, xs]) => ({ week, avg: avg(xs)! }));

  const overdueList = perStudent.filter((s) => s.overdue > 0).sort((a, b) => b.overdue - a.overdue || a.name.localeCompare(b.name));
  return {
    assignments: as, students: ss, cell: get,
    completion: all.length ? Math.round((100 * all.filter((c) => c.done).length) / all.length) : null,
    avgScore: avg(allScores),
    perAssignment, perStudent, topics, trend, overdueList,
  };
}

/** CSV with a header row; every value quoted, quotes doubled, formula-looking values prefixed (spreadsheet injection). */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    let s = v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
