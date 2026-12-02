import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/server/stripe";
import { handleStripeEvent } from "@/lib/server/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Stripe webhook: signature-verified, idempotent (webhook_events table). */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  let event: { id: string; type: string; data: { object: Record<string, unknown> } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  try {
    await handleStripeEvent(event);
  } catch (e) {
    console.error("[stripe webhook]", event.type, e);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 }); // Stripe retries
  }
  return NextResponse.json({ received: true });
}
