// Run: node --experimental-strip-types --test tests/unit/
import { test } from "node:test";
import assert from "node:assert/strict";
import { asLocale, fromAcceptLanguage } from "../../lib/i18n/locale.ts";

test("Accept-Language picks the best supported language by weight", () => {
  assert.equal(fromAcceptLanguage("ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7"), "ru");
  assert.equal(fromAcceptLanguage("de-DE,de;q=0.9,az;q=0.8,en;q=0.5"), "az");
  assert.equal(fromAcceptLanguage("en;q=0.3,ru;q=0.8"), "ru");
  assert.equal(fromAcceptLanguage("AZ-az"), "az");
});

test("Accept-Language without a supported language gives null", () => {
  assert.equal(fromAcceptLanguage("de,fr;q=0.8"), null);
  assert.equal(fromAcceptLanguage(""), null);
  assert.equal(fromAcceptLanguage(null), null);
});

test("asLocale falls back to English for anything unknown", () => {
  assert.equal(asLocale("az"), "az");
  assert.equal(asLocale("ru"), "ru");
  assert.equal(asLocale("tr"), "en");
  assert.equal(asLocale(undefined), "en");
});

test("fmtDay formats Azerbaijani by hand and the same for every runtime", async () => {
  const { fmtDay, fmtNum } = await import("../../lib/i18n/locale.ts");
  assert.equal(fmtDay("2026-12-06", "az"), "6 dek");
  assert.equal(fmtDay("2026-12-06", "az", { weekday: true }), "bazar, 6 dek");
  assert.equal(fmtDay("2026-01-05", "az", { weekday: true, long: true }), "bazar ertəsi, 5 yanvar");
  assert.equal(fmtDay("2026-12-06T10:05:00Z", "az", { year: true, time: true }, "Asia/Baku"), "6 dek 2026, 14:05");
  assert.equal(fmtDay("2026-12-31T22:30:00Z", "az", { year: true }, "Asia/Baku"), "1 yan 2027");
  assert.equal(fmtDay("2026-12-06", "en"), "6 Dec");
  assert.equal(fmtDay("2026-12-06", "ru"), "6 дек.");
  assert.equal(fmtNum(12345.6, "az"), "12.345,6");
  assert.equal(fmtNum(1234, "en"), "1,234");
});

test("numberFormat prints Azerbaijani separators without relying on the runtime's az data (no hydration mismatch)", async () => {
  const { numberFormat, fmtNum } = await import("../../lib/i18n/locale.ts");
  assert.equal(numberFormat("az").format(5000.5), "5.000,5");
  assert.equal(numberFormat("az", { maximumFractionDigits: 1 }).format(6.54), "6,5");
  assert.equal(numberFormat("az").format(12345.6), fmtNum(12345.6, "az"));
  assert.equal(numberFormat("en").format(5000.5), "5,000.5");
  assert.equal(numberFormat("ru").format(6.5), "6,5");
});
