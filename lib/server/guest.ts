import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "./db";
import { hashPassword, GUEST_DAYS } from "./auth";

/** Upper bound on live guest accounts, so a flood of visits can't fill the database. */
const MAX_ACTIVE_GUESTS = 20_000;

/**
 * Creates an empty guest account: the visitor can plan tasks and run focus sessions right away.
 * The AI coach and XP need a real account (enforced on the server, see noAccount in ./auth).
 * Signing up later turns this same row into a normal account, so nothing is lost.
 */
export async function createGuestAccount(timezone: string, locale = "en"): Promise<string | null> {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from users where is_guest`;
  if (n >= MAX_ACTIVE_GUESTS) return null;
  const id = randomBytes(5).toString("hex");
  const hash = await hashPassword(randomBytes(24).toString("base64url"));
  const name = locale === "ru" ? "Гость" : locale === "az" ? "Qonaq" : "Guest";
  return sql.begin(async (tx) => {
    const [u] = await tx<{ id: string }[]>`
      insert into users (email, password_hash, username, display_name, timezone, locale, role, is_guest, guest_expires_at, onboarded_at, is_public)
      values (${`guest-${id}@guest.zerlay.app`}, ${hash}, ${`guest_${id}`}, ${name}, ${timezone}, ${locale}, 'user', true,
        now() + make_interval(days => ${GUEST_DAYS}), now(), false)
      returning id`;
    await tx`insert into subscriptions (user_id) values (${u.id})`;
    return u.id;
  });
}

/** Daily job: removes guests who haven't visited for GUEST_DAYS (everything they made goes with them). */
export async function cleanupGuestAccounts() {
  const rows = await sql`delete from users where is_guest and guest_expires_at < now() returning 1`;
  return { removed: rows.length };
}
