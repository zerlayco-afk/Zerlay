// Galaxy Rewards step 3: the galaxy ladder. Unlocks go in order, need the conditions and enough XP,
// are paid once from the ledger (even with two tabs clicking at once), and raise the multiplier of the
// next study session. The XP history explains the bonus.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CORE = JSON.parse(execSync(`node --experimental-strip-types --no-warnings -e 'import("./lib/game/galaxy.ts").then(m=>console.log(JSON.stringify(m.GALAXY_CATALOG.filter(o=>o.size!=="large").map(o=>o.id))))'`, { cwd: __dirname + '/../..' }).toString());
const dismiss = async (p) => { for (let i = 0; i < 3; i++) { await p.click('[role=dialog] button:has-text("Continue")', { timeout: 500 }).catch(() => {}); await p.click('button:has-text("Keep going")', { timeout: 300 }).catch(() => {}); await sleep(200); } };

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5); const uname = 'lad' + id;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Ladder ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  const today = q(`select (now() at time zone timezone)::date::text from users where id='${uid}'`);
  q(`insert into daily_challenges_done (user_id, day, challenge_id) select '${uid}', '${today}', unnest(array['focus2','focus60','tests2','test80','flash40'])`);
  const bal = () => +q(`select xp_balance from users where id='${uid}'`);
  // Test grants are spendable only (no lifetime XP), so they don't trigger level achievements.
  const grant = (n, k) => { q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', ${n}, 'test_grant', 'test:${k}:${id}', false)`); q(`update users set xp_balance = xp_balance + ${n} where id='${uid}'`); };
  const step = (s) => p.locator(`li[data-step="${s}"]`);
  const btn = (s) => step(s).locator('button');
  grant(1500, 'a');

  await p.goto(B + '/app/galaxy?view=2d'); await p.waitForLoadState('networkidle');
  ok('Ladder shows 5 steps', (await p.locator('li[data-step]').count()) === 5);
  ok('Starter Planet is active at ×1', (await step('starter').innerText()).includes('Active') && (await p.locator('[data-testid=multiplier]').innerText()).startsWith('×1'));
  ok('Beginner locked until the Starter Planet core is restored', await btn('beginner').isDisabled() && (await step('beginner').innerText()).includes('Finish the conditions'));

  // Restore the core worlds (direct rows, like the restores s9 tests through the UI)
  q(`insert into galaxy_objects (user_id, object_id, level) select '${uid}', unnest(array[${CORE.map((c) => `'${c}'`).join(',')}]), 1`);
  await p.reload(); await p.waitForLoadState('networkidle');
  ok('Beginner now unlockable for 1,000 XP', !(await btn('beginner').isDisabled()) && (await btn('beginner').innerText()) === 'Unlock for 1,000 XP');
  ok('Intermediate needs the previous galaxy first', await btn('intermediate').isDisabled() && (await step('intermediate').innerText()).includes('Open the previous galaxy first'));

  // A stale page: the button was enabled when the page loaded, then the condition stopped being true.
  // The click reaches the server, which re-checks and refuses.
  q(`delete from galaxy_objects where user_id='${uid}' and object_id='${CORE[0]}'`);
  await btn('beginner').click(); await sleep(1500);
  ok('Server refuses a stale unlock: Starter core no longer complete', q(`select count(*) from user_galaxies where user_id='${uid}'`) === '0' && bal() === 1500);
  ok('…with a clear error', (await p.locator('[role=alert]:has-text("conditions aren’t met")').count()) === 1, await p.locator('[role=alert]').allInnerTexts().then((x) => x.join(' / ')));
  q(`insert into galaxy_objects (user_id, object_id, level) values ('${uid}', '${CORE[0]}', 1)`);
  await p.reload(); await p.waitForLoadState('networkidle');

  // Two tabs click at the same moment: one purchase, charged once
  const p2 = await ctx.newPage(); await p2.goto(B + '/app/galaxy?view=2d'); await p2.waitForLoadState('networkidle');
  await Promise.all([btn('beginner').click(), p2.locator('li[data-step="beginner"] button').click()]); await sleep(2500);
  ok('Double unlock charges once', q(`select count(*) || '/' || sum(amount) from xp_transactions where user_id='${uid}' and ref_key='galaxy-step:beginner'`) === '1/-1000' && bal() === 550, String(bal()));
  ok('First galaxy pays the “First Galaxy” achievement (+50, once)', q(`select count(*) || '/' || sum(amount) from xp_transactions where user_id='${uid}' and ref_key='ach:galaxy-first'`) === '1/50');
  ok('Galaxy row linked to its ledger row', q(`select (xp_tx_id is not null)::text from user_galaxies where user_id='${uid}' and galaxy_id='beginner'`) === 'true');
  ok('Spend is not competitive', q(`select competitive::text from xp_transactions where user_id='${uid}' and ref_key='galaxy-step:beginner'`) === 'false');
  await p2.close();
  await p.reload(); await p.waitForLoadState('networkidle');
  ok('Multiplier now ×1.2, Beginner active', (await p.locator('[data-testid=multiplier]').innerText()).startsWith('×1.2') && (await step('beginner').innerText()).includes('Active'));
  ok('User notified', q(`select count(*) from notifications where user_id='${uid}' and title like 'New galaxy unlocked%'`) === '1');

  // Intermediate: 15 verified hours + best streak 7 + 2000 XP
  ok('Intermediate shows progress 0/15 hours', (await step('intermediate').innerText()).includes('0/15'));
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, ended_at, actual_sec, status, verified) select '${uid}', 'focus', 14400, '${today}'::date - 10 - g, now() - (10 + g) * interval '1 day', now() - (10 + g) * interval '1 day' + interval '4 hours', 14400, 'completed', true from generate_series(1, 4) g`);
  q(`update users set best_streak = 7 where id='${uid}'`);
  await p.reload(); await p.waitForLoadState('networkidle');
  ok('Conditions met, but 1,450 XP short', await btn('intermediate').isDisabled() && (await step('intermediate').innerText()).includes('You need 1,450 more XP'));
  grant(1450, 'b');
  await p.reload(); await p.waitForLoadState('networkidle');
  // Stale page again: enough XP on load, then the balance drops (spent in another tab) before the click
  q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', -100, 'streak_freeze', 'test:spend:${id}', false)`);
  q(`update users set xp_balance = xp_balance - 100 where id='${uid}'`);
  await btn('intermediate').click(); await sleep(1500);
  ok('Server refuses without enough XP; balance untouched', q(`select count(*) from user_galaxies where user_id='${uid}' and galaxy_id='intermediate'`) === '0' && bal() === 1900);
  ok('…and says how much is missing', (await p.locator('[role=alert]:has-text("You need 100 more XP")').count()) === 1, await p.locator('[role=alert]').allInnerTexts().then((x) => x.join(' / ')));
  grant(100, 'c');
  await p.reload(); await p.waitForLoadState('networkidle');
  await btn('intermediate').click(); await sleep(2000);
  // The unlock spends all 2000; achievements reached at the same moment (here "10 Study Hours" from the
  // inserted verified hours) are paid on top, so the balance is exactly what they paid.
  const achNow = +q(`select coalesce(sum(amount), 0) from xp_transactions where user_id='${uid}' and reason='achievement' and ref_key <> 'ach:galaxy-first'`);
  ok('Intermediate unlocked: all 2,000 spent, never negative', q(`select count(*) from user_galaxies where user_id='${uid}' and galaxy_id='intermediate'`) === '1' && bal() === achNow, `${bal()} vs ${achNow}`);
  ok('Advanced locked by its conditions', await btn('advanced').isDisabled());

  // Next focus session pays ×1.5
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, active_pings) values ('${uid}', 'focus', 1500, '${today}', now() - interval '25 minutes 2 seconds', 25)`);
  const fp = await ctx.newPage(); await fp.goto(B + '/app/focus'); await sleep(2500); await dismiss(fp); await fp.close();
  const sid = q(`select id from focus_sessions where user_id='${uid}' and status='completed' and active_pings is not null limit 1`);
  ok('Session pays 15 base + 8 galaxy bonus (×1.5)', q(`select string_agg(amount::text, '+' order by id) from xp_transactions where user_id='${uid}' and ref_key like 'focus:${sid}%'`) === '15+8');

  await p.goto(B + '/app/xp'); await p.waitForLoadState('networkidle');
  ok('History explains the bonus', (await p.locator('li:has-text("Galaxy bonus")').first().innerText()).includes('15 base × 1.5 galaxy'));
  ok('History names the unlock', (await p.locator('li:has-text("New galaxy unlocked")').count()) === 2);

  ok('Balance equals the ledger', q(`select (xp_balance = (select sum(amount) from xp_transactions where user_id='${uid}'))::text from users where id='${uid}'`) === 'true');

  // Russian ladder renders translated
  q(`update users set locale = 'ru' where id='${uid}'`);
  await p.goto(B + '/app/galaxy?view=2d'); await p.waitForLoadState('networkidle');
  ok('Ladder translated (ru)', (await p.locator('#ladder-title').innerText()) === 'Лестница галактик');

  q(`delete from users where id='${uid}'`);
  ok('User delete cascades cleanly', q(`select count(*) from user_galaxies where user_id='${uid}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message); process.exit(1); });
