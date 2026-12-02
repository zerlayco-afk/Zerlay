import "server-only";
import { sql } from "./db";
import { achievementProgress, achievementStats } from "./engine";
import { getConfig, levelInfo, tierRank, type Tier } from "./config";

export async function achievementGallery(userId: string, tier: Tier) {
  const cfg = await getConfig();
  const [all, unlocked, stats] = await Promise.all([
    sql<{ id: string; name: string; description: string; icon: string; criteria: { type: string; count: number }; xp_reward: number; tier_required: Tier }[]>`
      select id, name, description, icon, criteria, xp_reward, tier_required from achievements where active order by sort`,
    sql<{ achievement_id: string; unlocked_at: string }[]>`select achievement_id, unlocked_at::text as unlocked_at from user_achievements where user_id = ${userId}`,
    achievementStats(sql, userId),
  ]);
  const level = levelInfo(stats.xp_lifetime, cfg.levels).level;
  const map = new Map(unlocked.map((u) => [u.achievement_id, u.unlocked_at]));
  return {
    stats,
    items: all.map((a) => ({
      id: a.id, name: a.name, description: a.description, icon: a.icon, xp: a.xp_reward, tier: a.tier_required,
      unlockedAt: map.get(a.id) ?? null,
      progress: achievementProgress(a.criteria, stats, level), target: a.criteria.count,
      available: tierRank(tier) >= tierRank(a.tier_required),
    })),
  };
}

/**
 * When each level was reached, derived from the XP ledger: lifetime XP is the running sum of
 * positive transactions, so the first transaction that pushes it past a threshold marks the level-up.
 * Levels reached under older thresholds are not rewritten; this reflects the current level table.
 */
export async function levelHistory(userId: string, levels: { level: number; name: string; xp: number }[]) {
  const steps = levels.filter((l) => l.xp > 0);
  if (!steps.length) return [];
  const rows = await sql<{ level: number; reached_at: string }[]>`
    with running as (
      select created_at, sum(amount) over (order by id) as total
      from xp_transactions where user_id = ${userId} and amount > 0
    ), thresholds as (
      select (t->>'level')::int as level, (t->>'xp')::int as xp from jsonb_array_elements(${sql.json(steps as never)}::jsonb) t
    )
    select th.level, (select min(r.created_at) from running r where r.total >= th.xp)::text as reached_at
    from thresholds th order by th.level`;
  const names = new Map(levels.map((l) => [l.level, l.name]));
  return rows.filter((r) => r.reached_at).map((r) => ({ level: r.level, name: names.get(r.level) ?? "", reachedAt: r.reached_at }));
}
