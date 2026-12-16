import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDomains, formatPairCode, normalizeDomain, parsePairCode, shieldWindow, SHIELD_MAX_DOMAINS } from "../../lib/shield.ts";

test("normalizeDomain accepts typed URLs and strips www, path, port", () => {
  assert.equal(normalizeDomain("https://www.YouTube.com/watch?v=1"), "youtube.com");
  assert.equal(normalizeDomain("m.reddit.com"), "m.reddit.com");
  assert.equal(normalizeDomain("  x.com:443/home "), "x.com");
  assert.equal(normalizeDomain("*.tiktok.com"), "tiktok.com");
});

test("normalizeDomain rejects junk and never blocks ZERLAY itself", () => {
  for (const bad of ["", "youtube", "not a site", "http://", "localhost", "127.0.0.1", "zerlay.co", "www.zerlay.co", "zerlay.onrender.com", "a.zerlay.onrender.com", "-bad-.com"]) assert.equal(normalizeDomain(bad), null, bad);
});

test("cleanDomains removes duplicates and covered subdomains, caps the list", () => {
  assert.deepEqual(cleanDomains(["YouTube.com", "www.youtube.com", "m.youtube.com", "reddit.com", "junk"]), ["youtube.com", "reddit.com"]);
  assert.equal(cleanDomains(Array.from({ length: 80 }, (_, i) => `site${i}.com`)).length, SHIELD_MAX_DOMAINS);
});

test("pair codes parse in any common form", () => {
  assert.equal(parsePairCode("abcd-efgh"), "ABCDEFGH");
  assert.equal(parsePairCode(" ABCD EFGH "), "ABCDEFGH");
  assert.equal(parsePairCode("ABCD-EFG0"), null); // 0 is not in the alphabet
  assert.equal(parsePairCode("ABC"), null);
  assert.equal(formatPairCode("ABCDEFGH"), "ABCD-EFGH");
});

test("shieldWindow is on only for a running shielded focus session before its end", () => {
  const base = { kind: "focus", status: "running", shield: true, planned_sec: 1500, started_at: "2026-01-01T10:00:00Z", paused_sec: 0 };
  const t = Date.parse("2026-01-01T10:10:00Z");
  const w = shieldWindow(base, t);
  assert.equal(w.active, true);
  assert.equal(w.active && w.remainingSec, 900);
  assert.equal(w.active && w.endsAt, "2026-01-01T10:25:00.000Z");
  assert.equal(shieldWindow({ ...base, paused_sec: 120 }, t).active && shieldWindow({ ...base, paused_sec: 120 }, t).remainingSec, 1020);
  assert.equal(shieldWindow({ ...base, status: "paused" }, t).active, false);
  assert.equal(shieldWindow({ ...base, shield: false }, t).active, false);
  assert.equal(shieldWindow({ ...base, kind: "break" }, t).active, false);
  assert.equal(shieldWindow(base, Date.parse("2026-01-01T10:25:00Z")).active, false);
  assert.equal(shieldWindow(null, t).active, false);
});
