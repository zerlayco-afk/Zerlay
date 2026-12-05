#!/usr/bin/env node
// Visual check for the Living Galaxy: screenshots of /app/galaxy in three states (all dormant,
// partly restored, all restored) on desktop and mobile, in the 3D and the 2D view.
//
// TEST ONLY. It writes game state straight into the database for a dedicated test user, so it
// refuses to run unless both the database and the app are on this machine.
//
//   DATABASE_URL=postgres://postgres@127.0.0.1:5433/zerlay BASE_URL=http://127.0.0.1:3100 node scripts/galaxy-shots.mjs
//
// Output: shots/galaxy/*.png and shots/galaxy/report.json (the shots/ folder is git-ignored).
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import postgres from "postgres";

const require = createRequire(import.meta.url);
const DB = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:5433/zerlay";
const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const LOCAL = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const host = (u) => { try { return new URL(u).hostname; } catch { return ""; } };
if (!LOCAL.has(host(DB)) || !LOCAL.has(host(BASE))) {
  console.error("Refusing to run: DATABASE_URL and BASE_URL must both point to localhost (test database only).");
  process.exit(1);
}

const OUT = "shots/galaxy";
mkdirSync(OUT, { recursive: true });
const sql = postgres(DB, { max: 2 });
const EMAIL = "galaxy-shots@zerlay.test", PASS = "Str0ng pass!", NAME = "Galaxy Shots", USERNAME = "galaxyshots";

let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/node22/lib/node_modules/playwright")); }

const STATES = {
  dormant: { balance: 30, streak: 0, daysAgo: 5, levels: {} },
  partial: { balance: 260, streak: 3, daysAgo: 0, levels: { "beacon-dawn": 1, "sat-echo": 1, "moon-pip": 1, "planet-tisa": 2, "planet-embera": 1, "belt-clear": 1 } },
  restored: { balance: 1250, streak: 8, daysAgo: 0, levels: { "beacon-dawn": 2, "sat-echo": 2, "moon-pip": 1, "beacon-ember": 2, "belt-clear": 2, "sat-lyra": 1, "module-garden": 1, "beacon-halo": 1, "planet-tisa": 2, "planet-embera": 1, "planet-mirel": 2, "station-haven": 2, "planet-vella": 1, "planet-orin": 2 } },
};
const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

async function ensureUser(browser) {
  const [u] = await sql`select id from users where email = ${EMAIL}`;
  if (u) return u.id;
  const p = await browser.newPage();
  await p.goto(`${BASE}/signup`);
  await p.fill("#displayName", NAME).catch(() => {});
  await p.fill("#username", USERNAME).catch(() => {});
  await p.fill("#email", EMAIL);
  await p.fill("#password", PASS);
  const terms = p.locator('input[type=checkbox]');
  for (let i = 0; i < (await terms.count()); i++) await terms.nth(i).check().catch(() => {});
  await p.click("button[type=submit]");
  await p.waitForURL(/onboarding|\/app/, { timeout: 20000 });
  if (/onboarding/.test(p.url())) { await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/, { timeout: 20000 }); }
  await p.close();
  const [n] = await sql`select id from users where email = ${EMAIL}`;
  return n.id;
}

async function setState(userId, s) {
  await sql.begin(async (tx) => {
    await tx`delete from galaxy_objects where user_id = ${userId}`;
    for (const [id, level] of Object.entries(s.levels)) await tx`insert into galaxy_objects (user_id, object_id, level) values (${userId}, ${id}, ${level})`;
    await tx`update users set xp_balance = ${s.balance}, current_streak = ${s.streak},
      last_active_day = (now() at time zone timezone)::date - ${s.daysAgo}::int where id = ${userId}`;
  });
}

const report = { at: new Date().toISOString(), shots: [] };
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const userId = await ensureUser(browser);
  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ ...vp, colorScheme: "dark" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(`${BASE}/login`);
    await page.fill("#email", EMAIL);
    await page.fill("#password", PASS);
    await page.click("button[type=submit]");
    await page.waitForURL(/\/app/, { timeout: 20000 });
    for (const [stateName, s] of Object.entries(STATES)) {
      await setState(userId, s);
      for (const view of ["3d", "2d"]) {
        await page.goto(`${BASE}/app/galaxy?view=${view}&quality=${vpName === "mobile" ? "medium" : "high"}`);
        let renderer = null, fps = null, webgl = false;
        if (view === "3d") {
          webgl = await page.waitForSelector("[data-galaxy-canvas][data-ready]", { timeout: 45000 }).then(() => true).catch(() => false);
          await page.waitForTimeout(3500);
          renderer = await page.getAttribute("[data-galaxy-canvas]", "data-renderer").catch(() => null);
          fps = await page.getAttribute("[data-galaxy-canvas]", "data-fps").catch(() => null);
        } else await page.waitForTimeout(400);
        const file = `${OUT}/${vpName}-${stateName}-${view}.png`;
        await page.screenshot({ path: file, fullPage: view === "2d" });
        report.shots.push({ file, viewport: vpName, state: stateName, view, webgl, renderer, fps: fps ? Number(fps) : null });
        console.log(file, view === "3d" ? `webgl=${webgl} renderer=${renderer} fps=${fps}` : "");
      }
      if (stateName === "partial") {
        // Panel for an object that is too expensive (shows the disabled button with its explanation)
        await page.goto(`${BASE}/app/galaxy?view=3d&quality=${vpName === "mobile" ? "medium" : "high"}`);
        await page.waitForSelector("[data-galaxy-canvas][data-ready]", { timeout: 45000 }).catch(() => {});
        await page.locator('[data-galaxy-view] nav button', { hasText: "Mirel" }).first().evaluate((el) => el.click());
        await page.waitForTimeout(2200);
        const file = `${OUT}/${vpName}-partial-panel.png`;
        await page.screenshot({ path: file });
        report.shots.push({ file, viewport: vpName, state: stateName, view: "3d+panel" });
        console.log(file);
      }
    }
    report[`${vpName}Errors`] = errors.slice(0, 20);
    await ctx.close();
  }
} finally {
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
  await sql.end();
}
