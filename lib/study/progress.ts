// Test results by topic, weak topics and improvement over time. Pure, unit tested.
// Works on stored attempt results: [{ correct, pending?, topic? }]. Pending (unchecked written) answers are ignored.

export type StoredResult = { correct: boolean; pending?: boolean; topic?: string };
export type TopicStat = { topic: string; correct: number; total: number; pct: number };

const keyOf = (t: string | undefined, fallback: string) => (t ?? "").trim() || fallback;

/** Per-topic score for one attempt (or many results put together), weakest first. */
export function topicBreakdown(results: StoredResult[], fallback = "General"): TopicStat[] {
  const m = new Map<string, { correct: number; total: number }>();
  for (const r of results) {
    if (r.pending) continue;
    const k = keyOf(r.topic, fallback);
    const x = m.get(k) ?? { correct: 0, total: 0 };
    x.total++; if (r.correct) x.correct++;
    m.set(k, x);
  }
  return [...m.entries()]
    .map(([topic, v]) => ({ topic, ...v, pct: Math.round((100 * v.correct) / v.total) }))
    .sort((a, b) => a.pct - b.pct || b.total - a.total || a.topic.localeCompare(b.topic));
}

/**
 * Weak topics across recent attempts: at least `minQuestions` answered and under `threshold` percent.
 * Only named topics count (questions without a topic say nothing about a subject area).
 */
export function weakTopics(attempts: { results: StoredResult[] }[], o: { minQuestions?: number; threshold?: number; max?: number } = {}): TopicStat[] {
  const all = attempts.flatMap((a) => a.results.filter((r) => (r.topic ?? "").trim()));
  return topicBreakdown(all).filter((t) => t.total >= (o.minQuestions ?? 2) && t.pct < (o.threshold ?? 70)).slice(0, o.max ?? 5);
}

export type AttemptPoint = { day: string; pct: number };

/** Score trend: average of the first three vs the last three attempts (null with fewer than 2 attempts). */
export function improvement(points: AttemptPoint[]): { first: number; last: number; change: number } | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.day.localeCompare(b.day));
  const n = Math.min(3, Math.floor(sorted.length / 2));
  const avg = (xs: AttemptPoint[]) => Math.round(xs.reduce((s, x) => s + x.pct, 0) / xs.length);
  const first = avg(sorted.slice(0, n)), last = avg(sorted.slice(-n));
  return { first, last, change: last - first };
}
