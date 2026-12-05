// Run: node --experimental-strip-types --test tests/unit/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GALAXY_CATALOG, checkStep, cheapestAffordable, cheapestNext, dustLevel, findObject, nextStepCost,
  progress, restoreCost, starPhase, starWarmth, totals, upgradeCost, type GalaxyLevel,
} from "../../lib/game/galaxy.ts";

test("catalog totals: 5400 to restore, upgrades ~1.5x", () => {
  const t = totals();
  assert.equal(t.restore, 5400);
  assert.ok(Math.abs(t.upgrade - 8100) <= 60, `upgrade total ${t.upgrade}`);
  assert.ok(t.count >= 12 && t.count <= 20);
});

test("ids are unique and parents exist", () => {
  const ids = new Set(GALAXY_CATALOG.map((o) => o.id));
  assert.equal(ids.size, GALAXY_CATALOG.length);
  for (const o of GALAXY_CATALOG) if (o.parent) assert.ok(ids.has(o.parent), o.parent);
});

test("price bands match the agreed economy", () => {
  const sorted = [...GALAXY_CATALOG].sort((a, b) => a.cost - b.cost);
  assert.ok(sorted.slice(0, 3).every((o) => o.cost >= 40 && o.cost <= 100), "first three pieces are cheap");
  for (const o of GALAXY_CATALOG) {
    if (o.size === "small") assert.ok(o.cost >= 40 && o.cost <= 150, o.id);
    if (o.size === "medium") assert.ok(o.cost >= 300 && o.cost <= 600, o.id);
    if (o.size === "large") assert.ok(o.cost >= 1500 && o.cost <= 2500, o.id);
  }
});

test("restore then upgrade then maxed", () => {
  const o = findObject("planet-tisa")!;
  assert.equal(nextStepCost(o, 0), 300);
  assert.equal(nextStepCost(o, 1), 450);
  assert.equal(nextStepCost(o, 2), null);
});

test("checkStep: enough XP, not enough XP, maxed, unknown", () => {
  assert.deepEqual(checkStep("beacon-dawn", 0, 40), { ok: true, cost: 40, to: 1 });
  assert.deepEqual(checkStep("beacon-dawn", 0, 39), { ok: false, reason: "not-enough-xp", cost: 40, missing: 1 });
  assert.equal(checkStep("beacon-dawn", 2, 9999).ok, false);
  assert.equal((checkStep("nope", 0, 9999) as { reason: string }).reason, "unknown");
});

test("admin price overrides apply, bad values are ignored", () => {
  const o = findObject("beacon-dawn")!;
  assert.equal(restoreCost(o, { prices: { "beacon-dawn": 55 } }), 55);
  assert.equal(restoreCost(o, { prices: { "beacon-dawn": -5 } }), 40);
  assert.equal(restoreCost(o, { prices: { "beacon-dawn": 1.5 } }), 40);
  assert.equal(upgradeCost(o, { upgradeFactor: 2 }), 80);
  assert.equal(upgradeCost(o, { upgradeFactor: 99 }), 200, "factor clamped to 5");
});

test("progress has two bars", () => {
  const levels: Record<string, GalaxyLevel> = {};
  assert.equal(progress(levels).restored, 0);
  for (const o of GALAXY_CATALOG) levels[o.id] = 1;
  const p = progress(levels);
  assert.equal(p.complete, true);
  assert.equal(p.restoredPct, 1);
  assert.equal(p.masteredPct, 0);
  for (const o of GALAXY_CATALOG) levels[o.id] = 2;
  assert.equal(progress(levels).masteredAll, true);
});

test("dust: grace day, then slow growth, capped; new users start clean", () => {
  assert.equal(dustLevel(null), 0);
  assert.equal(dustLevel(0), 0);
  assert.equal(dustLevel(1), 0, "one missed day is free");
  assert.ok(dustLevel(2) > 0 && dustLevel(2) < 0.3);
  assert.equal(dustLevel(30), 1);
});

test("star brightens with streak and dims with dust, never fully dark", () => {
  assert.equal(starPhase(0), "dim");
  assert.equal(starPhase(1), "amber");
  assert.equal(starPhase(3), "warm");
  assert.equal(starPhase(7), "gold");
  assert.ok(starWarmth(7, 0) > starWarmth(1, 0));
  assert.ok(starWarmth(7, 1) < starWarmth(7, 0));
  assert.ok(starWarmth(0, 1) >= 0.08);
});

test("cheapest hints", () => {
  assert.deepEqual(cheapestNext({}), { id: "beacon-dawn", cost: 40 });
  assert.equal(cheapestAffordable({}, 39), null);
  assert.deepEqual(cheapestAffordable({ "beacon-dawn": 2 }, 55), { id: "sat-echo", cost: 50 });
});
