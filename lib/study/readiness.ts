// Exam readiness and plan helpers. Pure, unit tested.

export type Level = "new" | "some" | "confident";

/**
 * Readiness 0–100 from what the student has actually done, never from the plan alone:
 * - cards: share of the exam deck's cards that are learned (reviewed successfully at least twice);
 * - tests: average of recent practice-test scores on the exam topics (or subject);
 * - coverage: share of the exam topics that appear in those tests.
 * Missing parts are left out and the rest re-weighted; with no data at all the result is null.
 */
export function readiness(o: { cardsLearned: number; cardsTotal: number; testPcts: number[]; topicsTotal: number; topicsTested: number }) {
  const parts: { w: number; v: number }[] = [];
  if (o.cardsTotal > 0) parts.push({ w: 0.4, v: o.cardsLearned / o.cardsTotal });
  if (o.testPcts.length) parts.push({ w: 0.45, v: o.testPcts.reduce((s, x) => s + x, 0) / o.testPcts.length / 100 });
  if (o.topicsTotal > 0 && o.testPcts.length) parts.push({ w: 0.15, v: Math.min(1, o.topicsTested / o.topicsTotal) });
  if (!parts.length) return null;
  const w = parts.reduce((s, p) => s + p.w, 0);
  return Math.round((100 * parts.reduce((s, p) => s + p.w * p.v, 0)) / w);
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export type PlanDay = { day: string; topics: string[]; newCards: number; mock: boolean; review: boolean; minutes: number };

/**
 * Day-by-day exam plan: topics spread evenly over the learning days (each topic at least once, more often for
 * a student who is new to the subject), the deck's new cards finished a day early, mock tests on a rhythm that
 * tightens near the exam, and the last day(s) kept for review. At most `max` days are returned.
 */
export function topicPlan(o: { today: string; examDate: string; topics: string[]; newCards: number; level: Level; minutesPerDay: number; max?: number }): PlanDay[] {
  const daysLeft = daysBetween(o.today, o.examDate);
  if (daysLeft <= 0) return [];
  const studyDays = Math.min(daysLeft, o.max ?? 60);
  const reviewDays = daysLeft >= 6 ? 2 : daysLeft >= 3 ? 1 : 0;
  const learnDays = Math.max(1, studyDays - reviewDays);
  // A student new to the subject goes through the topics twice when there is room.
  const passes = o.level === "new" && learnDays >= o.topics.length * 2 ? 2 : 1;
  const queue = Array.from({ length: passes }, () => o.topics).flat();
  const perDay = queue.length ? Math.ceil(queue.length / learnDays) : 0;
  const cardsPerDay = o.newCards ? Math.ceil(o.newCards / learnDays) : 0;
  let cardsLeft = o.newCards, qi = 0;
  const out: PlanDay[] = [];
  for (let i = 0; i < studyDays; i++) {
    const toExam = daysLeft - i;
    const review = i >= learnDays;
    const topics = review ? o.topics.slice(0, 6) : queue.slice(qi, qi + perDay);
    if (!review) qi += topics.length;
    const n = review ? 0 : Math.min(cardsPerDay, cardsLeft);
    cardsLeft -= n;
    // Mock tests: two days before the exam (or the day before for a very short plan), every 3rd day in the
    // last ten days, weekly before that.
    const mock = toExam === 2 || (daysLeft <= 2 && toExam === 1) || (toExam > 2 && (toExam <= 10 ? toExam % 3 === 0 : toExam % 7 === 0));
    out.push({ day: addDays(o.today, i), topics, newCards: n, mock, review, minutes: Math.max(10, o.minutesPerDay) });
  }
  return out;
}

/**
 * Rebalance: plan tasks from past days that were not done move to the next days from today, at most
 * `perDay` extra per day, in their original order. Returns task id → new due date.
 */
export function rebalance(missed: { id: string; due: string }[], o: { today: string; examDate: string; perDay?: number }): Map<string, string> {
  const out = new Map<string, string>();
  const last = addDays(o.examDate, -1);
  const per = Math.max(1, o.perDay ?? 1);
  const sorted = [...missed].filter((m) => m.due < o.today).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  sorted.forEach((m, i) => {
    let day = addDays(o.today, Math.floor(i / per));
    if (day > last) day = last < o.today ? o.today : last;
    out.set(m.id, day);
  });
  return out;
}
