import "server-only";
import { cache } from "react";
import { sql } from "./db";
import { getConfig, levelInfo, tierRank, type Tier } from "./config";
import { getTier } from "./entitlements";
import { diffDays, localDay } from "./time";
import type { SessionUser } from "./auth";

export type Equipped = Record<string, { item_id: string; preview: Record<string, unknown>; name: string }>;

/** Items the user has equipped and is still entitled to (subscription-exclusive items need the tier). */
export const getEquipped = cache(async (userId: string, tier: Tier): Promise<Equipped> => {
  const rows = await sql<{ slot: string; item_id: string; preview: Record<string, unknown>; name: string; tier_required: Tier }[]>`
    select e.slot, e.item_id, s.preview, s.name, s.tier_required from equipped_items e join store_items s on s.id = e.item_id where e.user_id = ${userId}`;
  const out: Equipped = {};
  for (const r of rows) if (tierRank(tier) >= tierRank(r.tier_required)) out[r.slot] = { item_id: r.item_id, preview: r.preview, name: r.name };
  return out;
});

/** Data every app page needs (shell, top bar). */
export const getShell = cache(async (user: SessionUser) => {
  const [tier, cfg, [{ unread }], owned] = await Promise.all([
    getTier(user.id),
    getConfig(),
    sql<{ unread: number }[]>`select count(*)::int as unread from notifications where user_id = ${user.id} and read_at is null`,
    sql<{ item_id: string }[]>`select item_id from purchases where user_id = ${user.id}`,
  ]);
  const equipped = await getEquipped(user.id, tier);
  const level = levelInfo(user.xp_lifetime, cfg.levels);
  const today = localDay(user.timezone);
  // A streak is "alive" if the last active day was today or yesterday, or the missed days since are covered by Streak Freezes.
  const gap = user.last_active_day ? diffDays(today, user.last_active_day) : null;
  const streakAlive = gap !== null && gap <= 1 + (user.streak_freezes ?? 0);
  return {
    tier,
    plan: cfg.plans[tier],
    level,
    unread,
    equipped,
    owned: new Set(owned.map((o) => o.item_id)),
    today,
    streak: streakAlive ? user.current_streak : 0,
  };
});
