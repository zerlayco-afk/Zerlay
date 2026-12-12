// Galaxy Rewards steps 4-5: shop, collection, layout editor with autosave, and visits with privacy.
// Purchases are paid once from the ledger (a replayed request returns the same copy), the server refuses
// stale or forged requests, and a galaxy is visible only when its owner allows it.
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

// Captures the next server-action POST the page sends, so the test can replay or alter it.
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
  const A = await signup(b, 'gsa' + id, errs), O = await signup(b, 'gso' + id, errs);
  const p = A.p, uid = A.uid;
  const bal = () => +q(`select xp_balance from users where id='${uid}'`);
  // Test grants are spendable only (no lifetime XP), so they don't trigger level achievements.
  const grant = (n, k) => { q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', ${n}, 'test_grant', 'test:${k}:${id}', false)`); q(`update users set xp_balance = xp_balance + ${n} where id='${uid}'`); };
  const tab = async (pg, name) => { await pg.click(`[role=tab]:has-text("${name}")`); await sleep(300); };
  const card = (pg, item) => pg.locator(`li[data-item="${item}"]`);
  grant(1000, 'a');

  // ---------------------------------------------------------------- shop
  await p.goto(B + '/app/galaxy?view=2d'); await p.waitForLoadState('networkidle');
  await tab(p, 'Shop');
  ok('Shop lists every object that is for sale', (await p.locator('li[data-item]').count()) === 37);
  ok('Higher-galaxy object explains the lock', await card(p, 'planet-tide').locator('button').isDisabled() && (await card(p, 'planet-tide').innerText()).includes('Needs the Beginner Galaxy'));
  ok('No collectibles for sale', (await card(p, 'collect-streak-flame').count()) === 0);
  const cap = captureAction(p);
  await card(p, 'star-ember').locator('button').click(); await p.waitForSelector('text=Ember Star added to your collection');
  const buyReq = await cap;
  ok('Purchase: 120 XP, one copy linked to its ledger row', bal() === 880 && q(`select count(*) || '/' || bool_and(xp_tx_id is not null) from galaxy_inventory where user_id='${uid}' and item_id='star-ember'`) === '1/true', bal() + ' ' + q(`select string_agg(item_id || ':' || source || ':' || coalesce(xp_tx_id::text, '-'), ' ') from galaxy_inventory where user_id='${uid}'`) + ' | ' + q(`select string_agg(reason || ':' || amount, ' ') from xp_transactions where user_id='${uid}'`));
  ok('Ledger row is a non-competitive spend with the client purchase id', /^-120\/false\/gitem:[0-9a-f-]{36}$/.test(q(`select amount || '/' || competitive || '/' || ref_key from xp_transactions where user_id='${uid}' and reason='galaxy_item'`)));
  // The same request again (a retry or a double submit) returns the same copy and charges nothing
  await replay(p, buyReq); await sleep(500);
  ok('Replayed purchase charges once', bal() === 880 && q(`select count(*) from galaxy_inventory where user_id='${uid}'`) === '1' && q(`select count(*) from xp_transactions where user_id='${uid}' and reason='galaxy_item'`) === '1');
  ok('Card shows owned copies', (await card(p, 'star-ember').innerText()).includes('Owned 1/5'));

  // Stale page: enough XP on load, then spent elsewhere before the click
  q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', -780, 'streak_freeze', 'test:spend:${id}', false)`);
  q(`update users set xp_balance = xp_balance - 780 where id='${uid}'`);
  await card(p, 'comet-spark').locator('button').click(); await sleep(1500);
  ok('Server refuses without enough XP', (await p.locator('[role=alert]:has-text("You need 40 more XP")').count()) === 1 && bal() === 100 && q(`select count(*) from galaxy_inventory where user_id='${uid}'`) === '1');
  grant(900, 'b');
  await p.reload(); await p.waitForLoadState('networkidle'); await tab(p, 'Shop');
  await card(p, 'planet-moss').locator('button').click(); await p.waitForSelector('text=Moss Planet added');

  // ---------------------------------------------------------------- collection
  await tab(p, 'Collection');
  ok('Collection counts owned kinds', (await p.locator('[data-testid=collection-count]').innerText()) === '2 of 41 objects');
  ok('Owned objects are highlighted', (await p.locator('li[data-owned=true]').count()) === 2);

  // ---------------------------------------------------------------- arrange: place, drag, resize, autosave
  await tab(p, 'Arrange');
  ok('Tray shows both unplaced objects', (await p.locator('[data-tray]').count()) === 2);
  await p.click('[data-tray="star-ember"]'); await sleep(1800);
  ok('Placing autosaves (version 1)', q(`select jsonb_array_length(placements) || '/' || version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`) === '1/1');
  ok('Status says saved', (await p.locator('[data-testid=save-status]').innerText()) === 'Saved');
  const map = await p.locator('[data-testid=galaxy-map]').boundingBox();
  const star = p.locator('[data-placed="star-ember"]'); const sb = await star.boundingBox();
  await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.mouse.down();
  await p.mouse.move(map.x + map.width * 0.8, map.y + map.height * 0.2, { steps: 8 }); await p.mouse.up(); await sleep(1800);
  const pos = q(`select round((placements->0->>'x')::numeric, 1) || ',' || round((placements->0->>'y')::numeric, 1) || '/' || version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`);
  ok('Drag moves the object and saves', pos === '0.6,-0.6/2', pos);
  await p.click('button:has-text("Bigger")'); await p.click('button:has-text("Turn")'); await sleep(1800);
  ok('Resize and turn saved together (one save)', q(`select (placements->0->>'scale') || '/' || (placements->0->>'rot') || '/' || version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`) === '1.25/45/3');
  await star.focus(); await p.keyboard.press('ArrowLeft'); await sleep(1800);
  ok('Arrow key moves the selected object', q(`select version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`) === '4');
  await p.reload(); await p.waitForLoadState('networkidle'); await tab(p, 'Arrange');
  ok('Layout survives a reload', (await p.locator('[data-placed="star-ember"]').count()) === 1 && (await p.locator('[data-tray]').count()) === 1);
  // 3D preview: same objects, read-only; Flat brings the editor back and editing still saves.
  await p.click('button[data-view="3d"]'); await sleep(400);
  ok('3D preview shows the placed objects', (await p.locator('[data-testid=galaxy-3d] [data-tilt="star-ember"]').count()) === 1 && (await p.locator('[data-testid=galaxy-map]').count()) === 0);
  await p.click('button[data-view="flat"]'); await sleep(300);
  await p.locator('[data-placed="star-ember"]').focus(); await p.keyboard.press('ArrowUp'); await sleep(1800);
  ok('Back to Flat: editing still saves', q(`select version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`) === '5');

  // Stale second tab: its edit must not overwrite newer changes
  const p2 = await A.ctx.newPage(); await p2.goto(B + '/app/galaxy?view=2d'); await p2.waitForLoadState('networkidle'); await tab(p2, 'Arrange');
  await p.click('[data-tray="planet-moss"]'); await sleep(1800);
  await p2.click('[data-placed="star-ember"]'); await p2.click('button:has-text("Smaller")'); await sleep(1800);
  ok('Stale tab is refused with a clear message', (await p2.locator('[role=alert]:has-text("changed in another tab")').count()) === 1);
  ok('Newer layout kept', q(`select jsonb_array_length(placements) || '/' || version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`) === '2/6');
  await p2.close();

  // Forged request: someone else's object in my layout
  const oInst = q(`insert into galaxy_inventory (user_id, item_id, source, ref_key) values ('${O.uid}', 'moon-chalk', 'purchase', 'test:o:${id}') returning id`).split('\n')[0];
  const myInst = q(`select id from galaxy_inventory where user_id='${uid}' and item_id='star-ember'`);
  await p.reload(); await p.waitForLoadState('networkidle'); await tab(p, 'Arrange');
  const capL = captureAction(p);
  await p.click('[data-placed="star-ember"]'); await p.click('button:has-text("Smaller")');
  const saveReq = await capL; await sleep(1500);
  const before = q(`select placements::text || version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`);
  const forged = saveReq.body.replace(myInst, oInst).replace(/,(\d+)\]$/, (_, v) => `,${+v + 1}]`);
  const res = await replay(p, saveReq, forged);
  ok('Server refuses a layout with another user’s object', res.includes('You can only place objects you own') && q(`select placements::text || version from galaxy_layouts where user_id='${uid}' and galaxy_id='starter'`) === before, res.slice(-120));
  const badRes = await replay(p, saveReq, saveReq.body.replace(/"x":-?[\d.]+/, '"x":5').replace(/,(\d+)\]$/, (_, v) => `,${+v + 1}]`));
  ok('Server refuses coordinates outside the galaxy', badRes.includes('couldn’t be saved') || badRes.includes("couldn't be saved"), badRes.slice(-120));

  // ---------------------------------------------------------------- visits and privacy
  const visit = async (pg) => { await pg.goto(B + `/u/${A.uname}/galaxy`); await pg.waitForLoadState('networkidle'); return (await pg.locator('[data-testid=visit-map]').count()) === 1; };
  ok('Off by default: another user can’t visit', !(await visit(O.p)) && (await O.p.locator('[data-testid=galaxy-hidden]').count()) === 1);
  ok('Owner can preview with a note', await visit(p) && (await p.locator('text=Only you can see this page').count()) === 1);
  await p.goto(B + '/app/galaxy?view=2d'); await p.waitForLoadState('networkidle'); await tab(p, 'Arrange');
  await p.check('[data-testid=show-galaxy]'); await sleep(1200);
  ok('Toggle saved', q(`select show_galaxy::text from users where id='${uid}'`) === 'true');
  ok('Public profile + toggle on: visitor sees the layout', await visit(O.p) && (await O.p.locator('[data-placed="star-ember"]').count()) === 1);
  await O.p.click('button[data-view="3d"]'); await sleep(300);
  ok('Visitor can switch to the 3D preview', (await O.p.locator('[data-testid=galaxy-3d] [data-tilt="star-ember"]').count()) === 1);
  const anon = await b.newContext(); const ap = await anon.newPage();
  ok('Logged-out visitor sees it too (public profile)', await visit(ap));
  ok('Visit page is noindex', (await ap.locator('meta[name=robots]').getAttribute('content')).includes('noindex'));
  await O.p.goto(B + `/u/${A.uname}`); ok('Profile links to the galaxy', (await O.p.locator('[data-testid=galaxy-link]').count()) === 1);
  q(`update users set is_public = false where id='${uid}'`);
  ok('Private profile: stranger and logged-out visitor blocked', !(await visit(O.p)) && !(await visit(ap)));
  q(`insert into friendships (requester_id, addressee_id, status) values ('${uid}', '${O.uid}', 'accepted')`);
  ok('Private profile: a friend can visit', await visit(O.p));
  q(`update users set is_demo = true where id='${uid}'`);
  ok('Demo accounts are never visible', (await O.p.goto(B + `/u/${A.uname}/galaxy`)).status() === 404);
  q(`update users set is_demo = false where id='${uid}'`);
  await anon.close();

  ok('Balance equals the ledger', q(`select (xp_balance = (select sum(amount) from xp_transactions where user_id='${uid}'))::text from users where id='${uid}'`) === 'true');
  q(`delete from users where id in ('${uid}', '${O.uid}')`);
  ok('User delete cascades inventory and layouts', q(`select count(*) from galaxy_inventory where user_id in ('${uid}', '${O.uid}')`) === '0' && q(`select count(*) from galaxy_layouts where user_id='${uid}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message); process.exit(1); });
