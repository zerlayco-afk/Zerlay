import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "./db";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, keylen: number, opts: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const COOKIE = "zerlay_session";
const SESSION_DAYS = 30;
const N = 16384, R = 8, P = 1, KEYLEN = 64;

export type SessionUser = {
  id: string;
  email: string;
  username: string;
  display_name: string;
  role: "user" | "admin";
  email_verified_at: Date | null;
  timezone: string;
  appearance: "dark" | "light" | "system";
  palette: string;
  avatar: string;
  xp_balance: number;
  xp_lifetime: number;
  current_streak: number;
  best_streak: number;
  last_active_day: string | null;
  streak_freezes: number;
  is_demo: boolean;
  is_guest: boolean;
  guest_expires_at: Date | null;
  demo_expires_at: Date | null;
  daily_goal: number;
  weekly_goal: number;
  is_public: boolean;
  show_activity: boolean;
  notification_prefs: Record<string, boolean>;
  dashboard_widgets: string[];
  bio: string;
  locale: string;
  account_type: "student" | "teacher" | "personal" | "parent";
  created_at: Date;
  onboarding: import("@/lib/onboarding").Onboarding;
  onboarded_at: Date | null;
  email_prefs: { weekly_summary?: boolean; product_updates?: boolean };
};

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, n, r, p, saltB64, keyB64] = stored.split("$");
  if (alg !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const key = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function createSession(userId: string) {
  const token = newToken();
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await sql`insert into sessions (id, user_id, expires_at, user_agent) values (${sha256(token)}, ${userId}, ${expires}, ${ua})`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql`delete from sessions where id = ${sha256(token)}`;
  jar.delete(COOKIE);
}

/** The signed-in user for this request, or null. Cached per request. */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !process.env.DATABASE_URL) return null;
  const rows = await sql<SessionUser[]>`
    select u.id, u.email::text as email, u.username::text as username, u.display_name, u.role, u.email_verified_at, u.timezone, u.appearance, u.palette, u.avatar,
           u.xp_balance, u.xp_lifetime, u.current_streak, u.best_streak, u.last_active_day::text as last_active_day,
           u.streak_freezes, u.is_demo, u.demo_expires_at, u.is_guest, u.guest_expires_at, u.daily_goal, u.weekly_goal, u.is_public, u.show_activity, u.notification_prefs, u.dashboard_widgets, u.bio, u.locale, u.account_type, u.created_at,
           u.onboarding, u.onboarded_at, u.email_prefs
    from sessions s join users u on u.id = s.user_id
    where s.id = ${sha256(token)} and s.expires_at > now() and u.disabled_at is null`;
  const u = rows[0] ?? null;
  // A guest's 30 days count from their last visit: push the date forward, at most once a day.
  if (u?.is_guest && (!u.guest_expires_at || u.guest_expires_at.getTime() < Date.now() + (GUEST_DAYS - 1) * 86_400_000)) {
    await sql`update users set guest_expires_at = now() + make_interval(days => ${GUEST_DAYS}) where id = ${u.id}`.catch(() => {});
  }
  return u;
});

export async function requireUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export class ActionError extends Error {}

/** Guest accounts are kept this many days after the last visit. */
export const GUEST_DAYS = 30;

/** True for accounts that haven't signed up: demo and guest. They can't use AI, earn XP, join classes or pay. */
export const noAccount = (u: { is_demo: boolean; is_guest?: boolean }) => u.is_demo || !!u.is_guest;

/** For server actions: throws a user-facing error instead of redirecting. */
export async function actionUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) throw new ActionError("Your session has expired. Please sign in again.");
  return u;
}

export async function requireAdmin(): Promise<SessionUser> {
  const u = await requireUser();
  if (u.role !== "admin") redirect("/app");
  return u;
}

export async function actionAdmin(): Promise<SessionUser> {
  const u = await actionUser();
  if (u.role !== "admin") throw new ActionError("You don’t have permission to do that.");
  return u;
}

export async function createAuthToken(userId: string, kind: "verify_email" | "reset_password", hours: number) {
  const token = newToken();
  await sql`update auth_tokens set used_at = now() where user_id = ${userId} and kind = ${kind} and used_at is null`;
  await sql`insert into auth_tokens (id, user_id, kind, expires_at) values (${sha256(token)}, ${userId}, ${kind}, now() + make_interval(hours => ${hours}))`;
  return token;
}

/** Marks the token used and returns its user id, or null if invalid, expired or used. */
export async function consumeAuthToken(token: string, kind: "verify_email" | "reset_password") {
  const rows = await sql<{ user_id: string }[]>`
    update auth_tokens set used_at = now()
    where id = ${sha256(token)} and kind = ${kind} and used_at is null and expires_at > now()
    returning user_id`;
  return rows[0]?.user_id ?? null;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
