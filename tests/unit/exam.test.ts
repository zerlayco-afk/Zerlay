import { test } from "node:test";
import assert from "node:assert/strict";
import { daysBetween, examPlan, examSchedule } from "../../lib/study/exam.ts";

test("days between dates", () => {
  assert.equal(daysBetween("2026-12-07", "2026-12-21"), 14);
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
  assert.equal(daysBetween("2026-12-07", "2026-12-06"), -1);
});

test("plan spreads new cards so they finish a day early", () => {
  const p = examPlan({ today: "2026-12-07", examDate: "2026-12-17", newCards: 45, dueToday: 6 });
  assert.equal(p.daysLeft, 10);
  assert.equal(p.newPerDay, 5); // 45 cards over 9 learning days
  assert.equal(p.target, 11);
  assert.equal(p.phase, "learn");
});

test("phases and past exams", () => {
  assert.equal(examPlan({ today: "2026-12-07", examDate: "2026-12-12", newCards: 0, dueToday: 0 }).phase, "review");
  assert.equal(examPlan({ today: "2026-12-07", examDate: "2026-12-08", newCards: 10, dueToday: 0 }).newPerDay, 10);
  assert.equal(examPlan({ today: "2026-12-07", examDate: "2026-12-08", newCards: 10, dueToday: 0 }).phase, "final");
  assert.equal(examPlan({ today: "2026-12-07", examDate: "2026-12-01", newCards: 10, dueToday: 3 }).phase, "past");
});

test("schedule covers every new card before the last day and skips the exam day", () => {
  const s = examSchedule({ today: "2026-12-07", examDate: "2026-12-12", newCards: 17 });
  assert.equal(s.length, 5); // 7th..11th
  assert.equal(s.reduce((a, d) => a + d.newCards, 0), 17);
  assert.equal(s.at(-1)!.newCards, 0); // day before the exam: review only
  assert.equal(s.at(-1)!.test, true); // and a practice test
  assert.ok(!s.some((d) => d.day === "2026-12-12"));
});

test("schedule is capped and empty for past exams", () => {
  assert.equal(examSchedule({ today: "2026-12-07", examDate: "2027-03-01", newCards: 100 }).length, 14);
  assert.deepEqual(examSchedule({ today: "2026-12-07", examDate: "2026-12-01", newCards: 5 }), []);
});
