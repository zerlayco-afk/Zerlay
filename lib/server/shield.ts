import "server-only";
import { randomInt } from "node:crypto";
import { sql } from "./db";
import { newToken, sha256 } from "./auth";
import { settleExpiredFocus } from "./engine";
import { PAIR_ALPHABET, shieldWindow } from "@/lib/shield";

export type ShieldDevice = { id: string; kind: string; label: string; created_at: string; last_seen_at: string | null };
export type ShieldList = { enabled: boolean; domains: string[] };

export async function getShieldList(userId: string): Promise<ShieldList> {
  const [r] = await sql<ShieldList[]>`select enabled, domains from shield_lists where user_id = ${userId}`;
  return r ?? { enabled: true, domains: [] };
}

export async function listShieldDevices(userId: string) {
  return sql<ShieldDevice[]>`select id, kind, label, created_at::text as created_at, last_seen_at::text as last_seen_at
    from shield_devices where user_id = ${userId} and revoked_at is null order by created_at desc limit 20`;
}

/** A new one-time code (10 minutes). Earlier unused codes of this user stop working. */
export async function createPairCode(userId: string) {
  const raw = Array.from({ length: 8 }, () => PAIR_ALPHABET[randomInt(PAIR_ALPHABET.length)]).join("");
  await sql`delete from shield_pair_codes where user_id = ${userId}`;
  const [r] = await sql<{ expires_at: string }[]>`insert into shield_pair_codes (code_hash, user_id, expires_at)
    values (${sha256(raw)}, ${userId}, now() + interval '10 minutes') returning expires_at::text as expires_at`;
  return { code: raw, expiresAt: r.expires_at };
}

/** Exchanges a valid code for a device token. The token is returned once; only its hash is kept. */
export async function redeemPairCode(code: string, kind: "extension" | "ios" | "android", label: string) {
  return sql.begin(async (tx) => {
    const [c] = await tx<{ user_id: string }[]>`update shield_pair_codes set used_at = now()
      where code_hash = ${sha256(code)} and used_at is null and expires_at > now() returning user_id`;
    if (!c) return null;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from shield_devices where user_id = ${c.user_id} and revoked_at is null`;
    if (n >= 10) return null;
    const token = `zsd_${newToken()}`;
    await tx`insert into shield_devices (user_id, token_hash, kind, label) values (${c.user_id}, ${sha256(token)}, ${kind}, ${label.slice(0, 60)})`;
    await tx`delete from shield_pair_codes where code_hash = ${sha256(code)}`;
    return token;
  });
}

/** The user a device token belongs to, or null when it is unknown or revoked. Marks the device as seen. */
export async function deviceUser(authHeader: string | null) {
  const m = authHeader?.match(/^Bearer (zsd_[A-Za-z0-9_-]{20,100})$/);
  if (!m) return null;
  const [d] = await sql<{ id: string; user_id: string }[]>`update shield_devices d set last_seen_at = now()
    from users u where d.token_hash = ${sha256(m[1])} and d.revoked_at is null and u.id = d.user_id and u.disabled_at is null
    returning d.id, d.user_id`;
  return d ?? null;
}

type Live = { id: string; kind: string; status: string; shield: boolean; planned_sec: number; started_at: string; paused_sec: number };

/**
 * What connected devices must do now. A session whose time is over is settled first (the server pays
 * XP exactly as it would from the website), so the answer never says "blocked" after the end.
 */
export async function shieldState(userId: string) {
  await settleExpiredFocus(userId);
  const [[s], list] = await Promise.all([
    sql<Live[]>`select id, kind, status, shield, planned_sec, started_at::text as started_at, paused_sec
      from focus_sessions where user_id = ${userId} and status in ('running','paused') order by started_at desc limit 1`,
    getShieldList(userId),
  ]);
  const now = Date.now();
  const w = shieldWindow(s ?? null, now);
  return {
    serverNow: new Date(now).toISOString(),
    active: w.active,
    sessionId: s?.shield && s.kind === "focus" ? s.id : null,
    paused: !!s && s.shield && s.status === "paused",
    endsAt: w.active ? w.endsAt : null,
    remainingSec: w.active ? w.remainingSec : 0,
    domains: w.active ? list.domains : [],
  };
}

/** "End session" from a device: the shielded session is abandoned (no XP), and restrictions lift. */
export async function endShieldSession(userId: string, sessionId: string) {
  await settleExpiredFocus(userId); // a session whose time already ran out is paid, not cancelled
  const rows = await sql`update focus_sessions set status = 'abandoned', ended_at = now(), paused_at = null
    where id = ${sessionId} and user_id = ${userId} and shield and status in ('running','paused') returning 1`;
  return rows.length > 0;
}
