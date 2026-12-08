// Time-based XP: XP only from finished, server-verified focus sessions.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const closeCelebration = async (p) => { if (await p.locator('#focus-done-title').count()) await p.click('dialog button:has-text("Continue"), [role=dialog] button:has-text("Continue")').catch(() => {}); await sleep(300); };
const closeLevel = async (p) => { for (let i = 0; i < 3; i++) { if (await p.locator('#lvl-title').count()) { await p.click('button:has-text("Keep going")').catch(() => {}); await sleep(300); } } };
(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  const id = Date.now().toString().slice(-5), uname = 'tx' + id;
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Time Tester'); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  const xp = () => Number(q(`select xp_balance from users where id='${uid}'`));
  const focusXp = () => q(`select coalesce(sum(amount),0) from xp_transactions where user_id='${uid}' and reason='focus_session'`);
  // Sessions are fast-forwarded in the database, so the test also sets the "tab active" signals a real open tab would have sent.
  const running = () => q(`select id from focus_sessions where user_id='${uid}' and status in ('running','paused') order by started_at desc limit 1`);

  // 1. Ticking a task pays nothing
  await p.goto(B + '/app/tasks'); await p.fill('input[placeholder^="Add a task"]', 'Write essay'); await p.keyboard.press('Enter'); await sleep(1200);
  await p.click('button[aria-label="Complete “Write essay”"]'); await sleep(1500);
  ok('Tick: task completed', q(`select status from tasks where user_id='${uid}' and title='Write essay'`) === 'completed');
  ok('Tick: no XP, no transaction', xp() === 0 && q(`select count(*) from xp_transactions where user_id='${uid}'`) === '0');
  ok('Tick: explains XP comes from focus', (await p.locator('text=XP comes from finished focus sessions').count()) >= 1);
  await p.click('button[aria-label="Reopen “Write essay”"]'); await sleep(1200);
  const tid = q(`select id from tasks where user_id='${uid}' and title='Write essay'`);

  // 2. Length preview uses the configured tiers
  await p.goto(`${B}/app/execute/${tid}`); await sleep(600);
  ok('Execution Mode text is fully rendered', !(await p.locator('main').textContent()).includes('Math.') && (await p.locator('text=/0 of 20 min/').count()) === 1);
  ok('Execution Mode lists the XP tiers', (await p.locator('text=Earn XP by focusing').count()) === 1 && (await p.locator('li:has-text("120 min")').count()) === 1);
  ok('25 min preview: +15 XP', (await p.locator('text=+15 XP').first().count()) === 1);
  await p.getByLabel('Custom minutes').fill('5'); await sleep(200);
  ok('5 min preview: no XP', (await p.locator('text=Sessions of 10+ minutes earn XP').count()) === 1);
  await p.getByLabel('Custom minutes').fill('25'); await sleep(200);

  // 3. Ending early logs time but no XP
  await p.click('button:has-text("Start focus")'); await sleep(1500);
  const s1 = running();
  ok('Session started on the server', !!s1);
  q(`update focus_sessions set active_pings = 240, started_at = now() - interval '12 minutes' where id='${s1}'`);
  await p.click('button:has-text("End early")'); await sleep(1800);
  ok('End early: no XP', focusXp() === '0' && q(`select verified||'/'||xp from focus_sessions where id='${s1}'`) === 'false/0');
  ok('End early: time still logged on the task', Number(q(`select time_spent_sec from tasks where id='${tid}'`)) >= 700);
  ok('End early: says why', (await p.locator('text=XP is only earned when the timer finishes').count()) >= 1);

  // 4. Cancel logs nothing
  await p.goto(`${B}/app/execute/${tid}`); await sleep(500);
  const spentBefore = q(`select time_spent_sec from tasks where id='${tid}'`);
  await p.click('button:has-text("Start focus")'); await sleep(1200);
  const s2 = running();
  q(`update focus_sessions set active_pings = 240, started_at = now() - interval '5 minutes' where id='${s2}'`);
  await p.click('button:has-text("Cancel")'); await sleep(1500);
  ok('Cancel: no XP, no time', q(`select status from focus_sessions where id='${s2}'`) === 'abandoned' && q(`select time_spent_sec from tasks where id='${tid}'`) === spentBefore && focusXp() === '0');

  // 5. Manipulated client clock: the browser thinks time is up, the server doesn't pay
  await p.goto(`${B}/app/execute/${tid}`); await sleep(500);
  await p.click('button:has-text("Start focus")'); await sleep(1200);
  const s3 = running();
  await p.clock.install(); await p.clock.fastForward('30:00'); await sleep(2500);
  ok('Fast-forwarded browser clock earns nothing', focusXp() === '0' && q(`select status from focus_sessions where id='${s3}'`) === 'running');
  await p.reload(); await sleep(800);

  // 6. Timer reaches zero (server time): completes automatically with the celebration
  q(`update focus_sessions set active_pings = 240, started_at = now() - interval '25 minutes 1 second' where id='${s3}'`);
  const p2 = await ctx.newPage();
  await p2.goto(`${B}/app/execute/${tid}`); await sleep(2500);
  ok('Auto-completes at zero, after a refresh', q(`select status||'/'||verified||'/'||xp from focus_sessions where id='${s3}'`) === 'completed/true/15');
  ok('Celebration: completed, minutes, XP', (await p2.locator('#focus-done-title').count()) === 1 && (await p2.locator('text=You focused for 25 minutes').count()) === 1 && (await p2.locator('text=earned!').count()) === 1);
  ok('Celebration shows level progress', (await p2.locator('[role=progressbar][aria-label="Progress to the next level"]').count()) >= 1);
  ok('Focus session paid 15 XP once (tier 25 min)', focusXp() === '15' && q(`select count(*) from xp_transactions where ref_key='focus:${s3}'`) === '1');
  await sleep(600);
  ok('Header XP counter updated', (await p2.locator('a[title="XP balance"]').textContent()).includes(String(xp())), `${await p2.locator('a[title="XP balance"]').textContent()} vs ${xp()}`);
  await closeCelebration(p2); await closeLevel(p2);
  ok('Focus time logged on the task', q(`select focus_verified from tasks where id='${tid}'`) === 'f' && Number(q(`select time_spent_sec from tasks where id='${tid}'`)) >= 1200);

  // 7. Two tabs racing to claim the same finished session: paid once
  await p2.goto(`${B}/app/execute/${tid}`); await sleep(500);
  await p2.click('button:has-text("Start focus")'); await sleep(1200);
  const s4 = running();
  q(`update focus_sessions set active_pings = 240, started_at = now() - interval '26 minutes' where id='${s4}'`);
  const [ta, tb] = [await ctx.newPage(), await ctx.newPage()];
  await Promise.all([ta.goto(`${B}/app/execute/${tid}`), tb.goto(`${B}/app/focus`)]); await sleep(3000);
  ok('Two tabs: one reward', q(`select count(*) from xp_transactions where ref_key='focus:${s4}'`) === '1' && focusXp() === '30', focusXp());
  for (const t of [ta, tb]) { await closeCelebration(t); await closeLevel(t); await t.close(); }

  // 8. Pausing stops the clock
  await p2.goto(B + '/app/focus'); await sleep(600);
  await p2.getByLabel('Custom minutes').fill('10'); await p2.click('button:has-text("Start focus")'); await sleep(1200);
  await p2.click('button:has-text("Pause")'); await sleep(1200);
  const s5 = running();
  q(`update focus_sessions set active_pings = 240, started_at = started_at - interval '20 minutes', paused_at = paused_at - interval '19 minutes' where id='${s5}'`);
  await p2.reload(); await sleep(800);
  await p2.click('button:has-text("Resume")'); await sleep(1500);
  ok('Paused time does not count', q(`select status from focus_sessions where id='${s5}'`) === 'running' && focusXp() === '30');
  const clock = await p2.locator('[role=timer]').textContent();
  ok('Timer resumes with the right time left', /^0?[89]:\d\d$/.test(clock.trim()), clock);

  // 9. Leaving the timer page: the session still completes and rewards on another page
  q(`update focus_sessions set active_pings = 240, started_at = now() - interval '11 minutes', paused_sec = 0 where id='${s5}'`);
  await p2.goto(B + '/app/tasks'); await sleep(3000);
  ok('Completes on another page (10 min = +10 XP)', q(`select xp from focus_sessions where id='${s5}'`) === '10' && (await p2.locator('#focus-done-title').count()) === 1);
  await closeCelebration(p2); await closeLevel(p2);

  // 10. Never came back: the daily job settles it and notifies
  q(`insert into focus_sessions (user_id, task_id, kind, planned_sec, local_day, started_at) values ('${uid}', '${tid}', 'focus', 3600, current_date, now() - interval '2 hours')`);
  const s6 = running();
  const res = await fetch(`${B}/api/cron/daily`, { headers: { authorization: 'Bearer cron-test-secret-0123456789' } });
  ok('Daily job settles a finished session (60 min = +25 XP)', res.status === 200 && q(`select status||'/'||xp from focus_sessions where id='${s6}'`) === 'completed/25');
  ok('…and sends a notification', q(`select count(*) from notifications where user_id='${uid}' and title like 'Focus session completed: +25 XP%'`) === '1');
  ok('Counted time capped at the timer length', q(`select actual_sec from focus_sessions where id='${s6}'`) === '3600');

  // 11. XP dashboard and history
  await p2.goto(B + '/app/xp'); await sleep(800);
  const body = await p2.locator('main').textContent();
  ok('Dashboard: total XP earned', body.includes('Total XP earned') && body.includes(q(`select xp_lifetime from users where id='${uid}'`)));
  ok('Dashboard: today, week, focus time, sessions, level', ['Today', 'This week', 'Total focus time', 'Sessions completed', 'Current level'].every((t) => body.includes(t)) && body.includes('Sessions completed4'.replace('4', q(`select count(*) from focus_sessions where user_id='${uid}' and verified`))));
  ok('History row: duration and task', (await p2.locator('li', { hasText: 'Focus session · 25 min' }).filter({ hasText: 'Write essay' }).count()) >= 1);
  await p2.click('a[href="/app/xp?type=focus"]'); await sleep(600);
  ok("History filter: focus sessions only", (await p2.locator("main ul.divide-y > li").count()) === Number(q(`select count(*) from xp_transactions where user_id='${uid}' and reason='focus_session'`)));

  // 12. Isolation: another user can't see or end this user's session
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at) values ('${uid}', 'focus', 600, current_date, now() - interval '1 hour')`);
  const mine = running();
  const other = await b.newContext({ viewport: { width: 1280, height: 900 } }); const o = await other.newPage();
  await o.goto(B + '/signup'); await o.fill('#displayName', 'Other'); await o.fill('#username', 'ox' + id); await o.fill('#email', `ox${id}@zerlay.test`); await o.fill('#password', 'Str0ng pass!');
  await o.click('button[type=submit]'); await o.waitForURL(/onboarding/); await o.click('button:has-text("Skip for now")'); await o.waitForURL(/\/app/);
  await o.goto(B + '/app/xp'); await sleep(500);
  ok("Other user's dashboard shows only their own XP", (await o.locator('main').textContent()).includes('No XP activity yet'));
  await o.goto(B + '/app/focus'); await sleep(1500);
  ok("Other user's pages don't touch this user's session", q(`select status from focus_sessions where id='${mine}'`) === 'running');
  q(`update focus_sessions set status='abandoned' where id='${mine}'`);
  await other.close();

  ok('No page errors', errs.length === 0, errs.join(' | ').slice(0, 300));
  console.log(R.join('\n')); console.log(`\n${R.filter((r) => r.startsWith('PASS')).length}/${R.length} passed`);
  await b.close();
})().catch((e) => { console.log(R.join('\n')); console.error(e); process.exit(1); });
