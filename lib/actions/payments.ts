"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { processNotification } from "@/lib/server/payments";
import { sandbox, sandboxSecret } from "@/lib/server/payments/sandbox";
import { encodeData, sign } from "@/lib/server/payments/signing";
import { act } from "./result";

/**
 * TEST MODE ONLY. Plays the bank's part: builds the notification the bank would send after the
 * customer pays (or is declined), signs it with the sandbox secret and runs it through the same
 * verification code as real notifications.
 */
export async function sandboxComplete(orderId: string, outcome: "success" | "failed") {
  return act(async () => {
    const u = await actionUser();
    if (!sandbox.configured()) throw new ActionError("Test payments are turned off.");
    const id = z.uuid().parse(orderId);
    const [o] = await sql<{ amount_minor: number; currency: string; status: string; provider: string }[]>`
      select amount_minor, currency, status, provider from payment_orders where id = ${id} and user_id = ${u.id}`;
    if (!o || o.provider !== "sandbox") throw new ActionError("Order not found.");
    if (o.status !== "pending") throw new ActionError("This order is already finished.");
    const data = encodeData({
      order_id: id, status: outcome, transaction: `sbx_${randomBytes(8).toString("hex")}`,
      amount: (o.amount_minor / 100).toFixed(2), currency: o.currency,
      card_mask: outcome === "success" ? "4169********0000" : null,
      message: outcome === "success" ? "Approved (test)" : "Declined by issuer (test)",
    });
    const r = await processNotification("sandbox", { data, signature: sign(data, sandboxSecret()) });
    return { outcome: r.outcome };
  });
}
