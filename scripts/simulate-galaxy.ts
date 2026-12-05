// Economy simulation for the Living Galaxy.
// Run: node --experimental-strip-types --no-warnings scripts/simulate-galaxy.ts
//
// Earning model = the approved XP v2 rules (the live engine still uses the old tiers until phase "XP v2"):
//   sessions 10/25/50/90 min = 10/30/65/120 XP, +10 for the first session of the day,
//   streak bonus +5% of session XP per consecutive active day (max +25%),
//   minutes beyond 240 per day pay 50%, task bonus +15 (task has ≥25 verified min, max 3/day),
//   hard cap 450 XP per day. Other rewards (achievements, challenges) are NOT counted, so real users
//   progress a little faster than shown.
// Spending: restore the cheapest dormant object as soon as it is affordable; upgrades only after
// everything is restored (the optional "mastered" layer).
import { GALAXY_CATALOG, restoreCost, upgradeCost, type GalaxyLevel } from "../lib/game/galaxy.ts";

const TIERS: [number, number][] = [[10, 10], [25, 30], [50, 65], [90, 120]];
const sessionXp = (min: number) => TIERS.reduce((xp, [m, x]) => (min >= m ? x : xp), 0);

type Day = { sessions: number[]; taskBonuses: number } | null;
type Profile = { name: string; desc: string; day: (d: number) => Day };

const profiles: Profile[] = [
  { name: "Light", desc: "3 days a week (Mon/Wed/Fri), one 25-min session, 1 task bonus", day: (d) => ([0, 2, 4].includes(d % 7) ? { sessions: [25], taskBonuses: 1 } : null) },
  { name: "Average", desc: "6 days a week, two 25-min sessions, 1 task bonus", day: (d) => (d % 7 !== 6 ? { sessions: [25, 25], taskBonuses: 1 } : null) },
  { name: "Heavy", desc: "every day, 4 h (90+90+50+10), 3 task bonuses", day: () => ({ sessions: [90, 90, 50, 10], taskBonuses: 3 }) },
];

function earnDay(day: Exclude<Day, null>, streak: number) {
  let minutes = 0, xp = 0;
  for (const m of day.sessions) {
    let s = sessionXp(m);
    if (minutes >= 240) s = Math.floor(s / 2); // soft cap
    minutes += m;
    xp += s;
  }
  const streakBonus = Math.floor(xp * Math.min(0.25, 0.05 * streak));
  const total = xp + streakBonus + 10 + 15 * Math.min(3, day.taskBonuses);
  return Math.min(450, total);
}

const small = new Set(GALAXY_CATALOG.filter((o) => o.size === "small").map((o) => o.id));
const medium = new Set(GALAXY_CATALOG.filter((o) => o.size === "medium").map((o) => o.id));
const large = new Set(GALAXY_CATALOG.filter((o) => o.size === "large").map((o) => o.id));

for (const p of profiles) {
  const lv: Record<string, GalaxyLevel> = {};
  let bal = 0, streak = 0, earned = 0, activeDays = 0;
  const firsts: Record<string, number | null> = { first: null, third: null, medium: null, large: null, restored: null, mastered: null };
  let restoredCount = 0;
  for (let d = 0; d < 800 && firsts.mastered == null; d++) {
    const day = p.day(d);
    if (day) {
      streak = streak + 1; // a missed day resets below
      const e = earnDay(day, streak);
      bal += e; earned += e; activeDays++;
    } else streak = 0;
    for (;;) {
      const allRestored = GALAXY_CATALOG.every((o) => (lv[o.id] ?? 0) >= 1);
      const options = GALAXY_CATALOG
        .filter((o) => (allRestored ? (lv[o.id] ?? 0) === 1 : (lv[o.id] ?? 0) === 0))
        .map((o) => ({ o, c: allRestored ? upgradeCost(o) : restoreCost(o) }))
        .sort((a, b) => a.c - b.c);
      const pick = options[0];
      if (!pick || pick.c > bal) break;
      bal -= pick.c;
      lv[pick.o.id] = ((lv[pick.o.id] ?? 0) + 1) as GalaxyLevel;
      const day1 = d + 1;
      if (!allRestored) {
        restoredCount++;
        if (restoredCount === 1) firsts.first = day1;
        if (restoredCount === 3) firsts.third = day1;
        if (medium.has(pick.o.id) && firsts.medium == null) firsts.medium = day1;
        if (large.has(pick.o.id) && firsts.large == null) firsts.large = day1;
        if (GALAXY_CATALOG.every((o) => (lv[o.id] ?? 0) >= 1)) firsts.restored = day1;
      } else if (GALAXY_CATALOG.every((o) => (lv[o.id] ?? 0) >= 2)) firsts.mastered = day1;
    }
  }
  const wk = (n: number | null) => (n == null ? "—" : `day ${n} (${(n / 7).toFixed(1)} wk)`);
  console.log(`\n${p.name}: ${p.desc}`);
  console.log(`  avg XP per active day: ${Math.round(earned / Math.max(1, activeDays))}`);
  console.log(`  first restoration:  ${wk(firsts.first)}`);
  console.log(`  third restoration:  ${wk(firsts.third)}`);
  console.log(`  first planet (medium): ${wk(firsts.medium)}`);
  console.log(`  first large planet: ${wk(firsts.large)}`);
  console.log(`  galaxy restored:    ${wk(firsts.restored)}`);
  console.log(`  galaxy mastered:    ${wk(firsts.mastered)}`);
}
void small;
