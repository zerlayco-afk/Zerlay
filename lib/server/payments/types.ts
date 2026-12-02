import "server-only";

export type PrepaidProviderId = "sandbox" | "epoint" | "pasha";

/** What we send to a provider to open its hosted payment page. Amounts are in minor units (qəpik/cents). */
export type CheckoutRequest = {
  orderId: string;
  amountMinor: number;
  currency: string;
  description: string;
  language: "en" | "az" | "ru";
  successUrl: string;
  errorUrl: string;
  resultUrl: string; // server-to-server notification endpoint
};

/** A provider notification after its signature has been checked. Nothing here is trusted until `verified` is true. */
export type VerifiedNotification = {
  verified: true;
  orderId: string;
  eventKey: string; // provider transaction id, used for idempotency
  status: "paid" | "failed";
  amountMinor: number | null;
  currency: string | null;
  cardMask: string | null; // masked by the provider (e.g. 4169********1234); we never receive full numbers or CVV
  message: string | null;
  raw: Record<string, unknown>;
};
export type RejectedNotification = { verified: false; reason: string; raw?: Record<string, unknown> };

export interface PrepaidProvider {
  id: PrepaidProviderId;
  label: string;
  /** True only when credentials exist and the integration is allowed to run. */
  configured(): boolean;
  /** Human-readable reason when not configured (shown to admins, never to customers). */
  status(): string;
  testMode(): boolean;
  createCheckout(req: CheckoutRequest): Promise<{ redirectUrl: string; providerRef: string | null }>;
  verifyNotification(fields: Record<string, string>): VerifiedNotification | RejectedNotification;
  /** Full refund of a captured payment, if the provider supports it through the API. */
  refund?(input: { providerRef: string; amountMinor: number; currency: string }): Promise<void>;
}
