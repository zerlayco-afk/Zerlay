// Productivity: postpone counting, calendar move (drag and drop + keyboard "Move to date"), focus and class work
// in the calendar, coach patterns from real data, class league (opt-in) and streak league.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const day = (n) => q(`select ((now() at time zone 'UTC')::date + ${n})::text`);

async function signup(b, uname, type, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const A = await signup(b, 'pra' + id, 'student', errs); const p = A.p;
  const today = day(0), tomorrow = day(1), in3 = day(3);
  const month = today.slice(0, 7);
  // The test moves tasks inside the current month only.
  const inMonth = (d) => d.slice(0, 7) === month;

  // ---------------------------------------------------------------- calendar: move with the keyboard form
  const t1 = q(`insert into tasks (user_id, title, due_date) values ('${A.uid}', 'Essay draft ${id}', '${today}') returning id`).split('\n')[0];
  q(`insert into focus_sessions (user_id, kind, planned_sec, actual_sec, started_at, ended_at, status, local_day) values ('${A.uid}', 'focus', 1500, 1500, now() - interval '1 hour', now() - interval '35 minutes', 'completed', '${today}')`);
  await p.goto(B + '/app/study/calendar'); await p.waitForLoadState('networkidle');
  ok('Calendar shows today’s focus minutes', (await p.locator('[data-testid=day-focus]').innerText()).includes('25 min'));
  const moveTarget = inMonth(tomorrow) ? tomorrow : today;
  if (moveTarget !== today) {
    await p.fill(`input[aria-label="Move “Essay draft ${id}” to date"]`, tomorrow);
    await p.click(`li[data-task="${t1}"] button:has-text("Move")`);
    await p.waitForSelector('text=Moved to');
    ok('Keyboard “Move to date”: due date changed, counted as postponed', q(`select due_date::text || ' ' || postponed_count from tasks where id='${t1}'`) === `${tomorrow} 1`);
  } else ok('Keyboard “Move to date” (skipped on the last day of the month)', true);

  // ---------------------------------------------------------------- calendar: drag and drop
  const t2 = q(`insert into tasks (user_id, title, due_date) values ('${A.uid}', 'Lab report ${id}', '${today}') returning id`).split('\n')[0];
  await p.goto(B + '/app/study/calendar'); await p.waitForLoadState('networkidle');
  await p.click(`button[data-day="${today}"]`);
  const target = inMonth(in3) ? in3 : `${month}-01`;
  await p.dragAndDrop(`li[data-task="${t2}"]`, `button[data-day="${target}"]`);
  await p.waitForSelector('text=Moved to');
  ok('Drag and drop onto a day moves the task', q(`select due_date::text from tasks where id='${t2}'`) === target);
  ok('Later day counts as postponed, earlier does not', q(`select postponed_count from tasks where id='${t2}'`) === (target > today ? '1' : '0'));
  ok('Every day of the month is a drop target', (await p.locator('button[data-day]').count()) >= 28);

  // ---------------------------------------------------------------- coach patterns
  q(`update tasks set postponed_count = 4 where id='${t1}'`);
  q(`insert into tasks (user_id, title, estimate_min) values ('${A.uid}', 'Big project ${id}', 180)`);
  q(`insert into tasks (user_id, title, due_date, estimate_min) values ('${A.uid}', 'Missed quiz ${id}', '${day(-2)}', 20)`);
  for (let i = 1; i <= 4; i++) q(`insert into focus_sessions (user_id, kind, planned_sec, actual_sec, started_at, ended_at, status, local_day) values ('${A.uid}', 'focus', 1500, 1500, (current_date - ${i})::timestamp + interval '13 hours', (current_date - ${i})::timestamp + interval '13 hours 25 minutes', 'completed', current_date - ${i})`);
  q(`update users set timezone = 'UTC' where id='${A.uid}'`);
  await p.goto(B + '/app/coach'); await p.waitForLoadState('networkidle');
  await p.click('[data-testid=patterns] summary');
  const kinds = await p.$$eval('[data-pattern]', (els) => els.map((e) => e.getAttribute('data-pattern')).sort().join(','));
  ok('Coach shows patterns from real data: postponed, late start, overload, recovery', kinds === 'late_start,overload,postponed,recovery', kinds);
  const pt = await p.locator('[data-testid=patterns]').innerText();
  ok('Patterns name the tasks and times', pt.includes(`Essay draft ${id}”`) && pt.includes('moved 4 times') && pt.includes('13:00') && pt.includes(`Big project ${id}`) && pt.includes(`Missed quiz ${id}`), pt.replace(/\s+/g, ' ').slice(0, 200));
  const B2 = await signup(b, 'prb' + id, 'student', errs);
  await B2.p.goto(B + '/app/coach'); await B2.p.waitForLoadState('networkidle');
  ok('New user with no data: no patterns shown', (await B2.p.locator('[data-testid=patterns]').count()) === 0);

  // ---------------------------------------------------------------- class league (opt-in)
  const T = await signup(b, 'prt' + id, 'teacher', errs);
  const cls = q(`insert into classes (teacher_id, name, code) values ('${T.uid}', 'League ${id}', lpad((floor(random() * 1000000))::int::text, 6, '0')) returning id`).split('\n')[0];
  q(`insert into class_members (class_id, user_id, status, approved_at) values ('${cls}', '${A.uid}', 'active', now()), ('${cls}', '${B2.uid}', 'active', now())`);
  const asg = q(`insert into class_assignments (class_id, kind, title, due_date) values ('${cls}', 'task', 'Read ch. 5 ${id}', '${today}') returning id`).split('\n')[0];
  q(`insert into tasks (user_id, title, due_date, assignment_id) values ('${A.uid}', 'Read ch. 5 ${id}', '${today}', '${asg}')`);
  await p.goto(B + '/app/study/calendar'); await p.waitForLoadState('networkidle');
  await p.click(`button[data-day="${today}"]`);
  ok('Class assignment marked “Class” in the calendar', (await p.locator(`li:has-text("Read ch. 5 ${id}") >> text=Class`).count()) === 1);

  await p.goto(B + `/app/classes/${cls}`); await p.waitForLoadState('networkidle');
  ok('Class league is off by default: nobody listed', (await p.locator('[data-testid=class-league]').innerText()).includes('Nobody has joined the class league yet'));
  const test = q(`insert into practice_tests (user_id, title, source, questions) values ('${A.uid}', 'Quiz', 'deck', '[]') returning id`).split('\n')[0];
  q(`insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by) values ('${test}', '${A.uid}', '[]', '[]', 1, 2, 'match')`);
  await p.click('[data-testid=class-league] label:has-text("Show me in the class league")');
  await p.waitForSelector('[data-testid=class-league] ol li');
  ok('Opt in: listed with real points (10 per test)', (await p.locator('[data-testid=class-league] ol').innerText()).replace(/\s+/g, ' ').includes('1 You 10 pts') && q(`select league_opt_in from class_members where class_id='${cls}' and user_id='${A.uid}'`) === 't');
  await B2.p.goto(B + `/app/classes/${cls}`); await B2.p.waitForLoadState('networkidle');
  const bl = await B2.p.locator('[data-testid=class-league] ol').innerText();
  ok('Classmate who did not opt in sees only opted-in members, not themselves', bl.includes(`Name pra${id}`) && !bl.includes('You'));
  await p.click('[data-testid=class-league] label:has-text("Show me in the class league")');
  await p.waitForSelector('text=Nobody has joined the class league yet');
  ok('Opt out removes them again', q(`select league_opt_in from class_members where class_id='${cls}' and user_id='${A.uid}'`) === 'f');
  await T.p.goto(B + `/app/classes/${cls}`); await T.p.waitForLoadState('networkidle');
  ok('Teacher view has no league toggle', (await T.p.locator('text=Show me in the class league').count()) === 0);

  // ---------------------------------------------------------------- streak league
  q(`update users set current_streak = 9 where id='${A.uid}'`);
  await B2.p.goto(B + '/app/study'); await B2.p.waitForLoadState('networkidle');
  await B2.p.click('[role=tab]:has-text("Streaks")');
  const sl = await B2.p.locator('[data-testid=league-streak]').innerText();
  ok('Streak league lists public profiles by current streak', sl.includes(`Name pra${id}`) && sl.includes('9 days'), sl.replace(/\s+/g, ' ').slice(0, 120));
  q(`update users set is_public = false where id='${A.uid}'`);
  await B2.p.reload(); await B2.p.waitForLoadState('networkidle'); await B2.p.click('[role=tab]:has-text("Streaks")');
  ok('Private profile is not listed', !(await B2.p.locator('[data-testid=league-streak]').innerText()).includes(`Name pra${id}`));

  q(`delete from users where id in ('${A.uid}', '${B2.uid}', '${T.uid}')`);
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
