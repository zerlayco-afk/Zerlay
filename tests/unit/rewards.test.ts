// Run: node --experimental-strip-types --test tests/unit/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GALAXY_LADDER, applyMultipliers, capRoom, checkUnlock, coverMissedDays, flashPointsFor, highestStep, longestDayRun,
  nextStep, payableFocusMinutes, restoresLeft, stepCost, testBasePoints, REWARD_RULES, type UnlockStats,
} from "../../lib/game/rewards.ts";
import { GALAXY_CATALOG, starterCoreComplete, type GalaxyLevel } from "../../lib/game/galaxy.ts";

const st = (o: Partial<UnlockStats> = {}): UnlockStats => ({ starterCore: true, studyHours: 0, bestStreak: 0, practiceTests: 0, legendaryOwned: 0, ...o });

test("ladder: owner-chosen prices and growing multipliers", () => {
  assert.deepEqual(GALAXY_LADDER.map((s) => s.cost), [0, 1000, 2000, 4000, 8000]);
  const m = GALAXY_LADDER.map((s) => s.multiplier);
  assert.deepEqual(m, [1, 1.2, 1.5, 2, 2.5]);
  for (let i = 1; i < m.length; i++) assert.ok(m[i] > m[i - 1]);
});

test("highest step and next step", () => {
  assert.equal(highestStep([]).id, "starter");
  assert.equal(highestStep(["starter", "beginner", "intermediate"]).multiplier, 1.5);
  assert.equal(nextStep(["starter"])?.id, "beginner");
  assert.equal(nextStep(["starter", "beginner", "intermediate", "advanced", "expert"]), null);
});

test("unlock: needs the Starter Planet core for Beginner", () => {
  assert.equal(checkUnlock("beginner", ["starter"], st({ starterCore: false }), 99999).ok, false);
  const ok = checkUnlock("beginner", ["starter"], st(), 1000);
  assert.deepEqual(ok, { ok: true, cost: 1000 });
});

test("unlock: in order, never twice, with requirements and balance", () => {
  const r1 = checkUnlock("intermediate", ["starter"], st({ studyHours: 99, bestStreak: 99 }), 99999);
  assert.equal(r1.ok, false); assert.equal(!r1.ok && r1.reason, "previous");
  const r2 = checkUnlock("beginner", ["starter", "beginner"], st(), 99999);
  assert.equal(!r2.ok && r2.reason, "owned");
  const r3 = checkUnlock("intermediate", ["starter", "beginner"], st({ studyHours: 15, bestStreak: 6 }), 99999);
  assert.equal(!r3.ok && r3.reason, "requirements");
  assert.deepEqual(!r3.ok && r3.missing, [{ kind: "streak", n: 7 }]);
  const r4 = checkUnlock("intermediate", ["starter", "beginner"], st({ studyHours: 15, bestStreak: 7 }), 1999);
  assert.equal(!r4.ok && r4.reason, "not-enough-xp"); assert.equal(!r4.ok && r4.short, 1);
  assert.equal(checkUnlock("expert", ["starter", "beginner", "intermediate", "advanced"], st({ studyHours: 150, bestStreak: 30, legendaryOwned: 0 }), 99999).ok, false);
  assert.equal(checkUnlock("expert", ["starter", "beginner", "intermediate", "advanced"], st({ studyHours: 150, bestStreak: 30, legendaryOwned: 1 }), 8000).ok, true);
  assert.equal(checkUnlock("nope", ["starter"], st(), 99999).ok, false);
  assert.equal(checkUnlock("starter", [], st(), 99999).ok, false);
});

test("admin price overrides apply, bad values are ignored", () => {
  const b = GALAXY_LADDER[1];
  assert.equal(stepCost(b, { beginner: 700 }), 700);
  assert.equal(stepCost(b, { beginner: -5 }), 1000);
  assert.equal(stepCost(b, { beginner: 1.5 }), 1000);
});

test("multipliers: base stays competitive, extra is spendable only", () => {
  assert.deepEqual(applyMultipliers(25, 1, "free"), { base: 25, bonus: 0, total: 25 });
  assert.deepEqual(applyMultipliers(25, 1.5, "free"), { base: 25, bonus: 13, total: 38 });
  assert.deepEqual(applyMultipliers(25, 1.5, "gold"), { base: 25, bonus: 20, total: 45 });
  assert.deepEqual(applyMultipliers(10, 2.5, "diamond"), { base: 10, bonus: 23, total: 33 });
  assert.deepEqual(applyMultipliers(-4, 2, "gold"), { base: 0, bonus: 0, total: 0 });
});

test("practice tests: short tests pay nothing, score scales 5..15", () => {
  assert.equal(testBasePoints(4, 4), 0);
  assert.equal(testBasePoints(0, 5), 5);
  assert.equal(testBasePoints(5, 5), 15);
  assert.equal(testBasePoints(7, 10), 12);
  assert.equal(testBasePoints(20, 10), 15); // never above the max
});

test("flashcards: 5 per 20 counted reviews, max 60 a day", () => {
  assert.equal(flashPointsFor(19), 0);
  assert.equal(flashPointsFor(20), 5);
  assert.equal(flashPointsFor(21), 0);
  let total = 0;
  for (let n = 1; n <= 1000; n++) total += flashPointsFor(n);
  assert.equal(total, REWARD_RULES.flashDailyMax);
});

test("daily base cap room", () => {
  assert.equal(capRoom(0), 600);
  assert.equal(capRoom(590), 10);
  assert.equal(capRoom(700), 0);
});

test("anti-idle: enough tab-active signals pay in full, otherwise only active minutes", () => {
  assert.deepEqual(payableFocusMinutes(25, 25), { minutes: 25, full: true, idleMin: 0 });
  assert.deepEqual(payableFocusMinutes(25, 18), { minutes: 25, full: true, idleMin: 0 }); // 70% of 25 = 17.5 → 18
  assert.deepEqual(payableFocusMinutes(25, 17), { minutes: 17, full: false, idleMin: 8 });
  assert.deepEqual(payableFocusMinutes(60, 0), { minutes: 0, full: false, idleMin: 60 });
  assert.equal(payableFocusMinutes(25, 999).full, true); // extra signals never count twice
});

test("free streak restores: 4 per month, then paid freezes, else the streak restarts", () => {
  assert.equal(restoresLeft("2026-12-08", null, 0), 4);
  assert.equal(restoresLeft("2026-12-08", "2026-12", 3), 1);
  assert.equal(restoresLeft("2026-12-08", "2026-11", 4), 4); // new month resets
  assert.deepEqual(coverMissedDays(1, 4, 0), { free: 1, freezes: 0 });
  assert.deepEqual(coverMissedDays(3, 1, 2), { free: 1, freezes: 2 });
  assert.equal(coverMissedDays(3, 1, 1), null);
  assert.deepEqual(coverMissedDays(0, 0, 0), { free: 0, freezes: 0 });
});

test("starter core: small and medium objects, big planets optional", () => {
  const levels: Record<string, GalaxyLevel> = {};
  for (const o of GALAXY_CATALOG) if (o.size !== "large") levels[o.id] = 1;
  assert.equal(starterCoreComplete(levels), true);
  delete levels["beacon-dawn"];
  assert.equal(starterCoreComplete(levels), false);
});

test("longest run of days", () => {
  assert.equal(longestDayRun([]), 0);
  assert.equal(longestDayRun(["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-06"]), 3);
  assert.equal(longestDayRun(["2026-12-31", "2027-01-01"]), 2);
});
