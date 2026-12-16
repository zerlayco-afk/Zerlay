import "server-only";
import { sql, type Db } from "./db";
import { getConfig, tierRank, type BillingInterval, type Feature, type Plan, type Tier } from "./config";
import { ActionError } from "./auth";

export type SubscriptionRow = {
  tier: Tier;
  status: string;
  billing_interval: BillingInterval | null;
  provider: string;
  current_period_end: Date | null;
  cancel_at_period_end: boolean;
};

/**
 * The tier a user is entitled to right now. Paid access lasts while the subscription is
 * active/trialing, and through a past_due grace period until the paid period ends.
 */
export async function getTier(userId: string, db: Db = sql): Promise<Tier> {
  const [s] = await db<SubscriptionRow[]>`select tier, status, billing_interval, provider, current_period_end, cancel_at_period_end from subscriptions where user_id = ${userId}`;
  return effectiveTier(s);
}

export function effectiveTier(s: SubscriptionRow | undefined): Tier {
  if (!s || s.tier === "free") return "free";
  const inPeriod = !s.current_period_end || new Date(s.current_period_end).getTime() > Date.now();
  if (["active", "trialing", "past_due"].includes(s.status) && inPeriod) return s.tier;
  if (s.status === "canceled" && s.current_period_end && inPeriod) return s.tier; // paid through period end
  return "free";
}

export async function getEntitlements(userId: string, db: Db = sql) {
  const [tier, config] = await Promise.all([getTier(userId, db), getConfig()]);
  const plan: Plan = config.plans[tier];
  return {
    tier,
    plan,
    has: (f: Feature) => plan.features.includes(f),
    atLeast: (t: Tier) => tierRank(tier) >= tierRank(t),
  };
}

const featureTier: Partial<Record<Feature, Tier>> = {};
export async function requireFeature(userId: string, feature: Feature, label: string) {
  const ent = await getEntitlements(userId);
  if (!ent.has(feature)) {
    const cfg = await getConfig();
    const needed = (Object.values(cfg.plans).find((p) => p.features.includes(feature))?.name) ?? featureTier[feature] ?? "a paid";
    throw new ActionError(`${label} is part of the ${needed} plan. You can upgrade on the Subscription page.`);
  }
  return ent;
}
