import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANETS, PLANET_PRICE, findPlanet } from "../../lib/game/planets.ts";
import { GALAXY_ITEMS, LEGENDARY_IDS, RARITIES, RARITY_ORDER, checkBuy, findItem } from "../../lib/game/galaxy-items.ts";

const msgs = Object.fromEntries(["en", "ru", "az"].map((l) => [l, JSON.parse(readFileSync(new URL(`../../messages/${l}.json`, import.meta.url), "utf8"))]));

test("13 Solar System bodies: 8 planets + 5 dwarf planets, ordered from the Sun, unique ids", () => {
  assert.equal(PLANETS.length, 13);
  assert.equal(PLANETS.filter((p) => p.type === "planet").length, 8);
  assert.equal(PLANETS.filter((p) => p.type === "dwarf").length, 5);
  assert.equal(new Set(PLANETS.map((p) => p.id)).size, 13);
  PLANETS.forEach((p, i) => assert.equal(p.order, i + 1));
  for (let i = 1; i < PLANETS.length; i++) assert.ok(PLANETS[i].facts.distanceAu > PLANETS[i - 1].facts.distanceAu, PLANETS[i].id);
});

test("every rarity is used, and rarer planets cost more", () => {
  for (const r of RARITIES) assert.ok(PLANETS.some((p) => p.rarity === r), r);
  for (let i = 1; i < RARITIES.length; i++) assert.ok(PLANET_PRICE[RARITIES[i]] > PLANET_PRICE[RARITIES[i - 1]]);
  for (const p of PLANETS) assert.equal(p.price, PLANET_PRICE[p.rarity]);
});

test("a few anchor facts are right", () => {
  const f = (id: string) => findPlanet(id)!.facts;
  assert.equal(f("sol-earth").moons, 1);
  assert.equal(f("sol-mars").moons, 2);
  assert.equal(f("sol-saturn").moons, 274);
  assert.equal(f("sol-pluto").moons, 5);
  assert.ok(f("sol-venus").tempC > f("sol-mercury").tempC, "Venus is hotter than Mercury");
  assert.ok(f("sol-venus").rotationHours < 0 && f("sol-uranus").rotationHours < 0, "Venus and Uranus spin backwards");
  assert.ok(Math.abs(f("sol-venus").rotationHours) / 24 > f("sol-venus").yearDays, "Venus: day longer than year");
  assert.ok(f("sol-jupiter").diameterKm > f("sol-saturn").diameterKm);
});

test("planets are unique galaxy items, sold only in the Planet Store, outside the galaxy legendary rules", () => {
  for (const p of PLANETS) {
    const it = findItem(p.id)!;
    assert.ok(it, p.id);
    assert.equal(it.solar, true);
    assert.equal(it.limit, 1);
    assert.equal(it.price, p.price);
    assert.equal(it.rarity, p.rarity);
    assert.ok(!LEGENDARY_IDS.includes(p.id));
  }
  assert.equal(GALAXY_ITEMS.filter((i) => i.solar).length, 13);
  assert.equal(RARITY_ORDER.uncommon, 1);
});

test("checkBuy: owned planet can't be bought again; balance must cover the price", () => {
  const base = { topGalaxy: "starter" as const, tier: "free" as const, ownedCount: 0, balance: 300 };
  assert.deepEqual(checkBuy("sol-mercury", base), { ok: true, cost: 300 });
  assert.equal((checkBuy("sol-mercury", { ...base, ownedCount: 1 }) as { reason: string }).reason, "limit");
  assert.deepEqual(checkBuy("sol-saturn", base), { ok: false, reason: "not-enough-xp", cost: 5000, short: 4700 });
  assert.equal(checkBuy("sol-earth", { ...base, balance: 5000, tier: "free" }).ok, true, "no plan needed");
});

test("every locale has the full text for every body (name, short, position, overview, atmosphere, 5 facts)", () => {
  for (const [l, m] of Object.entries(msgs)) {
    for (const p of PLANETS) {
      const b = m.planets.bodies[p.id];
      assert.ok(b, `${l} ${p.id}`);
      for (const k of ["name", "short", "position", "overview", "atmosphere"]) assert.ok(typeof b[k] === "string" && b[k].length > 2, `${l} ${p.id}.${k}`);
      assert.equal(b.facts.length, 5, `${l} ${p.id}.facts`);
      assert.equal(m.galaxy.items[p.id].name, b.name, `${l} galaxy item name`);
    }
    for (const r of RARITIES) assert.ok(m.planets.rarity[r] && m.galaxy.shop.rarity[r], `${l} rarity ${r}`);
    for (const k of ["title", "buy", "buying", "need", "bought", "failed", "owned", "discovered", "drag", "position", "facts"]) assert.ok(m.planets[k], `${l} planets.${k}`);
    assert.ok(m.shell.nav.planets, `${l} nav`);
  }
  // Same keys in every language.
  const keys = (o: Record<string, unknown>, pre = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? keys(v as Record<string, unknown>, `${pre}${k}.`) : [`${pre}${k}`]));
  const en = keys(msgs.en.planets).sort();
  assert.deepEqual(keys(msgs.ru.planets).sort(), en);
  assert.deepEqual(keys(msgs.az.planets).sort(), en);
});

test("no stray Cyrillic letters in the Azerbaijani planet texts", () => {
  assert.doesNotMatch(JSON.stringify(msgs.az.planets), /[Ѐ-ӿ]/);
});

test("planet bonus: closer to the Sun pays more, every step strictly", async () => {
  const { PLANETS, planetBonusPct, planetBonus } = await import("../../lib/game/planets.ts");
  const pct = PLANETS.map((p) => planetBonusPct(p));
  assert.equal(pct[0], 7);
  assert.equal(pct[pct.length - 1], 1);
  for (let i = 1; i < pct.length; i++) assert.ok(pct[i] < pct[i - 1], `${PLANETS[i].id} must pay less than ${PLANETS[i - 1].id}`);
  assert.equal(planetBonus(PLANETS.map((p) => p.id)), 0.52);
  assert.equal(planetBonus(["sol-mercury", "sol-mercury", "nope", "star-ember"]), 0.07);
  assert.equal(planetBonus([]), 0);
});

test("planet bonus adds to the study multiplier and never touches the base", async () => {
  const { applyMultipliers } = await import("../../lib/game/rewards.ts");
  assert.deepEqual(applyMultipliers(25, 1, "free", 0.07), { base: 25, bonus: 2, total: 27 });
  assert.deepEqual(applyMultipliers(100, 1.5, "gold", 0.52), { base: 100, bonus: 158, total: 258 });
  assert.deepEqual(applyMultipliers(25, 1, "free", -1), { base: 25, bonus: 0, total: 25 });
});
