import { test } from "node:test";
import assert from "node:assert/strict";
import { words } from "../../lib/server/coach-offline-text.ts";

test("offline coach text: plurals, lists, quotes", () => {
  const en = words("en"), ru = words("ru"), az = words("az");
  assert.equal(en.n(1, "task"), "1 task");
  assert.equal(en.n(3, "task"), "3 tasks");
  assert.deepEqual([1, 2, 5, 11, 21, 22, 25].map((k) => ru.n(k, "day")), ["1 день", "2 дня", "5 дней", "11 дней", "21 день", "22 дня", "25 дней"]);
  assert.equal(az.n(5, "task"), "5 tapşırıq");
  assert.equal(en.list(["a", "b", "c"]), "a, b and c");
  assert.equal(ru.list(["a", "b"]), "a и b");
  assert.equal(ru.q("x"), "«x»");
  assert.equal(az.weekday("2026-12-07"), "bazar ertəsi");
});

test("offline coach: the requests named in the ru/az help text are understood", () => {
  const cases: [ReturnType<typeof words>, string, string][] = [
    [words("ru"), "спланируй мой день", "dayRe"], [words("ru"), "что делать дальше", "nextRe"], [words("ru"), "расставь приоритеты", "prioRe"],
    [words("ru"), "я отстаю", "behindRe"], [words("ru"), "план на неделю", "weekRe"],
    [words("az"), "günümü planla", "dayRe"], [words("az"), "nə edim", "nextRe"], [words("az"), "prioritetləri sırala", "prioRe"],
    [words("az"), "geri qalıram", "behindRe"], [words("az"), "həftəlik plan", "weekRe"],
    [words("en"), "plan my day", "dayRe"], [words("en"), "what should i do", "nextRe"],
  ];
  for (const [w, msg, key] of cases) assert.ok((w.chat as unknown as Record<string, RegExp>)[key].test(msg), `${msg} → ${key}`);
});
