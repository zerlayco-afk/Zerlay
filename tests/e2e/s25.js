// Galaxy Rewards step 6: daily challenges (same 3 for everyone, paid once), collectibles for milestones
// (never sold), and the new achievements. Everything is earned from verified rows and paid once.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = __dirname + '/../..';
const node = (code) => execSync(`node --experimental-strip-types --no-warnings -e '${code}'`, { cwd: ROOT }).toString().trim();
const CORE = JSON.parse(node('import("./lib/game/galaxy.ts").then(m=>console.log(JSON.stringify(m.GALAXY_CATALOG.filter(o=>o.size!=="large").map(o=>o.id))))'));
const dismiss = async (p) => { for (let i = 0; i < 3; i++) { await p.click('[role=dialog] button:has-text("Continue")', { timeout: 500 }).catch(() => {}); await p.click('button:has-text("Keep going")', { timeout: 300 }).catch(() => {}); await sleep(200); } };

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5); const uname = 'dc' + id;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Daily ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  const today = q(`select (now() at time zone timezone)::date::text from users where id='${uid}'`);
  const picks = JSON.parse(node(`import("./lib/game/daily.ts").then(m=>console.log(JSON.stringify(m.dailyPicks("${today}").map(c=>c.id))))`));
  const runSession = async (min) => {
    q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, active_pings) values ('${uid}', 'focus', ${min * 60}, '${today}', now() - interval '${min} minutes 2 seconds', ${min})`);
    const pg = await ctx.newPage(); await pg.goto(B + '/app/focus'); await sleep(2500); await dismiss(pg); await pg.close();
  };

  await p.goto(B + '/app/galaxy?view=2d'); await p.waitForLoadState('networkidle');
  ok('Galaxy page shows today’s 3 challenges', (await p.locator('li[data-daily]').count()) === 3 && JSON.stringify(await p.locator('li[data-daily]').evaluateAll((els) => els.map((e) => e.dataset.daily))) === JSON.stringify(picks), picks.join(','));
  ok('Nothing done yet', (await p.locator('li[data-daily][data-done=true]').count()) === 0);

  // Real study rows for today: two verified 30-minute sessions, two 5/5 tests, 40 counted flashcard reviews
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, ended_at, actual_sec, status, verified) select '${uid}', 'focus', 1800, '${today}', now() - g * interval '2 hours', now() - g * interval '2 hours' + interval '30 minutes', 1800, 'completed', true from generate_series(2, 3) g`);
  const test = q(`insert into practice_tests (user_id, title, source, questions) values ('${uid}', 'T', 'deck', '[]') returning id`).split('\n')[0];
  q(`insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by) select '${test}', '${uid}', '[]', '[]', 5, 5, 'match' from generate_series(1, 2)`);
  const deck = q(`insert into flashcard_decks (user_id, title) values ('${uid}', 'D') returning id`).split('\n')[0];
  const card = q(`insert into flashcards (deck_id, user_id, front, back) values ('${deck}', '${uid}', 'a', 'b') returning id`).split('\n')[0];
  q(`insert into flashcard_reviews (card_id, user_id, grade, interval_days, reviewed_at, counted) select '${card}', '${uid}', 2, 1, now() - interval '30 minutes' + g * interval '3 seconds', true from generate_series(1, 40) g`);

  await runSession(10); // a finished session runs the checks
  ok('All 3 challenges recorded once', q(`select count(*) from daily_challenges_done where user_id='${uid}' and day='${today}'`) === '3');
  ok('Each pays 15 base points (competitive, linked)', q(`select string_agg(amount::text || competitive, ',') from xp_transactions where user_id='${uid}' and reason='daily_challenge'`) === '15true,15true,15true'
    && q(`select count(*) from daily_challenges_done where user_id='${uid}' and xp_tx_id is not null`) === '3');
  await runSession(10);
  ok('Second session pays the challenges no more', q(`select count(*) from xp_transactions where user_id='${uid}' and reason='daily_challenge'`) === '3');
  await p.reload(); await p.waitForLoadState('networkidle');
  ok('Cards show done', (await p.locator('li[data-daily][data-done=true]').count()) === 3);

  // ---------------------------------------------------------------- collectibles
  q(`update users set best_streak = 7 where id='${uid}'`);
  await runSession(10);
  ok('7-day best streak earns the Streak Flame (once)', q(`select count(*) || '/' || min(source) || '/' || bool_and(xp_tx_id is null) from galaxy_inventory where user_id='${uid}' and item_id='collect-streak-flame'`) === '1/collectible/true');
  await runSession(10);
  ok('Not given twice', q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='collect-streak-flame'`) === '1');
  ok('User told about the collectible', q(`select count(*) from notifications where user_id='${uid}' and title='New collectible: Streak Flame'`) === '1');

  // Unlocking the first galaxy: collectible + achievement, through the real UI
  q(`insert into galaxy_objects (user_id, object_id, level) select '${uid}', unnest(array[${CORE.map((c) => `'${c}'`).join(',')}]), 1`);
  q(`insert into xp_transactions (user_id, amount, reason, ref_key) values ('${uid}', 1000, 'test_grant', 'test:${id}')`); q(`update users set xp_balance = xp_balance + 1000, xp_lifetime = xp_lifetime + 1000 where id='${uid}'`);
  await p.reload(); await p.waitForLoadState('networkidle');
  await p.click('li[data-step="beginner"] button'); await sleep(2500); await dismiss(p);
  ok('First galaxy: First Light collectible', q(`select count(*) from galaxy_inventory where user_id='${uid}' and item_id='collect-first-galaxy'`) === '1');
  ok('First galaxy: achievement paid once', q(`select count(*) || '/' || sum(amount) from xp_transactions where user_id='${uid}' and ref_key='ach:galaxy-first'`) === '1/50');

  // ---------------------------------------------------------------- study achievements
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, ended_at, actual_sec, status, verified) select '${uid}', 'focus', 14400, '${today}'::date - 40 - g, now() - (40 + g) * interval '1 day', now() - (40 + g) * interval '1 day' + interval '4 hours', 14400, 'completed', true from generate_series(1, 3) g`);
  q(`insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by, finished_at) select '${test}', '${uid}', '[]', '[]', 3, 5, 'match', now() - g * interval '1 day' from generate_series(1, 6) g`);
  await runSession(10);
  ok('10 verified study hours: achievement', q(`select count(*) from user_achievements where user_id='${uid}' and achievement_id='study-10h'`) === '1');
  ok('Tests 7 days in a row: achievement', q(`select count(*) from user_achievements where user_id='${uid}' and achievement_id='tests-7days'`) === '1');
  ok('Not yet: 30 days of tests', q(`select count(*) from user_achievements where user_id='${uid}' and achievement_id='tests-30days'`) === '0');

  // ---------------------------------------------------------------- UI and history
  await p.goto(B + '/app/galaxy?view=2d&from=test#collection'); await p.waitForSelector('[role=tab][aria-selected=true]:has-text("Collection")', { timeout: 8000 }).catch(() => {});
  ok('Collection shows the two collectibles', (await p.locator('li[data-owned=true]').count()) === 2, (await p.locator('li[data-owned=true]').count()) + ' ' + (await p.locator('[role=tab][aria-selected=true]').innerText().catch(() => '-')));
  await p.goto(B + '/app/profile'); await p.waitForLoadState('networkidle');
  ok('Profile lists the new achievements', (await p.locator('text=First Galaxy').count()) >= 1 && (await p.locator('text=Test Week').count()) >= 1);
  await p.goto(B + '/app/xp'); await p.waitForLoadState('networkidle');
  ok('History names daily challenges', (await p.locator('li:has-text("Daily challenge")').count()) >= 3);
  q(`update users set locale = 'ru' where id='${uid}'`);
  await p.goto(B + '/app/galaxy?view=2d'); await p.waitForLoadState('networkidle');
  ok('Daily card translated (ru)', (await p.locator('#daily-title').innerText()) === 'Задания на сегодня');

  ok('Balance equals the ledger', q(`select (xp_balance = (select sum(amount) from xp_transactions where user_id='${uid}'))::text from users where id='${uid}'`) === 'true');
  q(`delete from users where id='${uid}'`);
  ok('User delete cascades', q(`select count(*) from daily_challenges_done where user_id='${uid}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message); process.exit(1); });
