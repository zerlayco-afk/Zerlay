// Optional parent portal: the student invites with a code, the parent requests, the student approves and can revoke.
// The parent sees only the summary (consistency, class work completion, deadlines, weekly numbers): never tutor chats,
// notes, personal task names, AI history or test answers.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();

async function signup(b, uname, type, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const says = (p, text) => p.waitForSelector(`text=${text}`, { timeout: 10000 }).then(() => true, () => false);

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const S = await signup(b, 'pps' + id, 'student', errs);
  const P = await signup(b, 'ppp' + id, 'personal', errs);
  const O = await signup(b, 'ppo' + id, 'personal', errs);

  // ---------------------------------------------------------------- invite
  await S.p.goto(B + '/app/settings'); await S.p.waitForLoadState('networkidle');
  ok('Settings: parent access card explains what is and isn’t shared', (await S.p.locator('#parents').innerText()).includes('They never see: tutor chats, notes'));
  await S.p.click('#parents button:has-text("Create a parent code")');
  await S.p.waitForSelector('[data-testid=parent-code]');
  const code = (await S.p.locator('[data-testid=parent-code]').innerText()).trim();
  ok('8-character code shown and stored as an invite (7 days)', /^[A-Z2-9]{8}$/.test(code) && q(`select status || ' ' || (expires_at > now() + interval '6 days') from parent_links where code='${code}'`) === 'invited true', code);

  // ---------------------------------------------------------------- parent requests
  await P.p.goto(B + '/app/parent'); await P.p.waitForLoadState('networkidle');
  await P.p.fill('#p-code', 'ZZZZ2222'); await P.p.click('button:has-text("Send request")');
  ok('Wrong code refused', await says(P.p, 'This code isn’t valid'));
  await P.p.fill('#p-code', code.slice(0, 4) + '-' + code.slice(4).toLowerCase()); await P.p.click('button:has-text("Send request")');
  ok('Code accepted (dash and lower case allowed): request pending', (await says(P.p, 'Request sent')) && q(`select status from parent_links where code='${code}'`) === 'pending');
  ok('Parent account type set, Parent view in the menu', q(`select account_type from users where id='${P.uid}'`) === 'parent' && await (async () => { await P.p.reload(); return (await P.p.locator('aside a[href="/app/parent"]').count()) === 1; })());
  ok('Nothing visible before the student approves', (await P.p.locator('[data-testid=parent-student]').count()) === 0 && (await P.p.locator('[data-testid=parent-waiting]').innerText()).includes(`Name pps${id}`));
  ok('Student notified of the request', q(`select count(*) from notifications where user_id='${S.uid}' and title='Parent link request'`) === '1');
  await O.p.goto(B + '/app/parent'); await O.p.fill('#p-code', code); await O.p.click('button:has-text("Send request")');
  ok('A used code can’t be reused by someone else', await says(O.p, 'This code isn’t valid'));
  await S.p.goto(B + '/app/parent'); await S.p.fill('#p-code', code); await S.p.click('button:has-text("Send request")');
  ok('Code is single-use (the student can’t claim it either)', await says(S.p, 'This code isn’t valid'));

  // ---------------------------------------------------------------- approve
  await S.p.goto(B + '/app/settings'); await S.p.waitForLoadState('networkidle');
  ok('Student sees who asked', (await S.p.locator('[data-testid=parent-links] [data-status=pending]').innerText()).includes(`Name ppp${id} wants to see your summary`));
  await S.p.click('[data-testid=parent-links] [data-status=pending] button:has-text("Approve")');
  await S.p.waitForSelector('[data-testid=parent-links] [data-status=active]');
  ok('Approved: link active, parent notified', q(`select status from parent_links where code='${code}'`) === 'active' && q(`select count(*) from notifications where user_id='${P.uid}' and title='Parent link approved'`) === '1');

  // ---------------------------------------------------------------- the student's data (private and shareable)
  q(`insert into tutor_messages (user_id, subject, role, content, source) values ('${S.uid}', 'Bio', 'user', 'Secret tutor question ${id}', 'ai')`);
  q(`insert into study_notes (user_id, title, source_text, summary, key_points, terms, source) values ('${S.uid}', 'Secret note ${id}', 'text', 'sum', '[]', '[]', 'offline')`);
  q(`insert into tasks (user_id, title, status, completed_at, completed_day) values ('${S.uid}', 'Secret personal task ${id}', 'completed', now(), current_date)`);
  q(`insert into focus_sessions (user_id, kind, planned_sec, actual_sec, started_at, ended_at, status, local_day) values ('${S.uid}', 'focus', 1800, 1800, now() - interval '1 hour', now() - interval '30 minutes', 'completed', current_date)`);
  const T = await signup(b, 'ppt' + id, 'teacher', errs);
  const cls = q(`insert into classes (teacher_id, name, code) values ('${T.uid}', 'Bio 9 ${id}', lpad((floor(random() * 1000000))::int::text, 6, '0')) returning id`).split('\n')[0];
  q(`insert into class_members (class_id, user_id, status, approved_at) values ('${cls}', '${S.uid}', 'active', now())`);
  const a1 = q(`insert into class_assignments (class_id, kind, title, due_date) values ('${cls}', 'task', 'Read chapter 7 ${id}', current_date + 3) returning id`).split('\n')[0];
  const a2 = q(`insert into class_assignments (class_id, kind, title, due_date) values ('${cls}', 'task', 'Worksheet ${id}', current_date - 1) returning id`).split('\n')[0];
  q(`insert into tasks (user_id, title, assignment_id, status, completed_at, completed_day) values ('${S.uid}', 'Read chapter 7 ${id}', '${a1}', 'completed', now(), current_date)`);
  q(`insert into tasks (user_id, title, assignment_id, due_date) values ('${S.uid}', 'Worksheet ${id}', '${a2}', current_date - 1)`);
  q(`insert into exams (user_id, title, exam_date) values ('${S.uid}', 'Biology final ${id}', current_date + 10)`);
  const test = q(`insert into practice_tests (user_id, title, source, questions) values ('${S.uid}', 'Secret test ${id}', 'deck', '[{"type":"mcq","prompt":"Secret question ${id}","options":["a","b"],"answer":0}]') returning id`).split('\n')[0];
  q(`insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by) values ('${test}', '${S.uid}', '[0]', '[{"correct":true}]', 3, 4, 'match')`);

  // ---------------------------------------------------------------- parent summary
  await P.p.goto(B + '/app/parent'); await P.p.waitForLoadState('networkidle');
  const card = P.p.locator('[data-testid=parent-student]');
  ok('Parent sees the student summary', (await card.count()) === 1 && (await card.locator('h2').innerText()).includes(`Name pps${id}`));
  ok('Consistency: 1 active day in the last 14', (await P.p.locator('[data-testid=p-active]').innerText()).includes('1 active day'));
  const wk = (await P.p.locator('[data-testid=p-week]').innerText()).replace(/\s+/g, ' ');
  ok('This week: 30 min focus, 2 tasks done, 1 test, 75% average', wk.includes('30 min') && wk.includes('Tasks done 2') && wk.includes('Practice tests 1') && wk.includes('75%'), wk);
  ok('Class work: 1 of 2 done, 1 overdue', (await P.p.locator('[data-testid=p-assign]').innerText()).includes('1 of 2') && (await P.p.locator('[data-testid=p-assign]').innerText()).includes('1 overdue'));
  const dl = await P.p.locator('[data-testid=p-deadlines]').innerText();
  ok('Deadlines: class assignment and exam', dl.includes(`Read chapter 7 ${id}`) && dl.includes(`Bio 9 ${id}`) && dl.includes(`Exam: Biology final ${id}`));
  const html = await P.p.content();
  ok('Never shown: tutor chats, notes, personal task names, test questions', !html.includes(`Secret tutor question ${id}`) && !html.includes(`Secret note ${id}`) && !html.includes(`Secret personal task ${id}`) && !html.includes(`Secret question ${id}`) && !html.includes(`Secret test ${id}`));
  for (const path of ['/app/study/notes', '/app/study/tutor', '/app/tasks']) {
    await P.p.goto(B + path); await P.p.waitForLoadState('networkidle');
  }
  ok('The parent’s own pages show none of the student’s data', !(await P.p.content()).includes(`Secret personal task ${id}`));
  ok('Unlinked user sees no summary', await (async () => { await O.p.goto(B + '/app/parent'); await O.p.waitForLoadState('networkidle'); return (await O.p.locator('[data-testid=parent-student]').count()) === 0 && !(await O.p.content()).includes(`Name pps${id}`); })());

  // ---------------------------------------------------------------- limits, expiry, revoke
  q(`insert into parent_links (student_id, code, expires_at) values ('${S.uid}', 'EXPD${id.slice(0, 4).replace(/[01]/g, '7')}', now() - interval '1 minute')`);
  await O.p.fill('#p-code', `EXPD${id.slice(0, 4).replace(/[01]/g, '7')}`); await O.p.click('button:has-text("Send request")');
  ok('Expired code refused', await says(O.p, 'This code has expired'));
  await S.p.goto(B + '/app/settings'); await S.p.waitForLoadState('networkidle');
  for (let i = 0; i < 2; i++) { await S.p.click('#parents button:has-text("Create a parent code")'); await S.p.waitForTimeout(800); }
  await S.p.click('#parents button:has-text("Create a parent code")');
  ok('At most 3 links and invites', (await says(S.p, 'You can have up to 3 parent links and invites')) && q(`select count(*) from parent_links where student_id='${S.uid}' and (status in ('pending','active') or (status='invited' and expires_at > now()))`) === '3');
  await S.p.reload(); await S.p.waitForLoadState('networkidle');
  await S.p.click('[data-testid=parent-links] [data-status=active] button:has-text("Remove access")');
  await S.p.waitForSelector('[data-testid=parent-links] [data-status=active]', { state: 'detached' });
  ok('Student revokes: link revoked, parent notified', q(`select status from parent_links where code='${code}'`) === 'revoked' && q(`select count(*) from notifications where user_id='${P.uid}' and title='Parent link ended'`) === '1');
  await P.p.goto(B + '/app/parent'); await P.p.waitForLoadState('networkidle');
  ok('After revoking, the parent sees nothing', (await P.p.locator('[data-testid=parent-student]').count()) === 0 && !(await P.p.content()).includes(`Read chapter 7 ${id}`));

  q(`delete from users where id in ('${S.uid}', '${P.uid}', '${O.uid}', '${T.uid}')`);
  ok('Deleting the student removes the links', q(`select count(*) from parent_links where student_id='${S.uid}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
