import "server-only";
import type { PrepaidProvider } from "./types";

/**
 * PASHA Bank e-commerce (Virtual POS). PASHA Bank sends integration details (endpoints, certificates,
 * merchant id, test environment) only after a business account is opened and the e-commerce
 * application is approved, and there is no public technical documentation. This adapter is a
 * placeholder that refuses to run, so nothing is guessed. See docs/PAYMENTS.md.
 */
export const pasha: PrepaidProvider = {
  id: "pasha",
  label: "PASHA Bank",
  configured: () => false,
  status: () => "Not available: PASHA Bank issues integration details after merchant onboarding. The adapter must be written against those documents.",
  testMode: () => false,
  async createCheckout() {
    throw new Error("PASHA Bank integration isn't implemented yet.");
  },
  verifyNotification() {
    return { verified: false, reason: "pasha adapter not implemented" };
  },
};
