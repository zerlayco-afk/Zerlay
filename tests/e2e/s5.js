const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s)}`).toString().trim();
const W = async (p, ms) => { await p.waitForTimeout(ms); };
const SECRET = 'sandbox-test-secret-0123456789';
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
const sig = (d, k = SECRET) => crypto.createHash('sha1').update(k + d + k).digest('base64');
const post = (fields, json) => fetch(`${B}/api/payments/sandbox`, json ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields) } : { method: 'POST', body: new URLSearchParams(fields) });
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async () => { const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/404|401|400/.test(m.text()) && errs.push(m.text())); p.on('response', (r) => r.status() >= 500 && errs.push(`HTTP ${r.status()} ${r.url()}`)); return p; };
  const signup = async (uname) => {
    const p = await mk();
    await p.goto(B + '/signup'); await p.fill('#displayName', 'Pay Tester'); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
    await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
    return [p, q(`select id from users where username='${uname}'`)];
  };
  const id = Date.now().toString().slice(-5);
  const [p, uid] = await signup('pay' + id);
  const tier = () => q(`select coalesce((select tier||'/'||status||'/'||provider from subscriptions where user_id='${uid}'),'none')`);
  const buy = async (pp, plan, interval) => {
    await pp.goto(B + '/pricing'); await W(pp, 300);
    await pp.click(`button[aria-pressed]:has-text("${interval === 'month' ? 'Monthly' : 'Annual'}")`);
    await pp.locator('li', { has: pp.locator(`h2:text-is("${plan}")`) }).locator('button').click();
    await pp.waitForURL(/\/pay\/sandbox\//, { timeout: 10000 });
  };

  // pricing in AZN with test-mode label
  await p.goto(B + '/pricing'); await p.click('button:has-text("Monthly")');
  const goldCard = p.locator('li', { has: p.locator('h2:text-is("Gold")') });
  ok('Pricing shows AZN prices', (await goldCard.textContent()).includes('AZN') || (await goldCard.textContent()).includes('₼'), (await goldCard.locator('p').nth(1).textContent()));
  ok('Pricing labels test mode and prepaid terms', (await p.locator('text=Test mode: checkout is simulated').count()) === 1 && (await p.locator('text=don’t renew automatically').count()) === 1);

  // checkout → sandbox page; nothing activates before the notification
  await buy(p, 'Gold', 'month');
  const order1 = p.url().split('/').pop();
  ok('Sandbox page is clearly labelled', (await p.locator('text=TEST MODE · No real money moves').count()) === 1);
  ok('Order stored pending with server-side amount', q(`select status||'/'||amount_minor||'/'||currency from payment_orders where id='${order1}'`) === 'pending/999/AZN');
  await p.goto(`${B}/app/billing?order=${order1}`);
  ok('Redirect alone does not activate (still Free)', ['none','free/active/none'].includes(tier()) && (await p.locator('text=Waiting for the payment provider').count()) === 1);

  // forged notifications
  const forgedData = enc({ order_id: order1, status: 'success', transaction: 'evil1', amount: '9.99', currency: 'AZN' });
  let r = await post({ data: forgedData, signature: sig(forgedData, 'wrong-key-wrong-key') });
  ok('Bad signature rejected (400)', r.status === 400 && ['none','free/active/none'].includes(tier()));
  ok('Rejected notification is logged unverified', q(`select count(*) from payment_events where verified = false and detail->>'reason' = 'bad signature'`) !== '0');
  const cheap = enc({ order_id: order1, status: 'success', transaction: 'cheap1', amount: '0.01', currency: 'AZN' });
  r = await post({ data: cheap, signature: sig(cheap) });
  ok('Signed but wrong amount rejected', r.status === 400 && ['none','free/active/none'].includes(tier()) && q(`select status from payment_orders where id='${order1}'`) === 'pending');
  const usd = enc({ order_id: order1, status: 'success', transaction: 'usd1', amount: '9.99', currency: 'USD' });
  r = await post({ data: usd, signature: sig(usd) }, true);
  ok('Signed but wrong currency rejected (JSON body)', r.status === 400 && ['none','free/active/none'].includes(tier()));
  const unknown = enc({ order_id: crypto.randomUUID(), status: 'success', transaction: 'unk1', amount: '9.99', currency: 'AZN' });
  r = await post({ data: unknown, signature: sig(unknown) });
  ok('Unknown order rejected', r.status === 400);

  // pay through the simulator
  await p.goto(`${B}/pay/sandbox/${order1}`); await p.click('button:has-text("Simulate successful payment")'); await p.waitForURL(/\/app\/billing\?order=/); await W(p, 500);
  ok('Successful payment activates Gold (prepaid)', tier() === 'gold/active/sandbox');
  ok('Billing confirms from DB', (await p.locator('text=Payment confirmed by Test mode').count()) === 1 && (await p.locator('dd', { hasText: 'Prepaid' }).count()) >= 1);
  const end1 = q(`select current_period_end from subscriptions where user_id='${uid}'`);
  ok('Period is one month', [28, 29, 30, 31].includes(days(new Date().toISOString(), end1)), end1);
  ok('Payment row with masked card only', q(`select status||'/'||amount_cents||'/'||card_mask from payments where order_id='${order1}'`) === 'paid/999/4169********0000');
  ok('User notified', q(`select count(*) from notifications where user_id='${uid}' and title like 'Your Gold plan is active%'`) === '1');
  ok('Gold features unlocked', await (async () => { await p.goto(B + '/app/coach'); await p.click('button:has-text("Weekly review")'); await W(p, 1500); return (await p.locator('text=Weekly review needs a higher plan').count()) === 0; })());

  // replay of the real notification
  const ev = q(`select event_key from payment_events where order_id='${order1}' and outcome='activated'`);
  const replay = enc({ order_id: order1, status: 'success', transaction: ev, amount: '9.99', currency: 'AZN' });
  r = await post({ data: replay, signature: sig(replay) });
  ok('Replayed notification is a no-op', r.status === 200 && (await r.json()).outcome === 'duplicate' && q(`select count(*) from payments where order_id='${order1}'`) === '1');
  const late = enc({ order_id: order1, status: 'success', transaction: 'another-tx', amount: '9.99', currency: 'AZN' });
  r = await post({ data: late, signature: sig(late) });
  ok('Second transaction for a paid order is ignored', r.status === 200 && q(`select count(*) from payments where order_id='${order1}'`) === '1');

  // extend: same plan adds a month after the end date
  await buy(p, 'Gold', 'month'); const order2 = p.url().split('/').pop();
  await p.click('button:has-text("Simulate successful payment")'); await p.waitForURL(/\/app\/billing/); await W(p, 500);
  const end2 = q(`select current_period_end from subscriptions where user_id='${uid}'`);
  ok('Buying the same plan extends from the end date', [28, 29, 30, 31].includes(days(end1, end2)), `${end1} → ${end2}`);

  // downgrade blocked
  await p.goto(B + '/pricing'); await p.click('button:has-text("Monthly")');
  await p.locator('li', { has: p.locator('h2:text-is("Silver")') }).locator('button').click(); await W(p, 1500);
  ok('Downgrade blocked while higher plan active', (await p.locator('text=You can switch to a lower plan after it ends').count()) === 1);

  // declined card
  await buy(p, 'Diamond', 'month'); const order3 = p.url().split('/').pop();
  await p.click('button:has-text("Simulate declined card")'); await p.waitForURL(/\/app\/billing/); await W(p, 500);
  ok('Declined payment: order failed, plan unchanged', q(`select status from payment_orders where id='${order3}'`) === 'failed' && tier() === 'gold/active/sandbox');
  ok('Declined payment shown to user', (await p.locator('text=The payment didn’t go through').count()) === 1 && (await p.locator('li', { hasText: 'Diamond' }).locator('text=failed').count()) >= 1);
  await p.goto(`${B}/pay/sandbox/${order3}`);
  ok('Finished order cannot be paid again', (await p.locator('text=This order is failed').count()) === 1);

  // another user cannot see or pay my order
  const [p2] = await signup('pay2' + id);
  const resp = await p2.goto(`${B}/pay/sandbox/${order1}`);
  ok("Other users can't open someone else's order", resp.status() === 404);

  // upgrade carries over unused time
  const [p3, uid3] = await signup('pay3' + id);
  await buy(p3, 'Silver', 'month'); await p3.click('button:has-text("Simulate successful payment")'); await p3.waitForURL(/\/app\/billing/);
  await buy(p3, 'Gold', 'month'); await p3.click('button:has-text("Simulate successful payment")'); await p3.waitForURL(/\/app\/billing/); await W(p3, 400);
  const end3 = q(`select current_period_end from subscriptions where user_id='${uid3}'`);
  const d3 = days(new Date().toISOString(), end3);
  ok('Upgrade converts unused time (~month + half month)', q(`select tier from subscriptions where user_id='${uid3}'`) === 'gold' && d3 >= 43 && d3 <= 47, `${d3} days`);

  // admin: providers, revenue, refunds
  const ad = await mk();
  await ad.goto(B + '/login'); await ad.fill('#email', 'admin@zerlay.test'); await ad.fill('#password', 'Str0ng pass!'); await ad.click('button[type=submit]'); await ad.waitForURL(/\/app|onboarding/);
  await ad.goto(B + '/admin?tab=payments');
  ok('Admin sees provider status (Epoint not configured, PASHA unavailable)', (await ad.locator('text=EPOINT_PUBLIC_KEY and EPOINT_PRIVATE_KEY are issued after merchant onboarding').count()) === 1 && (await ad.locator('text=PASHA Bank issues integration details').count()) === 1);
  ok('Admin sees revenue from verified payments', (await ad.locator('li', { hasText: 'sandbox (test)' }).count()) === 1);
  ok('Notification log shows rejections', (await ad.locator('text=bad signature').count()) >= 1 && (await ad.locator('text=amount or currency mismatch').count()) >= 1);
  await ad.locator('li', { hasText: `@pay${id}` }).filter({ has: ad.locator('text="Paid"') }).first().locator('button:has-text("Refund")').click();
  await ad.click('dialog button:has-text("Refund") >> nth=-1'); await W(ad, 1500);
  const refunded = q(`select id from payment_orders where user_id='${uid}' and status='refunded'`);
  ok('Refund marks order refunded', refunded === order2 || refunded === order1, refunded);
  const end4 = q(`select current_period_end from subscriptions where user_id='${uid}'`);
  ok('Refund removes the granted period', Math.abs(Date.parse(end4) - Date.parse(end1)) < 2000 && tier() === 'gold/active/sandbox', `${end4} vs ${end1}`);
  await ad.goto(B + '/admin?tab=payments');
  await ad.locator('li', { hasText: `@pay${id}` }).filter({ has: ad.locator('text="Paid"') }).first().locator('button:has-text("Refund")').click();
  await ad.click('dialog button:has-text("Refund") >> nth=-1'); await W(ad, 1500);
  ok('Refunding the last paid period ends access', tier() === 'gold/expired/sandbox');
  ok('Refunds recorded and audited', q(`select count(*) from payments where user_id='${uid}' and kind='refund'`) === '2' && q(`select count(*) from admin_audit where action='refund_order'`) !== '0');
  await p.goto(B + '/app/billing');
  ok('User back on Free after refund, history shows refunds', (await p.locator('text=Free plan').count()) >= 1 && (await p.locator('li', { hasText: 'Refund' }).count()) === 2);

  // no secrets or card fields in the browser bundle / DB
  ok('No card number/CVV columns in DB', q("select count(*) from information_schema.columns where table_schema='public' and (column_name ilike '%cvv%' or column_name ilike '%cvc%' or column_name ilike 'card_number%' or column_name ilike 'pan')") === '0');
  console.log(R.join('\n')); console.log('ERRORS', errs); await b.close();
})();
