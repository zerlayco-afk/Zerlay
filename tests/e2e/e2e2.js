const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => { R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`); };
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s)}`).toString().trim();
const W = (p, ms) => p.waitForTimeout(ms);
const errs = [];

async function newUser(b, name, user, email, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(`${user} pageerror ${e.message.slice(0, 160)}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource.*(404|401)/.test(m.text())) errs.push(`${user} console ${m.text().slice(0, 160)}`); });
  p.on('response', (r) => { if (r.status() >= 500) errs.push(`${user} HTTP ${r.status()} ${r.url()}`); });
  await p.goto(B + '/signup');
  await p.fill('#displayName', name); await p.fill('#username', user); await p.fill('#email', email); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/, { timeout: 15000 }); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/, { timeout: 15000 }); await W(p, 600);
  return p;
}
const xpOf = async (p) => Number((await p.locator('header a[title="XP balance"]').textContent()).replace(/\D/g, ''));
async function addToday(p, title) { await p.fill('input[placeholder^="Add a task for today"]', title); await p.keyboard.press('Enter'); await W(p, 900); }
let levelUps = 0;
async function complete(p, title) { await p.click(`button[aria-label="Complete “${title}”"]`); await W(p, 1500); if (await p.locator('#lvl-title').count()) { levelUps++; await p.click('button:has-text("Keep going")'); await W(p, 300); } }

(async () => {
  const b = await chromium.launch();
  // ---------------------------------------------------------------- user A
  const a = await newUser(b, 'Alex Rivera', 'alex', 'alex@zerlay.test');
  ok('Signup (after onboarding skip) lands on dashboard', /\/app(\?|$)/.test(a.url()), a.url());
  ok('New user starts at 0 XP, level 1', (await xpOf(a)) === 0 && (await a.locator('text=Level 1 · Beginner').count()) > 0);
  const uidA = q("select id from users where username='alex'");
  ok('Free subscription row created', q(`select tier from subscriptions where user_id='${uidA}'`) === 'free');

  // difficult task via editor
  await a.goto(B + '/app/tasks'); await a.click('button:has-text("New task")'); await W(a, 300);
  await a.fill('#t-title', 'Finish essay draft'); await a.selectOption('#t-diff', 'difficult'); await a.selectOption('#t-prio', 'high');
  await a.fill('#t-due', q("select (now() at time zone 'UTC')::date::text"));
  await a.fill('input[aria-label="New subtask"]', 'Write intro'); await a.click('button:has-text("Add") >> nth=-1');
  await a.click('button[type=submit]:has-text("Create task")'); await W(a, 1200);
  ok('Task editor creates task with subtask', q("select count(*) from tasks where title='Write intro' and parent_id is not null") === '1');
  await complete(a, 'Finish essay draft');
  ok('Completing a task pays no XP (only the First Task achievement: 10)', (await xpOf(a)) === 10 && q(`select count(*) from xp_transactions where user_id='${uidA}' and reason='task_complete'`) === '0', await xpOf(a));
  ok('Subtask completion gives no XP', (await (async () => { const sid = q("select id from tasks where title='Write intro'"); return q(`select count(*) from xp_transactions where ref_key='task:${sid}'`); })()) === '0');

  // 10 tasks -> Getting Started + daily bonus + level up
  await a.goto(B + '/app');
  for (let i = 1; i <= 9; i++) await addToday(a, `Quick task ${i}`);
  await a.goto(B + '/app/tasks?view=today'); await W(a, 500);
  for (let i = 1; i <= 9; i++) await complete(a, `Quick task ${i}`);
  await W(a, 800);
  const xpA = await xpOf(a);
  // tasks pay nothing: First Task 10 + Getting Started 30 + daily bonus 50 + Perfect Day 40 = 130
  ok('XP after 10 tasks: bonuses and achievements only', xpA === 130, xpA);
  ok('Daily bonus granted exactly once', q(`select count(*) from xp_transactions where user_id='${uidA}' and reason='daily_bonus'`) === '1');
  ok('Achievements unlocked automatically', q(`select string_agg(achievement_id, ',' order by achievement_id) from user_achievements where user_id='${uidA}'`) === 'first-step,getting-started,perfect-day');
  ok('Level-up celebration shown (level 2)', levelUps === 1 && (await a.locator('text=Level 2 · Starter').count()) > 0, levelUps);
  ok('Streak started', q(`select current_streak from users where id='${uidA}'`) === '1');

  // anti-exploit: reopen + complete again yields nothing
  const before = await xpOf(a);
  await a.click('button[aria-label="Reopen “Quick task 1”"]'); await W(a, 1000); await complete(a, 'Quick task 1');
  ok('Re-completing a task gives no XP', (await xpOf(a)) === before);
  ok('No negative balances possible (DB constraint)', (() => { try { q(`update users set xp_balance = -1 where id='${uidA}'`); return false; } catch { return true; } })());

  // ---------------------------------------------------------------- store
  await a.goto(B + '/app/store?cat=rewards'); await W(a, 500);
  const titleCard = a.locator('article', { hasText: 'Title: Early Bird' });
  await titleCard.locator('button:has-text("Unlock")').click(); await W(a, 300);
  // double click the confirm button quickly
  await W(a, 400);
  await a.evaluate(() => { const btn = [...document.querySelectorAll('dialog button')].find((x) => x.textContent.includes('Unlock for 100 XP')); btn.click(); btn.click(); });
  await W(a, 2000);
  ok('Purchase deducts XP once (double-click safe)', q(`select count(*) from purchases where user_id='${uidA}'`) === '1' && (await xpOf(a)) === before - 100, await xpOf(a));
  await titleCard.locator('button:has-text("Equip")').click(); await W(a, 1200);
  ok('Equip item', q(`select item_id from equipped_items where user_id='${uidA}' and slot='title'`) === 'title-early-bird');
  ok('Expensive item shows XP shortfall', (await a.locator('article', { hasText: 'Crown avatar' }).locator('text="Level 4"').count()) === 1);
  ok('Plan exclusive not buyable (Upgrade link)', (await a.goto(B + '/app/store?cat=other&tab=plan').then(() => W(a, 300)).then(() => a.locator('article', { hasText: 'Aurum accent' }).locator('a:has-text("Upgrade")').count())) === 1);
  ok('Leaderboard XP excludes purchase', q(`select coalesce(sum(amount),0) from xp_transactions where user_id='${uidA}' and competitive and amount>0`) === '130');

  // ---------------------------------------------------------------- challenges
  await a.goto(B + '/app/challenges');
  await a.locator('article', { hasText: '20 Tasks This Week' }).locator('button:has-text("Join")').click(); await W(a, 1500);
  await a.locator('article', { hasText: '7 Days of Consistency' }).locator('button:has-text("Join")').click(); await W(a, 1500);
  ok('Join challenges', q(`select count(*) from challenge_participants where user_id='${uidA}' and status='active'`) === '2');
  ok('Challenge progress from real data', q(`select string_agg(progress::text, ',' order by progress) from challenge_participants where user_id='${uidA}'`) === '1,10');
  ok('Premium challenge locked for Free', (await a.locator('article', { hasText: 'Marathon Month' }).locator('a:has-text("Upgrade")').count()) === 1);

  // ---------------------------------------------------------------- focus
  await a.goto(B + '/app/focus'); await W(a, 500);
  await a.click('button[aria-pressed] >> text=15 min').catch(() => {});
  await a.getByLabel('Custom minutes').fill('1'); await a.click('button:has-text("Start focus")'); await W(a, 1500);
  ok('Focus session running (server-side)', q(`select status from focus_sessions where user_id='${uidA}' order by started_at desc limit 1`) === 'running');
  await a.click('button:has-text("Pause")'); await W(a, 1200);
  ok('Pause stored', q(`select status from focus_sessions where user_id='${uidA}' order by started_at desc limit 1`) === 'paused');
  await a.click('button:has-text("Resume")'); await W(a, 64000);
  ok('Timer completes itself at zero', q(`select status||'/'||verified from focus_sessions where user_id='${uidA}' order by started_at desc limit 1`) === 'completed/true' && (await a.locator('#focus-done-title').count()) === 1);
  const fs = q(`select actual_sec from focus_sessions where user_id='${uidA}' order by started_at desc limit 1`);
  ok('Focus time measured on server, capped at the timer', Number(fs) >= 58 && Number(fs) <= 60, fs);
  ok('Sessions under the first tier (10 min) pay no XP', q(`select count(*) from xp_transactions where user_id='${uidA}' and reason like '%focus%'`) === '0' && (await a.locator('text=Sessions of 10 minutes or more earn XP').count()) === 1);
  await a.click('button:has-text("Continue")'); await W(a, 300);

  // ---------------------------------------------------------------- coach (offline planner)
  await a.goto(B + '/app/coach'); await W(a, 400);
  await a.fill('#coach-input', 'I need to prepare for IELTS, study German, finish homework, and work on my startup');
  await a.click('button[aria-label="Send"]'); await W(a, 2500);
  ok('Coach replies (offline planner labelled)', (await a.locator('text=ZERLAY planner').count()) > 0 && (await a.locator('text=Built-in planner: replies are worked out from your real tasks').count()) === 1);
  const addBtn = a.locator('button:has-text("to my list")').first();
  ok('Coach proposes tasks', (await addBtn.count()) === 1);
  await addBtn.click(); await W(a, 1500);
  ok('Accepting plan creates tasks with steps', Number(q(`select count(*) from tasks where user_id='${uidA}' and description='Planned with the ZERLAY coach.'`)) >= 3);
  await addBtn.count().then(() => {});
  await a.click('button:has-text("Plan my day")'); await W(a, 800);
  ok('Plan my day works on Free (offline planner)', (await a.locator('text=Plan my day needs a higher plan').count()) === 0);

  // ---------------------------------------------------------------- execution mode gate
  const tid = q(`select id from tasks where user_id='${uidA}' and status='pending' and parent_id is null limit 1`);
  await a.goto(`${B}/app/execute/${tid}`);
  ok('Execution Mode open on Free; adaptive replanning gated', (await a.locator('text=Your next step').count()) === 1 && (await a.locator('text=Adaptive replanning (Gold)').count()) === 1);

  // ---------------------------------------------------------------- analytics
  await a.goto(B + '/app/analytics');
  ok('Analytics shows real counts', (await a.locator('text=Tasks completed').first().locator('xpath=../..').textContent()).includes('10'));
  ok('30-day range locked for Free', (await a.locator('a[href="/pricing"]:has-text("30 days")').count()) === 1);

  // ---------------------------------------------------------------- user B & social
  const bb = await newUser(b, 'Sam Lee', 'samlee', 'sam@zerlay.test');
  await bb.goto(B + '/app/leaderboard?tab=friends'); await bb.fill('input[aria-label="Search users"]', 'ale'); await bb.click('button:has-text("Search")'); await W(bb, 1200);
  await bb.click('button:has-text("Add")'); await W(bb, 1200);
  await a.goto(B + '/app/leaderboard?tab=friends'); await W(a, 500);
  ok('Friend request notification', q(`select count(*) from notifications where user_id='${uidA}' and type='friend'`) === '1');
  await a.click('button[aria-label="Accept Sam Lee"]'); await W(a, 1200);
  ok('Friendship accepted', q("select status from friendships limit 1") === 'accepted');
  await bb.goto(B + '/app'); await addToday(bb, 'Sam task'); await complete(bb, 'Sam task');
  await a.goto(B + '/app/leaderboard?tab=rankings&scope=friends&period=week'); await W(a, 500);
  const rows = await a.locator('ol[aria-label="Rankings"] li').allTextContents();
  ok('Friends leaderboard ranks by period XP', rows.length === 2 && rows[0].includes('Alex') && rows[0].includes('130 XP'), rows.join(' | '));
  await a.goto(B + '/app/leaderboard?tab=competitions'); await a.click('button:has-text("New competition")'); await W(a, 300);
  await a.fill('#c-name', 'Exam week'); await a.fill('#c-end', q("select ((now() at time zone 'UTC')::date + 7)::text")); await a.check('input[name=invite]');
  await a.click('dialog button[type=submit]'); await W(a, 1500);
  ok('Competition created with invite', q("select count(*) from competition_members") === '2');

  // privacy
  const c = await newUser(b, 'Chris Park', 'chris', 'chris@zerlay.test');
  q(`update users set is_public=false where id='${uidA}'`);
  await c.goto(B + '/u/alex'); ok('Private profile hidden from strangers', (await c.locator('text=This profile is private').count()) === 1);
  await bb.goto(B + '/u/alex'); ok('Private profile visible to friends', (await bb.locator('h1:has-text("Alex Rivera")').count()) === 1);
  await c.goto(B + '/app/leaderboard?scope=global&period=all'); ok('Private user hidden from global board', !(await c.locator('ol[aria-label="Rankings"]').textContent().catch(() => '')).includes('Alex'));
  q(`update users set is_public=true where id='${uidA}'`);

  // non-admin blocked
  await c.goto(B + '/admin'); ok('Non-admin redirected from /admin', c.url().endsWith('/app'));

  // ---------------------------------------------------------------- admin
  const ad = await newUser(b, 'Admin', 'zadmin', 'admin@zerlay.test');
  ok('ADMIN_EMAILS signup gets admin role', q("select role from users where username='zadmin'") === 'admin');
  await ad.goto(B + '/admin'); ok('Admin overview loads', (await ad.locator('text=Integrations').count()) === 1);
  await ad.goto(B + '/admin?tab=users&q=alex'); await ad.click('button:has-text("Manage")'); await W(ad, 300);
  await ad.selectOption('#g-tier', 'gold'); await ad.click('dialog button:has-text("Grant")'); await W(ad, 1500);
  ok('Admin grants Gold', q(`select tier||'/'||provider from subscriptions where user_id='${uidA}'`) === 'gold/admin');
  await ad.fill('#x-amt', '25'); await ad.fill('#x-why', 'Bug compensation'); await ad.click('dialog button:has-text("Apply adjustment")'); await W(ad, 1500);
  ok('Admin XP adjustment is non-competitive', q(`select competitive from xp_transactions where user_id='${uidA}' and reason='admin_adjust'`) === 'f');
  const balBefore = q(`select xp_balance from users where id='${uidA}'`);
  await ad.fill('#x-amt', '-99999'); await ad.fill('#x-why', 'Test overdraw'); await ad.click('dialog button:has-text("Apply adjustment")'); await W(ad, 1500);
  ok('Admin cannot make balance negative', (await ad.locator('dialog [role=alert]').textContent()).includes('enough XP') && q(`select xp_balance from users where id='${uidA}'`) === balBefore);
  ok('Audit log records admin actions', Number(q('select count(*) from admin_audit')) >= 2);
  await ad.goto(B + '/admin?tab=config'); await ad.fill('#x-focusTier2Xp', '16'); await ad.click('button:has-text("Save XP rules")'); await W(ad, 1200);
  ok('Admin config saved', q("select value->>'focusTier2Xp' from app_config where key='xp'") === '16');

  // Gold features now work for A
  await a.goto(`${B}/app/execute/${tid}`); await W(a, 500);
  ok('Adaptive replanning available on Gold', (await a.locator('text=Adjust my plan with the coach').count()) + (await a.locator('text=Behind schedule? Adjust my plan').count()) === 1);
  await a.goto(B + '/app/store?cat=other'); await a.click('button[role=tab]:has-text("Plan exclusives")'); await W(a, 300);
  await a.locator('article', { hasText: 'Aurum accent' }).locator('button:has-text("Equip")').click(); await W(a, 1500);
  ok('Gold-exclusive theme equips and applies', (await a.locator('.zapp').getAttribute('data-accent')) === 'aurum');
  await a.goto(B + '/app/analytics?range=90'); ok('Gold unlocks longer analytics + breakdown', (await a.locator('text=Breakdown').count()) === 1);

  // ---------------------------------------------------------------- stripe webhook
  const secret = 'whsec_testsecret';
  const sign = (body, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
  const uidB = q("select id from users where username='samlee'");
  const ev = { id: 'evt_test_1', type: 'customer.subscription.updated', data: { object: { id: 'sub_test_1', customer: 'cus_test_1', status: 'active', cancel_at_period_end: false, metadata: { user_id: uidB }, items: { data: [{ id: 'si_1', price: { id: 'price_gold_m' }, current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 }] } } } };
  const body = JSON.stringify(ev);
  const post = (bd, sig) => fetch(`${B}/api/stripe/webhook`, { method: 'POST', headers: { 'stripe-signature': sig, 'content-type': 'application/json' }, body: bd });
  ok('Webhook rejects bad signature', (await post(body, 't=1,v1=deadbeef')).status === 400);
  ok('Webhook rejects stale timestamp', (await post(body, sign(body, Math.floor(Date.now() / 1000) - 3600))).status === 400);
  ok('Webhook accepts valid event', (await post(body, sign(body))).status === 200);
  ok('Subscription activated only via webhook', q(`select tier||'/'||status||'/'||provider from subscriptions where user_id='${uidB}'`) === 'gold/active/stripe');
  ok('Replayed event ignored (idempotent)', (await post(body, sign(body))).status === 200 && q("select count(*) from webhook_events") === '1');
  const inv = { id: 'evt_test_2', type: 'invoice.payment_failed', data: { object: { id: 'in_test_1', customer: 'cus_test_1', amount_due: 599, currency: 'usd', lines: { data: [{ description: 'Gold monthly' }] } } } };
  const ib = JSON.stringify(inv); await post(ib, sign(ib));
  ok('Payment failure recorded + notified', q(`select status from payments where user_id='${uidB}'`) === 'failed' && q(`select count(*) from notifications where user_id='${uidB}' and type='subscription'`) === '2');
  const del = JSON.stringify({ ...ev, id: 'evt_test_3', type: 'customer.subscription.deleted' });
  await post(del, sign(del));
  ok('Cancellation ends access but keeps XP', q(`select status from subscriptions where user_id='${uidB}'`) === 'expired' && Number(q(`select xp_balance from users where id='${uidB}'`)) > 0);
  await bb.goto(B + '/pricing'); await bb.click('button:has-text("Upgrade to Gold")'); await bb.waitForURL(/\/pay\/sandbox\//, { timeout: 10000 }).catch(() => {});
  ok('Checkout opens the configured provider page (sandbox)', bb.url().includes('/pay/sandbox/'));

  // ---------------------------------------------------------------- settings, theme, auth flows
  await c.goto(B + '/app/settings'); await c.selectOption('#appearance', 'light'); await c.click('button:has-text("Save preferences")'); await W(c, 1500);
  await c.goto(B + '/app'); ok('Light mode applies', (await c.locator('.zapp').getAttribute('data-theme')) === 'light');
  await c.screenshot({ path: 'shots/e2e-light.png', fullPage: false });
  await c.goto(B + '/app/settings'); await c.fill('#pw-c', 'Str0ng pass!'); await c.fill('#pw-n', 'An0ther pass!'); await c.click('button:has-text("Update password")'); await W(c, 2000);
  ok('Password change', (await c.locator('text=Password changed').count()) === 1);
  await c.click('button[aria-label="Account menu"]'); await c.click('button:has-text("Sign out")'); await c.waitForURL(/\/login/);
  await c.fill('#email', 'chris@zerlay.test'); await c.fill('#password', 'wrong pass'); await c.click('button[type=submit]'); await W(c, 1200);
  ok('Wrong password rejected', (await c.locator('text=That email and password don’t match').count()) === 1);
  await c.goto(B + '/forgot-password'); await c.fill('#email', 'chris@zerlay.test'); await c.click('button[type=submit]'); await W(c, 1500);
  ok('Reset request gives same response for any email (no account enumeration)', (await c.locator('text=If an account exists for that email').count()) === 1);
  ok('Production hides dev reset links', (await c.locator('a:has-text("open the reset link")').count()) === 0);
  const tok = 'e2e-reset-token-' + Date.now();
  q(`insert into auth_tokens (id, user_id, kind, expires_at) select encode(sha256('${tok}'::bytea),'hex'), id, 'reset_password', now() + interval '1 hour' from users where username='chris'`);
  const link = `${B}/reset-password?token=${tok}`;
  await c.goto(link); await c.fill('#password', 'Third pass!!'); await c.fill('#confirm', 'Third pass!!'); await c.click('button[type=submit]'); await c.waitForURL(/\/app/);
  ok('Password reset flow signs in', c.url().includes('/app'));
  await c.goto(link); await c.fill('#password', 'Fourth pass!'); await c.fill('#confirm', 'Fourth pass!'); await c.click('button[type=submit]'); await W(c, 1200);
  ok('Reset link single-use', (await c.locator('text=invalid or has expired').count()) === 1);

  // ---------------------------------------------------------------- page sweep + mobile
  const pages = ['/app', '/app/tasks', '/app/projects', '/app/coach', '/app/focus', '/app/challenges', '/app/store', '/app/leaderboard', '/app/analytics', '/app/profile', '/app/settings', '/app/billing', '/app/notifications', '/app/xp', '/pricing', '/u/alex', '/'];
  for (const path of pages) { const r = await a.goto(B + path); ok(`GET ${path}`, r.status() === 200, r.status()); }
  const m = await newUser(b, 'Mia Mobile', 'mia', 'mia@zerlay.test', true);
  ok('Mobile: no horizontal scroll', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await m.click('button:has-text("More")'); await W(m, 300); await m.click('#more-sheet a[href="/app/planets"]'); await m.waitForURL(/planets/);
  ok('Mobile More menu navigates (Store opens on Planets)', m.url().endsWith('/app/planets'));
  await m.goto(B + '/app'); await m.screenshot({ path: 'shots/e2e-mobile.png', fullPage: true });
  await a.goto(B + '/app'); await a.screenshot({ path: 'shots/e2e-dash.png', fullPage: true });

  console.log(R.join('\n'));
  const f = R.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${R.length - f}/${R.length} passed`);
  console.log('ERRORS:', errs.length ? errs : 'none');
  await b.close();
})().catch((e) => { console.log(R.join('\n')); console.error('CRASH', e.message); console.log('ERRORS:', errs); process.exit(1); });
