"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { awardXp, emptyReward, finalizeReward, lockUser, updateChallenges, type Reward } from "@/lib/server/engine";
import { getTier } from "@/lib/server/entitlements";
import { getConfig, levelInfo, tierRank, type Tier } from "@/lib/server/config";
import { addDays, localDay } from "@/lib/server/time";
import { act } from "./result";

const MAX_ACTIVE = 5;

export async function joinChallenge(id: string) {
  return act(async () => {
    const u = await actionUser();
    const cid = z.uuid().parse(id);
    const today = localDay(u.timezone);
    await sql.begin(async (tx) => {
      await lockUser(tx, u.id);
      const [c] = await tx<{ id: string; name: string; duration_days: number; tier_required: Tier; active: boolean; starts_at: string | null; ends_at: string | null }[]>`
        select id, name, duration_days, tier_required, active, starts_at::text as starts_at, ends_at::text as ends_at from challenges where id = ${cid}`;
      if (!c || !c.active) throw new ActionError("This challenge isn’t available.");
      if (tierRank(await getTier(u.id, tx)) < tierRank(c.tier_required)) throw new ActionError(`This challenge is included with the ${c.tier_required[0].toUpperCase() + c.tier_required.slice(1)} plan.`);
      if (c.ends_at && c.ends_at < today) throw new ActionError("This challenge has ended.");
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from challenge_participants where user_id = ${u.id} and status = 'active'`;
      if (n >= MAX_ACTIVE) throw new ActionError(`You can have up to ${MAX_ACTIVE} active challenges. Healthy consistency beats doing everything at once.`);
      const [dup] = await tx`select 1 from challenge_participants where user_id = ${u.id} and challenge_id = ${cid} and status in ('active','completed')`;
      if (dup) throw new ActionError("You’re already in this challenge.");
      const start = c.starts_at && c.starts_at > today ? c.starts_at : today;
      const end = c.ends_at ?? addDays(start, c.duration_days - 1);
      await tx`insert into challenge_participants (challenge_id, user_id, window_start, window_end) values (${cid}, ${u.id}, ${start}, ${end})
               on conflict (challenge_id, user_id, window_start) do update set status = 'active', progress = 0, joined_at = now()`;
      await updateChallenges(tx, u.id, today);
    });
    revalidatePath("/app/challenges");
    revalidatePath("/app");
    return null;
  });
}

export async function leaveChallenge(participationId: string) {
  return act(async () => {
    const u = await actionUser();
    const res = await sql`update challenge_participants set status = 'left' where id = ${z.coerce.number().int().parse(participationId)} and user_id = ${u.id} and status = 'active'`;
    if (!res.count) throw new ActionError("You’re not in this challenge.");
    revalidatePath("/app/challenges");
    return null;
  });
}

/** Grants the reward once, only after the server has verified completion. */
export async function claimChallenge(participationId: string) {
  return act<Reward>(async () => {
    const u = await actionUser();
    const pid = z.coerce.number().int().parse(participationId);
    const reward = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      const cfg = await getConfig();
      const lvl = levelInfo(user.xp_lifetime, cfg.levels).level;
      const today = localDay(user.timezone);
      await updateChallenges(tx, u.id, today); // re-verify progress server-side
      const [p] = await tx<{ status: string; xp_reward: number; name: string; tier_required: string | null }[]>`
        select cp.status, c.xp_reward, c.name, c.tier_required from challenge_participants cp join challenges c on c.id = cp.challenge_id
        where cp.id = ${pid} and cp.user_id = ${u.id} for update of cp`;
      if (!p) throw new ActionError("Challenge not found.");
      if (p.status === "claimed") throw new ActionError("You’ve already claimed this reward.");
      if (p.status !== "completed") throw new ActionError("Finish the challenge first.");
      const r = emptyReward();
      // Challenges that need a paid plan pay spendable XP only: no leaderboard or level advantage from money.
      const paid = Boolean(p.tier_required) && p.tier_required !== "free";
      await awardXp(tx, u.id, p.xp_reward, "challenge", `challenge:${pid}`, { day: today, label: `Challenge: ${p.name}`, reward: r, ...(paid ? { competitive: false, lifetime: false } : {}) });
      await tx`update challenge_participants set status = 'claimed', claimed_at = now() where id = ${pid}`;
      await finalizeReward(tx, u.id, lvl, r);
      return r;
    });
    revalidatePath("/app", "layout");
    return reward;
  });
}
