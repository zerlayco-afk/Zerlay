import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planText, planTextKeys } from "../../lib/i18n/plans.ts";

test("English and unknown (admin-edited) text come back unchanged", () => {
  assert.equal(planText("Basic task management", "en"), "Basic task management");
  assert.equal(planText("Something an admin wrote", "ru"), "Something an admin wrote");
  assert.equal(planText("Gold", "az"), "Gold");
});

test("ru and az translations are used", () => {
  assert.equal(planText("Free", "ru"), "Бесплатный");
  assert.equal(planText("5 AI requests daily", "az"), "Gündə 5 AI sorğusu");
});

test("every built-in plan text in config.ts has ru and az", () => {
  const src = readFileSync(new URL("../../lib/server/config.ts", import.meta.url), "utf8");
  const part = (a: string, b: string) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
  const want = new Set<string>();
  const plans = part("export const DEFAULT_PLANS", "/** Free limits");
  for (const m of plans.matchAll(/tagline: "([^"]+)"/g)) want.add(m[1]);
  for (const m of plans.matchAll(/highlights: \[([^\]]+)\]/g)) for (const s of m[1].matchAll(/"([^"]+)"/g)) want.add(s[1]);
  for (const s of part("export const EDU_TIERS", "] as const").matchAll(/(?:name|students): "([^"]+)"|"([^"]+)"(?=[,\]])/g)) { const v = s[1] ?? s[2]; if (!/^(classroom|department|school)$/.test(v)) want.add(v); }
  for (const m of part("export const COMPARE_ROWS", "];").matchAll(/label: "([^"]+)"/g)) want.add(m[1]);
  const have = new Set(planTextKeys());
  const missing = [...want].filter((w) => !have.has(w));
  assert.deepEqual(missing, []);
  for (const k of planTextKeys()) { assert.notEqual(planText(k, "ru"), k, k); assert.notEqual(planText(k, "az"), k, k); }
});
