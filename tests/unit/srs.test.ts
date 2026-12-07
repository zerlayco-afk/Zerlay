// Run: node --experimental-strip-types --test tests/unit/
import { test } from "node:test";
import assert from "node:assert/strict";
import { schedule, preview, status, parseBulk, MIN_EASE, type CardState } from "../../lib/study/srs.ts";

const now = new Date("2026-12-07T10:00:00Z");
const fresh: CardState = { ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };
const days = (d: Date) => Math.round((d.getTime() - now.getTime()) / 86_400_000);

test("new card: good → 1 day, easy → 4 days", () => {
  assert.equal(days(schedule(fresh, 2, now).dueAt), 1);
  assert.equal(days(schedule(fresh, 3, now).dueAt), 4);
});

test("gaps grow with each good answer", () => {
  let s: CardState = fresh; const gaps: number[] = [];
  for (let i = 0; i < 5; i++) { const r = schedule(s, 2, now); gaps.push(r.intervalDays); s = r; }
  assert.deepEqual(gaps.slice(0, 2), [1, 6]);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1], `${gaps}`);
});

test("again: back in 10 minutes, streak resets, lapse counted, ease drops but not below the floor", () => {
  const r = schedule({ ease: 1.35, intervalDays: 30, repetitions: 6, lapses: 2 }, 0, now);
  assert.equal(r.repetitions, 0); assert.equal(r.lapses, 3); assert.equal(r.intervalDays, 0);
  assert.equal(r.dueAt.getTime() - now.getTime(), 10 * 60_000);
  assert.equal(r.ease, MIN_EASE);
});

test("hard grows slower than good, easy faster", () => {
  const s: CardState = { ease: 2.5, intervalDays: 10, repetitions: 3, lapses: 0 };
  const [h, g, e] = [1, 2, 3].map((x) => schedule(s, x as 1 | 2 | 3, now).intervalDays);
  assert.ok(h < g && g < e, `${h} ${g} ${e}`);
  assert.ok(h > 10);
});

test("interval is capped at a year", () => {
  assert.equal(schedule({ ease: 3, intervalDays: 300, repetitions: 9, lapses: 0 }, 3, now).intervalDays, 365);
});

test("preview matches schedule", () => {
  const p = preview(fresh, now);
  assert.deepEqual(p[0], { minutes: 10, days: 0 });
  assert.equal(p[3].days, 4);
});

test("status buckets", () => {
  assert.equal(status({ repetitions: 0, intervalDays: 0, lapses: 0 }), "new");
  assert.equal(status({ repetitions: 0, intervalDays: 0, lapses: 1 }), "learning");
  assert.equal(status({ repetitions: 2, intervalDays: 6, lapses: 0 }), "learning");
  assert.equal(status({ repetitions: 3, intervalDays: 15, lapses: 0 }), "review");
  assert.equal(status({ repetitions: 5, intervalDays: 40, lapses: 0 }), "mastered");
});

test("bulk paste understands tabs, dashes and semicolons, skips junk", () => {
  const r = parseBulk("photosynthesis\tturning light into sugar\nmitochondria - powerhouse of the cell\n\njunk line\nH2O — water\nNaCl; salt");
  assert.deepEqual(r.map((c) => c.front), ["photosynthesis", "mitochondria", "H2O", "NaCl"]);
  assert.equal(r[1].back, "powerhouse of the cell");
  assert.equal(parseBulk("a - b\n".repeat(300)).length, 200);
  assert.equal(parseBulk("well-known - famous")[0].front, "well-known");
});

import { reviewStreak } from "../../lib/study/streak.ts";
test("review streak counts back from today, or from yesterday before today's review", () => {
  assert.equal(reviewStreak(["2026-12-07", "2026-12-06", "2026-12-05", "2026-12-03"], "2026-12-07"), 3);
  assert.equal(reviewStreak(["2026-12-06", "2026-12-05"], "2026-12-07"), 2);
  assert.equal(reviewStreak(["2026-12-04"], "2026-12-07"), 0);
  assert.equal(reviewStreak(["2026-03-01", "2026-02-28"], "2026-03-01"), 2);
});
