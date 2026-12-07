import { test } from "node:test";
import assert from "node:assert/strict";
import { heatmapDays, longestStreak, monthTotals, pctChange, periodRange, summarize, timeOfDay, type SessionRow } from "../../lib/study/wrapped.ts";

test("period ranges and the comparison window", () => {
  assert.deepEqual(periodRange("7d", "2026-12-07", "2026-01-01"), { from: "2026-12-01", to: "2026-12-07", prevFrom: "2026-11-24", prevTo: "2026-11-30" });
  assert.deepEqual(periodRange("30d", "2026-03-01", "2025-01-01"), { from: "2026-01-31", to: "2026-03-01", prevFrom: "2026-01-01", prevTo: "2026-01-30" });
  assert.deepEqual(periodRange("year", "2028-02-29", "2020-01-01"), { from: "2028-01-01", to: "2028-02-29", prevFrom: "2027-01-01", prevTo: "2027-02-28" });
  assert.deepEqual(periodRange("all", "2026-12-07", "2026-05-03"), { from: "2026-05-03", to: "2026-12-07", prevFrom: null, prevTo: null });
});

test("percent change and time of day", () => {
  assert.equal(pctChange(150, 100), 50);
  assert.equal(pctChange(50, 100), -50);
  assert.equal(pctChange(10, 0), null);
  assert.deepEqual([4, 5, 9, 12, 17, 21].map(timeOfDay), ["night", "early", "morning", "afternoon", "evening", "night"]);
});

test("longest streak counts consecutive days only, across months", () => {
  assert.deepEqual(longestStreak(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-03", "2026-01-31"]), { length: 3, from: "2026-01-30", to: "2026-02-01" });
  assert.deepEqual(longestStreak([]), { length: 0, from: null, to: null });
});

test("summary: totals, subjects, records and peak time", () => {
  const rows: SessionRow[] = [
    { day: "2026-12-01", sec: 1500, hour: 20, subject: "Math" }, // Tuesday
    { day: "2026-12-01", sec: 3000, hour: 21, subject: "Math" },
    { day: "2026-12-02", sec: 600, hour: 8, subject: "Biology" },
    { day: "2026-12-02", sec: 6000, hour: 21, subject: "" }, // no subject never wins
    { day: "2026-12-04", sec: 900, hour: 21, subject: " Biology " },
    { day: "2026-11-01", sec: 9999, hour: 10, subject: "Old" }, // outside the range
  ];
  const s = summarize(rows, "2026-12-01", "2026-12-07");
  assert.equal(s.totalSec, 12000);
  assert.equal(s.sessions, 5);
  assert.equal(s.avgSec, 2400);
  assert.deepEqual(s.longest, { sec: 6000, day: "2026-12-02" });
  assert.equal(s.activeDays, 3);
  assert.equal(s.streak.length, 2);
  assert.deepEqual(s.bestDay, { day: "2026-12-02", sec: 6600 });
  assert.deepEqual(s.subjects.map((x) => [x.subject, x.sec, x.sessions]), [["Math", 4500, 2], ["Biology", 1500, 2], ["", 6000, 1]]);
  assert.equal(s.subjects[0].share, 38);
  assert.equal(s.peakHour, 21);
  assert.equal(s.timeOfDay, "night");
  assert.equal(s.topWeekday, 2); // Wednesday
});

test("empty summary has no records", () => {
  const s = summarize([], "2026-12-01", "2026-12-07");
  assert.equal(s.totalSec, 0); assert.equal(s.longest, null); assert.equal(s.peakHour, null); assert.equal(s.topWeekday, null); assert.deepEqual(s.subjects, []);
});

test("heatmap pads to Monday-first weeks and month totals include empty months", () => {
  const h = heatmapDays({ "2026-12-02": 1800 }, "2026-12-02", "2026-12-06");
  assert.equal(h.length, 7);
  assert.deepEqual(h[0], { day: "2026-11-30", value: -1 });
  assert.deepEqual(h[2], { day: "2026-12-02", value: 30 });
  assert.equal(h[6].day, "2026-12-06"); // Sunday
  const h2 = heatmapDays({}, "2026-12-02", "2026-12-07"); // 7 Dec 2026 is a Monday
  assert.equal(h2.length, 14); assert.equal(h2[13].value, -1);
  assert.deepEqual(monthTotals({ "2026-01-05": 3600, "2026-03-01": 120 }, "2025-12-20", "2026-03-02"), [
    { month: "2025-12", min: 0 }, { month: "2026-01", min: 60 }, { month: "2026-02", min: 0 }, { month: "2026-03", min: 2 },
  ]);
});
