/**
 * Daily challenges: 3 a day, picked from a pool by date, the same for everyone (no randomness per user,
 * nothing to reroll). Each pays base study points once per day; they go through the normal study award,
 * so the galaxy multiplier and the daily cap apply. Pure module: server, UI and tests share it.
 */
export type DailyMetric = "focus_sessions" | "focus_minutes" | "tests" | "test80" | "flash_reviews";
export type DailyChallenge = { id: string; metric: DailyMetric; target: number; base: number };

export const DAILY_POOL: readonly DailyChallenge[] = [
  { id: "focus2", metric: "focus_sessions", target: 2, base: 15 },
  { id: "focus60", metric: "focus_minutes", target: 60, base: 15 },
  { id: "tests2", metric: "tests", target: 2, base: 15 },
  { id: "test80", metric: "test80", target: 1, base: 15 },
  { id: "flash40", metric: "flash_reviews", target: 40, base: 15 },
];
export const DAILY_PER_DAY = 3;

/** English names, used in ledger labels and reward toasts (translated through lib/i18n/catalog.ts). */
export const DAILY_NAME_EN: Record<string, string> = {
  focus2: "Finish 2 focus sessions",
  focus60: "Focus for 60 minutes",
  tests2: "Take 2 practice tests",
  test80: "Score 80% or more on a practice test",
  flash40: "Review 40 flashcards",
};

/** Small stable string hash (FNV-1a), so the same day picks the same challenges on every server. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** The day's challenges (YYYY-MM-DD in the user's timezone). Always 3 different ones. */
export function dailyPicks(day: string): DailyChallenge[] {
  const pool = [...DAILY_POOL];
  const out: DailyChallenge[] = [];
  let h = hash(`zerlay-daily:${day}`);
  while (out.length < DAILY_PER_DAY && pool.length) {
    out.push(pool.splice(h % pool.length, 1)[0]);
    h = hash(String(h));
  }
  return out;
}

export type DailyCounts = Record<DailyMetric, number>;

export function dailyProgress(c: DailyChallenge, counts: DailyCounts) {
  const value = Math.min(c.target, Math.max(0, Math.floor(counts[c.metric] ?? 0)));
  return { value, done: value >= c.target };
}
