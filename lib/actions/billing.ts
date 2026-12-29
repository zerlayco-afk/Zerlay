"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser, getUser } from "@/lib/server/auth";
import { appUrl } from "@/lib/server/email";
import { rateLimit } from "@/lib/server/rate-limit";
import { priceFor, stripe, stripeConfigured, type StripeSubscription } from "@/lib/server/stripe";
import { checkoutBlocker, discounted, paymentMode, priceFor as localPrice, studentDiscountPct } from "@/lib/server/payments";
import { getConfig } from "@/lib/server/config";
import { act } from "./result";

const Plan = z.object({ tier: z.enum(["silver", "gold", "diamond"]), interval: z.enum(["month", "half_year", "year"]) });

function requireStripe() {
  if (!stripeConfigured()) throw new ActionError("Online payments aren’t enabled yet. Please check back soon.");
}

async function customerFor(u: { id: string; email: string; display_name: string }) {
  const [s] = await sql<{ provider_customer_id: string | null }[]>`select provider_customer_id from subscriptions where user_id = ${u.id}`;
  if (s?.provider_customer_id) return s.provider_customer_id;
  const c = await stripe<{ id: string }>("POST", "/customers", { email: u.email, name: u.display_name, metadata: { user_id: u.id } }, `customer:${u.id}`);
  await sql`insert into subscriptions (user_id, provider_customer_id) values (${u.id}, ${c.id})
            on conflict (user_id) do update set provider_customer_id = ${c.id}`;
  return c.id;
}

/**
 * Starts checkout with the configured provider. Prepaid providers (Epoint / PASHA Bank / sandbox):
 * the amount is fixed here from server-side config, an order row is stored, and the customer is sent
 * to the provider's hosted page. The plan only activates when the provider's signed notification
 * arrives (see lib/server/payments). The redirect back to our site never activates anything.
 */
export async function startCheckout(input: z.input<typeof Plan>) {
  const me = await getUser();
  if (me?.is_demo) return { ok: false as const, error: "Payments are off in the demo. Create a free account to upgrade." };
  if (me?.is_guest) return { ok: false as const, error: "Create a free account before you upgrade." };
  const mode = paymentMode();
  if (mode.kind === "prepaid") return startPrepaid(input);
  return startStripe(input);
}

async function startPrepaid(input: z.input<typeof Plan>) {
  return act(async () => {
    const u = await actionUser();
    const d = Plan.parse(input);
    const mode = paymentMode();
    if (mode.kind !== "prepaid") throw new ActionError("Online payments aren’t enabled yet. Please check back soon.");
    if (!(await rateLimit(`checkout:${u.id}`, 10, 600))) throw new ActionError("Too many attempts. Please wait a few minutes.");
    const blocked = await checkoutBlocker(u.id, d.tier);
    if (blocked) throw new ActionError(blocked);
    const plan = (await getConfig()).plans[d.tier];
    // The price always comes from server config; the student discount is checked here, never taken from the browser.
    const base = localPrice(plan, d.interval);
    const amount = discounted(base, await studentDiscountPct(u.id));
    if (base <= 0 || amount <= 0) throw new ActionError("This plan isn’t available for purchase yet.");
    // Close earlier unfinished attempts so only one order is open at a time.
    await sql`update payment_orders set status = 'expired', updated_at = now() where user_id = ${u.id} and status = 'pending'`;
    const [order] = await sql<{ id: string }[]>`
      insert into payment_orders (user_id, provider, tier, billing_interval, amount_minor, currency, language)
      values (${u.id}, ${mode.provider.id}, ${d.tier}, ${d.interval}, ${amount}, ${mode.currency}, ${u.locale === "az" ? "az" : "en"}) returning id::text as id`;
    try {
      const r = await mode.provider.createCheckout({
        orderId: order.id, amountMinor: amount, currency: mode.currency,
        description: `ZERLAY ${plan.name} · ${d.interval === "year" ? "1 year" : d.interval === "half_year" ? "6 months" : "1 month"}`, language: u.locale === "az" ? "az" : "en",
        successUrl: appUrl(`/app/billing?order=${order.id}`), errorUrl: appUrl(`/app/billing?order=${order.id}`),
        resultUrl: appUrl(`/api/payments/${mode.provider.id}`),
      });
      if (r.providerRef) await sql`update payment_orders set provider_ref = ${r.providerRef} where id = ${order.id}`;
      return { url: r.redirectUrl as string | null, changed: false };
    } catch (e) {
      console.error("[checkout]", mode.provider.id, e);
      await sql`update payment_orders set status = 'failed', failure_reason = 'Could not open the payment page', updated_at = now() where id = ${order.id}`;
      throw new ActionError("We couldn’t open the payment page. You weren’t charged. Please try again later.");
    }
  });
}

/** Stripe Checkout for a new subscription, or a plan change on an existing one. */
async function startStripe(input: z.input<typeof Plan>) {
  return act(async () => {
    const u = await actionUser();
    const d = Plan.parse(input);
    requireStripe();
    if (!(await rateLimit(`checkout:${u.id}`, 10, 600))) throw new ActionError("Too many attempts. Please wait a few minutes.");
    const price = priceFor(d.tier, d.interval);
    if (!price) throw new ActionError("This plan isn’t available for purchase yet.");
    const [s] = await sql<{ provider: string; provider_subscription_id: string | null; status: string }[]>`select provider, provider_subscription_id, status from subscriptions where user_id = ${u.id}`;

    if (s?.provider === "stripe" && s.provider_subscription_id && ["active", "trialing", "past_due"].includes(s.status)) {
      // Plan change on an existing subscription. Our database updates when Stripe's webhook confirms it.
      const sub = await stripe<StripeSubscription>("GET", `/subscriptions/${s.provider_subscription_id}`);
      await stripe("POST", `/subscriptions/${sub.id}`, {
        items: [{ id: sub.items.data[0].id, price }],
        proration_behavior: "create_prorations",
        cancel_at_period_end: false,
        metadata: { user_id: u.id },
      });
      return { url: null as string | null, changed: true };
    }

    // Student discount on Stripe needs a coupon made in the Stripe dashboard (STRIPE_COUPON_STUDENT). Without one, no discount is applied or shown.
    const coupon = process.env.STRIPE_COUPON_STUDENT && (await studentDiscountPct(u.id)) > 0 ? process.env.STRIPE_COUPON_STUDENT : null;
    const customer = await customerFor(u);
    const session = await stripe<{ url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: u.id,
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata: { user_id: u.id } },
      metadata: { user_id: u.id },
      ...(coupon ? { discounts: [{ coupon }] } : { allow_promotion_codes: true }),
      success_url: appUrl("/app/billing?checkout=success"),
      cancel_url: appUrl("/pricing?checkout=canceled"),
    });
    return { url: session.url, changed: false };
  });
}

export async function openBillingPortal() {
  return act(async () => {
    const u = await actionUser();
    requireStripe();
    const [s] = await sql<{ provider_customer_id: string | null }[]>`select provider_customer_id from subscriptions where user_id = ${u.id}`;
    if (!s?.provider_customer_id) throw new ActionError("You don’t have billing details yet.");
    const portal = await stripe<{ url: string }>("POST", "/billing_portal/sessions", { customer: s.provider_customer_id, return_url: appUrl("/app/billing") });
    return { url: portal.url };
  });
}

/** Cancels at the end of the paid period (or undoes that). Access continues until then. */
export async function setCancelAtPeriodEnd(cancel: boolean) {
  return act(async () => {
    const u = await actionUser();
    requireStripe();
    const [s] = await sql<{ provider_subscription_id: string | null; provider: string }[]>`select provider_subscription_id, provider from subscriptions where user_id = ${u.id}`;
    if (s?.provider !== "stripe" || !s.provider_subscription_id) throw new ActionError("You don’t have a paid subscription to change.");
    await stripe("POST", `/subscriptions/${s.provider_subscription_id}`, { cancel_at_period_end: cancel });
    // Reflect immediately for the UI; the webhook confirms and keeps it in sync.
    await sql`update subscriptions set cancel_at_period_end = ${cancel}, updated_at = now() where user_id = ${u.id}`;
    revalidatePath("/app/billing");
    return null;
  });
}
