// The interactive tour (public/demo/index.html) shows numbers from one JSON config.
// These tests keep that config in line with the app: focus tiers, catalog prices and levels,
// achievement rewards and the galaxy catalog. Run: node --experimental-strip-types --test tests/unit/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GALAXY_CATALOG } from "../../lib/game/galaxy.ts";
import { GALAXY_LADDER } from "../../lib/game/rewards.ts";

const root = new URL("../../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), "utf8");
const html = read("public/demo/index.html");
const cfg = JSON.parse(html.match(/<script type="application\/json" id="tour-config">([\s\S]*?)<\/script>/)![1]);
const sql = ["003_catalog.sql", "007_gamification.sql"].map((f) => read(`supabase/migrations/${f}`)).join("\n");

/** Price and level of a store item as the migrations leave it (insert, then later min_level updates). */
function storeItem(id: string): { xp: number; level: number } {
  const row = sql.match(new RegExp(`\\('${id}',\\s*'[^']*',\\s*'[^']*',\\s*'[a-z]+',\\s*(\\d+)`));
  assert.ok(row, `store item ${id} not in the catalog`);
  let level = 1;
  for (const m of sql.matchAll(/update store_items set min_level = (\d+) where id in \(([^)]*)\)/g)) if (m[2].includes(`'${id}'`)) level = +m[1];
  return { xp: +row[1], level };
}
function achievementXp(id: string): number {
  const row = sql.match(new RegExp(`\\('${id}',[^\\n]*?'\\{[^}]*\\}',\\s*(\\d+)`));
  assert.ok(row, `achievement ${id} not in the catalog`);
  return +row[1];
}

test("focus tiers match the app defaults (DEFAULT_XP)", () => {
  const src = read("lib/server/config.ts");
  const tiers = [1, 2, 3, 4, 5].map((i) => [+src.match(new RegExp(`focusTier${i}Min: (\\d+)`))![1], +src.match(new RegExp(`focusTier${i}Xp: (\\d+)`))![1]]);
  assert.deepEqual(cfg.focusTiers, tiers);
});

test("every timer preset pays a different amount", () => {
  const pay = (min: number) => cfg.focusTiers.reduce((x: number, [m, v]: number[]) => (min >= m ? v : x), 0);
  const paid = cfg.timerPresets.map(pay);
  assert.equal(new Set(paid).size, paid.length, `presets ${cfg.timerPresets} pay ${paid}`);
  assert.ok(paid.every((x: number) => x > 0));
});

test("store items use catalog prices and levels", () => {
  for (const i of cfg.store) assert.deepEqual({ xp: i.xp, level: i.level }, storeItem(i.id), i.id);
});

test("achievements exist in the catalog with the same reward", () => {
  for (const a of cfg.achievements) assert.equal(a.xp, achievementXp(a.id), a.id);
});

test("galaxy numbers match the galaxy catalog", () => {
  const first = GALAXY_CATALOG.find((o) => o.id === cfg.galaxy.firstWorld);
  assert.ok(first);
  assert.equal(cfg.galaxy.firstWorldCost, first.cost);
  assert.equal(cfg.galaxy.worlds, GALAXY_CATALOG.length);
});

test("galaxy ladder matches the app ladder (GALAXY_LADDER)", () => {
  assert.deepEqual(
    cfg.galaxy.ladder.map((g: { id: string; multiplier: number; cost: number }) => [g.id, g.multiplier, g.cost]),
    GALAXY_LADDER.map((g) => [g.id, g.multiplier, g.cost]),
  );
});

test("tour script has no hand-written XP numbers in its texts", () => {
  const script = html.slice(html.indexOf('id="tour-config"'));
  for (const bad of [/\bRevive for \d+ XP/, /shortened to \d+ s\b/, /\d+ min \+\d+, \d+ min/, /award\(\d+,/, /S\.xp < \d+/]) assert.doesNotMatch(script, bad);
});
