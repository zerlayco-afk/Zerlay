import "server-only";
import { sql, type Db, type Tx } from "./db";
import { diffDays, localDay } from "./time";
import { starterCoreComplete, tuning, type GalaxyLevel, type GalaxyTuning } from "@/lib/game/galaxy";
import { LEGENDARY_IDS, type ItemPrices, type Placement } from "@/lib/game/galaxy-items";
import type { GalaxyStepId, LadderPrices, UnlockStats } from "@/lib/game/rewards";

let cache: { at: number; value: Required<GalaxyTuning> } | null = null;

/** Galaxy prices and decay settings: code defaults merged with the admin override in app_config "galaxy". */
export async function galaxyTuning(db: Db | Tx = sql): Promise<Required<GalaxyTuning>> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const [row] = await db<{ value: GalaxyTuning }[]>`select value from app_config where key = 'galaxy'`;
  const value = tuning(row?.value);
  cache = { at: Date.now(), value };
  return value;
}

export function clearGalaxyCache() {
  cache = null;
}

export async function galaxyLevels(db: Db | Tx, userId: string): Promise<Record<string, GalaxyLevel>> {
  const rows = await db<{ object_id: string; level: number }[]>`select object_id, level from galaxy_objects where user_id = ${userId}`;
  return Object.fromEntries(rows.map((r) => [r.object_id, (r.level >= 2 ? 2 : 1) as GalaxyLevel]));
}

export type GalaxyState = {
  levels: Record<string, GalaxyLevel>;
  balance: number;
  streak: number;
  daysSinceActive: number | null;
  tuning: Required<GalaxyTuning>;
  history: { object_id: string; level: number; at: string }[];
};

export async function loadGalaxy(user: { id: string; timezone: string }): Promise<GalaxyState> {
  const [t, levels, [u], history] = await Promise.all([
    galaxyTuning(),
    galaxyLevels(sql, user.id),
    sql<{ xp_balance: number; current_streak: number; last_active_day: string | null }[]>`
      select xp_balance, current_streak, last_active_day::text as last_active_day from users where id = ${user.id}`,
    sql<{ object_id: string; level: number; at: string }[]>`
      select object_id, level, to_char(greatest(restored_at, coalesce(upgraded_at, restored_at)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
      from galaxy_objects where user_id = ${user.id} order by restored_at`,
  ]);
  const today = localDay(user.timezone);
  const daysSinceActive = u?.last_active_day ? Math.max(0, diffDays(today, u.last_active_day)) : null;
  // A streak only counts while it is alive (active today or yesterday).
  const streak = daysSinceActive != null && daysSinceActive <= 1 ? u?.current_streak ?? 0 : 0;
  return { levels, balance: u?.xp_balance ?? 0, streak, daysSinceActive, tuning: t, history };
}

// ---------------------------------------------------------------- Galaxy Rewards ladder

/** Legendary shop objects count toward the Expert galaxy. */
export const LEGENDARY_ITEM_IDS: string[] = [...LEGENDARY_IDS];

/** Admin price overrides for the ladder: app_config "galaxy" → { ladder: { beginner: 1000, ... } }. */
export async function ladderPrices(db: Db | Tx = sql): Promise<LadderPrices> {
  const [row] = await db<{ value: { ladder?: LadderPrices } }[]>`select value from app_config where key = 'galaxy'`;
  return row?.value?.ladder ?? {};
}

/** Everything the unlock conditions look at, counted from verified server rows only. */
export async function unlockStats(db: Db | Tx, userId: string): Promise<UnlockStats> {
  const [levels, [r]] = await Promise.all([
    galaxyLevels(db, userId),
    db<{ secs: number; best: number; tests: number; legendary: number }[]>`
      select
        (select coalesce(sum(actual_sec), 0)::int from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and verified) as secs,
        (select coalesce(best_streak, 0)::int from users where id = ${userId}) as best,
        (select count(*)::int from practice_attempts where user_id = ${userId}) as tests,
        (select count(*)::int from galaxy_inventory where user_id = ${userId} and item_id = any(${LEGENDARY_ITEM_IDS})) as legendary`,
  ]);
  return {
    starterCore: starterCoreComplete(levels),
    studyHours: Math.floor((r?.secs ?? 0) / 3600),
    bestStreak: r?.best ?? 0,
    practiceTests: r?.tests ?? 0,
    legendaryOwned: r?.legendary ?? 0,
  };
}

export async function ownedGalaxies(db: Db | Tx, userId: string): Promise<GalaxyStepId[]> {
  const rows = await db<{ galaxy_id: GalaxyStepId }[]>`select galaxy_id from user_galaxies where user_id = ${userId} order by unlocked_at`;
  return rows.map((r) => r.galaxy_id);
}

export type LadderState = { owned: GalaxyStepId[]; stats: UnlockStats; prices: LadderPrices; balance: number };

export async function loadLadder(userId: string): Promise<LadderState> {
  const [owned, stats, prices, [u]] = await Promise.all([
    ownedGalaxies(sql, userId), unlockStats(sql, userId), ladderPrices(),
    sql<{ xp_balance: number }[]>`select xp_balance from users where id = ${userId}`,
  ]);
  return { owned, stats, prices, balance: u?.xp_balance ?? 0 };
}

// ---------------------------------------------------------------- shop, inventory, layouts

export async function itemPrices(db: Db | Tx = sql): Promise<ItemPrices> {
  const [row] = await db<{ value: { itemPrices?: ItemPrices } }[]>`select value from app_config where key = 'galaxy'`;
  return row?.value?.itemPrices ?? {};
}

export type InventoryRow = { id: string; item_id: string; source: "purchase" | "collectible"; created_at: string };
export type LayoutRow = { galaxy_id: GalaxyStepId; placements: Placement[]; version: number };

export async function loadInventory(db: Db | Tx, userId: string): Promise<InventoryRow[]> {
  return db<InventoryRow[]>`select id::text, item_id, source, created_at::text from galaxy_inventory where user_id = ${userId} order by created_at`;
}

export async function loadLayouts(db: Db | Tx, userId: string): Promise<LayoutRow[]> {
  return db<LayoutRow[]>`select galaxy_id, placements, version from galaxy_layouts where user_id = ${userId}`;
}
