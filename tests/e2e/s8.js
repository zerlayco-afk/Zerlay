// New features: live demo accounts, Streak Freeze, Focus Bet, "your place among all users".
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dismiss = async (p) => { for (let i = 0; i < 3; i++) { await p.click('[role=dialog] button:has-text("Continue")').catch(() => {}); await p.click('button:has-text("Keep going")', { timeout: 300 }).catch(() => {}); await sleep(200); } };
const signup = async (ctx, uname) => {
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Tester ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return p;
};
(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const watch = (ctx) => ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const id = Date.now().toString().slice(-5);

  // ---------- 1. Live demo ----------
  const dctx = await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Asia/Baku' }); watch(dctx);
  const d = await dctx.newPage();
  await d.goto(B + '/login');
  ok('Login page links to the demo', (await d.locator('a[href^="/demo"]:has-text("Try the demo")').count()) === 1);
  await d.goto(B + '/demo');
  await d.click('button:has-text("Open the live demo")'); await d.waitForURL(/\/app/, { timeout: 20000 }); await sleep(800);
  const demo = q(`select id||'|'||username||'|'||timezone from users where is_demo order by created_at desc limit 1`).split('|');
  const did = demo[0], duser = demo[1];
  ok('Demo: real account created, in the visitor timezone', !!did && demo[2] === 'Asia/Baku', demo.join(' '));
  ok('Demo: expires in about 24 hours', q(`select round(extract(epoch from demo_expires_at - now())/3600) from users where id='${did}'`) === '24');
  ok('Demo: balance equals the ledger', q(`select (xp_balance = (select sum(amount) from xp_transactions where user_id='${did}'))::text from users where id='${did}'`) === 'true');
  ok('Demo: has open and finished tasks', Number(q(`select count(*) from tasks where user_id='${did}' and parent_id is null and status='pending'`)) >= 6 && Number(q(`select count(*) from tasks where user_id='${did}' and status='completed'`)) >= 5);
  ok('Demo: a week of verified focus sessions', Number(q(`select count(*) from focus_sessions where user_id='${did}' and verified`)) >= 7);
  ok('Demo banner shown with hours left', (await d.locator('text=/live demo with sample data.*deleted in 2[34] hours/i').count()) === 1);
  ok('Demo dashboard lists today\'s tasks', (await d.locator('text=Write IELTS essay: Task 2 practice').count()) >= 1);
  ok('Demo dashboard shows a 7-day streak', (await d.locator('main').textContent()).includes('7'));
  await d.goto(B + '/app/tasks'); await sleep(600);
  await d.fill('input[placeholder^="Add a task"]', 'Demo added task'); await d.keyboard.press('Enter'); await sleep(1200);
  ok('Demo: adding a task works', q(`select count(*) from tasks where user_id='${did}' and title='Demo added task'`) === '1');
  await d.goto(B + '/pricing'); await sleep(500);
  await d.click('button:has-text("Upgrade to Gold")'); await sleep(1200);
  ok('Demo: payments are blocked', (await d.locator('[role=alert]:has-text("Payments are off in the demo")').count()) === 1);
  ok('Demo: no order created', q(`select count(*) from payment_orders where user_id='${did}'`) === '0');
  await d.goto(B + '/login'); await sleep(400);
  ok('Demo user can still open the login page', d.url().includes('/login'));

  // ---------- 2. Streak Freeze ----------
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); watch(ctx);
  const uname = 'xu' + id;
  const p = await signup(ctx, uname);
  const uid = q(`select id from users where username='${uname}'`);
  const bal = () => Number(q(`select xp_balance from users where id='${uid}'`));
  q(`insert into xp_transactions (user_id, amount, reason, ref_key, competitive) values ('${uid}', 600, 'focus_session', 'seed-${id}', true)`);
  q(`update users set xp_balance = 600, xp_lifetime = 600 where id='${uid}'`);
  await p.goto(B + '/app/xp'); await sleep(700);
  ok('XP page: Use your XP section', (await p.locator('#spend').count()) === 1 && (await p.locator('text=Streak Freeze').count()) >= 1 && (await p.locator('text=Focus Bet').count()) >= 1);
  await p.click('button:has-text("Buy a freeze")'); await sleep(1500);
  ok('Freeze bought: 150 XP spent, 1 held', bal() === 450 && q(`select streak_freezes from users where id='${uid}'`) === '1');
  ok('Freeze purchase is a ledger entry, not competitive', q(`select amount||'/'||competitive from xp_transactions where user_id='${uid}' and reason='streak_freeze'`) === '-150/false');
  await p.click('button:has-text("Buy a freeze")'); await sleep(1500);
  ok('Second freeze: cap reached, button disabled', q(`select streak_freezes from users where id='${uid}'`) === '2' && (await p.locator('button:has-text("Fully stocked")').isDisabled()));
  ok('Lifetime XP unchanged by spending', q(`select xp_lifetime from users where id='${uid}'`) === '600');
  ok('History shows the purchase', (await p.locator('li', { hasText: 'Streak Freeze' }).count()) >= 1);

  // A missed day is covered by a freeze when the next focus session finishes.
  // The free monthly restores are used up, so the bought freeze has to cover the missed day.
  q(`update users set current_streak = 5, best_streak = 5, last_active_day = (now() at time zone timezone)::date - 2, streak_restore_month = to_char((now() at time zone timezone)::date, 'YYYY-MM'), streak_restores_used = 4 where id='${uid}'`);
  const runSession = async (min) => {
    q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at) values ('${uid}', 'focus', ${min * 60}, (now() at time zone (select timezone from users where id='${uid}'))::date, now() - interval '${min} minutes 2 seconds')`);
    const pg = await ctx.newPage(); await pg.goto(B + '/app/focus'); await sleep(2500); await dismiss(pg); await pg.close();
  };
  await runSession(10);
  ok('Freeze saved the streak (5 → 6)', q(`select current_streak||'/'||streak_freezes from users where id='${uid}'`) === '6/1', q(`select current_streak||'/'||streak_freezes from users where id='${uid}'`));
  ok('…and the user was told', q(`select count(*) from notifications where user_id='${uid}' and title ilike '%freeze%'`) === '1');

  // ---------- 3. Focus Bet ----------
  await p.goto(B + '/app/xp'); await sleep(700);
  await p.click('fieldset:has-text("Sessions this week") button:has-text("3")');
  await p.click('fieldset:has-text("Stake") button:has-text("100 XP")');
  const before = bal();
  await p.click('button:has-text("Bet 100 XP")'); await sleep(1500);
  ok('Bet placed: stake taken', bal() === before - 100 && q(`select stake||'/'||target||'/'||status from focus_bets where user_id='${uid}'`) === '100/3/active');
  await p.reload(); await sleep(600);
  ok('Bet progress shown (0 of 3)', (await p.locator('text=0 of 3 sessions').count()) === 1);
  ok('Only one bet per week (no form)', (await p.locator('button:has-text("Bet ")').count()) === 0);
  await runSession(10); await runSession(10);
  ok('Not won yet after 2 sessions', q(`select status from focus_bets where user_id='${uid}'`) === 'active');
  const b3 = bal();
  await runSession(10);
  ok('Bet won on the 3rd session', q(`select status from focus_bets where user_id='${uid}'`) === 'won');
  ok('Won bet pays stake back + 100 XP', q(`select coalesce(sum(amount),0) from xp_transactions where user_id='${uid}' and reason in ('bet_refund','bet_win')`) === '200' && bal() >= b3 + 200);
  ok('Bet winnings are not competitive', q(`select count(*) from xp_transactions where user_id='${uid}' and reason in ('bet_refund','bet_win') and competitive`) === '0');
  await p.reload(); await sleep(600);
  ok('XP page shows the won bet', (await p.locator('text=Won this week').count()) === 1);

  // The daily job marks last week's unmet bets as lost.
  q(`insert into focus_bets (user_id, week_start, stake, target, created_at) values ('${uid}', (select week_start - 7 from focus_bets where user_id='${uid}' and status='won'), 50, 20, now() - interval '8 days')`);
  const res = await fetch(`${B}/api/cron/daily`, { headers: { authorization: 'Bearer cron-test-secret-0123456789' } });
  ok('Daily job settles an expired bet as lost', res.status === 200 && q(`select status from focus_bets where user_id='${uid}' and stake=50`) === 'lost');
  ok('…with a notification', Number(q(`select count(*) from notifications where user_id='${uid}' and title ilike '%bet%'`)) >= 1);

  // ---------- 4. Your place among all users ----------
  await p.goto(B + '/app/leaderboard'); await sleep(800);
  const total = q(`select count(*) from users where disabled_at is null and not is_demo and not is_guest`);
  const place = await p.locator('#your-place').locator('xpath=..').textContent();
  ok('Leaderboard: your place card', (await p.locator('#your-place').count()) === 1 && /#\d+of/.test(place.replace(/\s/g, '')), place.slice(0, 120));
  ok('Total counts every real user, not demos or guests', place.replace(/[\s,]/g, '').includes(`of${total}`), `${total} | ${place.slice(0, 120)}`);
  ok('Three period tiles', (await p.locator('ul[aria-label="Your place by period"] > li').count()) === 3);
  ok('Demo user is not on the global board', (await p.locator(`main >> text=Demo Student`).count()) === 0);
  await p.goto(B + '/app'); await sleep(600);
  ok('Dashboard links to your weekly place', (await p.locator('a[href="/app/leaderboard"]', { hasText: /#\d+ of \d+ this week/ }).count()) === 1);

  // Demo accounts are hidden from search and public profiles.
  await p.goto(B + '/app/leaderboard?tab=friends'); await sleep(600);
  await p.fill('input[aria-label="Search users"]', 'demo_'); await p.keyboard.press('Enter'); await sleep(1200);
  ok('Search never returns demo accounts', (await p.locator(`text=${duser}`).count()) === 0);
  const prof = await p.goto(`${B}/u/${duser}`);
  ok('Demo profile is not public', prof.status() === 404);

  // ---------- 5. Smarter coach (offline planner, built from the demo's real data) ----------
  q('delete from rate_limits');
  // The day plan depends on how much of the working day is left, so the result changed with the time the suite ran.
  // Pin the demo user's clock to mid-morning of the same calendar date (due dates stay the same).
  // Keep the calendar date the demo data was seeded with (the user's own timezone), only move the hour.
  // (the overdue history task was seeded as due "yesterday"; midnight may pass while the suite runs)
  const seedDay = q(`select (due_date + 1)::text from tasks where user_id='${did}' and title = 'Finish the history reading'`);
  const utcNow = new Date(); const dayDiff = Math.round((Date.parse(seedDay) - Date.parse(utcNow.toISOString().slice(0, 10))) / 86400000);
  const off = Math.max(-12, Math.min(14, 10 - utcNow.getUTCHours() + 24 * dayDiff));
  q(`update users set timezone='${off === 0 ? 'UTC' : `Etc/GMT${off > 0 ? '-' : '+'}${Math.abs(off)}`}' where id='${did}'`);
  await d.goto(B + '/app/coach'); await sleep(700);
  const last = async () => { const all = await d.locator('div.rounded-\\[20px\\] p.whitespace-pre-wrap').allTextContents(); return all[all.length - 1] || ''; };
  const ask = async (text, quick) => {
    const n = await d.locator('p.whitespace-pre-wrap').count();
    if (quick) await d.click(`button:has-text("${quick}")`); else { await d.fill('#coach-input', text); await d.keyboard.press('Enter'); }
    for (let i = 0; i < 40; i++) { await sleep(250); if ((await d.locator('p.whitespace-pre-wrap').count()) >= n + 2 && !(await d.locator('[aria-label="Coach is thinking"]').count())) break; }
    await sleep(300); return last();
  };
  const plan = await ask(null, 'Plan my day');
  ok('Coach plan: overdue task first, with clock times', /^1\. \d\d:\d\d–\d\d:\d\d Finish the history reading \(overdue by 1 day\)/m.test(plan), plan.slice(0, 160));
  ok('Coach plan: light style keeps to 3 tasks', (plan.match(/^\d+\. \d\d:\d\d–\d\d:\d\d (?!Break)/gm) || []).length <= 3);
  ok('Coach plan: names the next step of a task', plan.includes('Write IELTS essay: Task 2 practice: Read the prompt and underline the question'));
  const next = await ask('what should I do next?');
  ok('Coach: "what next" names the most urgent task and why', next.startsWith('Do “Finish the history reading” next. It’s overdue by 1 day.'), next.slice(0, 120));
  const stuck = await ask("I can't start, I keep procrastinating");
  ok('Coach: procrastination gets a tiny first step', stuck.includes('10-minute focus session') && stuck.includes('Finish the history reading'));
  const named = await ask('help me with the signup screen design');
  ok('Coach: recognises the user\'s own task and lists its steps in order', /1\. Sketch 3 layouts\n2\. Pick one and build it in Figma/.test(named), named.slice(0, 160));
  const goal = await ask('I want to learn Spanish in 3 months');
  ok('Coach: long-term goal paced over 13 weeks', goal.includes('3 months is about 13 weeks') && (await d.locator('text=Spanish: 13-week plan').count()) === 1);
  await d.click('button:has-text("Add 4 tasks to my list")');
  const multi = await ask('I need to prepare for IELTS, study German and finish homework');
  ok('Coach: a list of several things becomes separate tasks, not one goal', multi.includes('your 3 responsibilities') && !/is about \d+ weeks/.test(multi) && (await d.locator('text=/Define my IELTS/').count()) === 0, multi.slice(0, 100)); await sleep(1500);
  ok('Coach plan accepted: 4 tasks with steps', q(`select count(*) from tasks where user_id='${did}' and parent_id is null and description='Planned with the ZERLAY coach.'`) === '4');
  ok('Accepted steps keep their order', q(`select string_agg(s.title, '|' order by s.created_at) from tasks s join tasks t on t.id = s.parent_id where t.user_id='${did}' and t.title ilike 'Define my spanish goal'`).startsWith('Write what you want'));

  // Cleanup: an expired demo is removed by the daily job, with everything it owns.
  q(`update users set demo_expires_at = now() - interval '1 minute' where id='${did}'`);
  await fetch(`${B}/api/cron/daily`, { headers: { authorization: 'Bearer cron-test-secret-0123456789' } });
  ok('Expired demo removed by the daily job', q(`select count(*) from users where id='${did}'`) === '0' && q(`select count(*) from tasks where user_id='${did}'`) === '0');

  ok('No page errors', errs.length === 0, errs.join(' | ').slice(0, 300));
  console.log(R.join('\n')); console.log(`\n${R.filter((r) => r.startsWith('PASS')).length}/${R.length} passed`);
  await b.close();
})().catch((e) => { console.log(R.join('\n')); console.log('CRASH', e.message); process.exit(1); });
