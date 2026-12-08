// Living Galaxy: restore and upgrade through the real UI, paid from the XP ledger, re-checked on the server.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5); const uname = 'gal' + id;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Galaxy ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);

  // Starting balance through the ledger, so balance == sum(ledger) holds throughout
  q(`insert into xp_transactions (user_id, amount, reason, ref_key) values ('${uid}', 100, 'test_grant', 'test:${id}')`);
  q(`update users set xp_balance = 100, xp_lifetime = 100 where id='${uid}'`);

  await p.goto(B + '/app/galaxy?view=2d');
  ok('Galaxy page renders with balance', (await p.locator('text=100 XP to spend').count()) === 1);
  ok('Galaxy link in navigation', (await p.locator('a[href="/app/galaxy"]').count()) >= 1);
  ok('All 14 objects and the star listed', (await p.locator('section[aria-label="All worlds"] li').count()) === 15);

  await p.click('section[aria-label="All worlds"] button:has-text("Dawn Beacon")');
  await p.waitForSelector('[data-galaxy-panel]');
  ok('Panel shows story and price', (await p.locator('[data-galaxy-panel] button:has-text("Restore for 40 XP")').count()) === 1);
  await p.click('[data-galaxy-panel] button:has-text("Restore for 40 XP")');
  await p.waitForSelector('text=World restored!', { timeout: 10000 }).catch(() => {});
  await sleep(1200);
  ok('Restore spends 40 XP', q(`select xp_balance from users where id='${uid}'`) === '60');
  ok('Ledger row written', q(`select count(*) from xp_transactions where user_id='${uid}' and reason='galaxy_restore' and amount=-40 and ref_key='galaxy:beacon-dawn:1'`) === '1');
  ok('Object restored and linked to its ledger row', q(`select (level = 1 and restore_tx_id is not null)::text from galaxy_objects where user_id='${uid}' and object_id='beacon-dawn'`) === 'true');
  ok('Resident line appears once restored', (await p.locator('[data-galaxy-panel] blockquote').count()) === 1);
  ok('Next step is the upgrade (x1.5)', (await p.locator('[data-galaxy-panel] button:has-text("Upgrade for 60 XP")').count()) === 1);

  await p.click('[data-galaxy-panel] button:has-text("Upgrade for 60 XP")');
  await sleep(1800);
  ok('Upgrade spends 60 XP', q(`select xp_balance from users where id='${uid}'`) === '0');
  ok('Upgraded to level 2', q(`select level from galaxy_objects where user_id='${uid}' and object_id='beacon-dawn'`) === '2');
  ok('Fully upgraded shows no buy button', (await p.locator('[data-galaxy-panel]:has-text("Fully upgraded")').count()) === 1);

  await p.keyboard.press('Escape');
  await p.click('section[aria-label="All worlds"] button:has-text("Echo Satellite")');
  const btn = p.locator('[data-galaxy-panel] button:has-text("Restore for 50 XP")');
  ok('Too expensive: button disabled with an explanation', (await btn.isDisabled()) && (await p.locator('[data-galaxy-panel]:has-text("You need 50 more XP")').count()) === 1);

  // The server re-checks everything. React ignores clicks on a disabled button, so use a stale page instead:
  // the button is enabled on load, then the XP is spent elsewhere before the click.
  q(`insert into xp_transactions (user_id, amount, reason, ref_key) values ('${uid}', 50, 'test_grant', 'test:b:${id}')`);
  q(`update users set xp_balance = xp_balance + 50, xp_lifetime = xp_lifetime + 50 where id='${uid}'`);
  await p.reload(); await p.click('section[aria-label="All worlds"] button:has-text("Echo Satellite")');
  const fresh = p.locator('[data-galaxy-panel] button:has-text("Restore for 50 XP")');
  ok('With 50 XP the button is enabled', !(await fresh.isDisabled()));
  q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', -50, 'streak_freeze', 'test:spend:${id}', false)`);
  q(`update users set xp_balance = xp_balance - 50 where id='${uid}'`);
  await fresh.click(); await sleep(1500);
  ok('Server refuses a purchase without enough XP', q(`select count(*) from galaxy_objects where user_id='${uid}' and object_id='sat-echo'`) === '0' && q(`select xp_balance from users where id='${uid}'`) === '0');
  ok('…and shows why', (await p.locator('[data-galaxy-panel]:has-text("You need 50 more XP")').count()) >= 1);
  ok('Balance equals the ledger', q(`select (xp_balance = (select sum(amount) from xp_transactions where user_id='${uid}'))::text from users where id='${uid}'`) === 'true');
  ok('Progress shows 1 of 14 restored', (await p.locator('text=1 of 14').count()) >= 1);

  // Deleting the user removes galaxy rows together with the ledger (no FK error)
  q(`delete from users where id='${uid}'`);
  ok('User delete cascades cleanly', q(`select count(*) from galaxy_objects where user_id='${uid}'`) === '0');

  ok('No page errors', errs.length === 0, errs.join(' | ').slice(0, 300));
  console.log(R.join('\n')); console.log(`\n${R.filter((r) => r.startsWith('PASS')).length}/${R.length} passed`);
  await b.close();
})().catch((e) => { console.log(R.join('\n')); console.log('CRASH', e.message); process.exit(1); });
