/**
 * Galaxy shop catalog. Lives in code (not a DB table) so prices, art and texts ship together and are
 * reviewed in git; admins can still override a price in app_config "galaxy" → { itemPrices: { id: n } }.
 * Every price is known up front: no random boxes. Names and descriptions are in messages/*.json under
 * galaxy.items.<id>. The art is procedural (SVG / three.js) from `visual`, no external images.
 */
import type { GalaxyStepId, PlanTier } from "./rewards";
import { PLANETS } from "./planets.ts";

export type ItemKind = "star" | "planet" | "moon" | "nebula" | "comet" | "ring" | "effect" | "decoration";
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type ItemAnim = "none" | "spin" | "pulse" | "twinkle" | "orbit" | "drift";

export type ItemVisual = {
  /** Main and secondary colour (hex). */
  c1: string;
  c2: string;
  /** Relative size, 0.4 – 2. */
  size: number;
  rings?: boolean;
  glow?: number; // 0 – 1
  anim: ItemAnim;
};

export type GalaxyItem = {
  id: string;
  kind: ItemKind;
  rarity: Rarity;
  price: number;
  /** The galaxy you must own to buy it ("starter" = everyone). */
  minGalaxy: GalaxyStepId;
  /** Plan needed to buy it. Cosmetic only: no item changes how many points you earn. */
  tier: PlanTier;
  /** How many copies one user can own. */
  limit: number;
  /** Collectibles are never sold: they are earned for milestones. */
  collectible?: boolean;
  /** Real Solar System body sold in the Planet Store (lib/game/planets.ts), not in the galaxy shop. */
  solar?: boolean;
  visual: ItemVisual;
};

const I = (id: string, kind: ItemKind, rarity: Rarity, price: number, minGalaxy: GalaxyStepId, visual: ItemVisual, extra: Partial<GalaxyItem> = {}): GalaxyItem =>
  ({ id, kind, rarity, price, minGalaxy, tier: "free", limit: rarity === "legendary" ? 1 : rarity === "epic" ? 2 : 5, visual, ...extra });

export const GALAXY_ITEMS: readonly GalaxyItem[] = [
  // ---- common (starter)
  I("star-ember", "star", "common", 120, "starter", { c1: "#ffb36b", c2: "#ff7a3d", size: 0.8, glow: 0.6, anim: "twinkle" }),
  I("star-frost", "star", "common", 120, "starter", { c1: "#cfe6ff", c2: "#7fb4ff", size: 0.8, glow: 0.6, anim: "twinkle" }),
  I("planet-pebble", "planet", "common", 150, "starter", { c1: "#b9a58f", c2: "#7d6a57", size: 0.7, anim: "spin" }),
  I("planet-moss", "planet", "common", 160, "starter", { c1: "#8fbf7a", c2: "#4d7a45", size: 0.8, anim: "spin" }),
  I("moon-chalk", "moon", "common", 90, "starter", { c1: "#e8e2d6", c2: "#a59d8f", size: 0.5, anim: "orbit" }),
  I("moon-rust", "moon", "common", 90, "starter", { c1: "#d08a5c", c2: "#8a4b2a", size: 0.5, anim: "orbit" }),
  I("comet-spark", "comet", "common", 140, "starter", { c1: "#fff3c4", c2: "#ffb347", size: 0.6, glow: 0.5, anim: "drift" }),
  I("deco-lantern", "decoration", "common", 80, "starter", { c1: "#ffd27a", c2: "#c47a1f", size: 0.5, glow: 0.7, anim: "pulse" }),
  I("deco-buoy", "decoration", "common", 80, "starter", { c1: "#9fe3ff", c2: "#2f86b8", size: 0.5, glow: 0.4, anim: "pulse" }),
  I("deco-flag", "decoration", "common", 100, "starter", { c1: "#ee8f4a", c2: "#f3e9dc", size: 0.5, anim: "none" }),
  I("effect-dust", "effect", "common", 110, "starter", { c1: "#f3e9dc", c2: "#ee8f4a", size: 1.2, glow: 0.3, anim: "twinkle" }),
  // ---- rare
  I("star-twin", "star", "rare", 380, "beginner", { c1: "#ffe9a8", c2: "#ff9d5c", size: 1, glow: 0.8, anim: "orbit" }),
  I("planet-tide", "planet", "rare", 420, "beginner", { c1: "#5fb4d8", c2: "#1f5f8a", size: 1, anim: "spin" }),
  I("planet-dune", "planet", "rare", 420, "beginner", { c1: "#e8c07a", c2: "#a3702e", size: 1, rings: true, anim: "spin" }),
  I("moon-glass", "moon", "rare", 300, "beginner", { c1: "#d9f2ff", c2: "#8fc4e0", size: 0.6, glow: 0.4, anim: "orbit" }),
  I("comet-blue", "comet", "rare", 360, "beginner", { c1: "#bfe4ff", c2: "#4f8fff", size: 0.8, glow: 0.7, anim: "drift" }),
  I("ring-copper", "ring", "rare", 340, "beginner", { c1: "#e0995e", c2: "#8a5226", size: 1.2, anim: "spin" }),
  I("nebula-rose", "nebula", "rare", 520, "beginner", { c1: "#f29bb8", c2: "#7a2d55", size: 1.8, glow: 0.4, anim: "drift" }),
  I("deco-observatory", "decoration", "rare", 450, "beginner", { c1: "#c9d3e0", c2: "#56657a", size: 0.8, glow: 0.3, anim: "none" }),
  I("effect-aurora", "effect", "rare", 560, "beginner", { c1: "#7ff2c4", c2: "#5a7cff", size: 1.6, glow: 0.6, anim: "drift" }),
  I("deco-satellite", "decoration", "rare", 400, "beginner", { c1: "#d6dde6", c2: "#ee8f4a", size: 0.6, anim: "orbit" }, { tier: "silver" }),
  // ---- epic
  I("star-blue-giant", "star", "epic", 900, "intermediate", { c1: "#cfe0ff", c2: "#3f6fff", size: 1.5, glow: 1, anim: "pulse" }),
  I("planet-crystal", "planet", "epic", 1100, "intermediate", { c1: "#c9a7ff", c2: "#5a2fa8", size: 1.2, glow: 0.5, anim: "spin" }),
  I("planet-lava", "planet", "epic", 1000, "intermediate", { c1: "#ff7a3d", c2: "#5a1a0a", size: 1.1, glow: 0.6, anim: "spin" }),
  I("planet-ringed-jade", "planet", "epic", 1200, "intermediate", { c1: "#7fd6a8", c2: "#1f6b4a", size: 1.3, rings: true, anim: "spin" }),
  I("nebula-violet", "nebula", "epic", 1300, "intermediate", { c1: "#b07bff", c2: "#2b1638", size: 2, glow: 0.5, anim: "drift" }),
  I("comet-golden", "comet", "epic", 950, "intermediate", { c1: "#fff0c2", c2: "#f5c451", size: 1, glow: 0.9, anim: "drift" }),
  I("ring-halo", "ring", "epic", 1000, "intermediate", { c1: "#fff3d6", c2: "#f5c451", size: 1.5, glow: 0.6, anim: "spin" }),
  I("effect-meteor-shower", "effect", "epic", 1400, "intermediate", { c1: "#fff3c4", c2: "#ff9d5c", size: 1.8, glow: 0.7, anim: "drift" }),
  I("deco-space-garden", "decoration", "epic", 1100, "intermediate", { c1: "#9fe39a", c2: "#3c7a3a", size: 0.9, glow: 0.3, anim: "pulse" }, { tier: "gold" }),
  I("planet-storm", "planet", "epic", 1500, "advanced", { c1: "#9fb8d6", c2: "#2b3a55", size: 1.4, glow: 0.4, anim: "spin" }),
  I("nebula-emerald", "nebula", "epic", 1500, "advanced", { c1: "#5ccfa6", c2: "#0f2a2a", size: 2, glow: 0.5, anim: "drift" }),
  // ---- legendary (needed for the Expert galaxy)
  I("legend-binary-suns", "star", "legendary", 3500, "advanced", { c1: "#fff0c2", c2: "#ff7a3d", size: 1.8, glow: 1, anim: "orbit" }),
  I("legend-black-pearl", "planet", "legendary", 3800, "advanced", { c1: "#3a3346", c2: "#c9a7ff", size: 1.6, rings: true, glow: 0.8, anim: "spin" }),
  I("legend-phoenix-nebula", "nebula", "legendary", 4200, "advanced", { c1: "#ff9d5c", c2: "#7a1d2e", size: 2, glow: 0.9, anim: "pulse" }),
  I("legend-crown-ring", "ring", "legendary", 4000, "advanced", { c1: "#f5c451", c2: "#fff3d6", size: 1.8, glow: 1, anim: "spin" }),
  I("legend-diamond-star", "star", "legendary", 4500, "advanced", { c1: "#e9f6ff", c2: "#8fd0ff", size: 1.6, glow: 1, anim: "twinkle" }, { tier: "diamond" }),
  // ---- collectibles: never sold, earned for milestones (step 6)
  I("collect-streak-flame", "decoration", "rare", 0, "starter", { c1: "#ff9d5c", c2: "#ffd27a", size: 0.6, glow: 0.8, anim: "pulse" }, { collectible: true, limit: 1 }),
  I("collect-first-galaxy", "star", "rare", 0, "starter", { c1: "#8ab4e8", c2: "#cfe0f5", size: 0.8, glow: 0.8, anim: "twinkle" }, { collectible: true, limit: 1 }),
  I("collect-scholar-owl", "decoration", "epic", 0, "starter", { c1: "#c9b48f", c2: "#5a4a35", size: 0.7, glow: 0.4, anim: "none" }, { collectible: true, limit: 1 }),
  I("collect-challenge-comet", "comet", "epic", 0, "starter", { c1: "#c58bf2", c2: "#ecd8ff", size: 0.9, glow: 0.9, anim: "drift" }, { collectible: true, limit: 1 }),
  // ---- Planet Store: real Solar System bodies, one copy each
  ...PLANETS.map((p) => I(p.id, "planet", p.rarity, p.price, "starter", {
    c1: p.look.palette[Math.min(2, p.look.palette.length - 1)], c2: p.look.palette[0],
    size: p.type === "dwarf" ? 0.8 : 1.1, rings: !!p.look.ring, glow: p.look.halo ? 0.3 : 0, anim: "spin",
  }, { solar: true, limit: 1 })),
];

export const RARITY_ORDER: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const satisfies readonly Rarity[];
export const RARITY_COLOR: Record<Rarity, string> = { common: "#b8ab9c", uncommon: "#6fd39a", rare: "#6fb1ff", epic: "#c58bf2", legendary: "#f5c451" };

export function findItem(id: string): GalaxyItem | undefined {
  return GALAXY_ITEMS.find((i) => i.id === id);
}

/** Legendary galaxy objects (they count for the ladder and the legendary achievement); Solar System bodies don't. */
export const LEGENDARY_IDS = GALAXY_ITEMS.filter((i) => i.rarity === "legendary" && !i.collectible && !i.solar).map((i) => i.id);

export type ItemPrices = Record<string, number>;

export function itemPrice(item: GalaxyItem, prices?: ItemPrices): number {
  const p = prices?.[item.id];
  return Number.isInteger(p) && (p as number) > 0 ? (p as number) : item.price;
}

const TIER_RANK: Record<PlanTier, number> = { free: 0, silver: 1, gold: 2, diamond: 3 };
const STEP_RANK: Record<GalaxyStepId, number> = { starter: 0, beginner: 1, intermediate: 2, advanced: 3, expert: 4 };

export type BuyCheck =
  | { ok: true; cost: number }
  | { ok: false; reason: "unknown" | "collectible" | "galaxy" | "plan" | "limit" | "not-enough-xp"; cost: number; short?: number };

/** Same rule on client and server; the server re-checks inside a locked transaction. */
export function checkBuy(id: string, ctx: { topGalaxy: GalaxyStepId; tier: PlanTier; ownedCount: number; balance: number; prices?: ItemPrices }): BuyCheck {
  const item = findItem(id);
  if (!item) return { ok: false, reason: "unknown", cost: 0 };
  if (item.collectible) return { ok: false, reason: "collectible", cost: 0 };
  const cost = itemPrice(item, ctx.prices);
  if (STEP_RANK[ctx.topGalaxy] < STEP_RANK[item.minGalaxy]) return { ok: false, reason: "galaxy", cost };
  if (TIER_RANK[ctx.tier] < TIER_RANK[item.tier]) return { ok: false, reason: "plan", cost };
  if (ctx.ownedCount >= item.limit) return { ok: false, reason: "limit", cost };
  if (ctx.balance < cost) return { ok: false, reason: "not-enough-xp", cost, short: cost - ctx.balance };
  return { ok: true, cost };
}

// ---------------------------------------------------------------- layouts

export const LAYOUT_MAX_ITEMS = 200;
/** Placement coordinates are normalised: x, y in [-1, 1] (top-down map), z (height) in [-0.3, 0.3]. */
export type Placement = { id: string; x: number; y: number; z: number; scale: number; rot: number };

export type LayoutCheck = { ok: true; placements: Placement[] } | { ok: false; reason: "too-many" | "bad-value" | "not-owned" | "duplicate" };

/** Validates a layout against the user's inventory instance ids. Rounds values so stored JSON stays small. */
export function validateLayout(raw: unknown, ownedInstanceIds: ReadonlySet<string>): LayoutCheck {
  if (!Array.isArray(raw)) return { ok: false, reason: "bad-value" };
  if (raw.length > LAYOUT_MAX_ITEMS) return { ok: false, reason: "too-many" };
  const seen = new Set<string>();
  const out: Placement[] = [];
  const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 1000) / 1000 : null);
  for (const p of raw) {
    if (!p || typeof p !== "object") return { ok: false, reason: "bad-value" };
    const r = p as Record<string, unknown>;
    if (typeof r.id !== "string") return { ok: false, reason: "bad-value" };
    if (!ownedInstanceIds.has(r.id)) return { ok: false, reason: "not-owned" };
    if (seen.has(r.id)) return { ok: false, reason: "duplicate" };
    seen.add(r.id);
    const x = num(r.x, -1, 1), y = num(r.y, -1, 1), z = num(r.z ?? 0, -0.3, 0.3), scale = num(r.scale ?? 1, 0.5, 2), rot = num(r.rot ?? 0, -180, 180);
    if (x === null || y === null || z === null || scale === null || rot === null) return { ok: false, reason: "bad-value" };
    out.push({ id: r.id, x, y, z, scale, rot });
  }
  return { ok: true, placements: out };
}
