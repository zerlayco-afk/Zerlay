import "server-only";
import { sql, type Db, type Tx } from "./db";
import { diffDays, localDay } from "./time";
import { tuning, type GalaxyLevel, type GalaxyTuning } from "@/lib/game/galaxy";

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
