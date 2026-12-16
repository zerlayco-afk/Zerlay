// Focus Shield: the site list and pairing on /app/focus, the real browser extension (loaded unpacked)
// connecting with a one-time code, blocking chosen sites only during a shielded focus session, lifting
// on pause / end / completion / revoke, the offline emergency exit, fail-open after the end time, and
// XP paid once only for a verified finished session (never for one ended early).
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A copy of the real extension where access to one test site was already granted (as if the user had
// pressed "Show the ZERLAY page"), so both ways of blocking are checked: the ZERLAY page and the plain block.
const EXT = fs.mkdtempSync(path.join(os.tmpdir(), 'zs-ext-'));
fs.cpSync(path.join(__dirname, '../../extension'), EXT, { recursive: true });
{ const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')); mf.host_permissions.push('*://blocked-one.test/*', '*://*.blocked-one.test/*'); fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf)); }

(async () => {
  q('delete from rate_limits');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zs-'));
  const ctx = await chromium.launchPersistentContext(dir, { channel: 'chromium', viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const errs = [];
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 120))));
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = sw.url().split('/')[2];
  ok('Extension loads', /^[a-p]{32}$/.test(extId), extId);

  const p = await ctx.newPage();
  const id = Date.now().toString().slice(-6); const uname = 'shield' + id;
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Shield ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);

  // ---------------------------------------------------------------- web: panel and site list
  await p.goto(B + '/app/focus'); await p.waitForSelector('#shield-h');
  ok('Focus page shows Focus Shield', (await p.locator('#shield-h').innerText()) === 'Focus Shield');
  ok('Status is off with no session', (await p.locator('[data-testid=shield-status]').innerText()).includes('Shield off'));
  ok('Says plainly a website cannot block phone apps', (await p.locator('text=A website can’t block apps installed on your phone').count()) === 1);
  ok('Timer offers to set up the shield when no sites', (await p.locator('a:has-text("Set up Focus Shield")').count()) === 1);
  const input = p.getByLabel('Website to block');
  await input.fill('not a site'); await p.click('form button:has-text("Add")');
  ok('Rejects an invalid address', (await p.locator('#shield-bad').count()) === 1);
  await input.fill('https://www.Blocked-One.test/watch?v=1'); await p.click('form button:has-text("Add")');
  await p.waitForSelector('[data-testid=shield-domains] li:has-text("blocked-one.test")');
  await p.click('button:has-text("reddit.com")');
  await p.waitForSelector('[data-testid=shield-domains] li:has-text("reddit.com")');
  await wait(600);
  ok('Site list saved (normalised)', q(`select array_to_string(domains, ',') from shield_lists where user_id='${uid}'`) === 'blocked-one.test,reddit.com', q(`select domains from shield_lists where user_id='${uid}'`));
  await p.click('button[aria-label="Remove reddit.com"]'); await wait(800);
  await input.fill('blocked-two.test'); await p.click('form button:has-text("Add")'); await wait(800);
  ok('Remove and add work', q(`select array_to_string(domains, ',') from shield_lists where user_id='${uid}'`) === 'blocked-one.test,blocked-two.test');
  await p.reload(); await p.waitForSelector('[data-testid=shield-switch]');
  ok('Timer shows the shield switch, on by default', (await p.getAttribute('[data-testid=shield-switch]', 'aria-checked')) === 'true' && (await p.locator('[data-testid=shield-switch]').innerText()).includes('2 sites'));
  const dl = await p.request.get(B + '/downloads/zerlay-focus-shield.zip');
  ok('Extension download is served', dl.status() === 200 && (await dl.body()).length > 5000);

  // ---------------------------------------------------------------- pairing
  ok('Device API refuses without a token', (await p.request.get(B + '/api/shield/state')).status() === 401);
  ok('Pairing refuses a wrong code', (await p.request.post(B + '/api/shield/pair', { data: { code: 'AAAA-BBBB' } })).status() === 400);
  await p.click('button:has-text("Connect browser")');
  const code = (await p.locator('[data-testid=shield-code]').innerText()).trim();
  ok('A one-time code is shown', /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code), code);
  ok('Only the code hash is stored', q(`select count(*) from shield_pair_codes where user_id='${uid}' and code_hash <> '${code.replace('-', '')}'`) === '1');
  const pop = await ctx.newPage();
  await pop.goto(`chrome-extension://${extId}/popup.html`);
  await pop.click('summary'); await pop.fill('#base', B);
  await pop.fill('#code', code.toLowerCase().replace('-', ''));
  ok('Popup formats the code', (await pop.inputValue('#code')) === code);
  await pop.click('#pairBtn');
  await pop.waitForSelector('#off:not([hidden])', { timeout: 10000 });
  ok('Extension connects and shows "no session"', (await pop.locator('#off').innerText()).includes('No focus session'));
  ok('Device stored with a hashed token', q(`select count(*) from shield_devices where user_id='${uid}' and token_hash ~ '^[0-9a-f]{64}$' and revoked_at is null`) === '1');
  ok('Code works only once', (await p.request.post(B + '/api/shield/pair', { data: { code } })).status() === 400);
  await p.waitForSelector('[data-testid=shield-devices] li', { timeout: 10000 });
  ok('Web shows the connected browser', (await p.locator('[data-testid=shield-devices]').innerText()).includes('Connected now'));

  const rules = () => pop.evaluate(() => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.length));
  const refresh = () => pop.evaluate(() => chrome.runtime.sendMessage({ type: 'refresh' }));
  ok('Nothing blocked without a session', (await rules()) === 0);

  // ---------------------------------------------------------------- shielded session blocks
  await p.reload(); await p.waitForSelector('[data-testid=shield-switch]');
  await p.click('button[aria-pressed]:has-text("25 min")').catch(() => {});
  const early = await ctx.newPage(); await early.goto('http://blocked-one.test/already-open').catch(() => {}); await p.bringToFront();
  await p.click('button:has-text("Start focus")');
  await p.waitForSelector('[data-testid=shield-active]');
  const sid = q(`select id from focus_sessions where user_id='${uid}' and status='running'`);
  ok('Session starts with the shield', q(`select shield from focus_sessions where id='${sid}'`) === 't');
  ok('Timer shows "Focus Shield is on"', (await p.locator('[data-testid=shield-active]').innerText()).includes('Focus Shield is on'));
  // No manual sync: the site tells the extension right away when the session starts.
  const until = async (n, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if ((await rules()) === n) return true; await wait(200); } return false; };
  ok('Extension applies rules for the 2 sites within seconds of pressing Start (no 30 s wait)', await until(4));
  ok('Blocked sites also lose their data requests, scripts and media (already-open tabs stop working)', await pop.evaluate(() => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.some((x) => x.condition.resourceTypes.includes('xmlhttprequest') && x.condition.resourceTypes.includes('media')))));
  ok('A tab already open on an allowed blocked site switches to the ZERLAY page', await early.waitForURL(/blocked\.html/, { timeout: 6000 }).then(() => true, () => false), early.url());
  await early.close();
  const t = await ctx.newPage();
  await t.goto('http://blocked-one.test/some/page').catch(() => {});
  await t.waitForURL(/blocked\.html/, { timeout: 5000 }).catch(() => {});
  ok('Chosen site opens the ZERLAY blocked page', t.url().startsWith(`chrome-extension://${extId}/blocked.html`), t.url());
  ok('Blocked page shows the site and time left', (await t.locator('#site').innerText()) === 'blocked-one.test' && /^\d\d:\d\d$/.test(await t.locator('#left').innerText()));
  await t.goto('http://sub.blocked-one.test/').catch(() => {});
  await t.waitForURL(/blocked\.html/, { timeout: 5000 }).catch(() => {});
  ok('Subdomains are blocked too', t.url().includes('blocked.html'), t.url());
  const plain = await t.goto('http://blocked-two.test/').then(() => '', (e) => e.message);
  ok('Site without granted access is still blocked (browser error page)', plain.includes('ERR_BLOCKED_BY_CLIENT'), plain.split('\n')[0]);
  const free = await t.goto('http://not-chosen.test/').then(() => '', (e) => e.message);
  ok('A site not on the list is not blocked', free.includes('ERR_NAME_NOT_RESOLVED'), free.split('\n')[0]);
  await t.close(); const t2 = await ctx.newPage();
  await t2.goto(B + '/pricing');
  ok('ZERLAY itself is never blocked', t2.url() === B + '/pricing'); await t2.close();
  await pop.reload(); await pop.waitForSelector('#on:not([hidden])');
  ok('Popup shows timer and sites', /^\d\d:\d\d$/.test(await pop.locator('#left').innerText()) && (await pop.locator('#domains').innerText()).includes('blocked-two.test'));
  await pop.waitForSelector('#nice:not([hidden])', { timeout: 3000 }).catch(() => {});
  ok('Popup offers the optional ZERLAY page for sites without access', await pop.locator('#nice').isVisible());
  const badge = await pop.evaluate(() => chrome.action.getBadgeText({}));
  ok('Toolbar badge shows minutes left', /^\d+m$/.test(badge), badge);
  const st = await pop.evaluate(() => chrome.storage.local.get('token').then((x) => x.token));
  const keys = Object.keys(await (await ctx.request.get(B + '/api/shield/state', { headers: { Authorization: `Bearer ${st}` } })).json()).sort().join();
  ok('State API returns only session timing and the chosen sites', keys === 'active,domains,endsAt,ok,paused,remainingSec,serverNow,sessionId', keys);

  // pause lifts, resume restores
  await p.click('button:has-text("Pause")'); await p.waitForSelector('button:has-text("Resume")');
  ok('Pause lifts the blocks right away', await until(0));
  await p.click('button:has-text("Resume")'); await p.waitForSelector('button:has-text("Pause")');
  ok('Resume restores the blocks right away', await until(4));

  // ---------------------------------------------------------------- emergency exit from the extension
  await pop.reload(); await pop.waitForSelector('#on:not([hidden])');
  await pop.locator('#end').click({ delay: 300 });
  await wait(500);
  ok('A short click does not end the session', q(`select status from focus_sessions where id='${sid}'`) === 'running');
  await pop.locator('#end').click({ delay: 1900 });
  await pop.waitForSelector('#off:not([hidden])', { timeout: 10000 });
  ok('Hold to end: session ends without XP', q(`select status || ':' || coalesce(xp,0) from focus_sessions where id='${sid}'`) === 'abandoned:0');
  ok('Blocks lifted at once', (await rules()) === 0);
  ok('No XP paid for the ended session', q(`select count(*) from xp_transactions where user_id='${uid}' and ref_key = 'focus:${sid}'`) === '0');

  // ---------------------------------------------------------------- finished session: XP exactly once
  const xpBefore = Number(q(`select xp_lifetime from users where id='${uid}'`));
  await p.goto(B + '/app/focus'); await p.waitForSelector('[data-testid=shield-switch]');
  await p.click('button:has-text("Start focus")'); await p.waitForSelector('[data-testid=shield-active]');
  const sid2 = q(`select id from focus_sessions where user_id='${uid}' and status='running'`);
  await refresh(); ok('Second session blocks again', (await rules()) === 4);
  // Pretend the full time ran and the tab was active (anti-idle signals), then let the extension sync.
  q(`update focus_sessions set started_at = now() - (planned_sec + 5) * interval '1 second', active_pings = planned_sec / 60 where id='${sid2}'`);
  await p.close();
  await refresh();
  ok('Server settles the finished session through the extension sync', q(`select status || ':' || verified from focus_sessions where id='${sid2}'`) === 'completed:true');
  ok('Blocks lifted after the end', (await rules()) === 0);
  const paid = Number(q(`select count(*) from xp_transactions where user_id='${uid}' and ref_key = 'focus:${sid2}'`));
  ok('XP paid once for the verified session', paid === 1 && Number(q(`select xp_lifetime from users where id='${uid}'`)) > xpBefore, `${paid} tx`);
  await refresh(); await refresh();
  const api = await ctx.request.post(B + '/api/shield/end', { headers: { Authorization: `Bearer ${st}` }, data: { sessionId: sid2 } });
  ok('Ending a finished session later changes nothing', (await api.json()).ended === false && q(`select status from focus_sessions where id='${sid2}'`) === 'completed');
  ok('No duplicate XP after repeated syncs', q(`select count(*) from xp_transactions where user_id='${uid}' and ref_key = 'focus:${sid2}'`) === '1');

  // ---------------------------------------------------------------- fail-open and offline exit
  const p2 = await ctx.newPage();
  await p2.goto(B + '/app/focus'); await p2.waitForSelector('[data-testid=shield-switch]');
  await p2.click('button:has-text("Start focus")'); await p2.waitForSelector('[data-testid=shield-active]');
  const sid3 = q(`select id from focus_sessions where user_id='${uid}' and status='running'`);
  await refresh(); ok('Third session blocks', (await rules()) === 4);
  await pop.evaluate(() => chrome.storage.local.set({ base: 'http://127.0.0.1:9' })); // ZERLAY unreachable
  await refresh();
  ok('Offline: blocks stay until their own end time', (await rules()) === 4);
  await pop.evaluate(() => chrome.storage.local.get('state').then(({ state }) => chrome.storage.local.set({ state: { ...state, endsAt: Date.now() - 1000 } })));
  await refresh();
  ok('Offline: blocks lift by themselves after the end time', (await rules()) === 0);
  await pop.evaluate((b) => chrome.storage.local.set({ base: b }), B);
  await refresh(); ok('Back online: blocks return for the running session', (await rules()) === 4);
  await pop.evaluate(() => chrome.storage.local.set({ base: 'http://127.0.0.1:9' }));
  const off = await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'end' }));
  ok('Offline emergency exit lifts blocks at once', off.offline === true && (await rules()) === 0);
  await pop.evaluate((b) => chrome.storage.local.set({ base: b }), B);
  await refresh();
  ok('Offline exit reaches the server later (no XP)', q(`select status || ':' || coalesce(xp,0) from focus_sessions where id='${sid3}'`) === 'abandoned:0' && (await rules()) === 0);

  // end alarm: the extension lifts blocks itself at the end time and notifies
  await p2.goto(B + '/app/focus'); await p2.waitForSelector('[data-testid=shield-switch]');
  await p2.click('button:has-text("Start focus")'); await p2.waitForSelector('[data-testid=shield-active]');
  await refresh(); ok('Fourth session blocks', (await rules()) === 4);
  await pop.evaluate(() => chrome.storage.local.set({ base: 'http://127.0.0.1:9' }));
  await pop.evaluate(() => chrome.alarms.create('zs-end', { when: Date.now() + 500 }));
  await wait(2500);
  ok('End alarm lifts blocks without the server', (await rules()) === 0);
  await pop.evaluate((b) => chrome.storage.local.set({ base: b }), B);

  // ---------------------------------------------------------------- revoke from the web
  await refresh();
  await p2.goto(B + '/app/focus'); await p2.waitForSelector('[data-testid=shield-devices]');
  await p2.click('[data-testid=shield-devices] button:has-text("Disconnect")');
  await p2.waitForSelector('[data-testid=shield-devices]', { state: 'detached', timeout: 5000 }).catch(() => {});
  await refresh();
  ok('Revoked browser forgets its token and lifts blocks', (await pop.evaluate(() => chrome.storage.local.get('token').then((x) => x.token))) === null && (await rules()) === 0);
  await pop.reload(); await pop.waitForSelector('#pair:not([hidden])');
  ok('Popup asks to connect again', (await pop.locator('#note').innerText()).includes('disconnected'));
  ok('Revoked token is refused', (await ctx.request.get(B + '/api/shield/state', { headers: { Authorization: `Bearer ${st}` } })).status() === 401);
  q(`update focus_sessions set status='abandoned', ended_at=now() where user_id='${uid}' and status in ('running','paused')`);

  // ---------------------------------------------------------------- phone width and language
  const m = await ctx.newPage(); await m.setViewportSize({ width: 390, height: 844 });
  await m.goto(B + '/app/focus'); await m.waitForSelector('#shield-h');
  ok('Phone: no horizontal scroll on Focus', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  q(`update users set locale='ru' where id='${uid}'`);
  await m.context().addCookies([{ name: 'NEXT_LOCALE', value: 'ru', url: B }]);
  await m.reload(); await m.waitForSelector('#shield-h');
  ok('Russian text', (await m.locator('[data-testid=shield-status]').innerText()).includes('Защита выключена'));
  await m.close();

  ok('No page errors', errs.length === 0, errs.join(' ; '));
  await ctx.close();
  console.log(R.join('\n'));
  const f = R.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${R.length - f} pass, ${f} fail`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); console.log(R.join('\n')); process.exit(1); });
