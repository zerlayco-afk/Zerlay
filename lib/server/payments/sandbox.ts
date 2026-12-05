import "server-only";
import { decodeData, toMinor, verifySignature } from "./signing";
import type { PrepaidProvider } from "./types";

/**
 * TEST MODE ONLY. Simulates a bank's hosted payment page and its signed server notification so the
 * whole order → notification → activation flow can be exercised without moving money.
 * It never runs on a hosted deployment (Render, Netlify, Vercel production). On any other production
 * build (`next start`) it runs only when PAYMENT_SANDBOX_ALLOW=1 is set, e.g. by the local test server.
 */
const secret = () => process.env.PAYMENT_SANDBOX_SECRET ?? "";
const isProductionDeploy = () => {
  const e = process.env;
  if (e.VERCEL_ENV === "production" || e.RENDER || e.NETLIFY) return true;
  return e.NODE_ENV === "production" && e.PAYMENT_SANDBOX_ALLOW !== "1";
};

export const sandbox: PrepaidProvider = {
  id: "sandbox",
  label: "Test mode (sandbox)",
  configured: () => secret().length >= 16 && !isProductionDeploy(),
  status: () =>
    isProductionDeploy() ? "Disabled: the sandbox never runs on a production deployment."
      : secret().length < 16 ? "Set PAYMENT_SANDBOX_SECRET (16+ random characters) to enable test payments."
        : "Enabled. Test mode: no real money moves.",
  testMode: () => true,
  async createCheckout(req) {
    // The "hosted page" is our own clearly labelled simulator.
    return { redirectUrl: `/pay/sandbox/${req.orderId}`, providerRef: null };
  },
  verifyNotification(fields) {
    const { data, signature } = fields;
    if (!data || !signature) return { verified: false, reason: "missing data or signature" };
    if (!this.configured()) return { verified: false, reason: "sandbox disabled" };
    if (!verifySignature(data, signature, secret())) return { verified: false, reason: "bad signature" };
    const p = decodeData(data);
    if (!p || typeof p.order_id !== "string" || typeof p.transaction !== "string") return { verified: false, reason: "malformed payload" };
    return {
      verified: true, orderId: p.order_id, eventKey: p.transaction,
      status: p.status === "success" ? "paid" : "failed",
      amountMinor: toMinor(p.amount), currency: typeof p.currency === "string" ? p.currency : null,
      cardMask: typeof p.card_mask === "string" ? p.card_mask : null,
      message: typeof p.message === "string" ? p.message : null, raw: p,
    };
  },
  async refund() {
    // Nothing to call: the sandbox has no real money to return.
  },
};

export const sandboxSecret = secret;
