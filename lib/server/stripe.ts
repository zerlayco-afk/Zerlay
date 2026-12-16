import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { BillingInterval, Tier } from "./config";

/**
 * Minimal Stripe REST client (no SDK dependency). Card data never touches our servers:
 * users pay on Stripe Checkout and manage payment methods in the Stripe Billing Portal.
 */
const API = "https://api.stripe.com/v1";

export type Interval = BillingInterval;
const SUFFIX: Record<Interval, string> = { month: "MONTHLY", half_year: "SEMIANNUAL", year: "YEARLY" };
type PaidTier = Exclude<Tier, "free">;

export function priceIds(): Record<string, { tier: PaidTier; interval: Interval }> {
  const map: Record<string, { tier: PaidTier; interval: Interval }> = {};
  for (const tier of ["silver", "gold", "diamond"] as PaidTier[]) {
    for (const interval of Object.keys(SUFFIX) as Interval[]) {
      const id = process.env[`STRIPE_PRICE_${tier.toUpperCase()}_${SUFFIX[interval]}`];
      if (id) map[id] = { tier, interval };
    }
  }
  return map;
}

export function priceFor(tier: PaidTier, interval: Interval): string | null {
  return process.env[`STRIPE_PRICE_${tier.toUpperCase()}_${SUFFIX[interval]}`] ?? null;
}

export const stripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY && Object.keys(priceIds()).length);
export const stripeTestMode = () => (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");

function encode(params: Record<string, unknown>, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object" && !Array.isArray(v)) out.push(...encode(v as Record<string, unknown>, key));
    else if (Array.isArray(v)) v.forEach((item, i) => (typeof item === "object" ? out.push(...encode(item as Record<string, unknown>, `${key}[${i}]`)) : out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(item))}`)));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, unknown>, idempotencyKey?: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  const body = params ? encode(params).join("&") : undefined;
  const res = await fetch(`${API}${path}${method === "GET" && body ? `?${body}` : ""}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: method === "GET" ? undefined : body,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe ${res.status}: ${json.error?.message ?? "request failed"}`);
  return json;
}

/** Verifies the Stripe-Signature header (HMAC-SHA256, 5-minute tolerance). */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, toleranceSec = 300): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v]));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  const sigs = header.split(",").filter((p) => p.trim().startsWith("v1=")).map((p) => Buffer.from(p.trim().slice(3), "hex"));
  return sigs.some((s) => s.length === expected.length && timingSafeEqual(s, expected));
}

export type StripeSubscription = {
  id: string; customer: string; status: string; cancel_at_period_end: boolean; current_period_end?: number;
  metadata?: Record<string, string>;
  items: { data: { id: string; price: { id: string }; current_period_end?: number }[] };
};

export function mapStatus(s: string): string {
  if (["active", "trialing", "past_due", "canceled", "incomplete"].includes(s)) return s;
  if (s === "unpaid") return "past_due";
  if (s === "incomplete_expired") return "expired";
  return "expired";
}
