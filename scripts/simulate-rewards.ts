// Economy simulation for Galaxy Rewards (study points = XP, galaxy ladder with multipliers).
// Run: node --experimental-strip-types --no-warnings scripts/simulate-rewards.ts
//
// Earning uses the live focus tiers (10/25/60/90/120 min = 10/15/25/35/45 XP) plus the new study
// sources from lib/game/rewards.ts (practice tests, flashcards, homework). Bonuses that need other
// conditions (daily/weekly goals, streak-7, achievements, challenges) are left out on purpose, so real
// users progress somewhat faster than shown. Missed days use the free monthly streak restores. Spending: restore the cheapest small/medium Starter Planet
// object as soon as it is affordable (the optional big planets are skipped), then buy the next galaxy as soon as conditions and balance allow.
// Shop items are ignored (they compete for the same XP), so read the numbers as "fastest possible".
import { GALAXY_CATALOG, restoreCost, starterCoreComplete, type GalaxyLevel } from "../lib/game/galaxy.ts";
import { GALAXY_LADDER, applyMultipliers, checkUnlock, testBasePoints, REWARD_RULES, type PlanTier, type UnlockStats, STREAK_RESTORES_PER_MONTH } from "../lib/game/rewards.ts";

const TIERS: [number, number][] = [[10, 10], [25, 15], [60, 25], [90, 35], [120, 45]];
const sessionXp = (min: number) => TIERS.reduce((xp, [m, x]) => (min >= m ? x : xp), 0);

type Day = { sessions: number[]; tests: number[]; cards: number; homework: number } | null;
type Profile = { name: string; desc: string; day: (d: number) => Day };

const profiles: Profile[] = [
  { name: "Casual", desc: "5 days/week: one 30-min session, 20 cards, a test twice a week", day: (d) => (d % 7 < 5 ? { sessions: [30], tests: d % 7 === 1 || d % 7 === 3 ? [0.7] : [], cards: 20, homework: 0 } : null) },
  { name: "Regular", desc: "6 days/week, ~1.5 h: 60 + 25 min, 40 cards, one test a day, homework twice a week", day: (d) => (d % 7 !== 6 ? { sessions: [60, 25], tests: [0.75], cards: 40, homework: d % 7 === 1 || d % 7 === 4 ? 1 : 0 } : null) },
  { name: "Intensive", desc: "every day, ~3 h: 90 + 60 + 25 min, 60 cards, two tests, homework 3×/week", day: (d) => ({ sessions: [90, 60, 25], tests: [0.8, 0.85], cards: 60, homework: [1, 3, 5].includes(d % 7) ? 1 : 0 }) },
];

function dayBase(day: Exclude<Day, null>) {
  let xp = 0;
  for (const m of day.sessions) xp += sessionXp(m);
  for (const s of day.tests.slice(0, REWARD_RULES.testsPerDay)) xp += testBasePoints(Math.round(s * 10), 10);
  xp += Math.min(REWARD_RULES.flashDailyMax, Math.floor(day.cards / REWARD_RULES.flashBlock) * REWARD_RULES.flashBlockPoints);
  xp += day.homework * (REWARD_RULES.homeworkSubmit + REWARD_RULES.homeworkGood);
  return Math.min(REWARD_RULES.dailyBaseCap, xp);
}

function run(p: Profile, tier: PlanTier, maxDays = 730) {
  const restored = new Set<string>();
  const owned: string[] = ["starter"];
  const reached: Record<string, number> = {};
  let balance = 0, hours = 0, streak = 0, best = 0, tests = 0, freeUsed = 0, month = -1;
  for (let d = 0; d < maxDays; d++) {
    const day = p.day(d);
    if (Math.floor(d / 30) !== month) { month = Math.floor(d / 30); freeUsed = 0; }
    if (!day) { if (freeUsed < STREAK_RESTORES_PER_MONTH) freeUsed++; else streak = 0; continue; } // a free restore keeps the streak
    streak++; best = Math.max(best, streak); tests += day.tests.length;
    hours += day.sessions.reduce((a, b) => a + b, 0) / 60;
    const mult = GALAXY_LADDER.filter((s) => owned.includes(s.id)).at(-1)!.multiplier;
    balance += applyMultipliers(dayBase(day), mult, tier).total;

    // Starter Planet: restore cheapest first.
    for (const o of [...GALAXY_CATALOG].filter((x) => x.size !== "large").sort((a, b) => restoreCost(a) - restoreCost(b))) {
      if (restored.has(o.id)) continue;
      if (balance < restoreCost(o)) break;
      balance -= restoreCost(o); restored.add(o.id);
    }
    const levels = Object.fromEntries([...restored].map((id) => [id, 1 as GalaxyLevel]));
    const core = starterCoreComplete(levels);
    if (core && reached.starter == null) reached.starter = d + 1;

    const stats: UnlockStats = { starterCore: core, studyHours: hours, bestStreak: best, practiceTests: tests, legendaryOwned: owned.includes("advanced") ? 1 : 0 };
    for (const s of GALAXY_LADDER.slice(1)) {
      if (owned.includes(s.id)) continue;
      const c = checkUnlock(s.id, owned, stats, balance);
      if (c.ok) { balance -= c.cost; owned.push(s.id); reached[s.id] = d + 1; }
      break;
    }
  }
  return reached;
}

const steps = ["starter", ...GALAXY_LADDER.slice(1).map((s) => s.id)];
console.log("Days until each step is reached (Starter = every small and medium object restored). '-' = not within 2 years.\n");
for (const tier of ["free", "gold"] as PlanTier[]) {
  console.log(`Plan: ${tier}`);
  console.log(["profile".padEnd(10), ...steps.map((s) => s.padStart(13))].join(""));
  for (const p of profiles) {
    const r = run(p, tier);
    console.log([p.name.padEnd(10), ...steps.map((s) => String(r[s] ?? "-").padStart(13))].join(""));
  }
  console.log("");
}
for (const p of profiles) console.log(`${p.name}: ${p.desc}`);
console.log("\nThe Legendary condition for Expert is modelled as 'bought one after Advanced'.");
