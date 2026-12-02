import "server-only";
import { sql, type Tx } from "./db";
import { notify } from "./notify";
import { mapStatus, priceIds, stripe, type StripeSubscription } from "./stripe";

/** Writes a Stripe subscription's state into our subscriptions table (source of truth = Stripe). */
export async function syncSubscription(tx: Tx, sub: StripeSubscription, deleted = false) {
  const item = sub.items?.data?.[0];
  const mapped = item ? priceIds()[item.price.id] : undefined;
  let userId = sub.metadata?.user_id;
  if (!userId) {
    const [r] = await tx<{ user_id: string }[]>`select user_id from subscriptions where provider_customer_id = ${sub.customer}`;
    userId = r?.user_id;
  }
  if (!userId) { console.warn("[billing] subscription without known user", sub.id); return; }
  const periodEnd = item?.current_period_end ?? sub.current_period_end;
  const status = deleted ? "expired" : mapStatus(sub.status);
  const [prev] = await tx<{ tier: string; status: string }[]>`select tier, status from subscriptions where user_id = ${userId}`;
  await tx`
    insert into subscriptions (user_id, tier, status, billing_interval, provider, provider_customer_id, provider_subscription_id, current_period_end, cancel_at_period_end, updated_at)
    values (${userId}, ${mapped?.tier ?? "free"}, ${status}, ${mapped?.interval ?? null}, 'stripe', ${sub.customer}, ${sub.id}, ${periodEnd ? new Date(periodEnd * 1000) : null}, ${sub.cancel_at_period_end}, now())
    on conflict (user_id) do update set tier = excluded.tier, status = excluded.status, billing_interval = excluded.billing_interval, provider = 'stripe',
      provider_customer_id = excluded.provider_customer_id, provider_subscription_id = excluded.provider_subscription_id,
      current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end, updated_at = now()`;

  const tierName = (t: string) => t[0].toUpperCase() + t.slice(1);
  if (mapped && (prev?.tier !== mapped.tier || prev?.status !== status)) {
    if (status === "active" || status === "trialing") {
      await notify(tx, userId, { type: "subscription", title: `Your ${tierName(mapped.tier)} plan is active`, body: "Thanks for supporting ZERLAY.", link: "/app/billing", dedupeKey: `sub:${sub.id}:${mapped.tier}:${status}` });
    } else if (status === "past_due") {
      await notify(tx, userId, { type: "subscription", title: "Payment issue with your subscription", body: "Update your payment method to keep your plan.", link: "/app/billing", dedupeKey: `sub:${sub.id}:past_due` });
    } else if (status === "expired" || status === "canceled") {
      await notify(tx, userId, { type: "subscription", title: "Your subscription has ended", body: "You’re on the Free plan. Your XP, achievements and rewards are kept.", link: "/app/billing", dedupeKey: `sub:${sub.id}:ended` });
    }
  }
}

/** Handles one verified webhook event exactly once. */
export async function handleStripeEvent(event: { id: string; type: string; data: { object: Record<string, unknown> } }) {
  await sql.begin(async (tx) => {
    const fresh = await tx`insert into webhook_events (id, provider, type) values (${event.id}, 'stripe', ${event.type}) on conflict do nothing returning id`;
    if (!fresh.length) return; // already processed
    const obj = event.data.object;
    switch (event.type) {
      case "checkout.session.completed": {
        const subId = obj.subscription as string | undefined;
        const userId = (obj.client_reference_id as string | undefined) ?? (obj.metadata as Record<string, string> | undefined)?.user_id;
        if (userId && obj.customer) await tx`update subscriptions set provider_customer_id = ${obj.customer as string} where user_id = ${userId}`;
        if (subId) await syncSubscription(tx, await stripe<StripeSubscription>("GET", `/subscriptions/${subId}`));
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
        await syncSubscription(tx, obj as unknown as StripeSubscription);
        break;
      case "customer.subscription.deleted":
        await syncSubscription(tx, obj as unknown as StripeSubscription, true);
        break;
      case "invoice.paid":
      case "invoice.payment_succeeded":
      case "invoice.payment_failed": {
        const failed = event.type === "invoice.payment_failed";
        const [s] = await tx<{ user_id: string }[]>`select user_id from subscriptions where provider_customer_id = ${obj.customer as string}`;
        if (!s) break;
        const amount = Number(failed ? obj.amount_due : obj.amount_paid) || 0;
        const lines = (obj.lines as { data?: { description?: string }[] } | undefined)?.data;
        await tx`
          insert into payments (user_id, provider, provider_ref, amount_cents, currency, status, description)
          values (${s.user_id}, 'stripe', ${obj.id as string}, ${amount}, ${String(obj.currency ?? "usd")}, ${failed ? "failed" : "paid"}, ${lines?.[0]?.description ?? "ZERLAY subscription"})
          on conflict (provider_ref) do update set status = excluded.status, amount_cents = excluded.amount_cents`;
        if (failed) await notify(tx, s.user_id, { type: "subscription", title: "Your payment didn’t go through", body: "Update your payment method so your plan continues.", link: "/app/billing", dedupeKey: `invfail:${obj.id as string}` });
        break;
      }
      default:
        break;
    }
  });
}
