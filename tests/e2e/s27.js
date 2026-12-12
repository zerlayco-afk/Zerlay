// Solar system on the galaxy page + planet study bonus: owned planets appear on their orbits and are
// links to their pages, every owned planet adds a spendable bonus to each study session (closer to the
// Sun = more), the bonus row explains itself in the ledger and on the XP page, and leaderboards and
// levels stay untouched.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dismiss = async (p) => { for (let i = 0; i < 3; i++) { await p.click('[role=dialog] button:has-text("Continue")', { timeout: 500 }).catch(() => {}); await p.click('button:has-text("Keep going")', { timeout: 300 }).catch(() => {}); await sleep(200); } };

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  // ---------------------------------------------------------------- demo language follows the page it was opened from
  {
    const rc = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ru-RU' });
    await rc.addCookies([{ name: 'NEXT_LOCALE', value: 'ru', url: B }]);
    rc.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
    const d = await rc.newPage();
    await d.goto(B + '/'); await d.waitForLoadState('domcontentloaded');
    const link = d.locator('a[href^="/demo?lang="]').first();
    ok('English landing links to the English demo', await link.getAttribute('href') === '/demo?lang=en');
    await link.click(); await d.waitForURL(/\/demo\?lang=en/);
    const h = await d.locator('h1').first().innerText();
    ok('Demo page in English despite a Russian browser and an old ru cookie', h === 'Try ZERLAY now', h);
    ok('Language cookie now English', (await rc.cookies()).find((c) => c.name === 'NEXT_LOCALE')?.value === 'en');
    await d.goto(B + '/demo/tour'); await d.waitForLoadState('networkidle');
    ok('Tour opens in English too', await d.evaluate(() => document.documentElement.lang) === 'en' && (await d.locator('body').innerText()).includes('Welcome to the ZERLAY demo'));
    await d.goto(B + '/ru'); await d.locator('a[href^="/demo?lang="]').first().click(); await d.waitForURL(/\/demo\?lang=ru/);
    ok('Russian landing opens the Russian demo', (await d.locator('h1').first().innerText()) !== 'Try ZERLAY now' && (await rc.cookies()).find((c) => c.name === 'NEXT_LOCALE')?.value === 'ru');
    await rc.close();
  }

  const id = Date.now().toString().slice(-5); const uname = 'sol' + id;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Solar ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  const today = q(`select (now() at time zone timezone)::date::text from users where id='${uid}'`);
  q(`insert into daily_challenges_done (user_id, day, challenge_id) select '${uid}', '${today}', unnest(array['focus2','focus60','tests2','test80','flash40'])`);
  q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', 2000, 'test_grant', 'test:sol:${id}', false)`);
  q(`update users set xp_balance = xp_balance + 2000 where id='${uid}'`);
  const solar = (pid) => p.locator(`[data-testid=solar-system] li[data-solar="${pid}"]`);

  // ---------------------------------------------------------------- the map before any planet
  await p.goto(B + '/app/galaxy'); await p.waitForSelector('[data-testid=solar-system]');
  ok('Galaxy page shows the solar system with all 13 bodies', await p.locator('[data-testid=solar-system] li[data-solar]').count() === 13);
  ok('Nothing owned yet: all dim, no bonus', await p.locator('[data-testid=solar-system] li[data-owned="1"]').count() === 0 && (await p.locator('[data-testid=solar-total]').innerText()) === 'No planets yet');
  const order = await p.locator('[data-testid=solar-system] li[data-solar]').evaluateAll((els) => els.map((e) => e.dataset.solar));
  ok('Bodies in order from the Sun', order[0] === 'sol-mercury' && order[2] === 'sol-earth' && order[12] === 'sol-eris', order.join(','));
  const lbl = await solar('sol-mercury').locator('a').getAttribute('aria-label');
  ok('Each planet is a link that says its bonus and price', lbl === 'Mercury: not discovered yet, would add +7% for every study session. Costs 300 points.', lbl);
  const radius = await p.evaluate(() => {
    const box = document.querySelector('.solar-map').getBoundingClientRect(); const c = [box.left + box.width / 2, box.top + box.height / 2];
    const d = (id) => { const r = document.querySelector(`li[data-solar="${id}"]`).getBoundingClientRect(); return Math.hypot((r.left + r.width / 2 - c[0]) / box.width, (r.top + r.height / 2 - c[1]) / box.height); };
    return ['sol-mercury', 'sol-earth', 'sol-jupiter', 'sol-neptune', 'sol-eris'].map(d);
  });
  ok('Orbits grow outward with distance', radius.every((r, i) => i === 0 || r > radius[i - 1]), radius.map((r) => r.toFixed(2)).join(' < '));

  // ---------------------------------------------------------------- click → planet page → buy → back on the map
  await solar('sol-mercury').locator('a').click(); await p.waitForURL(/\/app\/planets\/sol-mercury$/);
  ok('Clicking a planet opens its page', (await p.locator('h1').innerText()) === 'Mercury');
  ok('Planet page shows the study bonus', (await p.locator('[data-testid=planet-bonus]').innerText()).includes('+7%'));
  await p.click('[data-testid=planet-buy] button:has-text("Buy")'); await p.waitForSelector('[data-testid=planet-buy] :text("You own this planet")', { timeout: 10000 }).catch(() => {});
  ok('Bought Mercury', q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='sol-mercury'`) === '1');
  await p.goto(B + '/app/planets/sol-venus'); await p.click('[data-testid=planet-buy] button:has-text("Buy")'); await sleep(1500);
  ok('Bought Venus', q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='sol-venus'`) === '1');

  await p.goto(B + '/app/galaxy'); await p.waitForSelector('[data-testid=solar-system]');
  ok('Owned planets light up on their orbits', await solar('sol-mercury').getAttribute('data-owned') === '1' && await solar('sol-venus').getAttribute('data-owned') === '1' && await p.locator('[data-testid=solar-system] li[data-owned="1"]').count() === 2);
  ok('Total bonus: Mercury 7 + Venus 6.5 = +13.5%', (await p.locator('[data-testid=solar-total]').innerText()) === '+13.5% for every study session', await p.locator('[data-testid=solar-total]').innerText());
  ok('Owned link says so', (await solar('sol-venus').locator('a').getAttribute('aria-label')).startsWith('Venus: yours, +6.5%'));
  await solar('sol-jupiter').locator('a').focus();
  ok('Focus shows the name and bonus', (await solar('sol-jupiter').innerText()).includes('Jupiter · +4.5%'), await solar('sol-jupiter').innerText());
  await p.keyboard.press('Enter'); await p.waitForURL(/sol-jupiter$/);
  ok('Enter on a focused planet opens it', true);

  await p.goto(B + '/app/planets'); await p.waitForSelector('li[data-planet]');
  ok('Store shows each planet\'s bonus', (await p.locator('li[data-planet="sol-mercury"] [data-bonus]').innerText()) === '+7% XP' && (await p.locator('li[data-planet="sol-eris"] [data-bonus]').innerText()) === '+1% XP');
  ok('Store shows your total bonus', (await p.locator('[data-testid=planet-bonus-total]').innerText()).includes('+13.5%'));

  // ---------------------------------------------------------------- the bonus is really paid
  const lifeBefore = +q(`select xp_lifetime from users where id='${uid}'`);
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, active_pings) values ('${uid}', 'focus', 1500, '${today}', now() - interval '25 minutes 2 seconds', 25)`);
  const pg = await ctx.newPage(); await pg.goto(B + '/app/focus'); await sleep(2500); await dismiss(pg); await pg.close();
  const sid = q(`select id from focus_sessions where user_id='${uid}' order by started_at desc limit 1`);
  const row = (k) => q(`select amount || '/' || competitive from xp_transactions where user_id='${uid}' and ref_key='${k}'`);
  ok('Base stays 15 and competitive', row(`focus:${sid}`) === '15/true', row(`focus:${sid}`));
  ok('Planet bonus: 15 x 1.135 = 17 → +2, spendable only', row(`focus:${sid}:bonus`) === '2/false', row(`focus:${sid}:bonus`));
  ok('Bonus row records the planet bonus', q(`select meta->>'planetBonus' from xp_transactions where user_id='${uid}' and ref_key='focus:${sid}:bonus'`) === '0.135');
  const compGain = +q(`select coalesce(sum(amount), 0) from xp_transactions where user_id='${uid}' and competitive and amount > 0 and reason <> 'test_grant'`);
  ok('Levels count the base (and achievements), never the planet bonus', +q(`select xp_lifetime from users where id='${uid}'`) - lifeBefore === compGain && compGain === 15 + +q(`select coalesce(sum(amount), 0) from xp_transactions where user_id='${uid}' and reason = 'achievement'`), compGain);
  ok('Balance = ledger', q(`select (xp_balance = (select sum(amount) from xp_transactions where user_id='${uid}'))::text from users where id='${uid}'`) === 'true');

  // All 13: +52 %, with a bigger galaxy on top: 15 x 1.5 x 1.52 = 34.2 → +19
  q(`insert into galaxy_inventory (user_id, item_id, source, ref_key) select '${uid}', x, 'purchase', 'test:' || x || ':${id}' from unnest(array['sol-earth','sol-mars','sol-ceres','sol-jupiter','sol-saturn','sol-uranus','sol-neptune','sol-pluto','sol-haumea','sol-makemake','sol-eris']) x`);
  q(`insert into user_galaxies (user_id, galaxy_id) values ('${uid}', 'beginner'), ('${uid}', 'intermediate')`);
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, active_pings) values ('${uid}', 'focus', 1500, '${today}', now() - interval '25 minutes 2 seconds', 25)`);
  const pg2 = await ctx.newPage(); await pg2.goto(B + '/app/focus'); await sleep(2500); await dismiss(pg2); await pg2.close();
  const sid2 = q(`select id from focus_sessions where user_id='${uid}' order by started_at desc limit 1`);
  ok('All planets + Intermediate galaxy: +19', row(`focus:${sid2}:bonus`) === '19/false', row(`focus:${sid2}:bonus`));

  await p.goto(B + '/app/xp'); await p.waitForLoadState('networkidle');
  const hist = await p.locator('li:has-text("Galaxy bonus")').first().innerText();
  ok('XP history explains the planet part', hist.includes('planets +52%'), hist.replace(/\s+/g, ' '));
  await p.goto(B + '/app/galaxy'); await p.waitForSelector('[data-testid=solar-system]');
  ok('Every body lit, +52%', await p.locator('[data-testid=solar-system] li[data-owned="1"]').count() === 13 && (await p.locator('[data-testid=solar-total]').innerText()).startsWith('+52%'));

  // ---------------------------------------------------------------- phone + Russian
  q(`update users set locale = 'ru' where id='${uid}'`);
  const m = await ctx.newPage(); await m.setViewportSize({ width: 390, height: 844 });
  await m.goto(B + '/app/galaxy'); await m.waitForSelector('[data-testid=solar-system]');
  ok('Russian title and total', (await m.locator('#solar-title').innerText()) === 'Ваша Солнечная система' && (await m.locator('[data-testid=solar-total]').innerText()) === '+52% за каждую учебную сессию');
  ok('Phone: no horizontal scroll', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const tiny = await m.locator('[data-testid=solar-system] li[data-solar] a').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).length);
  ok('Phone: every planet target is at least 24 px', tiny === 0, tiny);
  q(`update users set locale = 'en' where id='${uid}'`);

  ok('No page errors', errs.length === 0, errs.join(' ; '));
  await b.close();
  console.log(R.join('\n'));
  const f = R.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${R.length - f} pass, ${f} fail`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); console.log(R.join('\n')); process.exit(1); });
