import { test } from "node:test";
import assert from "node:assert/strict";
import { detectPatterns, isPostpone, patternText } from "../../lib/coach/patterns.ts";

const T = (o: Partial<{ title: string; due: string | null; est: number | null; spent: number; postponed: number; steps: number }>) => ({ title: "x", due: null, est: null, spent: 0, postponed: 0, steps: 0, ...o });

test("postponed 3+ times is reported, most-moved first, at most 2", () => {
  const p = detectPatterns({ today: "2026-05-10", tasks: [T({ title: "A", postponed: 3 }), T({ title: "B", postponed: 5 }), T({ title: "C", postponed: 4 }), T({ title: "D", postponed: 2 })], firstStarts: [], dayStart: 480 });
  assert.deepEqual(p.filter((x) => x.kind === "postponed").map((x) => (x as { title: string }).title), ["B", "C"]);
});

test("late start needs 4 days and a 2-hour gap", () => {
  assert.equal(detectPatterns({ today: "2026-05-10", tasks: [], firstStarts: [800, 780, 790], dayStart: 480 }).length, 0);
  const p = detectPatterns({ today: "2026-05-10", tasks: [], firstStarts: [780, 800, 760, 790], dayStart: 480 });
  assert.deepEqual(p, [{ kind: "late_start", usual: 785, planned: 480 }]);
  assert.equal(detectPatterns({ today: "2026-05-10", tasks: [], firstStarts: [540, 560, 550, 545], dayStart: 480 }).length, 0);
});

test("overload: big task without steps; tasks with steps are fine", () => {
  const p = detectPatterns({ today: "2026-05-10", tasks: [T({ title: "Essay", est: 180, spent: 30 }), T({ title: "Split", est: 240, steps: 3 })], firstStarts: [], dayStart: 480 });
  assert.deepEqual(p, [{ kind: "overload", title: "Essay", minutes: 150 }]);
});

test("recovery starts with the smallest overdue task", () => {
  const p = detectPatterns({ today: "2026-05-10", tasks: [T({ title: "Big", due: "2026-05-08", est: 120 }), T({ title: "Small", due: "2026-05-09", est: 15 }), T({ title: "Later", due: "2026-05-12" })], firstStarts: [], dayStart: 480 });
  const r = p.find((x) => x.kind === "recovery") as { overdue: string[]; first: string };
  assert.equal(r.first, "Small");
  assert.deepEqual([...r.overdue].sort(), ["Big", "Small"]);
});

test("no data, no patterns; text has a line per pattern", () => {
  assert.deepEqual(detectPatterns({ today: "2026-05-10", tasks: [], firstStarts: [], dayStart: 480 }), []);
  const p = detectPatterns({ today: "2026-05-10", tasks: [T({ title: "A", postponed: 3 })], firstStarts: [780, 800, 760, 790], dayStart: 480 });
  assert.equal(patternText(p).split("\n").length, 2);
  assert.match(patternText(p), /13:05/);
});

test("isPostpone", () => {
  assert.equal(isPostpone("2026-05-10", "2026-05-11", "2026-05-10"), true);
  assert.equal(isPostpone("2026-05-10", "2026-05-09", "2026-05-10"), false);
  assert.equal(isPostpone(null, "2026-05-11", "2026-05-10"), false);
  assert.equal(isPostpone("2026-05-09", null, "2026-05-10"), true);
  assert.equal(isPostpone("2026-05-20", null, "2026-05-10"), false);
});
