"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { lockUser, spendXp } from "@/lib/server/engine";
import { getTier } from "@/lib/server/entitlements";
import { getConfig, levelInfo, tierRank, type Tier } from "@/lib/server/config";
import { act } from "./result";

const SLOT: Record<string, string | null> = {
  avatar: "avatar", frame: "frame", title: "title", badge: "badge", accent: "accent", background: "background", layout: "layout", effect: "effect", theme: "accent", widget: null,
};
const itemId = z.string().regex(/^[a-z0-9-]{2,60}$/, "Unknown item.");

/** Buys an item with XP. All checks happen inside one transaction with the user row locked. */
export async function purchaseItem(id: string) {
  return act(async () => {
    const u = await actionUser();
    const iid = itemId.parse(id);
    const result = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      const [item] = await tx<{ id: string; name: string; price_xp: number; tier_required: Tier; active: boolean; unique_item: boolean; category: string; min_level: number }[]>`
        select id, name, price_xp, tier_required, active, unique_item, category, min_level from store_items where id = ${iid}`;
      if (!item || !item.active) throw new ActionError("This item isn’t available.");
      if (item.tier_required !== "free") throw new ActionError("This item comes with a subscription plan and can’t be bought with XP.");
      const [owned] = await tx`select 1 from purchases where user_id = ${u.id} and item_id = ${iid}`;
      if (owned) throw new ActionError("You already own this item.");
      const level = levelInfo(user.xp_lifetime, (await getConfig()).levels).level;
      if (level < item.min_level) throw new ActionError(`This item unlocks at level ${item.min_level}. You’re level ${level}.`);
      if (user.xp_balance < item.price_xp) throw new ActionError(`You need ${item.price_xp - user.xp_balance} more XP for this.`);
      const txId = await spendXp(tx, u.id, item.price_xp, "purchase", `purchase:${iid}`, { item: iid, name: item.name });
      await tx`insert into purchases (user_id, item_id, price_xp, xp_tx_id) values (${u.id}, ${iid}, ${item.price_xp}, ${txId})`;
      const [{ xp_balance }] = await tx<{ xp_balance: number }[]>`select xp_balance from users where id = ${u.id}`;
      return { name: item.name, balance: xp_balance, slot: SLOT[item.category] };
    });
    revalidatePath("/app", "layout");
    return result;
  });
}

/** Equips an owned item (or a subscription-exclusive item the user's plan includes). */
export async function equipItem(id: string) {
  return act(async () => {
    const u = await actionUser();
    const iid = itemId.parse(id);
    const [item] = await sql<{ category: string; tier_required: Tier }[]>`select category, tier_required from store_items where id = ${iid} and active`;
    if (!item) throw new ActionError("Item not found.");
    const slot = SLOT[item.category];
    if (!slot) throw new ActionError("Widgets are turned on from the dashboard’s Customize menu.");
    if (item.tier_required === "free") {
      const [owned] = await sql`select 1 from purchases where user_id = ${u.id} and item_id = ${iid}`;
      if (!owned) throw new ActionError("Buy this item first.");
    } else if (tierRank(await getTier(u.id)) < tierRank(item.tier_required)) {
      throw new ActionError(`This item is included with the ${item.tier_required[0].toUpperCase() + item.tier_required.slice(1)} plan.`);
    }
    await sql`insert into equipped_items (user_id, slot, item_id) values (${u.id}, ${slot}, ${iid})
              on conflict (user_id, slot) do update set item_id = excluded.item_id`;
    revalidatePath("/app", "layout");
    return { slot };
  });
}

export async function unequipSlot(slot: string) {
  return act(async () => {
    const u = await actionUser();
    const s = z.enum(["avatar", "frame", "title", "badge", "accent", "background", "layout", "effect"]).parse(slot);
    await sql`delete from equipped_items where user_id = ${u.id} and slot = ${s}`;
    revalidatePath("/app", "layout");
    return null;
  });
}
