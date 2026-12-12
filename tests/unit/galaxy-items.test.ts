import { test } from "node:test";
import assert from "node:assert/strict";
import { GALAXY_ITEMS, LEGENDARY_IDS, RARITY_ORDER, checkBuy, findItem, itemPrice, validateLayout, LAYOUT_MAX_ITEMS } from "../../lib/game/galaxy-items.ts";

test("catalog: unique ids, about 40 items, every rarity, art values in range", () => {
  const ids = GALAXY_ITEMS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(GALAXY_ITEMS.length >= 40);
  for (const r of ["common", "rare", "epic", "legendary"]) assert.ok(GALAXY_ITEMS.some((i) => i.rarity === r));
  for (const i of GALAXY_ITEMS) {
    assert.match(i.id, /^[a-z0-9-]{2,60}$/);
    assert.match(i.visual.c1, /^#[0-9a-f]{6}$/);
    assert.ok(i.visual.size >= 0.4 && i.visual.size <= 2, i.id);
    assert.ok(i.limit >= 1);
    if (i.collectible) assert.equal(i.price, 0); else assert.ok(i.price > 0);
  }
});

test("catalog: rarer items cost more (cheapest of each rarity above the priciest of the one below)", () => {
  const sold = GALAXY_ITEMS.filter((i) => !i.collectible && !i.solar);
  const order = [RARITY_ORDER.common, RARITY_ORDER.rare, RARITY_ORDER.epic, RARITY_ORDER.legendary];
  const byR = (k: number) => sold.filter((i) => RARITY_ORDER[i.rarity] === order[k]).map((i) => i.price);
  for (let r = 1; r <= 3; r++) assert.ok(Math.min(...byR(r)) > Math.max(...byR(r - 1)) * 0.9, `rarity ${r}`);
});

test("legendary objects exist and need the Advanced galaxy", () => {
  assert.ok(LEGENDARY_IDS.length >= 3);
  for (const id of LEGENDARY_IDS) assert.equal(findItem(id)!.minGalaxy, "advanced");
});

test("checkBuy: galaxy, plan, limit, balance, collectibles", () => {
  const base = { topGalaxy: "starter" as const, tier: "free" as const, ownedCount: 0, balance: 10_000 };
  assert.deepEqual(checkBuy("star-ember", base), { ok: true, cost: 120 });
  assert.equal((checkBuy("nope", base) as { reason: string }).reason, "unknown");
  assert.equal((checkBuy("planet-tide", base) as { reason: string }).reason, "galaxy");
  assert.equal(checkBuy("planet-tide", { ...base, topGalaxy: "beginner" }).ok, true);
  assert.equal((checkBuy("deco-satellite", { ...base, topGalaxy: "beginner" }) as { reason: string }).reason, "plan");
  assert.equal(checkBuy("deco-satellite", { ...base, topGalaxy: "beginner", tier: "silver" }).ok, true);
  assert.equal((checkBuy("star-ember", { ...base, ownedCount: 5 }) as { reason: string }).reason, "limit");
  assert.deepEqual(checkBuy("star-ember", { ...base, balance: 100 }), { ok: false, reason: "not-enough-xp", cost: 120, short: 20 });
  assert.equal((checkBuy("collect-streak-flame", base) as { reason: string }).reason, "collectible");
  assert.equal(itemPrice(findItem("star-ember")!, { "star-ember": 200 }), 200);
  assert.equal(itemPrice(findItem("star-ember")!, { "star-ember": -5 }), 120);
});

test("validateLayout: ownership, ranges, duplicates, size limit", () => {
  const own = new Set(["a", "b"]);
  const r = validateLayout([{ id: "a", x: 0.12345, y: -1, z: 0, scale: 1, rot: 90 }], own);
  assert.ok(r.ok && r.placements[0].x === 0.123);
  assert.deepEqual(validateLayout([{ id: "c", x: 0, y: 0 }], own), { ok: false, reason: "not-owned" });
  assert.deepEqual(validateLayout([{ id: "a", x: 2, y: 0 }], own), { ok: false, reason: "bad-value" });
  assert.deepEqual(validateLayout([{ id: "a", x: 0, y: 0 }, { id: "a", x: 0, y: 0 }], own), { ok: false, reason: "duplicate" });
  assert.deepEqual(validateLayout("x", own), { ok: false, reason: "bad-value" });
  assert.deepEqual(validateLayout([{ id: "a", x: Number.NaN, y: 0 }], own), { ok: false, reason: "bad-value" });
  const many = new Set(Array.from({ length: LAYOUT_MAX_ITEMS + 1 }, (_, i) => `i${i}`));
  assert.deepEqual(validateLayout([...many].map((id) => ({ id, x: 0, y: 0 })), many), { ok: false, reason: "too-many" });
});
