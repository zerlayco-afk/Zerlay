// Run: node --experimental-strip-types --test tests/unit/
import { test } from "node:test";
import assert from "node:assert/strict";
import { asGoogleError, decodeJwtPayload, displayNameFor, pkceChallenge, usernameBase, validateIdTokenClaims } from "../../lib/google-claims.ts";

const now = 1_800_000_000;
const opts = { clientId: "client-123.apps.googleusercontent.com", nonce: "nonce-abc", now };
const good = () => ({
  iss: "https://accounts.google.com", aud: opts.clientId, azp: opts.clientId, sub: "1098765", email: "Aysel@Example.com",
  email_verified: true, name: "Aysel Mammadova", nonce: opts.nonce, iat: now - 10, exp: now + 3600,
});
const reason = (c: Record<string, unknown> | null) => { const r = validateIdTokenClaims(c, opts); return r.ok ? "ok" : r.reason; };

test("accepts a valid token and normalises the email", () => {
  const r = validateIdTokenClaims(good(), opts);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.profile, { sub: "1098765", email: "aysel@example.com", name: "Aysel Mammadova" });
  assert.equal(reason({ ...good(), iss: "accounts.google.com" }), "ok");
  assert.equal(reason({ ...good(), email_verified: "true" }), "ok");
});

test("rejects a wrong issuer", () => {
  assert.equal(reason({ ...good(), iss: "https://evil.example" }), "iss");
  assert.equal(reason({ ...good(), iss: undefined }), "iss");
});

test("rejects a token for another app (aud / azp)", () => {
  assert.equal(reason({ ...good(), aud: "other-client" }), "aud");
  assert.equal(reason({ ...good(), azp: "other-client" }), "aud");
  assert.equal(reason({ ...good(), aud: ["other", opts.clientId], azp: undefined }), "aud");
  assert.equal(reason({ ...good(), aud: ["other", opts.clientId] }), "ok");
});

test("rejects expired, missing-expiry and future-issued tokens", () => {
  assert.equal(reason({ ...good(), exp: now }), "exp");
  assert.equal(reason({ ...good(), exp: now - 1 }), "exp");
  assert.equal(reason({ ...good(), exp: undefined }), "exp");
  assert.equal(reason({ ...good(), iat: now + 301 }), "iat");
});

test("rejects a wrong or missing nonce (replay)", () => {
  assert.equal(reason({ ...good(), nonce: "other" }), "nonce");
  assert.equal(reason({ ...good(), nonce: undefined }), "nonce");
  assert.equal(validateIdTokenClaims(good(), { ...opts, nonce: "" }).ok, false);
});

test("requires a subject and a verified email", () => {
  assert.equal(reason({ ...good(), sub: "" }), "sub");
  assert.equal(reason({ ...good(), email: "not-an-email" }), "email");
  assert.equal(reason({ ...good(), email_verified: false }), "unverified");
  assert.equal(reason({ ...good(), email_verified: undefined }), "unverified");
  assert.equal(reason(null), "shape");
});

test("decodes a JWT payload and refuses junk", () => {
  const payload = Buffer.from(JSON.stringify({ a: 1 })).toString("base64url");
  assert.deepEqual(decodeJwtPayload(`x.${payload}.y`), { a: 1 });
  assert.equal(decodeJwtPayload("x.y"), null);
  assert.equal(decodeJwtPayload("x.%%%.y"), null);
  assert.equal(decodeJwtPayload(`x.${Buffer.from("[1]").toString("base64url")}.y`), null);
  assert.equal(decodeJwtPayload(42), null);
});

test("PKCE challenge matches the RFC 7636 example", () => {
  assert.equal(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});

test("usernames and display names fit the account rules", () => {
  assert.equal(usernameBase("Aysel.M+tag@example.com"), "ayselmtag");
  assert.equal(usernameBase("a@x.co"), "usera");
  assert.match(usernameBase("ə@x.co"), /^[a-z0-9_]{3,19}$/);
  assert.equal(usernameBase("averyveryverylongemailname@x.co").length, 19);
  assert.equal(displayNameFor({ sub: "1", email: "kamran@x.co", name: null }), "kamran");
});

test("only known error codes reach the page", () => {
  assert.equal(asGoogleError("google_cancelled"), "cancelled");
  assert.equal(asGoogleError("google_<script>"), null);
  assert.equal(asGoogleError("limit"), null);
});
