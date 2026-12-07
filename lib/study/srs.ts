// Spaced repetition for flashcards (a small SM-2 variant with four answers). Pure module, unit tested.
// Again: forgotten, comes back in 10 minutes and the streak restarts. Hard / Good / Easy: the gap grows,
// faster for cards that keep being easy (ease factor), slower for hard ones.

export type Grade = 0 | 1 | 2 | 3; // again, hard, good, easy
export type CardState = { ease: number; intervalDays: number; repetitions: number; lapses: number };
export type CardStatus = "new" | "learning" | "review" | "mastered";

export const MIN_EASE = 1.3;
export const MAX_INTERVAL_DAYS = 365;
export const AGAIN_MINUTES = 10;

const DAY = 86_400_000;

export function schedule(s: CardState, grade: Grade, now: Date): CardState & { dueAt: Date } {
  if (grade === 0) {
    return { ease: Math.max(MIN_EASE, round2(s.ease - 0.2)), intervalDays: 0, repetitions: 0, lapses: s.lapses + 1, dueAt: new Date(now.getTime() + AGAIN_MINUTES * 60_000) };
  }
  const ease = Math.max(MIN_EASE, round2(s.ease + (grade === 1 ? -0.15 : grade === 3 ? 0.15 : 0)));
  let interval: number;
  if (s.repetitions === 0) interval = grade === 1 ? 1 : grade === 2 ? 1 : 4;
  else if (s.repetitions === 1) interval = grade === 1 ? 3 : grade === 2 ? 6 : 8;
  else {
    const prev = Math.max(1, s.intervalDays);
    const factor = grade === 1 ? 1.2 : grade === 2 ? ease : ease * 1.3;
    interval = Math.max(prev + 1, Math.round(prev * factor));
  }
  interval = Math.min(MAX_INTERVAL_DAYS, interval);
  return { ease, intervalDays: interval, repetitions: s.repetitions + 1, lapses: s.lapses, dueAt: new Date(now.getTime() + interval * DAY) };
}

/** What each answer would do, for the labels under the buttons ("10 min", "3 d", ...). */
export function preview(s: CardState, now: Date): Record<Grade, { minutes: number; days: number }> {
  const out = {} as Record<Grade, { minutes: number; days: number }>;
  for (const g of [0, 1, 2, 3] as Grade[]) {
    const r = schedule(s, g, now);
    out[g] = g === 0 ? { minutes: AGAIN_MINUTES, days: 0 } : { minutes: 0, days: r.intervalDays };
  }
  return out;
}

export function status(s: Pick<CardState, "repetitions" | "intervalDays" | "lapses">): CardStatus {
  if (s.repetitions === 0) return s.lapses > 0 ? "learning" : "new"; // a forgotten card is relearned, not new
  if (s.intervalDays < 7) return "learning";
  if (s.intervalDays < 21) return "review";
  return "mastered";
}

/** Parses pasted lines into cards: "front<TAB>back", "front - back", "front — back" or "front; back". */
export function parseBulk(text: string, max = 200): { front: string; back: string }[] {
  const out: { front: string; back: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.+?)(?:\t| [-–—] |;)(.+)$/);
    if (!m) continue;
    const front = m[1].trim().slice(0, 500), back = m[2].trim().slice(0, 1000);
    if (front && back) out.push({ front, back });
    if (out.length >= max) break;
  }
  return out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
