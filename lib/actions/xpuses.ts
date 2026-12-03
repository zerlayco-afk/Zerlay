"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { lockUser, spendXp } from "@/lib/server/engine";
import { getConfig } from "@/lib/server/config";
import { localDay, weekStart } from "@/lib/server/time";
import { act } from "./result";

/** Buys one Streak Freeze. The price and the cap come from server config; the user row is locked for the whole check. */
export async function buyStreakFreeze() {
  return act(async () => {
    const u = await actionUser();
    const { xp } = await getConfig();
    const result = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      if (user.streak_freezes >= xp.freezeMax) throw new ActionError(`You already hold ${xp.freezeMax} Streak Freezes, the most you can keep.`);
      if (user.xp_balance < xp.freezePrice) throw new ActionError(`You need ${xp.freezePrice - user.xp_balance} more XP for a Streak Freeze.`);
      // Each freeze is its own ledger entry; the locked row and the cap stop a double click from buying past the limit.
      await spendXp(tx, u.id, xp.freezePrice, "streak_freeze", `freeze:${randomUUID()}`, { label: "Streak Freeze" });
      const [row] = await tx<{ streak_freezes: number; xp_balance: number }[]>`
        update users set streak_freezes = streak_freezes + 1 where id = ${u.id} returning streak_freezes, xp_balance`;
      return { freezes: row.streak_freezes, balance: row.xp_balance };
    });
    revalidatePath("/app", "layout");
    return result;
  });
}

const BetInput = z.object({ stake: z.coerce.number().int(), target: z.coerce.number().int() });

/** Places this week's Focus Bet. One per week; the stake is taken now and paid back doubled when the target is reached. */
export async function placeFocusBet(input: z.input<typeof BetInput>) {
  return act(async () => {
    const u = await actionUser();
    const { stake, target } = BetInput.parse(input);
    const { xp } = await getConfig();
    if (stake < xp.betMinStake || stake > xp.betMaxStake) throw new ActionError(`Stake between ${xp.betMinStake} and ${xp.betMaxStake} XP.`);
    if (target < xp.betMinTarget || target > xp.betMaxTarget) throw new ActionError(`Pick between ${xp.betMinTarget} and ${xp.betMaxTarget} sessions.`);
    const result = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      const week = weekStart(localDay(user.timezone));
      const [existing] = await tx`select 1 from focus_bets where user_id = ${u.id} and week_start = ${week}`;
      if (existing) throw new ActionError("You already have a Focus Bet this week. A new one opens on Monday.");
      if (user.xp_balance < stake) throw new ActionError(`You need ${stake - user.xp_balance} more XP for that stake.`);
      const [bet] = await tx<{ id: string }[]>`insert into focus_bets (user_id, week_start, stake, target) values (${u.id}, ${week}, ${stake}, ${target}) returning id`;
      await spendXp(tx, u.id, stake, "bet_stake", `bet-stake:${bet.id}`, { bet: bet.id, target, label: `Focus Bet: ${target} sessions this week` });
      return { id: bet.id, week };
    });
    revalidatePath("/app", "layout");
    return result;
  });
}
