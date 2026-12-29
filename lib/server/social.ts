import "server-only";
import { sql } from "./db";

export type Period = "week" | "month" | "all";
export type Scope = "global" | "friends";
export type BoardRow = { id: string; username: string; display_name: string; xp: number; rank: number; avatar: Record<string, unknown> | null; frame: Record<string, unknown> | null; me: boolean };

function startOf(period: Period) {
  if (period === "all") return null;
  const now = new Date();
  if (period === "month") return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dow = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - (dow === 0 ? 6 : dow - 1));
  return d;
}

export async function friendIds(userId: string) {
  const rows = await sql<{ id: string }[]>`
    select case when requester_id = ${userId} then addressee_id else requester_id end as id
    from friendships where status = 'accepted' and (requester_id = ${userId} or addressee_id = ${userId})`;
  return rows.map((r) => r.id);
}

/**
 * Ranks by eligible XP earned in the period: competitive earnings only
 * (no purchases, no admin adjustments; subscriptions never add XP).
 */
export async function leaderboard(userId: string, scope: Scope, period: Period, range?: { from: string; to: string }, memberIds?: string[]) {
  const start = range ? new Date(`${range.from}T00:00:00Z`) : startOf(period);
  const end = range ? new Date(`${range.to}T23:59:59Z`) : null;
  const ids = memberIds ?? (scope === "friends" ? [...(await friendIds(userId)), userId] : null);
  const rows = await sql<Omit<BoardRow, "me">[]>`
    with scores as (
      select x.user_id, sum(x.amount)::int as xp from xp_transactions x
      where x.competitive and x.amount > 0
        ${start ? sql`and x.created_at >= ${start}` : sql``}
        ${end ? sql`and x.created_at <= ${end}` : sql``}
        ${ids ? sql`and x.user_id = any(${ids})` : sql``}
      group by x.user_id
    ), visible as (
      select s.user_id, s.xp from scores s join users u on u.id = s.user_id
      where u.disabled_at is null and (not u.is_demo and not u.is_guest or u.id = ${userId}) and (
        u.id = ${userId}
        ${memberIds ? sql`or true` : scope === "friends" ? sql`or u.show_activity` : sql`or (u.is_public and u.show_activity)`}
      )
    )
    select u.id, u.username::text as username, u.display_name, v.xp, (rank() over (order by v.xp desc))::int as rank,
      (select s.preview from equipped_items e join store_items s on s.id = e.item_id where e.user_id = u.id and e.slot = 'avatar' and s.tier_required = 'free') as avatar,
      (select s.preview from equipped_items e join store_items s on s.id = e.item_id where e.user_id = u.id and e.slot = 'frame' and s.tier_required = 'free') as frame
    from visible v join users u on u.id = v.user_id
    order by v.xp desc, u.username limit 100`;
  return rows.map((r) => ({ ...r, me: r.id === userId }));
}

export type Standing = { period: Period; rank: number; total: number; xp: number; toNext: number | null; topPercent: number };

/**
 * The user's place among ALL active accounts (private ones included, demo accounts excluded), for each period.
 * Only the user's own position is returned, so nobody's private data is exposed. Ties share a rank.
 */
export async function myStandings(userId: string): Promise<Standing[]> {
  const periods: Period[] = ["week", "month", "all"];
  return Promise.all(periods.map(async (period) => {
    const start = startOf(period);
    const [row] = await sql<{ rank: number; total: number; xp: number; above: number | null }[]>`
      with scores as (
        select u.id, coalesce(sum(x.amount), 0)::int as xp
        from users u
        left join xp_transactions x on x.user_id = u.id and x.competitive and x.amount > 0 ${start ? sql`and x.created_at >= ${start}` : sql``}
        where u.disabled_at is null and (not u.is_demo and not u.is_guest or u.id = ${userId})
        group by u.id
      ), me as (select xp from scores where id = ${userId})
      select (select count(*) from scores s, me where s.xp > me.xp)::int + 1 as rank,
             (select count(*) from scores)::int as total,
             (select xp from me) as xp,
             (select min(s.xp) from scores s, me where s.xp > me.xp) as above`;
    const total = Math.max(1, row.total);
    return {
      period, rank: row.rank, total, xp: row.xp ?? 0,
      toNext: row.above === null ? null : row.above - (row.xp ?? 0) + 1,
      topPercent: Math.max(1, Math.ceil((row.rank / total) * 100)),
    };
  }));
}
