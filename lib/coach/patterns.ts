/**
 * Behaviour patterns the coach can point out, computed only from the user's own data:
 * tasks that keep getting postponed, a usual start much later than planned, tasks too big for one sitting,
 * and missed deadlines that need a recovery plan. Pure functions (unit tested).
 */
export type PatternTask = { title: string; due: string | null; est: number | null; spent: number; postponed: number; steps: number };
export type Pattern =
  | { kind: "postponed"; title: string; times: number }
  | { kind: "late_start"; usual: number; planned: number } // minutes after midnight
  | { kind: "overload"; title: string; minutes: number }
  | { kind: "recovery"; overdue: string[]; first: string };

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

export function detectPatterns(o: {
  today: string;
  tasks: PatternTask[];
  firstStarts: number[]; // minute of the first focus session on each recent active day
  dayStart: number;      // planned start of the day, minutes after midnight
  max?: number;
}): Pattern[] {
  const out: Pattern[] = [];
  // Postponed 3+ times: the most-moved first.
  for (const t of [...o.tasks].filter((t) => t.postponed >= 3).sort((a, b) => b.postponed - a.postponed).slice(0, 2)) out.push({ kind: "postponed", title: t.title, times: t.postponed });
  // Usually starts 2+ hours after the planned start (needs 4+ days of data).
  if (o.firstStarts.length >= 4) {
    const usual = median(o.firstStarts);
    if (usual - o.dayStart >= 120) out.push({ kind: "late_start", usual, planned: o.dayStart });
  }
  // Too big for one sitting: 90+ minutes left and no steps yet.
  const big = o.tasks.filter((t) => t.steps === 0 && (t.est ?? 0) - t.spent >= 90).sort((a, b) => (b.est ?? 0) - b.spent - ((a.est ?? 0) - a.spent))[0];
  if (big) out.push({ kind: "overload", title: big.title, minutes: (big.est ?? 0) - big.spent });
  // Missed deadlines: restart with the most recently missed one (the smallest gap), move the rest.
  const overdue = o.tasks.filter((t) => t.due && t.due < o.today).sort((a, b) => daysBetween(b.due!, o.today) - daysBetween(a.due!, o.today) || (a.est ?? 30) - (b.est ?? 30));
  if (overdue.length) {
    const first = [...overdue].sort((a, b) => ((a.est ?? 30) - a.spent) - ((b.est ?? 30) - b.spent))[0];
    out.push({ kind: "recovery", overdue: overdue.map((t) => t.title).slice(0, 5), first: first.title });
  }
  return out.slice(0, o.max ?? 4);
}

/** True when moving a due date from `from` to `to` counts as postponing (later date, or removing a past/today date). */
export function isPostpone(from: string | null, to: string | null, today: string) {
  if (!from) return false;
  if (!to) return from <= today;
  return to > from;
}

const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** One English line per pattern for the AI context. */
export function patternText(ps: Pattern[]) {
  return ps.map((p) =>
    p.kind === "postponed" ? `"${p.title}" was postponed ${p.times} times: suggest a 10-minute first step today or dropping it.`
    : p.kind === "late_start" ? `They usually start focusing around ${hm(p.usual)} although their day starts at ${hm(p.planned)}: plan the first block for a realistic time, or suggest a tiny warm-up task.`
    : p.kind === "overload" ? `"${p.title}" still needs about ${p.minutes} minutes and has no steps: suggest splitting it into steps of 25-45 minutes.`
    : `Missed deadlines: ${p.overdue.join("; ")}. Recovery: start with "${p.first}" (the smallest), then reschedule the others to realistic days.`,
  ).join("\n");
}
export { hm as minutesToClock };
