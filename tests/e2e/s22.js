// Galaxy Rewards step 2: study points from practice tests, flashcards and focus, the activity check,
// galaxy x plan bonus as spendable-only XP, free streak restores, paid achievements off the leaderboard,
// the daily base cap, and balance == sum(ledger). Homework points are checked in s16.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jq = (v) => JSON.stringify(v).replace(/'/g, "''");
const dismiss = async (p) => { for (let i = 0; i < 3; i++) { await p.click('[role=dialog] button:has-text("Continue")', { timeout: 500 }).catch(() => {}); await p.click('button:has-text("Keep going")', { timeout: 300 }).catch(() => {}); await sleep(200); } };

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5); const uname = 'gr' + id;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Rewards ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  const today = q(`select (now() at time zone timezone)::date::text from users where id='${uid}'`);
  // Daily challenges have their own suite (s25). Mark today's as done so they don't pay here and change the numbers.
  q(`insert into daily_challenges_done (user_id, day, challenge_id) select '${uid}', '${today}', unnest(array['focus2','focus60','tests2','test80','flash40'])`);
  const row = (where) => q(`select amount || '/' || competitive from xp_transactions where user_id='${uid}' and ${where}`);
  const count = (where) => q(`select count(*) from xp_transactions where user_id='${uid}' and ${where}`);
  const runSession = async (min, pings) => {
    q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, active_pings) values ('${uid}', 'focus', ${min * 60}, '${today}', now() - interval '${min} minutes 2 seconds', ${pings})`);
    const pg = await ctx.newPage(); await pg.goto(B + '/app/focus'); await sleep(2500); await dismiss(pg); await pg.close();
    return q(`select id from focus_sessions where user_id='${uid}' order by started_at desc limit 1`);
  };

  // ---------------------------------------------------------------- practice test: 5 + 10 x share, once per test per day
  const test = q(`insert into practice_tests (user_id, title, source, questions) values ('${uid}', 'Cells ${id}', 'deck', '${jq([
    { type: 'tf', prompt: 'Plants release oxygen.', answer: true, explanation: '', topic: 'Gases' },
    { type: 'tf', prompt: 'Cells have membranes.', answer: true, explanation: '', topic: 'Cells' },
    { type: 'tf', prompt: 'DNA stores information.', answer: true, explanation: '', topic: 'DNA' },
    { type: 'tf', prompt: 'The nucleus makes proteins.', answer: false, explanation: '', topic: 'Cells' },
    { type: 'tf', prompt: 'Mitochondria do photosynthesis.', answer: false, explanation: '', topic: 'Cells' },
  ])}') returning id`).split('\n')[0];
  const takeTest = async () => {
    await p.goto(B + `/app/study/tests/${test}`); await p.waitForLoadState('networkidle');
    for (let i = 0; i < 5; i++) await p.locator('ol > li').nth(i).locator('label', { hasText: 'True' }).click();
    await p.click('button:has-text("Check answers")'); await p.waitForSelector('[data-testid=score]'); await sleep(800);
  };
  await takeTest();
  ok('Test 3 of 5: 11 base points, competitive', row(`reason='practice_test' and ref_key='test:${test}:${today}'`) === '11/true', row(`reason='practice_test'`));
  ok('Starter galaxy, free plan: no bonus row', count(`reason='study_bonus'`) === '0');
  await takeTest();
  ok('Second attempt the same day pays nothing', count(`reason='practice_test'`) === '1' && q(`select count(*) from practice_attempts where test_id='${test}'`) === '2');

  // ---------------------------------------------------------------- flashcards: every 20th counted review pays 5
  const deck = q(`insert into flashcard_decks (user_id, title) values ('${uid}', 'Deck ${id}') returning id`).split('\n')[0];
  const card1 = q(`insert into flashcards (deck_id, user_id, front, back) values ('${deck}', '${uid}', 'A', 'a') returning id`).split('\n')[0];
  q(`insert into flashcards (deck_id, user_id, front, back) values ('${deck}', '${uid}', 'B', 'b')`);
  // 19 earlier counted reviews today (the card stays due, so the session still shows both cards)
  q(`insert into flashcard_reviews (card_id, user_id, grade, interval_days, reviewed_at, counted) select '${card1}', '${uid}', 2, 1, now() - interval '10 minutes' + g * interval '3 seconds', true from generate_series(1, 19) g`);
  await p.goto(B + '/app/flashcards/review?deck=' + deck); await p.waitForLoadState('networkidle');
  await p.click('button:has-text("Show answer")'); await p.click('button:has-text("Good")'); await sleep(300);
  await p.click('button:has-text("Show answer")'); await p.click('button:has-text("Good")'); await sleep(1500);
  ok('20th counted review pays 5', row(`reason='flashcards' and ref_key='flash:${today}:1'`) === '5/true', row(`reason='flashcards'`));
  ok('A review less than 2 s after the previous one does not count', q(`select string_agg(coalesce(counted, false)::text, ',' order by id) from (select id, counted from flashcard_reviews where user_id='${uid}' order by id desc limit 2) x`) === 'true,false');
  ok('Only one flashcard payment', count(`reason='flashcards'`) === '1');

  // ---------------------------------------------------------------- focus: hidden tab cuts the pay, free streak restore
  q(`update users set current_streak = 5, best_streak = 5, last_active_day = '${today}'::date - 2, streak_freezes = 0, streak_restore_month = null, streak_restores_used = 0 where id='${uid}'`);
  // Today already counts as active from the test above, so reset it to see the restore on this session.
  q(`delete from activity_days where user_id='${uid}' and day = '${today}'`);
  const idle = await runSession(25, 10);
  ok('25 min with 10 activity signals pays the 10-minute tier', row(`ref_key='focus:${idle}'`) === '10/true', row(`ref_key='focus:${idle}'`));
  ok('Session stays verified with the honest pay', q(`select status || '/' || xp from focus_sessions where id='${idle}'`) === 'completed/10');
  ok('Missed day covered by a free restore (5 → 6)', q(`select current_streak || '/' || streak_restores_used || '/' || streak_restore_month from users where id='${uid}'`) === `6/1/${today.slice(0, 7)}`,
    q(`select current_streak || '/' || streak_restores_used || '/' || coalesce(streak_restore_month, '-') from users where id='${uid}'`));
  ok('…and the user was told', q(`select count(*) from notifications where user_id='${uid}' and title ilike '%restored%'`) === '1');

  // ---------------------------------------------------------------- Intermediate galaxy (x1.5) + Gold (+20%)
  q(`insert into user_galaxies (user_id, galaxy_id) values ('${uid}', 'beginner'), ('${uid}', 'intermediate')`);
  q(`insert into subscriptions (user_id, tier, status, provider) values ('${uid}', 'gold', 'active', 'admin') on conflict (user_id) do update set tier = 'gold', status = 'active'`);
  // 25 hours of older focus for the Gold-only "Deep Work" achievement (legacy rows, not paid here)
  q(`insert into focus_sessions (user_id, kind, planned_sec, local_day, started_at, ended_at, actual_sec, status) select '${uid}', 'focus', 14400, '${today}'::date - 30 - g, now() - (30 + g) * interval '1 day', now() - (30 + g) * interval '1 day' + interval '4 hours', 14400, 'completed' from generate_series(1, 7) g`);
  const full = await runSession(25, 25);
  ok('Base row: 15, competitive', row(`ref_key='focus:${full}'`) === '15/true', row(`ref_key='focus:${full}'`));
  ok('Bonus row: 15 x 1.5 x 1.2 = 27 → +12, not competitive', row(`ref_key='focus:${full}:bonus' and reason='study_bonus'`) === '12/false', row(`ref_key='focus:${full}:bonus'`));
  ok('Bonus row explains the multiplier', q(`select (meta->>'galaxy') || '/' || (meta->>'multiplier') || '/' || (meta->>'tier') from xp_transactions where user_id='${uid}' and ref_key='focus:${full}'`) === 'intermediate/1.5/gold');
  ok('Session total 27', q(`select xp from focus_sessions where id='${full}'`) === '27');
  const deep = row(`reason='achievement' and ref_key like '%gold-deep-work%'`);
  ok('Gold-only achievement pays spendable XP only', deep === '120/false', deep || q(`select string_agg(reason || ':' || ref_key, ' ') from xp_transactions where user_id='${uid}'`));
  const lifeAfter = +q(`select xp_lifetime from users where id='${uid}'`);
  ok('Lifetime = sum of competitive gains', q(`select (xp_lifetime = (select coalesce(sum(amount), 0) from xp_transactions where user_id='${uid}' and competitive and amount > 0))::text from users where id='${uid}'`) === 'true');

  await p.goto(B + '/app/leaderboard'); await p.waitForLoadState('networkidle');
  const comp = q(`select coalesce(sum(amount), 0) from xp_transactions where user_id='${uid}' and competitive and amount > 0 and created_at > date_trunc('week', now())`);
  ok('Leaderboard counts only competitive XP', (await p.locator(`li:has-text("Rewards ${id}"), tr:has-text("Rewards ${id}")`).first().innerText().catch(() => '')).replace(/[\s,]/g, '').includes(comp), comp);

  // ---------------------------------------------------------------- daily base cap 600
  const baseToday = +q(`select coalesce(sum(amount), 0) from xp_transactions where user_id='${uid}' and competitive and reason in ('focus_session','practice_test','flashcards','homework','homework_feedback') and meta->>'day' = '${today}'`);
  const grant = 596 - baseToday;
  q(`insert into xp_transactions (user_id, amount, reason, ref_key, meta) values ('${uid}', ${grant}, 'practice_test', 'test:cap-${id}', '{"day":"${today}"}')`);
  q(`update users set xp_balance = xp_balance + ${grant}, xp_lifetime = xp_lifetime + ${grant} where id='${uid}'`);
  const capped = await runSession(10, 10);
  ok('Cap leaves room for 4 base points', row(`ref_key='focus:${capped}'`) === '4/true', row(`ref_key='focus:${capped}'`));
  ok('Bonus is on the paid base only (4 x 1.8 = 7 → +3)', row(`ref_key='focus:${capped}:bonus'`) === '3/false', row(`ref_key='focus:${capped}:bonus'`));
  const over = await runSession(10, 10);
  ok('Over the cap: no study points', count(`ref_key like 'focus:${over}%'`) === '0');

  ok('Balance equals the ledger', q(`select (xp_balance = (select sum(amount) from xp_transactions where user_id='${uid}'))::text from users where id='${uid}'`) === 'true');
  ok('No negative balance', +q(`select xp_balance from users where id='${uid}'`) >= 0);

  q(`delete from users where id='${uid}'`);
  ok('User delete cascades cleanly', q(`select count(*) from user_galaxies where user_id='${uid}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message); process.exit(1); });
