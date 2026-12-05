"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { lockUser, spendXp } from "@/lib/server/engine";
import { galaxyTuning } from "@/lib/server/galaxy";
import { checkStep, findObject, type GalaxyLevel } from "@/lib/game/galaxy";
import { rateLimit } from "@/lib/server/rate-limit";
import { act } from "./result";

const objectId = z.string().regex(/^[a-z0-9-]{2,60}$/, "Unknown object.");

/**
 * Restores (level 0 → 1) or upgrades (1 → 2) one galaxy object with XP.
 * Everything is checked again on the server inside one transaction with the user row locked:
 * the object exists, its current level, the price from server config, and the balance.
 * The ledger ref key is unique per user, object and level, so a double click or replay can't pay twice.
 */
export async function advanceGalaxyObject(id: string) {
  return act(async () => {
    const u = await actionUser();
    const oid = objectId.parse(id);
    const obj = findObject(oid);
    if (!obj) throw new ActionError("Unknown object.");
    if (!(await rateLimit(`galaxy:${u.id}`, 30, 60))) throw new ActionError("That’s a lot of clicks at once. Wait a moment and try again.");
    const t = await galaxyTuning();
    const result = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      const [row] = await tx<{ level: number }[]>`select level from galaxy_objects where user_id = ${u.id} and object_id = ${oid} for update`;
      const level = (row?.level ?? 0) as GalaxyLevel;
      const step = checkStep(oid, level, user.xp_balance, t);
      if (!step.ok) {
        if (step.reason === "maxed") throw new ActionError("This one is already fully upgraded.");
        if (step.reason === "not-enough-xp") throw new ActionError(`You need ${step.missing} more XP for this. Every finished focus session brings XP.`);
        throw new ActionError("Unknown object.");
      }
      const txId = await spendXp(tx, u.id, step.cost, step.to === 1 ? "galaxy_restore" : "galaxy_upgrade", `galaxy:${oid}:${step.to}`, { object: oid, level: step.to });
      if (step.to === 1) {
        await tx`insert into galaxy_objects (user_id, object_id, level, restore_tx_id) values (${u.id}, ${oid}, 1, ${txId})`;
      } else {
        await tx`update galaxy_objects set level = 2, upgraded_at = now(), upgrade_tx_id = ${txId} where user_id = ${u.id} and object_id = ${oid}`;
      }
      const [{ xp_balance }] = await tx<{ xp_balance: number }[]>`select xp_balance from users where id = ${u.id}`;
      return { id: oid, level: step.to, cost: step.cost, balance: xp_balance };
    });
    revalidatePath("/app", "layout");
    return result;
  });
}
