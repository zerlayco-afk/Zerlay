import "server-only";
import { sql } from "./db";
import { betProgress } from "./engine";
import { localDay, weekStart } from "./time";

/** This week's bet with live progress, for the XP page. */
export async function currentBet(userId: string, timezone: string) {
  const week = weekStart(localDay(timezone));
  const [bet] = await sql<{ id: string; user_id: string; stake: number; target: number; status: string; created_at: Date; week_start: string }[]>`
    select id, user_id, stake, target, status, created_at, week_start::text as week_start from focus_bets where user_id = ${userId} and week_start = ${week}`;
  if (!bet) return null;
  return { ...bet, done: bet.status === "won" ? bet.target : await betProgress(sql, bet, timezone) };
}
