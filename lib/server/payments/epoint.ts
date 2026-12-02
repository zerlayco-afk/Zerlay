import "server-only";
import { decodeData, encodeData, sign, toMinor, verifySignature } from "./signing";
import type { PrepaidProvider } from "./types";

/**
 * Epoint (epoint.az) hosted checkout.
 *
 * UNVERIFIED: built from Epoint's commonly published API format (POST /api/1/request with
 * data = base64(JSON) and signature = base64(sha1(private_key + data + private_key)); the same
 * pair is sent to result_url). Epoint's developer documentation (developer.epoint.az) could not be
 * read while building this, so the adapter stays disabled until someone with merchant access checks
 * every field against the official docs and sets EPOINT_INTEGRATION_VERIFIED=true.
 * See docs/PAYMENTS.md.
 */
const BASE = process.env.EPOINT_API_BASE ?? "https://epoint.az/api/1";
const pub = () => process.env.EPOINT_PUBLIC_KEY ?? "";
const priv = () => process.env.EPOINT_PRIVATE_KEY ?? "";
const verifiedFlag = () => process.env.EPOINT_INTEGRATION_VERIFIED === "true";

async function call<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const data = encodeData({ public_key: pub(), ...payload });
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ data, signature: sign(data, priv()) }),
    signal: AbortSignal.timeout(15000),
  });
  const json = (await res.json().catch(() => null)) as (T & { status?: string; message?: string }) | null;
  if (!res.ok || !json) throw new Error(`Epoint ${path} failed (${res.status})`);
  if (json.status && json.status !== "success") throw new Error(`Epoint ${path}: ${json.message ?? json.status}`);
  return json;
}

export const epoint: PrepaidProvider = {
  id: "epoint",
  label: "Epoint",
  configured: () => Boolean(pub() && priv() && verifiedFlag()),
  status: () =>
    !pub() || !priv() ? "Not configured: EPOINT_PUBLIC_KEY and EPOINT_PRIVATE_KEY are issued after merchant onboarding."
      : !verifiedFlag() ? "Disabled: keys are set, but the adapter hasn't been checked against Epoint's official docs (set EPOINT_INTEGRATION_VERIFIED=true after review)."
        : "Enabled.",
  testMode: () => process.env.EPOINT_TEST_MODE === "true",
  async createCheckout(req) {
    const r = await call<{ redirect_url?: string; transaction?: string }>("/request", {
      amount: (req.amountMinor / 100).toFixed(2),
      currency: req.currency,
      language: req.language,
      order_id: req.orderId,
      description: req.description,
      success_redirect_url: req.successUrl,
      error_redirect_url: req.errorUrl,
      result_url: req.resultUrl,
    });
    if (!r.redirect_url || !/^https:\/\//.test(r.redirect_url)) throw new Error("Epoint did not return a payment page URL.");
    return { redirectUrl: r.redirect_url, providerRef: r.transaction ?? null };
  },
  verifyNotification(fields) {
    const { data, signature } = fields;
    if (!data || !signature) return { verified: false, reason: "missing data or signature" };
    if (!priv()) return { verified: false, reason: "epoint not configured" };
    if (!verifySignature(data, signature, priv())) return { verified: false, reason: "bad signature" };
    const p = decodeData(data);
    if (!p || typeof p.order_id !== "string") return { verified: false, reason: "malformed payload" };
    const tx = typeof p.transaction === "string" ? p.transaction : typeof p.bank_transaction === "string" ? p.bank_transaction : null;
    if (!tx) return { verified: false, reason: "no transaction id", raw: p };
    return {
      verified: true, orderId: p.order_id, eventKey: tx,
      status: p.status === "success" ? "paid" : "failed",
      amountMinor: toMinor(p.amount), currency: typeof p.currency === "string" ? p.currency : null,
      cardMask: typeof p.card_mask === "string" ? p.card_mask : null,
      message: typeof p.message === "string" ? p.message : null, raw: p,
    };
  },
  async refund({ providerRef, amountMinor, currency }) {
    await call("/reverse", { transaction: providerRef, amount: (amountMinor / 100).toFixed(2), currency, language: "en" });
  },
};
