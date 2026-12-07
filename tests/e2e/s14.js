// Study Wrapped: hours, sessions, top subject, records, comparison, periods, story mode, privacy between users,
// Russian plurals and the 390px layout. Data is real rows in the test database (focus sessions, reviews, attempts).
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();

async function signup(b, uname, errs, viewport = { width: 1280, height: 900 }) {
  const ctx = await b.newContext({ viewport, timezoneId: 'UTC' });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  q(`update users set timezone = 'UTC' where id = '${uid}'`);
  return { ctx, p, uid };
}
// A finished (or abandoned) focus session `ago` days before today (UTC), starting at `hour`.
const session = (uid, ago, sec, hour, taskId = null, status = 'completed') => q(`
  insert into focus_sessions (user_id, task_id, kind, planned_sec, started_at, ended_at, actual_sec, status, local_day, verified)
  values ('${uid}', ${taskId ? `'${taskId}'` : 'null'}, 'focus', greatest(${sec}, 60),
    ((current_date - ${ago}) + make_time(${hour}, 0, 0)) at time zone 'UTC',
    ((current_date - ${ago}) + make_time(${hour}, 0, 0)) at time zone 'UTC' + make_interval(secs => ${sec}),
    ${status === 'completed' ? sec : 'null'}, '${status}', current_date - ${ago}, ${status === 'completed'})`);

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const A = await signup(b, 'wra' + id, errs), O = await signup(b, 'wro' + id, errs);
  const p = A.p;

  // ---------------------------------------------------------------- empty state and entry points
  await p.goto(B + '/app/study/wrapped'); await p.waitForLoadState('networkidle');
  ok('Empty state before any session', (await p.locator('text=Nothing to recap yet').count()) === 1 && (await p.locator('a[href="/app/focus"]:has-text("Start focusing")').count()) === 1);
  ok('Wrapped tab in study navigation', (await p.locator('nav a[href="/app/study/wrapped"][aria-current="page"]').count()) === 1);
  await p.goto(B + '/app/analytics'); await p.waitForLoadState('networkidle');
  ok('Link from analytics', (await p.locator('a[href="/app/study/wrapped"]').count()) >= 1);
  await p.goto(B + '/app/study'); await p.waitForLoadState('networkidle');
  ok('Tile on the study hub', (await p.locator('main a[href="/app/study/wrapped"]').count()) >= 1);

  // ---------------------------------------------------------------- seed real rows
  const cat = q(`insert into categories (user_id, name) values ('${A.uid}', 'Math') returning id`).split('\n')[0];
  const bio = q(`insert into categories (user_id, name) values ('${A.uid}', 'Biology') returning id`).split('\n')[0];
  const tMath = q(`insert into tasks (user_id, title, category_id) values ('${A.uid}', 'Algebra', '${cat}') returning id`).split('\n')[0];
  const tBio = q(`insert into tasks (user_id, title, category_id, status, completed_at, completed_day) values ('${A.uid}', 'Cells', '${bio}', 'completed', now(), current_date) returning id`).split('\n')[0];
  session(A.uid, 1, 3000, 20, tMath);
  session(A.uid, 2, 1500, 20, tMath);
  session(A.uid, 2, 600, 8, tBio);
  session(A.uid, 3, 1200, 15); // no task: "No subject"
  session(A.uid, 0, 900, 10, tMath, 'abandoned'); // started, not finished: not counted as study time
  session(A.uid, 10, 1800, 9, tBio); // previous 7-day window
  session(O.uid, 1, 14000, 12); // another user's time must never show up
  const deck = q(`insert into flashcard_decks (user_id, title, subject) values ('${A.uid}', 'Elements', 'Chemistry') returning id`).split('\n')[0];
  const card = q(`insert into flashcards (deck_id, user_id, front, back) values ('${deck}', '${A.uid}', 'H', 'Hydrogen') returning id`).split('\n')[0];
  q(`insert into flashcard_reviews (card_id, user_id, grade, interval_days) values ('${card}', '${A.uid}', 2, 1), ('${card}', '${A.uid}', 3, 4)`);
  const test = q(`insert into practice_tests (user_id, title, source, questions) values ('${A.uid}', 'Quiz', 'deck', '[]') returning id`).split('\n')[0];
  q(`insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by) values ('${test}', '${A.uid}', '[]', '[]', 3, 4, 'match')`);

  // ---------------------------------------------------------------- last 7 days
  await p.goto(B + '/app/study/wrapped?p=7d'); await p.waitForLoadState('networkidle');
  const hours = (await p.locator('[data-testid=wrapped-hours]').textContent()).trim();
  ok('Hours studied (6300 s → 1.8 hours)', hours === '1.8 hours', hours);
  ok('Sessions and active days', (await p.locator('text=4 sessions on 3 days').count()) >= 1);
  ok('Comparison with the previous 7 days', (await p.locator('text=+250% vs the previous period').count()) === 1);
  ok('Top subject is Math with its share', (await p.locator('[data-testid=wrapped-top]').textContent()).includes('Math') && (await p.locator('text=71% of your study time · 1 h 15 min').count()) >= 1);
  ok('"No subject" listed with a hint, never the top', (await p.locator('li:has-text("No subject")').count()) >= 1 && (await p.locator('text=Give your tasks a category').count()) >= 1);
  ok('Longest session and longest streak', (await p.locator('li:has-text("Longest session")').first().textContent()).includes('50 min') && (await p.locator('li:has-text("Longest streak")').first().textContent()).includes('3 days'));
  ok('Finished vs started sessions (abandoned counted only as started)', (await p.locator('li:has-text("Sessions finished")').first().textContent()).includes('80%'));
  ok('Study style from start hours', (await p.locator('text=Evening studier').count()) >= 1);
  ok('Tasks completed counted', (await p.locator('li:has-text("Tasks completed")').first().textContent()).includes('1'));
  ok('Flashcards and tests from real rows', (await p.locator('li:has-text("Cards reviewed")').first().textContent()).includes('2') && (await p.locator('text=Chemistry').count()) >= 1 && (await p.locator('li:has-text("Average test score")').first().textContent()).includes('75%'));
  ok('Another user\'s sessions are not included', !(await p.content()).includes('3 h 53 min') && hours === '1.8 hours');
  ok('Heatmap has one cell per day with a title', (await p.locator('figure span[title$=" min"]').count()) >= 7);

  // ---------------------------------------------------------------- periods
  await p.goto(B + '/app/study/wrapped?p=all'); await p.waitForLoadState('networkidle');
  const hAll = (await p.locator('[data-testid=wrapped-hours]').textContent()).trim();
  ok('All time includes older sessions (8100 s → 2.3 hours)', hAll === '2.3 hours', hAll);
  ok('All time has no comparison line', (await p.locator('text=vs the previous period').count()) === 0);
  await p.goto(B + '/app/study/wrapped?p=nonsense'); await p.waitForLoadState('networkidle');
  ok('Unknown period falls back to 30 days', (await p.locator('nav a[aria-current="page"]:has-text("Last 30 days")').count()) === 1);

  // ---------------------------------------------------------------- story mode
  await p.goto(B + '/app/study/wrapped?p=7d'); await p.waitForLoadState('networkidle');
  await p.click('button:has-text("Play your recap")');
  const story = p.locator('[data-testid=wrapped-story]');
  ok('Story opens as a dialog', (await story.count()) === 1 && (await story.getAttribute('aria-modal')) === 'true');
  const steps = Number(((await story.locator('text=/^1 of \\d+$/').textContent()) || '').split(' of ')[1]);
  ok('Story has a slide for each section', steps === 7, steps);
  await story.locator('button:has-text("Next")').click();
  ok('Slide 2: hours', (await story.locator('text=You studied').count()) === 1 && (await story.locator('text=1.8 hours').count()) === 1);
  await p.keyboard.press('ArrowRight');
  ok('Arrow key moves to the subject slide', (await story.locator('text=Your top subject').count()) === 1 && (await story.locator('p:text-is("Math")').count()) === 1);
  for (let k = 0; k < 6; k++) await p.keyboard.press('ArrowRight');
  ok('Last slide offers a summary to copy', (await story.locator('button:has-text("Copy summary")').count()) === 1 && (await story.locator('text=Top subject: Math.').count()) === 1);
  await p.keyboard.press('Escape');
  ok('Escape closes the story', (await story.count()) === 0);

  // ---------------------------------------------------------------- Russian
  q(`update users set locale = 'ru' where id = '${A.uid}'`);
  await p.goto(B + '/app/study/wrapped?p=7d'); await p.waitForLoadState('networkidle');
  const ru = (await p.locator('[data-testid=wrapped-hours]').textContent()).trim();
  ok('Russian page with correct plural', (await p.locator('h1:has-text("Итоги учёбы")').count()) === 1 && ru === '1,8 часа', ru);
  ok('Russian sessions/days plurals', (await p.locator('text=4 сессии за 3 дня').count()) >= 1);
  q(`update users set locale = 'en' where id = '${A.uid}'`);

  // ---------------------------------------------------------------- phone
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await A.ctx.storageState() });
  const mp = await m.newPage(); mp.on('pageerror', (e) => errs.push('m ' + e.message.slice(0, 80)));
  for (const per of ['7d', 'year']) {
    await mp.goto(B + `/app/study/wrapped?p=${per}`); await mp.waitForLoadState('networkidle');
    const w = await mp.evaluate(() => document.documentElement.scrollWidth);
    ok(`No horizontal scroll at 390px (${per})`, w <= 390, w);
  }
  await mp.click('button:has-text("Play your recap")');
  const box = await mp.locator('[data-testid=wrapped-story]').boundingBox();
  ok('Story fills the phone screen', box && box.width === 390 && box.height >= 840);
  await m.close();

  q(`delete from users where id in ('${A.uid}', '${O.uid}')`);
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
