// Pure helpers for "Sign in with Google" (no server-only imports, so unit tests can load them).
// The ID token is taken straight from Google's token endpoint over HTTPS in a server-to-server call, which Google's
// OpenID Connect docs allow without verifying its signature; every claim below is still checked strictly.
import { createHash, randomBytes } from "node:crypto";

export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"] as const;

export type GoogleProfile = { sub: string; email: string; name: string | null };
export type ClaimFailure = "shape" | "iss" | "aud" | "exp" | "iat" | "nonce" | "sub" | "email" | "unverified";

export const b64url = (buf: Buffer) => buf.toString("base64url");
export const randomToken = () => b64url(randomBytes(32));
/** PKCE S256 challenge for a code verifier. */
export const pkceChallenge = (verifier: string) => b64url(createHash("sha256").update(verifier).digest());

/** Decodes a JWT's payload without trusting it. Returns null for anything malformed. */
export function decodeJwtPayload(token: unknown): Record<string, unknown> | null {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const v = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Strict checks on the ID token claims: issuer, audience, expiry, issue time, nonce, subject, verified email. */
export function validateIdTokenClaims(
  c: Record<string, unknown> | null,
  o: { clientId: string; nonce: string; now: number },
): { ok: true; profile: GoogleProfile } | { ok: false; reason: ClaimFailure } {
  if (!c || !o.clientId || !o.nonce) return { ok: false, reason: "shape" };
  if (typeof c.iss !== "string" || !(GOOGLE_ISSUERS as readonly string[]).includes(c.iss)) return { ok: false, reason: "iss" };
  const aud = c.aud;
  const audOk = typeof aud === "string" ? aud === o.clientId : Array.isArray(aud) && aud.includes(o.clientId) && c.azp === o.clientId;
  if (!audOk || (c.azp !== undefined && c.azp !== o.clientId)) return { ok: false, reason: "aud" };
  if (typeof c.exp !== "number" || c.exp <= o.now) return { ok: false, reason: "exp" };
  if (typeof c.iat !== "number" || c.iat > o.now + 300) return { ok: false, reason: "iat" };
  if (typeof c.nonce !== "string" || c.nonce !== o.nonce) return { ok: false, reason: "nonce" };
  if (typeof c.sub !== "string" || !c.sub || c.sub.length > 255) return { ok: false, reason: "sub" };
  if (typeof c.email !== "string" || c.email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) return { ok: false, reason: "email" };
  if (c.email_verified !== true && c.email_verified !== "true") return { ok: false, reason: "unverified" };
  const name = typeof c.name === "string" && c.name.trim() ? c.name.trim().slice(0, 40) : null;
  return { ok: true, profile: { sub: c.sub, email: c.email.trim().toLowerCase(), name } };
}

/** A username base from the email's local part: 3–19 of [a-z0-9_], so a "_1234" suffix still fits in 24. */
export function usernameBase(email: string) {
  const local = email.split("@")[0]?.toLowerCase().replace(/[^a-z0-9_]/g, "") ?? "";
  const base = local.slice(0, 19);
  return base.length >= 3 ? base : `user${base}`.slice(0, 19);
}

/** Display name: Google's name, else the email's local part (max 40 characters). */
export const displayNameFor = (p: GoogleProfile) => (p.name ?? p.email.split("@")[0] ?? "ZERLAY user").slice(0, 40) || "ZERLAY user";

/** Error codes the sign-in pages know how to explain. */
export const GOOGLE_ERRORS = ["cancelled", "state", "token", "claims", "unverified", "disabled", "demo", "conflict", "rate", "config", "failed"] as const;
export type GoogleErrorCode = (typeof GOOGLE_ERRORS)[number];
export const asGoogleError = (v: unknown): GoogleErrorCode | null => {
  const s = typeof v === "string" && v.startsWith("google_") ? v.slice(7) : "";
  return (GOOGLE_ERRORS as readonly string[]).includes(s) ? (s as GoogleErrorCode) : null;
};
