// Exam prep plan (pure, unit tested): spreads the deck's unseen cards over the days before the exam,
// so every card is learned at least one day early and the last days are review only.

export type ExamPhase = "learn" | "review" | "final" | "past";

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function examPlan(o: { today: string; examDate: string; newCards: number; dueToday: number }) {
  const daysLeft = daysBetween(o.today, o.examDate);
  if (daysLeft < 0) return { daysLeft, phase: "past" as ExamPhase, newPerDay: 0, target: 0, testEvery: 0 };
  // New cards must be finished by the day before the exam (or today, if the exam is tomorrow or today).
  const learnDays = Math.max(1, daysLeft - 1);
  const newPerDay = o.newCards === 0 ? 0 : Math.ceil(o.newCards / learnDays);
  const phase: ExamPhase = daysLeft <= 1 ? "final" : daysLeft <= 7 ? "review" : "learn";
  // Practice tests: every 4 days while learning, every 2 days in the last week, and the day before.
  const testEvery = phase === "learn" ? 4 : phase === "review" ? 2 : 1;
  return { daysLeft, phase, newPerDay, target: o.dueToday + newPerDay, testEvery };
}

/** Day-by-day plan (at most `max` days) used to create study tasks. */
export function examSchedule(o: { today: string; examDate: string; newCards: number; max?: number }) {
  const daysLeft = daysBetween(o.today, o.examDate);
  if (daysLeft < 0) return [];
  const learnDays = Math.max(1, daysLeft - 1);
  const perDay = o.newCards ? Math.ceil(o.newCards / learnDays) : 0;
  let left = o.newCards;
  const out: { day: string; newCards: number; test: boolean }[] = [];
  for (let i = 0; i <= daysLeft && out.length < (o.max ?? 14); i++) {
    const day = new Date(Date.parse(`${o.today}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    const n = i < learnDays || daysLeft <= 1 ? Math.min(perDay, left) : 0;
    left -= n;
    const toExam = daysLeft - i;
    const test = toExam === 1 || (toExam <= 7 ? toExam % 2 === 1 : toExam % 4 === 0);
    if (toExam === 0) continue; // exam day itself: no study task
    out.push({ day, newCards: n, test });
  }
  return out;
}
