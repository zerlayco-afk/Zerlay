/** Focus Shield: pure helpers shared by the server, the UI and the unit tests. */

export const SHIELD_MAX_DOMAINS = 50;

/** Common distracting sites offered as one-tap presets. The user picks; nothing is blocked by default. */
export const SHIELD_PRESETS = ["youtube.com", "tiktok.com", "instagram.com", "x.com", "reddit.com", "facebook.com", "twitch.tv", "netflix.com"] as const;

/** Sites that must never be blocked, so the user can always reach ZERLAY to end a session. */
const NEVER = ["zerlay.co", "zerlay.onrender.com", "localhost", "127.0.0.1"];

const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * Turns what a person typed ("https://www.YouTube.com/watch?v=1", "m.reddit.com") into a bare
 * domain ("youtube.com", "m.reddit.com"), or null when it is not a usable public domain.
 * A leading "www." is dropped: blocking a domain also blocks its subdomains.
 */
export function normalizeDomain(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  s = s.split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.$/, "");
  if (s.startsWith("*.")) s = s.slice(2);
  if (s.startsWith("www.")) s = s.slice(4);
  if (!HOST.test(s)) return null;
  if (NEVER.some((n) => s === n || s.endsWith(`.${n}`))) return null;
  return s;
}

/** Normalises, removes duplicates (and subdomains already covered by a parent) and caps the list. */
export function cleanDomains(list: readonly string[]): string[] {
  const set = [...new Set(list.map(normalizeDomain).filter((d): d is string => !!d))];
  const kept = set.filter((d) => !set.some((p) => p !== d && d.endsWith(`.${p}`)));
  return kept.slice(0, SHIELD_MAX_DOMAINS);
}

/** Pairing codes: 8 characters without look-alikes (no 0/O, 1/I/L), shown as XXXX-XXXX. */
export const PAIR_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function formatPairCode(raw: string) { return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`; }
/** Accepts "abcd efgh", "ABCD-EFGH" etc.; returns the 8 canonical characters or null. */
export function parsePairCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "");
  return s.length === 8 && [...s].every((c) => PAIR_ALPHABET.includes(c)) ? s : null;
}

/**
 * What a connected device should do now. Restrictions are on only while a shielded focus session is
 * running and its time is not over; a paused session lifts them (and its end time is unknown).
 */
export function shieldWindow(s: { kind: string; status: string; shield: boolean; planned_sec: number; started_at: string; paused_sec: number } | null, nowMs: number) {
  if (!s || !s.shield || s.kind !== "focus" || s.status !== "running") return { active: false as const };
  const endsAt = Date.parse(s.started_at) + (s.planned_sec + s.paused_sec) * 1000;
  if (!(endsAt > nowMs)) return { active: false as const };
  return { active: true as const, endsAt: new Date(endsAt).toISOString(), remainingSec: Math.ceil((endsAt - nowMs) / 1000) };
}
