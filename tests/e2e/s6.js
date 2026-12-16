const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, " "))}`).toString().trim();
const W = async (p, ms) => { await p.waitForTimeout(ms); for (let i = 0; i < 3; i++) { if (await p.locator('#lvl-title').count()) { await p.click('button:has-text("Keep going")').catch(() => {}); await p.waitForTimeout(300); } else break; } };
const CRON = 'cron-test-secret-0123456789';
const cron = (auth, qs = '') => fetch(`${B}/api/cron/daily${qs}`, { headers: auth ? { authorization: auth } : {} });

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const mk = async (vp = { width: 1280, height: 900 }) => { const c = await b.newContext({ viewport: vp }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/404|401|400/.test(m.text()) && errs.push(m.text())); p.on('response', (r) => r.status() >= 500 && !r.url().includes('/api/cron') && errs.push(`HTTP ${r.status()} ${r.url()}`)); return p; };
  const signup = async (uname) => {
    const p = await mk();
    await p.goto(B + '/signup'); await p.fill('#displayName', 'Ops ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
    await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
    return [p, q(`select id from users where username='${uname}'`)];
  };
  const id = Date.now().toString().slice(-5);

  // ---------- landing
  const l = await mk();
  await l.goto(B + '/');
  ok('Hero shows brand line and positioning', (await l.locator('text=ZERO DELAY. REAL PROGRESS.').count()) >= 1 && (await l.locator('#home >> text=Other apps help you plan. ZERLAY helps you execute.').count()) === 1);
  ok('No pre-launch "roadmap" claims remain', (await l.locator('text=On the roadmap').count()) === 0 && (await l.locator('text=No features are publicly available yet').count()) === 0);
  ok('Feature badges reflect plans', (await l.locator('text=In the Free plan').count()) >= 6 && (await l.locator('#features >> text=Gold and Diamond').count()) >= 1);
  ok('Final CTA links to signup and pricing', (await l.locator('#early-access a[href="/signup"]').count()) === 1 && (await l.locator('#early-access a[href="/pricing?lang=en"]').count()) === 1);
  // Pricing follows the landing page's language (?lang=), and plain /pricing keeps it through the cookie.
  for (const [lang, h1, free, eng] of [['ru', 'Без промедлений. Реальный прогресс.', 'Бесплатный', 'Basic task management'], ['az', 'Ləngimədən. Real irəliləyiş.', 'Pulsuz', 'Basic task management']]) {
    const pp = await mk({ width: 390, height: 844 });
    await pp.goto(B + `/pricing?lang=${lang}`); await pp.waitForLoadState('networkidle');
    const ok1 = (await pp.locator('h1').innerText()) === h1 && (await pp.locator(`h2:text-is("${free}")`).count()) === 1 && (await pp.locator(`text=${eng}`).count()) === 0 && (await pp.locator(`main[lang=${lang}]`).count()) === 1;
    const sw = await pp.evaluate(() => document.documentElement.scrollWidth);
    await pp.goto(B + '/pricing'); await pp.waitForLoadState('networkidle');
    ok(`Pricing in ${lang}: translated, no sideways scroll at 390, cookie keeps the language`, ok1 && sw <= 390 && (await pp.locator('h1').innerText()) === h1, sw);
    await pp.context().close();
  }
  ok('FAQ answers paid-plan status honestly', (await l.locator('text=Can I buy a paid plan today?').count()) === 1);
  const m = await mk({ width: 390, height: 844 }); await m.goto(B + '/');
  ok('Landing has no horizontal scroll on phones', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  // ---------- cron auth
  let r = await cron(null);
  ok('Cron without token → 401', r.status === 401);
  r = await cron('Bearer wrong-wrong-wrong-wrong-xx');
  ok('Cron with wrong token → 401', r.status === 401);

  // ---------- cron effects
  const [p, uid] = await signup('ops' + id);
  q(`insert into subscriptions (user_id, tier, status, billing_interval, provider, current_period_end, cancel_at_period_end) values ('${uid}', 'gold', 'active', 'month', 'sandbox', now() + interval '2 days', true)
     on conflict (user_id) do update set tier='gold', status='active', billing_interval='month', provider='sandbox', current_period_end = now() + interval '2 days', renewal_reminded_for = null`);
  const [, uid2] = await signup('opsb' + id);
  q(`insert into subscriptions (user_id, tier, status, billing_interval, provider, current_period_end, cancel_at_period_end) values ('${uid2}', 'silver', 'active', 'month', 'epoint', now() - interval '1 hour', true)
     on conflict (user_id) do update set tier='silver', status='active', provider='epoint', current_period_end = now() - interval '1 hour'`);
  q(`insert into payment_orders (user_id, provider, tier, billing_interval, amount_minor, currency, created_at) values ('${uid}', 'sandbox', 'gold', 'month', 999, 'AZN', now() - interval '2 days')`);
  q(`insert into tasks (user_id, title, due_date) values ('${uid}', 'Overdue thing', current_date - 2)`);
  q(`update users set last_active_day = current_date where id = '${uid}'`);
  r = await cron(`Bearer ${CRON}`);
  const j = await r.json();
  ok('Cron with token runs all jobs', r.status === 200 && j.ok === true, JSON.stringify(j.summary));
  ok('Renewal reminder sent once per period', q(`select count(*) from notifications where user_id='${uid}' and title like 'Your Gold plan ends on%'`) === '1' && q(`select renewal_reminded_for is not null from subscriptions where user_id='${uid}'`) === 't');
  ok('Ended prepaid plan expired + notified', q(`select status from subscriptions where user_id='${uid2}'`) === 'expired' && q(`select count(*) from notifications where user_id='${uid2}' and title='Your plan has ended'`) === '1');
  ok('Stale pending order expired', q(`select count(*) from payment_orders where user_id='${uid}' and status='expired'`) === '1');
  ok('Overdue reminder created by cron', q(`select count(*) from notifications where user_id='${uid}' and type='task_reminder'`) === '1');
  ok('Weekly email honestly skipped without email provider', JSON.stringify(j.summary.weeklyEmails).includes('not Monday') || JSON.stringify(j.summary.weeklyEmails).includes('not configured'));
  r = await cron(`Bearer ${CRON}`, '?weekly=force'); const j2 = await r.json();
  ok('Second run: no duplicate reminders', q(`select count(*) from notifications where user_id='${uid}' and title like 'Your Gold plan ends on%'`) === '1' && q(`select count(*) from notifications where user_id='${uid}' and type='task_reminder'`) === '1');
  ok('Forced weekly email reports missing provider', JSON.stringify(j2.summary.weeklyEmails).includes('RESEND_API_KEY'));
  ok('Cron runs logged', Number(q('select count(*) from cron_runs where ok')) >= 2);

  // ---------- analytics
  await p.goto(B + '/app/tasks'); await p.fill('input[placeholder^="Add a task"]', 'Analytics task'); await p.keyboard.press('Enter'); await W(p, 900);
  await p.click('button[aria-label="Complete “Analytics task”"]'); await W(p, 1500);
  await p.goto(B + '/app/analytics');
  ok('Analytics: XP per day chart', (await p.locator('h2:has-text("XP per day"), h3:has-text("XP per day")').count()) + (await p.locator('text=XP per day').count()) >= 1);
  ok('Analytics: project progress + calendar', (await p.locator('text=Project progress').count()) === 1 && (await p.locator('text=Activity calendar').count()) === 1);
  ok('Gold sees monthly report (plan from the prepaid sub)', (await p.locator('text=Monthly report').count()) >= 1 && (await p.locator('text=Projects finished').count()) === 1);
  const [f] = await signup('opsf' + id);
  await f.goto(B + '/app/analytics');
  ok('Free: monthly report locked', (await f.locator('text=Projects finished').count()) === 0 && (await f.locator('text=Included with Silver').count()) >= 1);

  // ---------- data isolation
  const pid = q(`insert into projects (user_id, name) values ('${uid}', 'Secret project') returning id`).split('\n')[0];
  const tid = q(`select id from tasks where user_id='${uid}' and title='Overdue thing'`);
  let resp = await f.goto(`${B}/app/projects/${pid}`); ok("Other user's project → 404", resp.status() === 404);
  resp = await f.goto(`${B}/app/execute/${tid}`); ok("Other user's task in Execution Mode → 404", resp.status() === 404);
  await f.goto(B + '/app/tasks?view=all'); ok("Other user's tasks not listed", (await f.locator('text=Overdue thing').count()) === 0);
  resp = await f.goto(B + '/admin'); ok('Non-admin cannot open admin', resp.status() === 404 || !f.url().includes('/admin'), f.url());

  // ---------- admin monitoring
  const ad = await mk();
  await ad.goto(B + '/login'); await ad.fill('#email', 'admin@zerlay.test'); await ad.fill('#password', 'Str0ng pass!'); await ad.click('button[type=submit]'); await ad.waitForURL(/\/app|onboarding/);
  await ad.goto(B + '/admin');
  ok('Admin overview: engagement, retention, feature usage, revenue', (await ad.locator('text=Monthly active (MAU)').count()) === 1 && (await ad.locator('text=Week-1 retention').count()) === 1 && (await ad.locator('text=Feature usage').count()) === 1 && (await ad.locator('text=Revenue (30 days)').count()) === 1);
  ok('Admin overview: cron + checkout status', (await ad.locator('li', { hasText: 'Daily jobs' }).locator('text=/^OK ·/').count()) === 1 && (await ad.locator('li', { hasText: 'Checkout' }).locator('text=Test mode (sandbox)').count()) === 1);
  await ad.goto(B + '/admin?tab=ai');
  const reqs = q("select count(*) from ai_requests where created_at > now() - interval '30 days'");
  ok('Admin AI tab shows request totals', (await ad.locator('text=Requests (30 days)').locator('xpath=..').textContent()).includes(reqs), reqs);
  ok('Admin AI tab notes offline planner', (await ad.locator('text=No AI key is set (ANTHROPIC_API_KEY or GEMINI_API_KEY)').count()) === 1);

  // ---------- secrets never reach the browser
  const html = await (await fetch(B + '/pricing')).text();
  const chunks = [...html.matchAll(/\/_next\/static\/[^"']+\.js/g)].map((x) => x[0]);
  let leak = '';
  for (const c of [...new Set(chunks)]) { const t = await (await fetch(B + c)).text(); for (const s of ['sandbox-test-secret', 'cron-test-secret', 'whsec_testsecret', 'sk_test_dummy', 'EPOINT_PRIVATE_KEY']) if (t.includes(s)) leak += `${s} in ${c} `; }
  ok('No secrets in client bundles', leak === '', leak || `${chunks.length} chunks checked`);
  console.log(R.join('\n')); console.log('ERRORS', errs); await b.close();
})();
