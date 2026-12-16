import "server-only";
import { sql, type Tx } from "../db";
import { notify } from "../notify";
import { getConfig, tierRank, STUDENT_DISCOUNT_PCT, type BillingInterval, type Plan, type Tier } from "../config";
import { stripeConfigured } from "../stripe";
import { epoint } from "./epoint";
import { pasha } from "./pasha";
import { sandbox } from "./sandbox";
import type { PrepaidProvider, PrepaidProviderId } from "./types";

export const PREPAID_PROVIDERS: Record<PrepaidProviderId, PrepaidProvider> = { sandbox, epoint, pasha };
export type PaymentMode =
  | { kind: "prepaid"; provider: PrepaidProvider; currency: string }
  | { kind: "stripe"; currency: "USD" }
  | { kind: "none"; currency: string };

/** Local-currency prices are used by the prepaid providers (AZN by default). */
export const localCurrency = () => (process.env.PAYMENT_CURRENCY ?? "AZN").toUpperCase();

/** Which checkout the app offers, chosen by PAYMENT_PROVIDER. Nothing is offered unless that provider is fully configured. */
export function paymentMode(): PaymentMode {
  const id = (process.env.PAYMENT_PROVIDER ?? "").toLowerCase();
  if (id === "stripe" || (!id && stripeConfigured())) return stripeConfigured() ? { kind: "stripe", currency: "USD" } : { kind: "none", currency: "USD" };
  const p = PREPAID_PROVIDERS[id as PrepaidProviderId];
  if (p?.configured()) return { kind: "prepaid", provider: p, currency: localCurrency() };
  return { kind: "none", currency: localCurrency() };
}

/** Local price of one period, in minor units (qəpik), before any discount. */
export function priceFor(plan: Pick<Plan, "localPriceMonthly" | "localPriceHalfYear" | "localPriceYearly">, interval: BillingInterval) {
  const v = interval === "month" ? plan.localPriceMonthly : interval === "half_year" ? plan.localPriceHalfYear : plan.localPriceYearly;
  return Math.round(v * 100);
}

/** Applies a percent discount to an amount in minor units. */
export const discounted = (amountMinor: number, pct: number) => (pct > 0 ? Math.round((amountMinor * (100 - pct)) / 100) : amountMinor);

/**
 * Student discount: only for users who are active members of a teacher's (not archived) class on ZERLAY.
 * A user's own account type is not enough, so the discount can't be claimed by just picking "student".
 */
export async function studentDiscountPct(userId: string): Promise<number> {
  const [r] = await sql<{ ok: boolean }[]>`
    select exists (
      select 1 from class_members m join classes c on c.id = m.class_id
      where m.user_id = ${userId} and m.status = 'active' and c.archived_at is null and c.teacher_id <> ${userId}
    ) as ok`;
  return r?.ok ? STUDENT_DISCOUNT_PCT : 0;
}

/** Postgres interval for one period. */
export const periodSql = (i: BillingInterval) => (i === "year" ? "1 year" : i === "half_year" ? "6 months" : "1 month");
const periodName = (i: BillingInterval) => (i === "year" ? "1 year" : i === "half_year" ? "6 months" : "1 month");

type Order = {
  id: string; user_id: string; provider: string; tier: Exclude<Tier, "free">; billing_interval: BillingInterval;
  amount_minor: number; currency: string; status: string; provider_ref: string | null;
  period_start: string | null; period_end: string | null;
};

async function logEvent(db: typeof sql | Tx, e: { provider: string; orderId?: string | null; eventKey?: string | null; verified: boolean; outcome: string; detail?: Record<string, unknown> }) {
  // A uuid column: ignore order ids that aren't uuids (forged notifications).
  const oid = e.orderId && /^[0-9a-f-]{36}$/i.test(e.orderId) ? e.orderId : null;
  const rows = await db`
    insert into payment_events (provider, order_id, event_key, verified, outcome, detail)
    values (${e.provider}, ${oid}, ${e.eventKey ?? null}, ${e.verified}, ${e.outcome}, ${db.json((e.detail ?? {}) as never)})
    on conflict (provider, event_key) where verified and event_key is not null do nothing returning id`;
  return rows.length > 0;
}

/**
 * Handles one provider notification. The provider's signature is checked first; then the order,
 * amount and currency are matched against what we stored when the order was created. Duplicate
 * notifications are recorded and ignored. Returns an HTTP status for the provider.
 */
export async function processNotification(providerId: string, fields: Record<string, string>): Promise<{ status: number; outcome: string }> {
  const provider = PREPAID_PROVIDERS[providerId as PrepaidProviderId];
  if (!provider) return { status: 404, outcome: "unknown_provider" };
  const n = provider.verifyNotification(fields);
  if (!n.verified) {
    await logEvent(sql, { provider: providerId, verified: false, outcome: "rejected", detail: { reason: n.reason } });
    return { status: 400, outcome: "rejected" };
  }

  return sql.begin(async (tx) => {
    const [order] = await tx<Order[]>`
      select id, user_id, provider, tier, billing_interval, amount_minor, currency, status, provider_ref, period_start::text, period_end::text
      from payment_orders where id::text = ${n.orderId} for update`;
    if (!order || order.provider !== providerId) {
      await logEvent(tx, { provider: providerId, orderId: n.orderId, verified: true, outcome: "rejected", detail: { reason: "unknown order", raw: n.raw } });
      return { status: 400, outcome: "unknown_order" };
    }
    if (n.status === "paid" && (n.amountMinor !== order.amount_minor || (n.currency ?? "").toUpperCase() !== order.currency)) {
      await logEvent(tx, { provider: providerId, orderId: order.id, verified: true, outcome: "rejected", detail: { reason: "amount or currency mismatch", got: { amount: n.amountMinor, currency: n.currency }, want: { amount: order.amount_minor, currency: order.currency } } });
      await tx`update payment_orders set failure_reason = 'Amount or currency mismatch', updated_at = now() where id = ${order.id} and status = 'pending'`;
      return { status: 400, outcome: "mismatch" };
    }
    const fresh = await logEvent(tx, { provider: providerId, orderId: order.id, eventKey: n.eventKey, verified: true, outcome: n.status === "paid" ? "activated" : "failed", detail: { message: n.message, card_mask: n.cardMask } });
    if (!fresh) return { status: 200, outcome: "duplicate" };
    if (order.status !== "pending") {
      await tx`update payment_events set outcome = 'ignored' where provider = ${providerId} and event_key = ${n.eventKey} and verified`;
      return { status: 200, outcome: "already_final" };
    }

    if (n.status === "failed") {
      await tx`update payment_orders set status = 'failed', failure_reason = ${n.message ?? "Declined"}, provider_ref = ${n.eventKey}, updated_at = now() where id = ${order.id}`;
      await tx`insert into payments (user_id, provider, provider_ref, amount_cents, currency, status, description, kind, card_mask, order_id)
               values (${order.user_id}, ${providerId}, ${`${providerId}:${n.eventKey}`}, ${order.amount_minor}, ${order.currency}, 'failed', ${describe(order)}, 'charge', ${n.cardMask}, ${order.id})
               on conflict (provider_ref) do nothing`;
      await notify(tx, order.user_id, { type: "subscription", title: "Your payment didn’t go through", body: "No money was taken for this attempt. You can try again from the pricing page.", link: "/app/billing", dedupeKey: `orderfail:${order.id}` });
      return { status: 200, outcome: "failed" };
    }

    await activate(tx, order, n.eventKey, n.cardMask);
    return { status: 200, outcome: "activated" };
  });
}

const describe = (o: Pick<Order, "tier" | "billing_interval">) => `ZERLAY ${o.tier[0].toUpperCase() + o.tier.slice(1)} · ${periodName(o.billing_interval)}`;

/**
 * Extends or starts the prepaid period. Same plan: time is added after the current end date.
 * Different plan: the new period starts now and unused time on the old plan is converted at the
 * price ratio (so switching never loses paid time).
 */
async function activate(tx: Tx, order: Order, eventKey: string, cardMask: string | null) {
  const cfg = await getConfig();
  const [sub] = await tx<{ tier: Tier; status: string; current_period_end: string | null; provider: string }[]>`
    select tier, status, current_period_end::text, provider from subscriptions where user_id = ${order.user_id} for update`;
  const now = Date.now();
  const end = sub?.current_period_end ? Date.parse(sub.current_period_end) : 0;
  const live = !!sub && sub.tier !== "free" && ["active", "trialing", "past_due", "canceled"].includes(sub.status) && end > now;
  let carrySec = 0;
  if (live && sub.tier !== order.tier) {
    const oldMonthly = cfg.plans[sub.tier].localPriceMonthly, newMonthly = cfg.plans[order.tier].localPriceMonthly;
    if (oldMonthly > 0 && newMonthly > 0) carrySec = Math.floor(((end - now) / 1000) * (oldMonthly / newMonthly));
  }
  const startExpr = live && sub.tier === order.tier ? new Date(end) : new Date(now);
  const [p] = await tx<{ start: string; end: string }[]>`
    select ${startExpr}::timestamptz::text as start,
      (${startExpr}::timestamptz + ${periodSql(order.billing_interval)}::interval + make_interval(secs => ${carrySec}))::text as end`;

  await tx`update payment_orders set status = 'paid', paid_at = now(), provider_ref = ${eventKey}, period_start = ${p.start}, period_end = ${p.end}, updated_at = now() where id = ${order.id}`;
  await tx`insert into payments (user_id, provider, provider_ref, amount_cents, currency, status, description, kind, card_mask, order_id)
           values (${order.user_id}, ${order.provider}, ${`${order.provider}:${eventKey}`}, ${order.amount_minor}, ${order.currency}, 'paid', ${describe(order)}, 'charge', ${cardMask}, ${order.id})`;
  await tx`
    insert into subscriptions (user_id, tier, status, billing_interval, provider, provider_subscription_id, current_period_end, cancel_at_period_end, renewal_reminded_for, updated_at)
    values (${order.user_id}, ${order.tier}, 'active', ${order.billing_interval}, ${order.provider}, null, ${p.end}, true, null, now())
    on conflict (user_id) do update set tier = excluded.tier, status = 'active', billing_interval = excluded.billing_interval, provider = excluded.provider,
      provider_subscription_id = null, current_period_end = excluded.current_period_end, cancel_at_period_end = true, renewal_reminded_for = null, updated_at = now()`;
  const name = cfg.plans[order.tier].name;
  await notify(tx, order.user_id, { type: "subscription", title: `Your ${name} plan is active`, body: `Paid through ${new Date(p.end).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}. Thanks for supporting ZERLAY.`, link: "/app/billing", dedupeKey: `order:${order.id}` });
}

/** Can this user start a prepaid checkout for this plan? Returns a reason when not. */
export async function checkoutBlocker(userId: string, tier: Exclude<Tier, "free">) {
  const [sub] = await sql<{ tier: Tier; status: string; current_period_end: Date | null; provider: string }[]>`
    select tier, status, current_period_end, provider from subscriptions where user_id = ${userId}`;
  const live = !!sub && sub.tier !== "free" && ["active", "trialing", "past_due"].includes(sub.status) && (!sub.current_period_end || sub.current_period_end.getTime() > Date.now());
  if (!live) return null;
  if (sub.provider === "stripe") return "You have a recurring card subscription. Cancel it first, then buy a prepaid period.";
  if (tierRank(tier) < tierRank(sub.tier)) return `You have ${sub.tier[0].toUpperCase() + sub.tier.slice(1)} until ${sub.current_period_end?.toLocaleDateString("en-GB", { dateStyle: "medium" })}. You can switch to a lower plan after it ends.`;
  return null;
}

/**
 * Admin refund of a paid order: asks the provider to return the money (where supported), then removes
 * the period that order granted. Access ends immediately if nothing else covers it.
 */
export async function refundOrder(orderId: string) {
  const [order] = await sql<Order[]>`select id, user_id, provider, tier, billing_interval, amount_minor, currency, status, provider_ref, period_start::text, period_end::text from payment_orders where id = ${orderId}`;
  if (!order) throw new Error("Order not found.");
  if (order.status !== "paid" || !order.provider_ref) throw new Error("Only paid orders can be refunded.");
  const provider = PREPAID_PROVIDERS[order.provider as PrepaidProviderId];
  if (!provider?.refund) throw new Error(`${provider?.label ?? order.provider} refunds aren’t available through the API. Refund it in the provider’s merchant portal, then record it here manually.`);
  await provider.refund({ providerRef: order.provider_ref, amountMinor: order.amount_minor, currency: order.currency });
  await sql.begin(async (tx) => {
    const upd = await tx`update payment_orders set status = 'refunded', refunded_at = now(), updated_at = now() where id = ${order.id} and status = 'paid' returning id`;
    if (!upd.length) return;
    await tx`insert into payments (user_id, provider, provider_ref, amount_cents, currency, status, description, kind, order_id)
             values (${order.user_id}, ${order.provider}, ${`refund:${order.id}`}, ${order.amount_minor}, ${order.currency}, 'refunded', ${`Refund · ${describe(order)}`}, 'refund', ${order.id})
             on conflict (provider_ref) do nothing`;
    if (order.period_start && order.period_end) {
      await tx`
        update subscriptions set
          current_period_end = current_period_end - (${order.period_end}::timestamptz - ${order.period_start}::timestamptz),
          status = case when current_period_end - (${order.period_end}::timestamptz - ${order.period_start}::timestamptz) <= now() then 'expired' else status end,
          updated_at = now()
        where user_id = ${order.user_id} and provider = ${order.provider}`;
    }
    await notify(tx, order.user_id, { type: "subscription", title: "Your payment was refunded", body: "The plan period from that payment has been removed. Your XP, achievements and rewards are kept.", link: "/app/billing", dedupeKey: `refund:${order.id}` });
  });
}

export type { PrepaidProvider, PrepaidProviderId } from "./types";
