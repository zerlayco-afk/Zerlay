"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { sql, type Db } from "@/lib/server/db";
import { ActionError, actionAdmin } from "@/lib/server/auth";
import { awardXp, spendXp } from "@/lib/server/engine";
import { clearConfigCache, TIERS } from "@/lib/server/config";
import { notify } from "@/lib/server/notify";
import { refundOrder } from "@/lib/server/payments";
import { act } from "./result";
import { ACHIEVEMENT_ICONS, ACHIEVEMENT_TYPES, CHALLENGE_METRICS } from "@/lib/gamification";

async function audit(db: Db, adminId: string, action: string, target: string | null, detail: Record<string, unknown> = {}) {
  await db`insert into admin_audit (admin_id, action, target, detail) values (${adminId}, ${action}, ${target}, ${db.json(detail as never)})`;
}
const done = () => revalidatePath("/admin", "layout");

export async function adminSetRole(userId: string, role: "user" | "admin") {
  return act(async () => {
    const a = await actionAdmin();
    const id = z.uuid().parse(userId);
    if (id === a.id) throw new ActionError("You can’t change your own role.");
    await sql`update users set role = ${z.enum(["user", "admin"]).parse(role)} where id = ${id}`;
    await audit(sql, a.id, "set_role", id, { role });
    done();
    return null;
  });
}

export async function adminSetDisabled(userId: string, disabled: boolean) {
  return act(async () => {
    const a = await actionAdmin();
    const id = z.uuid().parse(userId);
    if (id === a.id) throw new ActionError("You can’t disable your own account.");
    await sql`update users set disabled_at = ${disabled ? sql`now()` : null} where id = ${id}`;
    if (disabled) await sql`delete from sessions where user_id = ${id}`;
    await audit(sql, a.id, disabled ? "disable_user" : "enable_user", id);
    done();
    return null;
  });
}

export async function adminGrantPlan(userId: string, tier: string, days: number) {
  return act(async () => {
    const a = await actionAdmin();
    const id = z.uuid().parse(userId);
    const t = z.enum(["free", "silver", "gold", "diamond"]).parse(tier);
    const d = z.coerce.number().int().min(1).max(3660).parse(days);
    const [s] = await sql<{ provider: string; status: string }[]>`select provider, status from subscriptions where user_id = ${id}`;
    if (s?.provider === "stripe" && ["active", "trialing", "past_due"].includes(s.status)) throw new ActionError("This user has an active Stripe subscription. Manage it in Stripe instead.");
    await sql`
      insert into subscriptions (user_id, tier, status, provider, current_period_end, billing_interval, cancel_at_period_end)
      values (${id}, ${t}, 'active', ${t === "free" ? "none" : "admin"}, ${t === "free" ? null : sql`now() + make_interval(days => ${d})`}, null, false)
      on conflict (user_id) do update set tier = excluded.tier, status = 'active', provider = excluded.provider, current_period_end = excluded.current_period_end, cancel_at_period_end = false, updated_at = now()`;
    if (t !== "free") await notify(sql, id, { type: "subscription", title: `You’ve been given ${t[0].toUpperCase() + t.slice(1)} for ${d} days`, body: "Courtesy of the ZERLAY team.", link: "/app/billing" });
    await audit(sql, a.id, "grant_plan", id, { tier: t, days: d });
    done();
    return null;
  });
}

/** Manual XP correction. Never counts toward leaderboards; can't make a balance negative. */
/** ZERLAY EDU access for a school, e.g. after an offline agreement. days 0 ends access now; otherwise extends it. */
export async function adminSetSchoolAccess(schoolId: string, days: number) {
  return act(async () => {
    const a = await actionAdmin();
    const id = z.uuid().parse(schoolId);
    const d = z.coerce.number().int().min(0).max(3660).parse(days);
    const [s] = await sql<{ owner_id: string; name: string; active_until: Date }[]>`
      update schools set active_until = ${d === 0 ? sql`now()` : sql`greatest(active_until, now()) + make_interval(days => ${d})`}
      where id = ${id} returning owner_id, name, active_until`;
    if (!s) throw new ActionError("School not found.");
    if (d > 0) await notify(sql, s.owner_id, { type: "class", title: `ZERLAY EDU is active for ${s.name}`, body: `Until ${s.active_until.toISOString().slice(0, 10)}.`, link: "/app/school" });
    await audit(sql, a.id, d === 0 ? "end_school_access" : "extend_school_access", id, { days: d });
    done();
    return null;
  });
}

export async function adminAdjustXp(userId: string, amount: number, reason: string) {
  return act(async () => {
    const a = await actionAdmin();
    const id = z.uuid().parse(userId);
    const n = z.coerce.number().int().min(-100000).max(100000).refine((v) => v !== 0, "Enter a non-zero amount.").parse(amount);
    const why = z.string().trim().min(3, "Give a reason.").max(200).parse(reason);
    await sql.begin(async (tx) => {
      await tx`select 1 from users where id = ${id} for update`;
      const ref = `admin:${randomUUID()}`;
      if (n > 0) await awardXp(tx, id, n, "admin_adjust", ref, { competitive: false, meta: { reason: why, admin: a.id } });
      else await spendXp(tx, id, -n, "admin_adjust", ref, { reason: why, admin: a.id });
      await audit(tx, a.id, "adjust_xp", id, { amount: n, reason: why });
    });
    done();
    return null;
  });
}

const ChallengeInput = z.object({
  id: z.uuid().optional(),
  slug: z.string().trim().regex(/^[a-z0-9-]{3,60}$/, "Slug: lowercase letters, numbers and dashes."),
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().min(3).max(400),
  metric: z.enum(CHALLENGE_METRICS),
  scope: z.enum(["individual", "community"]).default("individual"),
  metricParam: z.string().trim().max(30).optional().nullable(),
  target: z.coerce.number().int().min(1).max(10000),
  durationDays: z.coerce.number().int().min(1).max(365),
  difficulty: z.enum(["easy", "medium", "hard"]),
  xpReward: z.coerce.number().int().min(0).max(5000),
  tierRequired: z.enum(["free", "silver", "gold", "diamond"]),
  active: z.boolean().default(true),
});

export async function adminSaveChallenge(input: z.input<typeof ChallengeInput>) {
  return act(async () => {
    const a = await actionAdmin();
    const d = ChallengeInput.parse(input);
    if (d.metric === "category_days" && !d.metricParam) throw new ActionError("Category challenges need a category name.");
    if (d.id) {
      await sql`update challenges set slug = ${d.slug}, name = ${d.name}, description = ${d.description}, metric = ${d.metric}, metric_param = ${d.metricParam || null},
        target = ${d.target}, duration_days = ${d.durationDays}, difficulty = ${d.difficulty}, xp_reward = ${d.xpReward}, tier_required = ${d.tierRequired}, active = ${d.active}, scope = ${d.scope} where id = ${d.id}`;
    } else {
      await sql`insert into challenges (slug, name, description, metric, metric_param, target, duration_days, difficulty, xp_reward, tier_required, active, created_by, scope)
        values (${d.slug}, ${d.name}, ${d.description}, ${d.metric}, ${d.metricParam || null}, ${d.target}, ${d.durationDays}, ${d.difficulty}, ${d.xpReward}, ${d.tierRequired}, ${d.active}, ${a.id}, ${d.scope})`;
    }
    await audit(sql, a.id, d.id ? "update_challenge" : "create_challenge", d.slug, d);
    done();
    return null;
  });
}

const ItemInput = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/, "Id: lowercase letters, numbers and dashes."),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().min(2).max(200),
  category: z.enum(["avatar", "frame", "title", "badge", "background", "accent", "widget", "layout", "effect"]),
  priceXp: z.coerce.number().int().min(0).max(100000),
  tierRequired: z.enum(["free", "silver", "gold", "diamond"]),
  preview: z.string().max(2000),
  minLevel: z.coerce.number().int().min(1).max(100).default(1),
  active: z.boolean().default(true),
});

export async function adminSaveItem(input: z.input<typeof ItemInput>, isNew: boolean) {
  return act(async () => {
    const a = await actionAdmin();
    const d = ItemInput.parse(input);
    let preview: Record<string, unknown>;
    try { preview = JSON.parse(d.preview || "{}"); } catch { throw new ActionError("Preview must be valid JSON."); }
    if (d.tierRequired !== "free" && d.priceXp > 0) throw new ActionError("Plan-exclusive items can’t have an XP price (subscription features aren’t sold for XP).");
    if (isNew) {
      await sql`insert into store_items (id, name, description, category, price_xp, tier_required, preview, active, min_level) values (${d.id}, ${d.name}, ${d.description}, ${d.category}, ${d.priceXp}, ${d.tierRequired}, ${sql.json(preview as never)}, ${d.active}, ${d.minLevel})`;
    } else {
      await sql`update store_items set name = ${d.name}, description = ${d.description}, category = ${d.category}, price_xp = ${d.priceXp}, tier_required = ${d.tierRequired}, preview = ${sql.json(preview as never)}, active = ${d.active}, min_level = ${d.minLevel} where id = ${d.id}`;
    }
    await audit(sql, a.id, isNew ? "create_item" : "update_item", d.id, { ...d, preview });
    done();
    return null;
  });
}

const AchievementInput = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/, "Id: lowercase letters, numbers and dashes."),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().min(2).max(200),
  icon: z.enum(ACHIEVEMENT_ICONS),
  type: z.enum(ACHIEVEMENT_TYPES),
  count: z.coerce.number().int().min(1).max(100000),
  xpReward: z.coerce.number().int().min(0).max(5000),
  tierRequired: z.enum(["free", "silver", "gold", "diamond"]),
  sort: z.coerce.number().int().min(0).max(1000).default(0),
  active: z.boolean().default(true),
});

/** Creates or edits an achievement. Already-unlocked achievements stay unlocked; XP is never taken back. */
export async function adminSaveAchievement(input: z.input<typeof AchievementInput>, isNew: boolean) {
  return act(async () => {
    const a = await actionAdmin();
    const d = AchievementInput.parse(input);
    const criteria = { type: d.type, count: d.count };
    if (isNew) {
      const ins = await sql`insert into achievements (id, name, description, icon, criteria, xp_reward, tier_required, sort, active)
        values (${d.id}, ${d.name}, ${d.description}, ${d.icon}, ${sql.json(criteria)}, ${d.xpReward}, ${d.tierRequired}, ${d.sort}, ${d.active}) on conflict (id) do nothing returning id`;
      if (!ins.length) throw new ActionError("An achievement with this id already exists.");
    } else {
      const upd = await sql`update achievements set name = ${d.name}, description = ${d.description}, icon = ${d.icon}, criteria = ${sql.json(criteria)},
        xp_reward = ${d.xpReward}, tier_required = ${d.tierRequired}, sort = ${d.sort}, active = ${d.active} where id = ${d.id} returning id`;
      if (!upd.length) throw new ActionError("Achievement not found.");
    }
    await audit(sql, a.id, isNew ? "create_achievement" : "update_achievement", d.id, d);
    done();
    return null;
  });
}

const XpRules = z.object({
  focusTier1Min: z.coerce.number().int().min(1).max(240), focusTier1Xp: z.coerce.number().int().min(0).max(1000),
  focusTier2Min: z.coerce.number().int().min(1).max(240), focusTier2Xp: z.coerce.number().int().min(0).max(1000),
  focusTier3Min: z.coerce.number().int().min(1).max(240), focusTier3Xp: z.coerce.number().int().min(0).max(1000),
  focusTier4Min: z.coerce.number().int().min(1).max(240), focusTier4Xp: z.coerce.number().int().min(0).max(1000),
  focusTier5Min: z.coerce.number().int().min(1).max(240), focusTier5Xp: z.coerce.number().int().min(0).max(1000),
  focusXpPerDay: z.coerce.number().int().min(0).max(50),
  dailyBonus: z.coerce.number().int().min(0).max(5000), weeklyGoal: z.coerce.number().int().min(0).max(5000), streak7: z.coerce.number().int().min(0).max(5000),
  projectComplete: z.coerce.number().int().min(0).max(10000), projectMinTasks: z.coerce.number().int().min(1).max(100), projectXpPerDay: z.coerce.number().int().min(0).max(50),
  taskFocusEasy: z.coerce.number().int().min(1).max(480), taskFocusMedium: z.coerce.number().int().min(1).max(480), taskFocusDifficult: z.coerce.number().int().min(1).max(480), taskFocusPercent: z.coerce.number().int().min(0).max(100),
  freezePrice: z.coerce.number().int().min(1).max(10000).default(150), freezeMax: z.coerce.number().int().min(0).max(10).default(2),
  betMinStake: z.coerce.number().int().min(1).max(10000).default(50), betMaxStake: z.coerce.number().int().min(1).max(10000).default(300),
  betMinTarget: z.coerce.number().int().min(1).max(50).default(3), betMaxTarget: z.coerce.number().int().min(1).max(50).default(20),
});
const Levels = z.array(z.object({ level: z.coerce.number().int().min(1).max(100), name: z.string().trim().min(1).max(40), xp: z.coerce.number().int().min(0) })).min(2).max(100)
  .refine((l) => l[0].xp === 0, "Level 1 must start at 0 XP.")
  .refine((l) => l.every((x, i) => i === 0 || x.xp > l[i - 1].xp), "Each level needs more XP than the one before.");
const PlanPatch = z.object({
  priceMonthly: z.coerce.number().min(0).max(1000), priceHalfYear: z.coerce.number().min(0).max(10000), priceYearly: z.coerce.number().min(0).max(10000),
  localPriceMonthly: z.coerce.number().min(0).max(10000), localPriceHalfYear: z.coerce.number().min(0).max(100000), localPriceYearly: z.coerce.number().min(0).max(100000),
  aiDaily: z.coerce.number().int().min(0).max(10000), maxProjects: z.coerce.number().int().min(1).max(10000).nullable(), analyticsDays: z.coerce.number().int().min(7).max(3650),
});

export async function adminSaveConfig(key: "xp" | "levels" | "plans", value: unknown) {
  return act(async () => {
    const a = await actionAdmin();
    let clean: unknown;
    if (key === "xp") clean = XpRules.parse(value);
    else if (key === "levels") clean = Levels.parse(value);
    else if (key === "plans") clean = Object.fromEntries(TIERS.map((t) => [t, PlanPatch.parse((value as Record<string, unknown>)[t])]));
    else throw new ActionError("Unknown setting.");
    await sql`insert into app_config (key, value, updated_by) values (${key}, ${sql.json(clean as never)}, ${a.id})
              on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
    clearConfigCache();
    await audit(sql, a.id, "save_config", key, { value: clean });
    done();
    return null;
  });
}

export async function adminResolveReport(id: string, status: "resolved" | "dismissed") {
  return act(async () => {
    const a = await actionAdmin();
    await sql`update reports set status = ${z.enum(["resolved", "dismissed"]).parse(status)}, resolved_by = ${a.id}, resolved_at = now() where id = ${z.coerce.number().int().parse(id)}`;
    await audit(sql, a.id, "resolve_report", id, { status });
    done();
    return null;
  });
}

/** Refunds a paid prepaid order through the provider's API and removes the period it granted. */
export async function adminRefundOrder(orderId: string) {
  return act(async () => {
    const a = await actionAdmin();
    const id = z.uuid().parse(orderId);
    try {
      await refundOrder(id);
    } catch (e) {
      throw new ActionError(e instanceof Error ? e.message : "Refund failed.");
    }
    await audit(sql, a.id, "refund_order", id);
    done();
    return null;
  });
}
