/** "Wrapped" study recap: pure functions over finished focus sessions (no database, easy to test). */

export type Period = "7d" | "30d" | "year" | "all";
export const PERIODS: Period[] = ["7d", "30d", "year", "all"];

/** One finished focus session. `day` is the user's local day, `hour` the local start hour, `subject` "" when unknown. */
export type SessionRow = { day: string; sec: number; hour: number; subject: string };

export type Range = { from: string; to: string; prevFrom: string | null; prevTo: string | null };

const DAY = 86400000;
const toDate = (d: string) => new Date(d + "T00:00:00Z");
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fmt(new Date(toDate(d).getTime() + n * DAY));
export const dayDiff = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY);

/** Date range for a period ending today (inclusive), with the previous range of the same length for comparison. */
export function periodRange(period: Period, today: string, firstDay: string): Range {
  if (period === "7d" || period === "30d") {
    const n = period === "7d" ? 7 : 30;
    const from = addDays(today, -(n - 1));
    return { from, to: today, prevFrom: addDays(from, -n), prevTo: addDays(from, -1) };
  }
  if (period === "year") {
    const y = Number(today.slice(0, 4));
    const from = `${y}-01-01`;
    // Same span of last year (Jan 1 → same date), clamped for 29 February.
    const md = today.slice(5) === "02-29" ? "02-28" : today.slice(5);
    return { from, to: today, prevFrom: `${y - 1}-01-01`, prevTo: `${y - 1}-${md}` };
  }
  const from = firstDay < today ? firstDay : today;
  return { from, to: today, prevFrom: null, prevTo: null };
}

/** Percent change, or null when there is nothing to compare with. */
export function pctChange(now: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((now - prev) / prev) * 100);
}

export type TimeOfDay = "early" | "morning" | "afternoon" | "evening" | "night";
export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 9) return "early";
  if (hour >= 9 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

/** Longest run of consecutive days in a set of days (any order). */
export function longestStreak(days: string[]): { length: number; from: string | null; to: string | null } {
  const sorted = [...new Set(days)].sort();
  let best = { length: 0, from: null as string | null, to: null as string | null };
  let start = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && dayDiff(sorted[i - 1], sorted[i]) !== 1) start = i;
    const len = i - start + 1;
    if (len > best.length) best = { length: len, from: sorted[start], to: sorted[i] };
  }
  return best;
}

export type Summary = {
  totalSec: number;
  sessions: number;
  avgSec: number;
  longest: { sec: number; day: string } | null;
  activeDays: number;
  streak: { length: number; from: string | null; to: string | null };
  bestDay: { day: string; sec: number } | null;
  subjects: { subject: string; sec: number; sessions: number; share: number }[];
  weekdays: number[]; // seconds per ISO weekday, Monday first
  hours: number[]; // seconds per local start hour
  peakHour: number | null;
  timeOfDay: TimeOfDay | null;
  topWeekday: number | null; // 0 = Monday
  perDay: Record<string, number>; // seconds per day
};

/** Everything the recap shows, computed from the sessions inside [from, to]. */
export function summarize(rows: SessionRow[], from: string, to: string): Summary {
  const inRange = rows.filter((r) => r.day >= from && r.day <= to && r.sec > 0);
  const perDay: Record<string, number> = {};
  const subj = new Map<string, { sec: number; sessions: number }>();
  const weekdays = Array(7).fill(0) as number[];
  const hours = Array(24).fill(0) as number[];
  let totalSec = 0;
  let longest: Summary["longest"] = null;
  for (const r of inRange) {
    totalSec += r.sec;
    perDay[r.day] = (perDay[r.day] ?? 0) + r.sec;
    const key = r.subject.trim();
    const s = subj.get(key) ?? { sec: 0, sessions: 0 };
    s.sec += r.sec; s.sessions++;
    subj.set(key, s);
    weekdays[(toDate(r.day).getUTCDay() + 6) % 7] += r.sec;
    hours[((r.hour % 24) + 24) % 24] += r.sec;
    if (!longest || r.sec > longest.sec) longest = { sec: r.sec, day: r.day };
  }
  const days = Object.keys(perDay);
  let bestDay: Summary["bestDay"] = null;
  for (const d of days.sort()) if (!bestDay || perDay[d] > bestDay.sec) bestDay = { day: d, sec: perDay[d] };
  const argmax = (a: number[]) => (a.some((v) => v > 0) ? a.indexOf(Math.max(...a)) : null);
  const peakHour = argmax(hours);
  // Named subjects first by time; "no subject" is listed but never wins over a named one.
  const subjects = [...subj.entries()]
    .map(([subject, v]) => ({ subject, ...v, share: totalSec ? Math.round((v.sec / totalSec) * 100) : 0 }))
    .sort((a, b) => (a.subject === "" ? 1 : 0) - (b.subject === "" ? 1 : 0) || b.sec - a.sec || a.subject.localeCompare(b.subject));
  return {
    totalSec,
    sessions: inRange.length,
    avgSec: inRange.length ? Math.round(totalSec / inRange.length) : 0,
    longest,
    activeDays: days.length,
    streak: longestStreak(days),
    bestDay,
    subjects,
    weekdays,
    hours,
    peakHour,
    timeOfDay: peakHour === null ? null : timeOfDay(peakHour),
    topWeekday: argmax(weekdays),
    perDay,
  };
}

/** Days from `from` to `to` padded to whole Monday-first weeks, for a heatmap. Days outside the range get -1. */
export function heatmapDays(perDay: Record<string, number>, from: string, to: string): { day: string; value: number }[] {
  const start = addDays(from, -((toDate(from).getUTCDay() + 6) % 7));
  const end = addDays(to, 6 - ((toDate(to).getUTCDay() + 6) % 7));
  const out: { day: string; value: number }[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push({ day: d, value: d < from || d > to ? -1 : Math.round((perDay[d] ?? 0) / 60) });
  return out;
}

/** Minutes per calendar month (YYYY-MM) inside the range, oldest first, including empty months. */
export function monthTotals(perDay: Record<string, number>, from: string, to: string): { month: string; min: number }[] {
  const out: { month: string; min: number }[] = [];
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  const endKey = to.slice(0, 7);
  for (;;) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push({ month: key, min: 0 });
    if (key >= endKey || out.length > 240) break;
    m++; if (m > 12) { m = 1; y++; }
  }
  const idx = new Map(out.map((o, i) => [o.month, i]));
  for (const [d, sec] of Object.entries(perDay)) {
    const i = idx.get(d.slice(0, 7));
    if (i !== undefined) out[i].min += sec / 60;
  }
  return out.map((o) => ({ ...o, min: Math.round(o.min) }));
}
