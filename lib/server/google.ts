import "server-only";
import { cookies, headers } from "next/headers";
import { sql } from "./db";
import { appUrl } from "./email";
import { isValidTimezone } from "./time";
import { asLocale, type Locale } from "@/lib/i18n/messages";
import { displayNameFor, usernameBase, type GoogleProfile } from "@/lib/google-claims";

/**
 * "Sign in with Google" (OpenID Connect, authorization code flow with PKCE, state and nonce).
 * Keys live only in server environment variables: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (never NEXT_PUBLIC_).
 * The Google Cloud project and OAuth consent screen are set up by an adult (see docs/OPERATIONS.md).
 */
export const clientId = () => process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
const clientSecret = () => process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";

export const googleConfigured = () => Boolean(clientId() && clientSecret() && (process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL));

// Test-only: the e2e suite points these at a local fake Google. Never honoured on a hosted deployment.
const testEndpoints = () => {
  const e = process.env;
  if (e.RENDER || e.NETLIFY || e.VERCEL_ENV === "production") return false;
  return e.GOOGLE_TEST_ENDPOINTS === "1";
};
export const authEndpoint = () => (testEndpoints() && process.env.GOOGLE_AUTH_URL) || "https://accounts.google.com/o/oauth2/v2/auth";
const tokenEndpoint = () => (testEndpoints() && process.env.GOOGLE_TOKEN_URL) || "https://oauth2.googleapis.com/token";
export const redirectUri = () => appUrl("/api/auth/google/callback");

/** Short-lived cookie that carries state, nonce and the PKCE verifier from /start to /callback. */
export const FLOW_COOKIE = "zerlay_google";
export type Flow = { s: string; n: string; v: string; m: "login" | "signup"; tz: string };

export async function saveFlow(flow: Flow) {
  (await cookies()).set(FLOW_COOKIE, Buffer.from(JSON.stringify(flow)).toString("base64url"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google", maxAge: 600,
  });
}

/** Reads and always clears the flow cookie (each flow is single-use). */
export async function takeFlow(): Promise<Flow | null> {
  const jar = await cookies();
  const raw = jar.get(FLOW_COOKIE)?.value;
  jar.set(FLOW_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google", maxAge: 0 });
  if (!raw) return null;
  try {
    const f = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Flow;
    return typeof f.s === "string" && typeof f.n === "string" && typeof f.v === "string" ? { ...f, m: f.m === "signup" ? "signup" : "login" } : null;
  } catch {
    return null;
  }
}

/** Exchanges the authorization code for tokens (server to server). Returns the raw ID token or null. */
export async function exchangeCode(code: string, verifier: string): Promise<string | null> {
  try {
    const res = await fetch(tokenEndpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId(), client_secret: clientSecret(), redirect_uri: redirectUri(), grant_type: "authorization_code", code_verifier: verifier }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!res.ok) { console.error("[google] token exchange failed", res.status); return null; }
    const body = (await res.json()) as { id_token?: unknown };
    return typeof body.id_token === "string" ? body.id_token : null;
  } catch (e) {
    console.error("[google] token exchange error", (e as Error).message);
    return null;
  }
}

/** The visitor's language for a new account: the NEXT_LOCALE cookie, else Accept-Language, else English. */
export async function visitorLocaleForGoogle(): Promise<Locale> {
  const fromCookie = (await cookies()).get("NEXT_LOCALE")?.value;
  if (fromCookie) return asLocale(fromCookie);
  const al = (await headers()).get("accept-language") ?? "";
  const first = al.split(",").map((p) => p.trim().split(";")[0].toLowerCase().split("-")[0]).find((l) => l === "en" || l === "ru" || l === "az");
  return asLocale(first);
}

export class GoogleSignInError extends Error {
  constructor(public code: "disabled" | "demo" | "conflict") { super(code); }
}
export type GoogleOutcome = "existing" | "linked" | "linked_reset" | "created";

/**
 * Finds or creates the ZERLAY user for a verified Google profile.
 *  - Known Google account → that user.
 *  - Same email, already verified → link automatically.
 *  - Same email, not verified → link, mark verified, remove the old password, end every other session and
 *    cancel pending email links (someone may have registered with this address before its owner).
 *  - New email → new account with no password (it can be added later with "Forgot password").
 */
export async function resolveGoogleUser(p: GoogleProfile, opts: { tz: string; locale: Locale }): Promise<{ userId: string; outcome: GoogleOutcome }> {
  return sql.begin(async (tx) => {
    const [known] = await tx<{ user_id: string; disabled_at: Date | null; is_demo: boolean }[]>`
      select i.user_id, u.disabled_at, u.is_demo from user_identities i join users u on u.id = i.user_id
      where i.provider = 'google' and i.subject = ${p.sub} for update of u`;
    if (known) {
      if (known.disabled_at) throw new GoogleSignInError("disabled");
      if (known.is_demo) throw new GoogleSignInError("demo");
      await tx`update user_identities set email = ${p.email}, last_login_at = now() where provider = 'google' and subject = ${p.sub}`;
      return { userId: known.user_id, outcome: "existing" as const };
    }

    const [existing] = await tx<{ id: string; email_verified_at: Date | null; disabled_at: Date | null; is_demo: boolean }[]>`
      select id, email_verified_at, disabled_at, is_demo from users where email = ${p.email} for update`;
    if (existing) {
      if (existing.disabled_at) throw new GoogleSignInError("disabled");
      if (existing.is_demo) throw new GoogleSignInError("demo");
      const [other] = await tx`select 1 from user_identities where provider = 'google' and user_id = ${existing.id}`;
      if (other) throw new GoogleSignInError("conflict"); // a different Google account is already linked
      await tx`insert into user_identities (provider, subject, user_id, email) values ('google', ${p.sub}, ${existing.id}, ${p.email})`;
      if (existing.email_verified_at) return { userId: existing.id, outcome: "linked" as const };
      await tx`update users set email_verified_at = now(), password_hash = '!reset-by-google' where id = ${existing.id}`;
      await tx`delete from sessions where user_id = ${existing.id}`;
      await tx`update auth_tokens set used_at = now() where user_id = ${existing.id} and used_at is null`;
      return { userId: existing.id, outcome: "linked_reset" as const };
    }

    const base = usernameBase(p.email);
    let username = base;
    for (let i = 0; i < 8; i++) {
      const [taken] = await tx`select 1 from users where username = ${username}`;
      if (!taken) break;
      username = `${base}_${Math.floor(1000 + Math.random() * 9000)}`;
    }
    const admins = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const tz = opts.tz && isValidTimezone(opts.tz) ? opts.tz : "UTC";
    const [u] = await tx<{ id: string }[]>`
      insert into users (email, password_hash, username, display_name, timezone, role, locale, email_verified_at)
      values (${p.email}, '!google', ${username}, ${displayNameFor(p)}, ${tz}, ${admins.includes(p.email) ? "admin" : "user"}, ${opts.locale}, now())
      returning id`;
    await tx`insert into subscriptions (user_id) values (${u.id})`;
    await tx`insert into user_identities (provider, subject, user_id, email) values ('google', ${p.sub}, ${u.id}, ${p.email})`;
    return { userId: u.id, outcome: "created" as const };
  });
}

/** For Settings: the linked Google email (or null) and whether the account has a usable password. */
export async function googleLinkFor(userId: string): Promise<{ email: string | null; hasPassword: boolean }> {
  const [row] = await sql<{ email: string | null; password_hash: string }[]>`
    select (select i.email::text from user_identities i where i.user_id = u.id and i.provider = 'google') as email, u.password_hash
    from users u where u.id = ${userId}`;
  return { email: row?.email ?? null, hasPassword: Boolean(row && !row.password_hash.startsWith("!")) };
}
