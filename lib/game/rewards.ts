/**
 * Galaxy Rewards: pure rules for study points (= XP) and the galaxy ladder. No I/O, so the server,
 * the UI, the simulation and unit tests share one source of truth.
 *
 * How an award works: the activity gives a BASE amount. The user's highest galaxy multiplies it and a
 * paid plan adds a percentage on top. The base is "competitive" XP: it counts for levels and
 * leaderboards. The extra (galaxy + plan) is spendable XP only, so leaderboards stay fair.
 */

export type GalaxyStepId = "starter" | "beginner" | "intermediate" | "advanced" | "expert";
export type PlanTier = "free" | "silver" | "gold" | "diamond";

/** What a user has done, used to check unlock conditions. All counts are verified server-side. */
export type UnlockStats = {
  starterCore: boolean; // every small and medium Starter Planet object restored (the big planets are optional)
  studyHours: number; // verified focus hours, lifetime
  bestStreak: number; // best study streak; missed days can be restored for free up to 4 times a month
  practiceTests: number; // graded practice attempts, lifetime
  legendaryOwned: number;
};

export type Requirement =
  | { kind: "starter" }
  | { kind: "hours"; n: number }
  | { kind: "streak"; n: number }
  | { kind: "tests"; n: number }
  | { kind: "legendary"; n: number };

export type GalaxyStep = {
  id: GalaxyStepId;
  /** Points multiplier while this is the user's highest galaxy. */
  multiplier: number;
  /** Unlock price in XP (the Starter Planet is "bought" object by object, so 0 here). */
  cost: number;
  requires: Requirement[];
  /** Visual theme: [nebula, accent, star field tint]. */
  theme: [string, string, string];
};

/**
 * Ladder (prices chosen by the owner after scripts/simulate-rewards.ts): a regular student (about 1.5 h
 * of study, 6 days a week) opens a new galaxy roughly every few weeks. Streak conditions stay fair thanks
 * to the free monthly streak restores (STREAK_RESTORES_PER_MONTH). Admins can override prices in
 * app_config "galaxy".
 */
export const GALAXY_LADDER: readonly GalaxyStep[] = [
  { id: "starter", multiplier: 1.0, cost: 0, requires: [], theme: ["#2a1d14", "#ee8f4a", "#ffd9a8"] },
  { id: "beginner", multiplier: 1.2, cost: 1000, requires: [{ kind: "starter" }], theme: ["#1d2240", "#8ab4e8", "#cfe0f5"] },
  { id: "intermediate", multiplier: 1.5, cost: 2000, requires: [{ kind: "hours", n: 15 }, { kind: "streak", n: 7 }], theme: ["#2b1638", "#c58bf2", "#ecd8ff"] },
  { id: "advanced", multiplier: 2.0, cost: 4000, requires: [{ kind: "hours", n: 50 }, { kind: "tests", n: 40 }, { kind: "streak", n: 14 }], theme: ["#0f2a2a", "#5ccfa6", "#c9f5e6"] },
  { id: "expert", multiplier: 2.5, cost: 8000, requires: [{ kind: "hours", n: 150 }, { kind: "streak", n: 30 }, { kind: "legendary", n: 1 }], theme: ["#2e1010", "#f5c451", "#fff0c2"] },
];

export const STEP_IDS = GALAXY_LADDER.map((s) => s.id);

export function findStep(id: string): GalaxyStep | undefined {
  return GALAXY_LADDER.find((s) => s.id === id);
}

/** Highest owned step (the Starter Planet is always owned). */
export function highestStep(owned: readonly string[]): GalaxyStep {
  let best = GALAXY_LADDER[0];
  for (const s of GALAXY_LADDER) if (owned.includes(s.id)) best = s;
  return best;
}

export type LadderPrices = Partial<Record<GalaxyStepId, number>>;

export function stepCost(s: GalaxyStep, prices?: LadderPrices): number {
  const p = prices?.[s.id];
  return Number.isInteger(p) && (p as number) > 0 ? (p as number) : s.cost;
}

export function requirementMet(r: Requirement, st: UnlockStats): boolean {
  switch (r.kind) {
    case "starter": return st.starterCore;
    case "hours": return st.studyHours >= r.n;
    case "streak": return st.bestStreak >= r.n;
    case "tests": return st.practiceTests >= r.n;
    case "legendary": return st.legendaryOwned >= r.n;
  }
}

export type UnlockCheck =
  | { ok: true; cost: number }
  | { ok: false; reason: "unknown" | "owned" | "previous" | "requirements" | "not-enough-xp"; cost: number; missing: Requirement[]; short?: number };

/** Same rule on client and server; the server re-checks inside a locked transaction. */
export function checkUnlock(id: string, owned: readonly string[], st: UnlockStats, balance: number, prices?: LadderPrices): UnlockCheck {
  const i = GALAXY_LADDER.findIndex((s) => s.id === id);
  if (i <= 0) return { ok: false, reason: i === 0 ? "owned" : "unknown", cost: 0, missing: [] };
  const step = GALAXY_LADDER[i];
  const cost = stepCost(step, prices);
  if (owned.includes(id)) return { ok: false, reason: "owned", cost, missing: [] };
  const prev = GALAXY_LADDER[i - 1].id;
  if (prev !== "starter" && !owned.includes(prev)) return { ok: false, reason: "previous", cost, missing: [] };
  const missing = step.requires.filter((r) => !requirementMet(r, st));
  if (missing.length) return { ok: false, reason: "requirements", cost, missing };
  if (balance < cost) return { ok: false, reason: "not-enough-xp", cost, missing: [], short: cost - balance };
  return { ok: true, cost };
}

/** The step a user can work toward next (null when Expert is owned). */
export function nextStep(owned: readonly string[]): GalaxyStep | null {
  const top = highestStep(owned);
  const i = GALAXY_LADDER.indexOf(top);
  return GALAXY_LADDER[i + 1] ?? null;
}

// ---------------------------------------------------------------- earning

export const PLAN_BONUS: Record<PlanTier, number> = { free: 0, silver: 0.1, gold: 0.2, diamond: 0.3 };

/** base × galaxy × (1 + plan bonus + planet bonus), rounded. The extra part is never negative. */
export function applyMultipliers(base: number, galaxyMultiplier: number, tier: PlanTier, planetBonus = 0) {
  const b = Math.max(0, Math.floor(base));
  const total = Math.round(b * galaxyMultiplier * (1 + (PLAN_BONUS[tier] ?? 0) + Math.max(0, planetBonus)));
  return { base: b, bonus: Math.max(0, total - b), total: Math.max(b, total) };
}

export const REWARD_RULES = {
  /** Base points from all study sources per local day. Bonuses on top are not capped separately. */
  dailyBaseCap: 600,
  testMinQuestions: 5,
  testsPerDay: 6,
  flashBlock: 20,
  flashBlockPoints: 5,
  flashDailyMax: 60,
  /** A review shown less than this long after the previous one does not count toward a block. */
  flashMinGapSec: 2,
  homeworkSubmit: 20,
  homeworkGood: 10,
  homeworkGoodScore: 70,
  /** Share of expected "tab active" signals a focus session needs to pay in full. */
  focusActiveShare: 0.7,
} as const;

/** Practice test: 5 + up to 10 by score. Tests shorter than 5 questions pay nothing. */
export function testBasePoints(score: number, total: number): number {
  if (!Number.isFinite(total) || total < REWARD_RULES.testMinQuestions) return 0;
  const share = Math.max(0, Math.min(1, score / total));
  return 5 + Math.round(10 * share);
}

/** Flashcards: how many points a new counted review unlocks (5 at every 20th counted review, max 60/day). */
export function flashPointsFor(countedToday: number): number {
  if (countedToday <= 0 || countedToday % REWARD_RULES.flashBlock !== 0) return 0;
  const earnedBefore = ((countedToday / REWARD_RULES.flashBlock) - 1) * REWARD_RULES.flashBlockPoints;
  return earnedBefore + REWARD_RULES.flashBlockPoints <= REWARD_RULES.flashDailyMax ? REWARD_RULES.flashBlockPoints : 0;
}

/** Remaining room under the daily base cap. */
export function capRoom(baseEarnedToday: number): number {
  return Math.max(0, REWARD_RULES.dailyBaseCap - baseEarnedToday);
}

/**
 * Anti-idle for focus: the client sends a "tab active" signal about once a minute. With enough signals
 * the session pays its full tier; otherwise it pays as if it lasted only the active minutes.
 */
export function payableFocusMinutes(plannedMin: number, pings: number): { minutes: number; full: boolean; idleMin: number } {
  const expected = Math.max(1, Math.floor(plannedMin));
  const p = Math.max(0, Math.min(expected, Math.floor(pings)));
  if (p >= Math.ceil(expected * REWARD_RULES.focusActiveShare)) return { minutes: plannedMin, full: true, idleMin: 0 };
  return { minutes: p, full: false, idleMin: expected - p };
}

/** Longest run of consecutive days in a sorted-or-not list of YYYY-MM-DD strings. */
export function longestDayRun(days: readonly string[]): number {
  const uniq = [...new Set(days)].sort();
  let best = 0, run = 0, prev: number | null = null;
  for (const d of uniq) {
    const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000;
    run = prev !== null && t - prev === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

// ---------------------------------------------------------------- streak restores

/** Missed study days covered for free each calendar month (before paid Streak Freezes are used). */
export const STREAK_RESTORES_PER_MONTH = 4;

/** Free restores left this month. `usedMonth` is the YYYY-MM the counter belongs to. */
export function restoresLeft(today: string, usedMonth: string | null, used: number): number {
  const used2 = usedMonth === today.slice(0, 7) ? Math.max(0, used) : 0;
  return Math.max(0, STREAK_RESTORES_PER_MONTH - used2);
}

/**
 * How a gap of `missed` days is covered: free restores first, then paid freezes. Returns null when the
 * gap can't be fully covered (the streak then restarts and nothing is spent).
 */
export function coverMissedDays(missed: number, freeLeft: number, freezes: number): { free: number; freezes: number } | null {
  if (missed <= 0) return { free: 0, freezes: 0 };
  const free = Math.min(missed, Math.max(0, freeLeft));
  const paid = missed - free;
  if (paid > Math.max(0, freezes)) return null;
  return { free, freezes: paid };
}
