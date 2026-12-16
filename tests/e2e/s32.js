// 6-month prepaid plans and the 20% student discount (only for active members of a teacher's class).
// Runs on the sandbox payment provider (:3100); no real money, no real card.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async (w = 1280) => { const c = await b.newContext({ viewport: { width: w, height: 900 } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message.slice(0, 100))); p.on('response', (r) => r.status() >= 500 && errs.push(`HTTP ${r.status()} ${r.url()}`)); return p; };
  const signup = async (uname, type = 'student') => {
    const p = await mk();
    await p.goto(B + '/signup'); await p.fill('#displayName', 'Price Tester'); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
    await p.check(`input[name=accountType][value=${type}]`);
    await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
    return [p, q(`select id from users where username='${uname}'`)];
  };
  const card = (p, plan) => p.locator('li', { has: p.locator(`h2:text-is("${plan}")`) });
  const pick = async (p, label) => { await p.goto(B + '/pricing'); await p.waitForLoadState('networkidle'); await p.click(`button[aria-pressed]:has-text("${label}")`); };
  const buy = async (p, plan, label) => {
    await pick(p, label);
    await card(p, plan).locator('button').click();
    await p.waitForURL(/\/pay\/sandbox\//, { timeout: 10000 });
    return p.url().split('/').pop();
  };
  const pay = async (p) => { await p.click('button:has-text("Simulate successful payment")'); await p.waitForURL(/\/app\/billing/); await sleep(500); };
  const newClass = (teacher, id) => q(`insert into classes (teacher_id, name, code) values ('${teacher}', 'Class ${id}', lpad((floor(random() * 1000000))::int::text, 6, '0')) returning id`).split('\n')[0];

  const id = Date.now().toString().slice(-5);
  try {
    const [, tid] = await signup('prt' + id, 'teacher');
    const cls = newClass(tid, id);

    // ---------------------------------------------------------------- no class: full price, 6 months
    const [p, uid] = await signup('prn' + id);
    await pick(p, '6 months');
    const gold = await card(p, 'Gold').innerText();
    ok('6 months: Gold costs 47.99 AZN', /47[.,]99/.test(gold) && gold.includes('/ 6 months'), gold.split('\n').slice(0, 5).join(' | '));
    ok('6 months: per-month price and saving shown', /\b8([.,]00)?\/mo · save 20%/.test(gold), gold.match(/[^\n]*\/mo[^\n]*/)?.[0]);
    ok('6 months: Silver 23.99 and Diamond 94.99', /23[.,]99/.test(await card(p, 'Silver').innerText()) && /94[.,]99/.test(await card(p, 'Diamond').innerText()));
    ok('Not in a class: no student price, offer explained', (await p.locator('text=You’re in a teacher’s class').count()) === 0 && (await p.locator('text=Students in a teacher’s class on ZERLAY get 20% off').count()) === 1 && (await p.locator('li s').count()) === 0);
    const o1 = await buy(p, 'Gold', '6 months');
    ok('Order: full price, 6-month interval', q(`select amount_minor || ' ' || billing_interval || ' ' || currency from payment_orders where id='${o1}'`) === '4799 half_year AZN');
    ok('Sandbox page names 6 months', (await p.locator('dd', { hasText: '6 months' }).count()) === 1);
    await pay(p);
    const end1 = q(`select current_period_end from subscriptions where user_id='${uid}'`);
    ok('Paid: Gold active for about 6 months', q(`select tier || ' ' || billing_interval from subscriptions where user_id='${uid}'`) === 'gold half_year' && days(new Date().toISOString(), end1) >= 181 && days(new Date().toISOString(), end1) <= 184, `${days(new Date().toISOString(), end1)} days`);
    ok('Billing page: price per 6 months', (await p.locator('text=/47[.,]99.*per 6 months, prepaid/').count()) >= 1);
    ok('Payment description says 6 months', q(`select description from payments where order_id='${o1}'`) === 'ZERLAY Gold · 6 months');

    // ---------------------------------------------------------------- pending member: still full price
    const [ps, sid] = await signup('prs' + id);
    q(`insert into class_members (class_id, user_id, status) values ('${cls}', '${sid}', 'pending')`);
    await pick(ps, '6 months');
    ok('Pending class request: no discount yet', (await ps.locator('li s').count()) === 0 && /47[.,]99/.test(await card(ps, 'Gold').innerText()));

    // ---------------------------------------------------------------- active member: 20% off, charged by the server
    q(`update class_members set status = 'active' where class_id='${cls}' and user_id='${sid}'`);
    await pick(ps, '6 months');
    const sg = await card(ps, 'Gold').innerText();
    ok('Class member: banner says 20% off', (await ps.locator('text=You’re in a teacher’s class on ZERLAY, so you get 20% off').count()) === 1);
    ok('Class member: Gold 6 months 38.39 with 47.99 crossed out', /38[.,]39/.test(sg) && (await card(ps, 'Gold').locator('s', { hasText: /47[.,]99/ }).count()) === 1, sg.split('\n').slice(0, 5).join(' | '));
    const o2 = await buy(ps, 'Gold', '6 months');
    ok('Order: discounted amount stored by the server', q(`select amount_minor || ' ' || billing_interval from payment_orders where id='${o2}'`) === '3839 half_year');
    await pay(ps);
    ok('Paid discounted order activates Gold', q(`select tier || ' ' || status from subscriptions where user_id='${sid}'`) === 'gold active' && q(`select amount_cents from payments where order_id='${o2}'`) === '3839');
    ok('Billing shows what was paid (38.39)', (await ps.locator('text=/38[.,]39.*per 6 months, prepaid/').count()) >= 1);
    await pick(ps, 'Monthly');
    ok('Class member: Silver monthly 3.99 (4.99 − 20%)', /3[.,]99/.test(await card(ps, 'Silver').innerText()));
    const o3 = await buy(ps, 'Diamond', 'Annual');
    ok('Class member: Diamond yearly 135.99 charged', q(`select amount_minor from payment_orders where id='${o3}'`) === '13599');

    // ---------------------------------------------------------------- archived class, own class: no discount
    q(`update classes set archived_at = now() where id='${cls}'`);
    await pick(ps, '6 months');
    ok('Archived class: discount gone', (await ps.locator('li s').count()) === 0 && /47[.,]99/.test(await card(ps, 'Gold').innerText()));
    q(`update classes set archived_at = null where id='${cls}'`);
    const own = newClass(sid, id + 'b'); q(`insert into class_members (class_id, user_id, status) values ('${own}', '${sid}', 'active')`);
    q(`delete from class_members where class_id='${cls}' and user_id='${sid}'`);
    await pick(ps, '6 months');
    ok('Own class does not count', (await ps.locator('li s').count()) === 0);

    // ---------------------------------------------------------------- back in the class: discount back
    q(`insert into class_members (class_id, user_id, status) values ('${cls}', '${sid}', 'active')`);
    const o4 = await buy(ps, 'Diamond', '6 months');
    ok('Back in the class: Diamond 6 months 75.99 (94.99 − 20%)', q(`select amount_minor from payment_orders where id='${o4}'`) === '7599');

    // ---------------------------------------------------------------- phone: three period buttons fit
    for (const loc of ['en', 'ru', 'az']) {
      const m = await mk(390); await m.context().addCookies([{ name: 'NEXT_LOCALE', value: loc, url: B }]);
      await m.goto(B + '/pricing'); await m.waitForLoadState('networkidle');
      const grp = m.locator('[role=group]', { hasText: '6' }).first(); const g = await grp.boundingBox();
      const sw = await m.evaluate(() => document.documentElement.scrollWidth);
      ok(`Phone (${loc}): period buttons fit, no sideways scroll`, g && g.x >= 0 && g.x + g.width <= 390 && sw <= 390, `${Math.round(g?.x)}+${Math.round(g?.width)} sw ${sw}`);
      if (process.env.SHOT) { await grp.locator('button').nth(1).click(); await sleep(300); await m.screenshot({ path: `${process.env.SHOT}/pricing-6m-${loc}.png` }); }
      await m.context().close();
    }
    ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  } catch (e) { ok('suite ran without exceptions', false, e.message.slice(0, 200)); }
  await b.close();
  console.log(R.join('\n'));
  console.log(`\n${R.filter((x) => x.startsWith('PASS')).length} pass, ${R.filter((x) => x.startsWith('FAIL')).length} fail`);
  process.exit(0);
})();
