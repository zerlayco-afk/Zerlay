import { test } from "node:test";
import assert from "node:assert/strict";
import { DAILY_POOL, dailyPicks, dailyProgress } from "../../lib/game/daily.ts";

test("3 different challenges a day, stable for the same day", () => {
  for (const d of ["2026-12-08", "2026-12-09", "2027-01-01", "2027-02-28"]) {
    const a = dailyPicks(d).map((c) => c.id);
    assert.equal(a.length, 3);
    assert.equal(new Set(a).size, 3);
    assert.deepEqual(dailyPicks(d).map((c) => c.id), a);
  }
});

test("over a month every challenge comes up", () => {
  const seen = new Set<string>();
  for (let i = 1; i <= 28; i++) for (const c of dailyPicks(`2026-11-${String(i).padStart(2, "0")}`)) seen.add(c.id);
  assert.equal(seen.size, DAILY_POOL.length);
});

test("progress is clamped and done at the target", () => {
  const c = DAILY_POOL.find((x) => x.id === "flash40")!;
  const counts = { focus_sessions: 0, focus_minutes: 0, tests: 0, test80: 0, flash_reviews: 25 };
  assert.deepEqual(dailyProgress(c, counts), { value: 25, done: false });
  assert.deepEqual(dailyProgress(c, { ...counts, flash_reviews: 99 }), { value: 40, done: true });
});
