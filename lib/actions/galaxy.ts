"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { emptyReward, evaluateAchievements, grantCollectibles, lockUser, spendXp } from "@/lib/server/engine";
import { localDay } from "@/lib/server/time";
import { galaxyTuning, itemPrices, ladderPrices, ownedGalaxies, unlockStats } from "@/lib/server/galaxy";
import { checkBuy, findItem, validateLayout } from "@/lib/game/galaxy-items";
import { highestStep, type PlanTier } from "@/lib/game/rewards";
import { getTier } from "@/lib/server/entitlements";
import { checkUnlock, findStep, STEP_IDS } from "@/lib/game/rewards";
import { checkStep, findObject, type GalaxyLevel } from "@/lib/game/galaxy";
import { notify } from "@/lib/server/notify";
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

const stepId = z.enum(STEP_IDS.slice(1) as [string, ...string[]], { message: "Unknown galaxy." });

/**
 * Opens the next galaxy on the ladder for XP. Re-checked on the server inside one transaction with the user
 * row locked: order (previous galaxy owned), conditions (verified hours, best streak, tests, legendary),
 * the price from server config, and the balance. The ref key "galaxy-step:<id>" is unique per user, so a
 * double click or a replay can't pay twice.
 */
export async function unlockGalaxy(id: string) {
  return act(async () => {
    const u = await actionUser();
    const gid = stepId.parse(id);
    if (!(await rateLimit(`galaxy:${u.id}`, 30, 60))) throw new ActionError("That’s a lot of clicks at once. Wait a moment and try again.");
    const prices = await ladderPrices();
    const result = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      const [owned, stats] = await Promise.all([ownedGalaxies(tx, u.id), unlockStats(tx, u.id)]);
      const c = checkUnlock(gid, owned, stats, user.xp_balance, prices);
      if (!c.ok) {
        if (c.reason === "owned") throw new ActionError("You already own this galaxy.");
        if (c.reason === "previous") throw new ActionError("Open the galaxies in order: unlock the previous one first.");
        if (c.reason === "requirements") throw new ActionError("This galaxy’s conditions aren’t met yet.");
        if (c.reason === "not-enough-xp") throw new ActionError(`You need ${c.short} more XP for this. Every finished focus session brings XP.`);
        throw new ActionError("Unknown galaxy.");
      }
      const step = findStep(gid)!;
      const txId = await spendXp(tx, u.id, c.cost, "galaxy_unlock", `galaxy-step:${gid}`, { galaxy: gid, multiplier: step.multiplier });
      await tx`insert into user_galaxies (user_id, galaxy_id, xp_tx_id) values (${u.id}, ${gid}, ${txId})`;
      await notify(tx, u.id, { type: "xp", title: `New galaxy unlocked: every study session now pays ×${step.multiplier}`, link: "/app/galaxy", dedupeKey: `galaxy-step:${gid}` });
      const reward = emptyReward();
      await grantCollectibles(tx, u.id);
      await evaluateAchievements(tx, u.id, localDay(user.timezone), reward);
      const [{ xp_balance }] = await tx<{ xp_balance: number }[]>`select xp_balance from users where id = ${u.id}`;
      return { id: gid, multiplier: step.multiplier, cost: c.cost, balance: xp_balance, reward };
    });
    revalidatePath("/app", "layout");
    return result;
  });
}

/**
 * Buys one copy of a shop object. purchaseId is a UUID made by the client for this click: it becomes the
 * ledger ref key "gitem:<uuid>", so a double click or a retried request is charged once and returns the
 * same copy. Galaxy, plan, copy limit, price and balance are re-checked with the user row locked.
 */
export async function buyGalaxyItem(itemId: string, purchaseId: string) {
  return act(async () => {
    const u = await actionUser();
    const iid = objectId.parse(itemId);
    const pid = z.string().uuid("Unknown purchase.").parse(purchaseId);
    if (!findItem(iid)) throw new ActionError("Unknown object.");
    if (!(await rateLimit(`galaxy:${u.id}`, 30, 60))) throw new ActionError("That’s a lot of clicks at once. Wait a moment and try again.");
    const [prices, tier] = await Promise.all([itemPrices(), getTier(u.id)]);
    const ref = `gitem:${pid}`;
    const result = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      const [done] = await tx<{ id: string; item_id: string }[]>`select id::text, item_id from galaxy_inventory where user_id = ${u.id} and ref_key = ${ref}`;
      if (done) {
        if (done.item_id !== iid) throw new ActionError("This purchase was already processed.");
        return { instanceId: done.id, item: iid, cost: 0, balance: user.xp_balance, repeated: true, reward: null };
      }
      const [owned, [{ n }]] = await Promise.all([
        ownedGalaxies(tx, u.id),
        tx<{ n: number }[]>`select count(*)::int as n from galaxy_inventory where user_id = ${u.id} and item_id = ${iid}`,
      ]);
      const c = checkBuy(iid, { topGalaxy: highestStep(owned).id, tier: tier as PlanTier, ownedCount: n, balance: user.xp_balance, prices });
      if (!c.ok) {
        if (c.reason === "galaxy") throw new ActionError("Unlock a higher galaxy to buy this object.");
        if (c.reason === "plan") throw new ActionError("This decoration comes with a higher plan.");
        if (c.reason === "limit") throw new ActionError(findItem(iid)?.solar ? "You already own this planet." : "You already have the most copies of this object.");
        if (c.reason === "collectible") throw new ActionError("Collectibles can’t be bought. They are earned for milestones.");
        if (c.reason === "not-enough-xp") throw new ActionError(findItem(iid)?.solar
          ? `You need ${c.short} more points for this planet. Every study session brings points.`
          : `You need ${c.short} more XP for this. Every finished focus session brings XP.`);
        throw new ActionError("Unknown object.");
      }
      const txId = await spendXp(tx, u.id, c.cost, "galaxy_item", ref, { item: iid });
      const [row] = await tx<{ id: string }[]>`
        insert into galaxy_inventory (user_id, item_id, source, ref_key, xp_tx_id) values (${u.id}, ${iid}, 'purchase', ${ref}, ${txId}) returning id::text`;
      const reward = emptyReward();
      await evaluateAchievements(tx, u.id, localDay(user.timezone), reward);
      const [{ xp_balance }] = await tx<{ xp_balance: number }[]>`select xp_balance from users where id = ${u.id}`;
      return { instanceId: row.id, item: iid, cost: c.cost, balance: xp_balance, repeated: false, reward };
    });
    revalidatePath("/app/galaxy");
    if (findItem(iid)?.solar) revalidatePath("/app/planets", "layout");
    return result;
  });
}

const galaxyKey = z.enum(["starter", "beginner", "intermediate", "advanced", "expert"], { message: "Unknown galaxy." });

/**
 * Saves where the user's objects sit in one galaxy. Every placed object must be a copy the user owns,
 * values must be in range, and "version" must match the stored one, so a stale tab can't overwrite
 * newer edits. Returns the new version.
 */
export async function saveGalaxyLayout(galaxyId: string, placements: unknown, version: number) {
  return act(async () => {
    const u = await actionUser();
    const gid = galaxyKey.parse(galaxyId);
    const ver = z.number().int().min(0).parse(version);
    if (!(await rateLimit(`galaxy-layout:${u.id}`, 120, 60))) throw new ActionError("That’s a lot of clicks at once. Wait a moment and try again.");
    return sql.begin(async (tx) => {
      await lockUser(tx, u.id);
      if (gid !== "starter") {
        const [g] = await tx`select 1 from user_galaxies where user_id = ${u.id} and galaxy_id = ${gid}`;
        if (!g) throw new ActionError("Unlock this galaxy first.");
      }
      const inv = await tx<{ id: string }[]>`select id::text from galaxy_inventory where user_id = ${u.id}`;
      const v = validateLayout(placements, new Set(inv.map((r) => r.id)));
      if (!v.ok) {
        if (v.reason === "too-many") throw new ActionError("A galaxy can hold up to 200 objects.");
        if (v.reason === "not-owned") throw new ActionError("You can only place objects you own.");
        throw new ActionError("This layout couldn’t be saved. Reload the page and try again.");
      }
      const [cur] = await tx<{ version: number }[]>`select version from galaxy_layouts where user_id = ${u.id} and galaxy_id = ${gid} for update`;
      if ((cur?.version ?? 0) !== ver) throw new ActionError("Your galaxy was changed in another tab. Reload to see the latest layout.");
      const json = tx.json(v.placements as never);
      const [row] = cur
        ? await tx<{ version: number }[]>`update galaxy_layouts set placements = ${json}, version = version + 1, updated_at = now() where user_id = ${u.id} and galaxy_id = ${gid} returning version`
        : await tx<{ version: number }[]>`insert into galaxy_layouts (user_id, galaxy_id, placements, version) values (${u.id}, ${gid}, ${json}, 1) returning version`;
      return { version: row.version, count: v.placements.length };
    });
  });
}

/** "Show my galaxy" for visitors. Visits also need a public profile (or friendship). */
export async function setShowGalaxy(show: boolean) {
  return act(async () => {
    const u = await actionUser();
    const on = z.boolean().parse(show);
    await sql`update users set show_galaxy = ${on} where id = ${u.id}`;
    revalidatePath("/app/galaxy");
    return { show: on };
  });
}
