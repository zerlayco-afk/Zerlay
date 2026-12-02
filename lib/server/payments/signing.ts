import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Epoint-style signing: data = base64(JSON), signature = base64(sha1(privateKey + data + privateKey)).
 * The sandbox uses the same scheme so the notification code path is identical.
 */
export function encodeData(payload: Record<string, unknown>) {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}

export function sign(data: string, privateKey: string) {
  return createHash("sha1").update(privateKey + data + privateKey, "utf8").digest("base64");
}

export function verifySignature(data: string, signature: string, privateKey: string) {
  const expected = Buffer.from(sign(data, privateKey));
  const given = Buffer.from(signature ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function decodeData(data: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(Buffer.from(data, "base64").toString("utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** "12.50" or 12.5 → 1250. Returns null for anything that isn't a clean non-negative amount. */
export function toMinor(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+(\.\d{1,2})?$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
