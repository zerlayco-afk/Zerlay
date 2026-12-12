// Planet Store: real Solar System planets bought with study points (XP). Checks the full purchase flow
// against the database: balance updates at once, one ledger row per purchase, no duplicates, no negative
// balance, stale/forged requests refused, ownership survives signing out and in, detail page facts, i18n,
// and the bought planet can be placed in the personal galaxy.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(b, uname, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`), uname };
}
function captureAction(p) {
  return new Promise((resolve) => {
    const h = (req) => { if (req.method() === 'POST' && req.headers()['next-action']) { p.off('request', h); resolve({ url: req.url(), headers: req.headers(), body: req.postData() }); } };
    p.on('request', h);
  });
}
const replay = (p, a, body = a.body) => p.evaluate(async ({ url, headers, body }) => {
  const h = { ...headers }; delete h['content-length'];
  const r = await fetch(url, { method: 'POST', headers: h, body });
  return r.text();
}, { url: a.url, headers: a.headers, body });

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const A = await signup(b, 'pla' + id, errs);
  const p = A.p, uid = A.uid;
  const bal = () => +q(`select xp_balance from users where id='${uid}'`);
  const ledger = () => +q(`select coalesce(sum(amount), 0) from xp_transactions where user_id='${uid}'`);
  const grant = (n, k) => { q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', ${n}, 'test_grant', 'test:${k}:${id}', false)`); q(`update users set xp_balance = xp_balance + ${n} where id='${uid}'`); };
  const card = (sel) => p.locator(`li[data-planet="${sel}"]`);
  const uiBal = async () => (await p.locator('[data-testid=planet-balance]').innerText()).replace(/[^\d]/g, '');
  const start = bal();

  // ---------------------------------------------------------------- store
  await p.goto(B + '/app/planets'); await p.waitForLoadState('networkidle');
  ok('Nav has the Planet Store link', (await p.locator('a[href="/app/planets"]').count()) >= 1);
  ok('Store shows all 13 worlds', (await p.locator('li[data-planet]').count()) === 13);
  ok('Balance is shown', (await uiBal()) === String(start), await uiBal());
  ok('Every rarity appears', (await p.locator('li[data-rarity=common]').count()) === 2 && (await p.locator('li[data-rarity=uncommon]').count()) === 3 && (await p.locator('li[data-rarity=rare]').count()) === 3 && (await p.locator('li[data-rarity=epic]').count()) === 3 && (await p.locator('li[data-rarity=legendary]').count()) === 2);
  const merc = await card('sol-mercury').innerText();
  ok('Card: name, rarity, type, position, description, price', ['Mercury', 'Common', 'Planet', '1st planet from the Sun', 'smallest planet', 'Buy for 300 pts'].every((s) => merc.includes(s)), merc.replace(/\n/g, ' | '));
  ok('Planet art is drawn', await card('sol-mercury').locator('canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[3] > 0; }));
  ok('Too expensive: button disabled with the reason', await card('sol-mercury').locator('button').isDisabled() === (start < 300) && (start >= 300 || merc.includes(`You need ${300 - start} more points`)));
  await p.click('button[aria-pressed]:has-text("Legendary")');
  ok('Rarity filter', (await p.locator('li[data-planet]').count()) === 2);
  await p.click('button[aria-pressed]:has-text("All")');

  // ---------------------------------------------------------------- buy
  grant(1000, 'a');
  await p.reload(); await p.waitForLoadState('networkidle');
  const before = bal();
  const cap = captureAction(p);
  await card('sol-mercury').locator('button').click();
  await p.waitForSelector('li[data-planet="sol-mercury"][data-owned=true]', { timeout: 10000 });
  const buyReq = await cap;
  ok('Balance on the page drops at once', (await uiBal()) === String(before - 300), await uiBal());
  ok('Database: 300 spent, one copy, linked to its ledger row', bal() === before - 300 && q(`select count(*) || '/' || bool_and(xp_tx_id is not null) || '/' || min(source) from galaxy_inventory where user_id='${uid}' and item_id='sol-mercury'`) === '1/true/purchase');
  ok('Ledger: one -300 spend, balance equals the sum of the ledger', q(`select count(*) || ':' || sum(amount) from xp_transactions where user_id='${uid}' and reason='galaxy_item'`) === '1:-300' && ledger() === bal(), `${ledger()} vs ${bal()}`);
  ok('Success message', (await p.locator('text=Mercury joined your collection!').count()) >= 1);
  ok('Card now says owned', (await card('sol-mercury').innerText()).includes('In your collection') && (await card('sol-mercury').locator('button').count()) === 0);
  await replay(p, buyReq); await sleep(600);
  ok('Replayed purchase request charges once', bal() === before - 300 && q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='sol-mercury'`) === '1');

  // Same planet again with a new purchase id (forged second click) → refused, no charge.
  const forged = buyReq.body.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/, '11111111-2222-4333-8444-555555555555');
  const forgedRes = await replay(p, buyReq, forged); await sleep(300);
  ok('Second copy of a unique planet is refused', forgedRes.includes('You already own this planet') && bal() === before - 300 && q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='sol-mercury'`) === '1', forgedRes.slice(0, 120));

  // Stale page: points spent elsewhere after the page loaded → server refuses, balance never negative.
  const nowBal = bal();
  q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', ${-(nowBal - 100)}, 'streak_freeze', 'test:spend:${id}', false)`);
  q(`update users set xp_balance = 100 where id='${uid}'`);
  await card('sol-venus').locator('button').click(); await sleep(1500);
  ok('Not enough points (stale page): refused with the amount', (await card('sol-venus').locator('[role=alert]').innerText()).includes('You need 500 more points for this planet') && bal() === 100 && q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='sol-venus'`) === '0');
  ok('Balance never negative', +q(`select min(xp_balance) from users`) >= 0);

  // Double click: two quick clicks → one charge.
  grant(700, 'b');
  await p.reload(); await p.waitForLoadState('networkidle');
  await card('sol-venus').locator('button').dblclick();
  await p.waitForSelector('li[data-planet="sol-venus"][data-owned=true]', { timeout: 10000 }); await sleep(800);
  ok('Double click buys once', q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='sol-venus'`) === '1' && bal() === 200 && ledger() === bal(), `${bal()}`);

  // ---------------------------------------------------------------- collection
  await p.click('[role=tab]:has-text("My planets")');
  ok('Collection: owned planets shown separately', (await p.locator('li[data-collected][data-have=true]').count()) === 2 && (await p.locator('li[data-collected][data-have=false]').count()) === 11);
  ok('Collection progress', (await p.locator('[data-testid=planet-progress]').innerText()) === '2 of 13 worlds discovered');
  ok('Owned planet shows its rarity', (await p.locator('li[data-collected="sol-venus"]').innerText()).includes('Uncommon'));
  await p.click('li[data-collected="sol-venus"] a'); await p.waitForURL(/\/app\/planets\/sol-venus/); await p.waitForLoadState('networkidle');
  ok('Clicking an owned planet opens its page', (await p.locator('h1#planet-name').innerText()) === 'Venus');

  // ---------------------------------------------------------------- detail
  await p.goto(B + '/app/planets/sol-saturn'); await p.waitForLoadState('networkidle');
  ok('Detail: name, rarity, position', (await p.locator('h1').innerText()) === 'Saturn' && (await p.locator('[data-testid=planet-rarity]').innerText()) === 'Legendary' && (await p.locator('[data-testid=planet-position]').innerText()) === '6th planet from the Sun');
  ok('Detail: scientific overview', (await p.locator('[data-testid=planet-overview]').innerText()).includes('spectacular ring system'));
  const facts = await p.locator('[data-testid=planet-facts]').innerText();
  ok('Detail: facts grid (size, temperature, moons, atmosphere)', ['120,536 km', '95.2 × Earth', '9.54 AU', '10.7 hours', '29.5 Earth years', '-140 °C', '274', '10.44 m/s²', 'hydrogen'].every((s) => facts.replace(/−/g, '-').includes(s)), facts.replace(/\n/g, ' | '));
  ok('Detail: 5 unique facts', (await p.locator('[data-testid=planet-unique] li').count()) === 5);
  await p.waitForFunction(() => document.querySelector('[data-testid=planet-globe]')?.getAttribute('data-mode') !== 'loading', null, { timeout: 15000 });
  const mode = await p.locator('[data-testid=planet-globe]').getAttribute('data-mode');
  ok('Detail: 3D planet renders (WebGL or 2D fallback)', mode === 'webgl' || mode === '2d', mode);
  const g = p.locator('[data-testid=planet-globe] canvas:visible');
  const box = await g.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 6 }); await p.mouse.up();
  ok('Detail: dragging the planet does not error', errs.length === 0, errs.join(' ; '));
  ok('Detail: too expensive shows how much is missing', await p.locator('[data-testid=planet-buy] button').isDisabled() && (await p.locator('[data-testid=planet-buy]').innerText()).includes('You need 4,800 more points'));
  await p.goto(B + '/app/planets/sol-mercury'); await p.waitForLoadState('networkidle');
  ok('Detail of an owned planet: owned + place link', (await p.locator('[data-testid=planet-buy]').innerText()).includes('In your collection') && (await p.locator('[data-testid=planet-buy] a[href="/app/galaxy#arrange"]').count()) === 1);
  ok('Prev/next navigation', (await p.locator('nav a[href="/app/planets/sol-venus"]').count()) === 1);
  await p.goto(B + '/app/planets/sol-vulcan'); await p.waitForLoadState('networkidle');
  ok('Unknown planet → not-found page', (await p.locator('text=404').count()) >= 1 && (await p.locator('[data-testid=planet-buy]').count()) === 0);

  // Buying from the detail page.
  grant(1000, 'c');
  await p.goto(B + '/app/planets/sol-mars'); await p.waitForLoadState('networkidle');
  await p.click('[data-testid=planet-buy] button');
  await p.waitForSelector('[data-testid=planet-buy] a[href="/app/galaxy#arrange"]', { timeout: 10000 });
  ok('Detail purchase: balance updates on the page and in the database', (await uiBal()) === '600' && bal() === 600 && ledger() === bal());

  // ---------------------------------------------------------------- persistence across sign out / in
  await p.goto(B + '/app/planets');
  await p.click('button[aria-label="Account menu"]'); await p.click('button:has-text("Sign out")'); await p.waitForURL((u) => !u.pathname.startsWith('/app'), { timeout: 10000 });
  const gone = await p.goto(B + '/app/planets'); await p.waitForLoadState('networkidle');
  ok('Signed out: store needs sign-in', /login/.test(p.url()), p.url() + ' ' + gone.status());
  await p.goto(B + '/login'); await p.fill('#email', `${A.uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!'); await p.click('button[type=submit]'); await p.waitForURL(/\/app/);
  await p.goto(B + '/app/planets?tab=collection'); await p.waitForLoadState('networkidle');
  ok('After signing in again the planets are still owned', (await p.locator('li[data-collected][data-have=true]').count()) === 3 && (await uiBal()) === '600');

  // ---------------------------------------------------------------- galaxy integration
  await p.goto(B + '/app/galaxy?view=2d#arrange'); await p.waitForLoadState('networkidle'); await sleep(500);
  ok('Bought planets can be placed in the personal galaxy', (await p.locator('[data-tray="sol-mars"]').count()) === 1);
  await p.click('[role=tab]:has-text("Shop")'); await sleep(300);
  ok('Galaxy shop does not sell Solar System planets, links to the Planet Store', (await p.locator('li[data-item^="sol-"]').count()) === 0 && (await p.locator('[data-testid=planet-store-link]').count()) === 1);

  // ---------------------------------------------------------------- Russian
  q(`update users set locale = 'ru' where id='${uid}'`);
  await p.goto(B + '/app/planets/sol-saturn'); await p.waitForLoadState('networkidle');
  ok('Russian: name, position and facts', (await p.locator('h1').innerText()) === 'Сатурн' && (await p.locator('[data-testid=planet-position]').innerText()) === '6-я планета от Солнца' && (await p.locator('[data-testid=planet-facts]').innerText()).includes('Подтверждённые спутники'));
  q(`update users set locale = 'en' where id='${uid}'`);

  ok('No page errors', errs.length === 0, errs.join(' ; '));
  await b.close();
  console.log(R.join('\n'));
  const f = R.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${R.length - f} pass, ${f} fail`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); console.log(R.join('\n')); process.exit(1); });
