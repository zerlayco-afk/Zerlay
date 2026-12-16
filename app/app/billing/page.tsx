import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, Receipt, FlaskConical } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getConfig } from "@/lib/server/config";
import { effectiveTier, type SubscriptionRow } from "@/lib/server/entitlements";
import { stripeConfigured, stripeTestMode } from "@/lib/server/stripe";
import { paymentMode, priceFor, PREPAID_PROVIDERS, type PrepaidProviderId } from "@/lib/server/payments";
import { quotaUsed } from "@/lib/server/ai";
import { localDay } from "@/lib/server/time";
import { Alert, Card, CardHeader, EmptyState, PageHeader, Pill } from "@/components/app/ui";
import { TierBadge } from "@/components/app/UserAvatar";
import { BillingActions } from "@/components/billing/BillingActions";
import { OrderStatusRefresher } from "@/components/billing/OrderStatusRefresher";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Subscription" };

function money(minor: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency: currency.toUpperCase() }).format(minor / 100);
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout?: string; change?: string; order?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const orderId = sp.order && /^[0-9a-f-]{36}$/i.test(sp.order) ? sp.order : null;
  const [[sub], payments, cfg, used, [order]] = await Promise.all([
    sql<(SubscriptionRow & { provider_subscription_id: string | null })[]>`select tier, status, billing_interval, provider, current_period_end, cancel_at_period_end, provider_subscription_id from subscriptions where user_id = ${user.id}`,
    sql<{ id: string; amount_cents: number; currency: string; status: string; kind: string; description: string; card_mask: string | null; provider: string; created_at: string }[]>`
      select id::text as id, amount_cents, currency, status, kind, description, card_mask, provider, created_at::text as created_at from payments where user_id = ${user.id} order by created_at desc limit 24`,
    getConfig(),
    quotaUsed(user.id, localDay(user.timezone)),
    orderId
      ? sql<{ status: string; tier: string; failure_reason: string | null; provider: string }[]>`select status, tier, failure_reason, provider from payment_orders where id = ${orderId} and user_id = ${user.id}`
      : Promise.resolve([] as { status: string; tier: string; failure_reason: string | null; provider: string }[]),
  ]);
  const tier = effectiveTier(sub);
  const plan = cfg.plans[tier];
  const mode = paymentMode();
  const prepaid = !!sub && sub.provider in PREPAID_PROVIDERS;
  const stripeSub = sub?.provider === "stripe" && !!sub.provider_subscription_id && ["active", "trialing", "past_due"].includes(sub.status);
  const end = sub?.current_period_end ? fmtDate(sub.current_period_end, user.timezone) : null;
  const statusTone = sub?.status === "past_due" ? "orange" : sub?.status === "active" || sub?.status === "trialing" ? "green" : "neutral";
  const usd = (n: number) => money(Math.round(n * 100), "usd");
  const per = sub?.billing_interval === "year" ? "per year" : sub?.billing_interval === "half_year" ? "per 6 months" : "per month";
  // Prepaid: show what was actually paid for the current period (it can include the student discount).
  const [lastPaid] = prepaid
    ? await sql<{ amount_minor: number; currency: string }[]>`select amount_minor, currency from payment_orders where user_id = ${user.id} and status = 'paid' and tier = ${tier} order by paid_at desc limit 1`
    : [];
  const price = prepaid
    ? `${lastPaid ? money(lastPaid.amount_minor, lastPaid.currency) : money(priceFor(plan, sub?.billing_interval ?? "month"), mode.currency)} ${per}, prepaid`
    : `${usd(sub?.billing_interval === "year" ? plan.priceYearly : sub?.billing_interval === "half_year" ? plan.priceHalfYear : plan.priceMonthly)} ${per}`;
  const providerName = prepaid ? PREPAID_PROVIDERS[sub!.provider as PrepaidProviderId].label : null;

  return (
    <>
      <PageHeader title="Subscription" subtitle="Manage your plan, payments and receipts."
        actions={<Link href="/pricing" className="inline-flex h-10 items-center rounded-xl bg-gradient-to-b from-violet-2 to-violet px-4 text-sm font-medium text-on-accent">{tier === "free" ? "Upgrade" : prepaid ? "Extend or change plan" : "Change plan"}</Link>} />

      {order ? (
        <div className="mb-4">
          {order.status === "paid" ? <Alert tone="success">Payment confirmed by {PREPAID_PROVIDERS[order.provider as PrepaidProviderId]?.label ?? order.provider}. Your plan is active.</Alert>
            : order.status === "pending" ? <><Alert>Waiting for the payment provider to confirm your payment. Your plan activates as soon as their confirmation reaches us, usually within seconds. This page refreshes automatically.</Alert><OrderStatusRefresher /></>
              : order.status === "failed" ? <Alert tone="warning">The payment didn’t go through{order.failure_reason ? ` (${order.failure_reason})` : ""}. No plan change was made. You can try again from the pricing page.</Alert>
                : <Alert>This checkout is {order.status}.</Alert>}
        </div>
      ) : null}
      {sp.checkout === "success" ? (
        <div className="mb-4"><Alert tone={tier === "free" ? "info" : "success"}>{tier === "free" ? "Thanks! We’re waiting for Stripe to confirm your payment. Your plan activates automatically, usually within seconds. Refresh this page in a moment." : `Your ${plan.name} plan is active. Enjoy!`}</Alert></div>
      ) : null}
      {sp.change === "requested" ? <div className="mb-4"><Alert>Your plan change was sent to Stripe. It appears here as soon as Stripe confirms it.</Alert></div> : null}
      {sub?.status === "past_due" ? <div className="mb-4"><Alert tone="warning">Your last payment failed. Update your payment method to keep your plan.</Alert></div> : null}

      <div>
        <Card className="flex flex-col p-6" aria-labelledby="b-plan">
          <CardHeader id="b-plan" title={<span className="flex items-center gap-2">{plan.name} plan <TierBadge tier={tier} /></span>} subtitle={plan.tagline} />
          <dl className="grid gap-3 text-[14px] sm:grid-cols-2">
            <div><dt className="text-muted">Status</dt><dd className="mt-0.5"><Pill tone={statusTone}>{tier === "free" ? "Free" : prepaid ? "Prepaid" : sub?.cancel_at_period_end ? "Cancels at period end" : sub?.status}</Pill></dd></div>
            <div><dt className="text-muted">Billing</dt><dd className="mt-0.5">{tier === "free" ? "No charge" : sub?.provider === "admin" ? "Granted by the ZERLAY team" : price}</dd></div>
            <div><dt className="text-muted">{prepaid ? "Paid through" : sub?.cancel_at_period_end || sub?.provider === "admin" ? "Access until" : "Renews on"}</dt><dd className="mt-0.5">{tier === "free" ? "Not applicable" : end ?? "Not set"}</dd></div>
            <div><dt className="text-muted">AI requests today</dt><dd className="mt-0.5 tabular-nums">{used} of {plan.aiDaily}</dd></div>
          </dl>
          {stripeSub || tier === "free" || prepaid ? <div className="mt-6">
            {stripeSub ? <BillingActions canManage={stripeConfigured()} cancelAtPeriodEnd={!!sub?.cancel_at_period_end} endDate={end} />
              : prepaid && tier !== "free" ? <p className="text-[13.5px] text-muted">Paid via {providerName}. Prepaid plans don’t renew automatically, so there’s nothing to cancel. We’ll remind you 3 days before {end}. Buying the same plan again adds time after that date.</p>
                : tier === "free" ? <p className="text-[13.5px] text-muted">You’re on Free. Everything you need to stay organised is included.</p> : null}
          </div> : null}
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="text-[13px] font-semibold">Included</h3>
            <ul className="mt-2.5 grid gap-x-6 gap-y-1.5 text-[13px] text-fg-2 sm:grid-cols-2 lg:grid-cols-3">{plan.highlights.map((h) => <li key={h} className="flex gap-2"><span aria-hidden="true" className="text-subtle">•</span>{h}</li>)}</ul>
          </div>
          <div className="pt-5"><p className="border-t border-line pt-4 text-[12.5px] text-subtle">If your plan ends or changes, you keep all XP, levels, achievements and rewards bought with XP. Plan-exclusive themes work again if you resubscribe.</p></div>
        </Card>
      </div>

      <Card className="mt-4 p-6" aria-labelledby="b-hist">
        <CardHeader id="b-hist" title="Payment history"
          subtitle={mode.kind === "prepaid" && mode.provider.testMode() ? "Test mode: payments here are simulated." : stripeConfigured() && stripeTestMode() ? "Stripe is in test mode: no real charges are made." : undefined} />
        {payments.length === 0 ? <EmptyState icon={<Receipt className="size-5" />} title="No payments yet" body="Payments appear here after the payment provider confirms them." /> : (
          <ul className="divide-y divide-line">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13.5px]">
                <span className="flex items-center gap-2">{p.provider === "sandbox" ? <FlaskConical className="size-4 text-z-orange" aria-label="Test payment" /> : <CreditCard className="size-4 text-muted" />}{p.description}{p.card_mask ? <span className="font-mono text-[12px] text-subtle">{p.card_mask.slice(-8)}</span> : null}</span>
                <span className="flex items-center gap-3"><span className="text-muted">{fmtDate(p.created_at, user.timezone)}</span><span className="tabular-nums">{p.kind === "refund" ? "−" : ""}{money(p.amount_cents, p.currency)}</span><Pill tone={p.status === "paid" ? "green" : p.status === "refunded" ? "neutral" : "pink"}>{p.status[0].toUpperCase() + p.status.slice(1)}</Pill></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
