/**
 * Living Galaxy: pure game rules (no I/O, no rendering) so they can be unit tested and reused by the
 * server, the 3D scene, the 2D fallback and the browser-only demo.
 *
 * XP is the only resource. Restoring or upgrading an object is a server-side ledger transaction
 * (see lib/actions/galaxy.ts). Nothing here can grant XP, and nothing is ever destroyed: inactivity only
 * adds dust and dims the star until the next completed focus session.
 */

export type GalaxyKind = "beacon" | "satellite" | "moon" | "module" | "belt" | "planet" | "station";
export type GalaxySize = "small" | "medium" | "large";
/** 0 = dormant (grey), 1 = restored, 2 = upgraded. */
export type GalaxyLevel = 0 | 1 | 2;

export type GalaxyObject = {
  id: string;
  kind: GalaxyKind;
  size: GalaxySize;
  /** Restore price in XP (default; admins can override per id in app_config "galaxy"). */
  cost: number;
  /** Object it visually belongs to (orbits / docks at). Purely visual: it never blocks a purchase. */
  parent?: string;
  /** Warm colours used when restored: [base, accent, atmosphere]. Hex strings. */
  palette: [string, string, string];
  /** Scene layout hints (orbit radius in scene units, starting angle in radians, body radius). */
  orbit: number;
  angle: number;
  radius: number;
};

/**
 * Catalog. Sums: small 600 + medium 1700 + large 3100 = 5400 XP to restore everything.
 * Upgrades cost upgradeFactor × restore (default 1.5 → 8100 XP), an optional "mastered" layer.
 * The three cheapest pieces (40, 50, 60) make a first restoration possible on day one.
 */
export const GALAXY_CATALOG: readonly GalaxyObject[] = [
  { id: "beacon-dawn", kind: "beacon", size: "small", cost: 40, palette: ["#ffd9a8", "#ee8f4a", "#ffe9c9"], orbit: 3.1, angle: 0.4, radius: 0.09 },
  { id: "sat-echo", kind: "satellite", size: "small", cost: 50, parent: "planet-tisa", palette: ["#e9e2d8", "#f8b86e", "#fcd3a5"], orbit: 0.75, angle: 1.2, radius: 0.07 },
  { id: "moon-pip", kind: "moon", size: "small", cost: 60, parent: "planet-mirel", palette: ["#e8d6c4", "#c9a27e", "#f6e3cf"], orbit: 1.0, angle: 2.4, radius: 0.13 },
  { id: "beacon-ember", kind: "beacon", size: "small", cost: 70, palette: ["#ffc79a", "#e8573f", "#ffd2b5"], orbit: 6.4, angle: 2.9, radius: 0.09 },
  { id: "belt-clear", kind: "belt", size: "small", cost: 80, palette: ["#b89a7c", "#f2c08a", "#f8dcc0"], orbit: 8.4, angle: 0, radius: 0.5 },
  { id: "sat-lyra", kind: "satellite", size: "small", cost: 90, parent: "planet-vella", palette: ["#e9e2d8", "#8ab4e8", "#cfe0f5"], orbit: 1.35, angle: 4.0, radius: 0.08 },
  { id: "module-garden", kind: "module", size: "small", cost: 100, parent: "station-haven", palette: ["#d9f0c8", "#7bd389", "#e8f8de"], orbit: 0.45, angle: 0.8, radius: 0.08 },
  { id: "beacon-halo", kind: "beacon", size: "small", cost: 110, palette: ["#fff0c2", "#f5c451", "#fff5d9"], orbit: 10.6, angle: 5.1, radius: 0.1 },

  { id: "planet-tisa", kind: "planet", size: "medium", cost: 300, palette: ["#e7b47a", "#c97b3d", "#ffcf98"], orbit: 4.2, angle: 1.0, radius: 0.42 },
  { id: "planet-embera", kind: "planet", size: "medium", cost: 350, palette: ["#e8734f", "#ffb35c", "#ff9a6b"], orbit: 5.5, angle: 3.6, radius: 0.48 },
  { id: "planet-mirel", kind: "planet", size: "medium", cost: 450, palette: ["#4a9fd0", "#79c95f", "#e6f3c4"], orbit: 7.2, angle: 5.4, radius: 0.55 },
  { id: "station-haven", kind: "station", size: "medium", cost: 600, palette: ["#f1e6d8", "#ee8f4a", "#ffd9b0"], orbit: 9.4, angle: 2.2, radius: 0.32 },

  { id: "planet-vella", kind: "planet", size: "large", cost: 1500, palette: ["#3c78d8", "#5ccfa6", "#bfe6ff"], orbit: 12.0, angle: 0.7, radius: 0.95 },
  { id: "planet-orin", kind: "planet", size: "large", cost: 1600, palette: ["#e7a35f", "#f2789a", "#ffc58f"], orbit: 15.0, angle: 3.9, radius: 1.25 },
];

export type GalaxyTuning = {
  /** Per-object restore price overrides (id → XP). */
  prices?: Record<string, number>;
  /** Upgrade price as a multiple of the restore price. */
  upgradeFactor?: number;
  /** Days without any activity before dust starts to settle. */
  graceDays?: number;
  /** Days over which dust grows from 0 to full after the grace period. */
  dustDays?: number;
};

export const DEFAULT_GALAXY_TUNING: Required<GalaxyTuning> = { prices: {}, upgradeFactor: 1.5, graceDays: 1, dustDays: 6 };

export function tuning(t: GalaxyTuning | undefined): Required<GalaxyTuning> {
  const u = { ...DEFAULT_GALAXY_TUNING, ...(t ?? {}) };
  return {
    prices: u.prices ?? {},
    upgradeFactor: clamp(Number(u.upgradeFactor) || 1.5, 1, 5),
    graceDays: clamp(Math.round(Number(u.graceDays) || 1), 1, 14),
    dustDays: clamp(Math.round(Number(u.dustDays) || 6), 1, 60),
  };
}

export function findObject(id: string): GalaxyObject | undefined {
  return GALAXY_CATALOG.find((o) => o.id === id);
}

export function restoreCost(o: GalaxyObject, t?: GalaxyTuning): number {
  const p = tuning(t).prices[o.id];
  return Number.isInteger(p) && p > 0 ? p : o.cost;
}

export function upgradeCost(o: GalaxyObject, t?: GalaxyTuning): number {
  return Math.round(restoreCost(o, t) * tuning(t).upgradeFactor / 10) * 10;
}

/** Price of the next step for an object at `level`, or null when it is fully upgraded. */
export function nextStepCost(o: GalaxyObject, level: GalaxyLevel, t?: GalaxyTuning): number | null {
  if (level === 0) return restoreCost(o, t);
  if (level === 1) return upgradeCost(o, t);
  return null;
}

export type StepCheck = { ok: true; cost: number; to: 1 | 2 } | { ok: false; reason: "unknown" | "maxed" | "not-enough-xp"; cost: number | null; missing?: number };

/** Server and client use the same rule. The server re-checks inside a locked transaction. */
export function checkStep(id: string, level: GalaxyLevel, balance: number, t?: GalaxyTuning): StepCheck {
  const o = findObject(id);
  if (!o) return { ok: false, reason: "unknown", cost: null };
  const cost = nextStepCost(o, level, t);
  if (cost == null) return { ok: false, reason: "maxed", cost: null };
  if (balance < cost) return { ok: false, reason: "not-enough-xp", cost, missing: cost - balance };
  return { ok: true, cost, to: (level + 1) as 1 | 2 };
}

export function totals(t?: GalaxyTuning) {
  const restore = GALAXY_CATALOG.reduce((s, o) => s + restoreCost(o, t), 0);
  const upgrade = GALAXY_CATALOG.reduce((s, o) => s + upgradeCost(o, t), 0);
  return { restore, upgrade, all: restore + upgrade, count: GALAXY_CATALOG.length };
}

/** Two progress bars: "Restored" (every object at least level 1) and "Mastered" (every object level 2). */
export function progress(levels: Record<string, GalaxyLevel>, t?: GalaxyTuning) {
  const tot = totals(t);
  let restoredXp = 0, masteredXp = 0, restored = 0, mastered = 0;
  for (const o of GALAXY_CATALOG) {
    const l = levels[o.id] ?? 0;
    if (l >= 1) { restored++; restoredXp += restoreCost(o, t); }
    if (l >= 2) { mastered++; masteredXp += upgradeCost(o, t); }
  }
  return {
    restored, mastered, count: tot.count,
    restoredPct: tot.restore ? restoredXp / tot.restore : 0,
    masteredPct: tot.upgrade ? masteredXp / tot.upgrade : 0,
    complete: restored === tot.count,
    masteredAll: mastered === tot.count,
  };
}

/** Galaxy Rewards: the Starter Planet counts as built once every small and medium object is restored. */
export function starterCoreComplete(levels: Record<string, GalaxyLevel>): boolean {
  return GALAXY_CATALOG.filter((o) => o.size !== "large").every((o) => (levels[o.id] ?? 0) >= 1);
}

export type StarPhase = "dim" | "amber" | "warm" | "gold";

/** The star is not bought: it brightens with the focus streak. */
export function starPhase(streak: number): StarPhase {
  if (streak >= 7) return "gold";
  if (streak >= 3) return "warm";
  if (streak >= 1) return "amber";
  return "dim";
}

/** 0 = cold grey, 1 = full gold. Smooth, so the scene can interpolate colour and light. */
export function starWarmth(streak: number, dust: number): number {
  const base = streak <= 0 ? 0.12 : Math.min(1, 0.35 + 0.65 * Math.min(streak, 10) / 10);
  return clamp(base * (1 - 0.6 * dust), 0.08, 1);
}

/**
 * Dust from inactivity, 0..1. Nothing is lost: dust is only visual and the next completed focus
 * session (which sets lastActiveDay to today) clears it at once.
 */
export function dustLevel(daysSinceActive: number | null, t?: GalaxyTuning): number {
  if (daysSinceActive == null) return 0; // brand-new user: start clean, the dormant look is enough
  const { graceDays, dustDays } = tuning(t);
  if (daysSinceActive <= graceDays) return 0;
  return clamp((daysSinceActive - graceDays) / dustDays, 0, 1);
}

/** The cheapest next step the user can afford right now, if any (for a gentle hint, never a nag). */
export function cheapestAffordable(levels: Record<string, GalaxyLevel>, balance: number, t?: GalaxyTuning) {
  let best: { id: string; cost: number } | null = null;
  for (const o of GALAXY_CATALOG) {
    const c = nextStepCost(o, levels[o.id] ?? 0, t);
    if (c != null && c <= balance && (!best || c < best.cost)) best = { id: o.id, cost: c };
  }
  return best;
}

/** The cheapest next step overall (used for "X more XP until your next restoration"). */
export function cheapestNext(levels: Record<string, GalaxyLevel>, t?: GalaxyTuning) {
  let best: { id: string; cost: number } | null = null;
  for (const o of GALAXY_CATALOG) {
    const c = nextStepCost(o, levels[o.id] ?? 0, t);
    if (c != null && (!best || c < best.cost)) best = { id: o.id, cost: c };
  }
  return best;
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}
