// ZERLAY EDU: a teacher creates a school with a free 30-day trial, another teacher joins with the invite code,
// class limits rise while EDU is active, class templates are saved, shared and applied (students get their copies),
// the owner's school report and CSV show class totals only, and when access ends the limits go back to free
// without deleting anything. An admin can extend access. No payment runs anywhere in this flow.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();

async function signup(b, uname, type, errs, viewport = { width: 1280, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const says = (p, text) => p.waitForSelector(`text=${text}`, { timeout: 10000 }).then(() => true, () => false);
const go = async (p, path) => { await p.goto(B + path); await p.waitForLoadState('networkidle'); };
const classes = (uid, n, tag) => { for (let i = 0; i < n; i++) q(`insert into classes (teacher_id, name, code) values ('${uid}', '${tag} ${i}', lpad((floor(random() * 1000000))::int::text, 6, '0'))`); };

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);

  // ---------------------------------------------------------------- owner starts a trial
  const A = await signup(b, 'ea' + id, 'teacher', errs); const a = A.p;
  await go(a, '/app/classes');
  ok('Classes page shows the EDU banner with the free limits', (await a.locator('[data-testid=edu-banner]').innerText()).includes('up to 3 active classes'));
  await a.click('[data-testid=edu-banner]'); await a.waitForURL(/\/app\/school$/); await a.waitForLoadState('networkidle');
  ok('EDU page offers a 30-day trial without a card', (await a.locator('text=Start a free 30-day trial').count()) === 1 && (await a.locator('text=No card or payment needed').count()) === 1);
  await a.fill('#sc-name', 'School ' + id); await a.click('button:has-text("Start free trial")');
  ok('School created', await says(a, 'ZERLAY EDU is free for 30 days'));
  const S = q(`select id from schools where owner_id='${A.uid}'`);
  ok('Trial lasts 30 days and the creator is the owner', q(`select round(extract(epoch from active_until - now()) / 86400) from schools where id='${S}'`) === '30' && q(`select role from school_members where user_id='${A.uid}'`) === 'owner');
  await a.reload(); await a.waitForLoadState('networkidle');
  ok('Status shows the free trial', (await a.locator('[data-testid=edu-status]').innerText()).startsWith('Free trial until'));
  const code = (await a.locator('[data-testid=school-code]').innerText()).trim();
  ok('Owner sees an 8-character invite code', /^[A-Z0-9]{8}$/.test(code) && code === q(`select invite_code from schools where id='${S}'`), code);

  // ---------------------------------------------------------------- second teacher joins
  const T = await signup(b, 'eb' + id, 'teacher', errs); const t = T.p;
  await go(t, '/app/school');
  await t.fill('#sc-code', 'ZZZZ9999'); await t.click('button:has-text("Join")');
  ok('Wrong invite code refused', await says(t, 'No school with this invite code'));
  await t.fill('#sc-code', code.toLowerCase()); await t.click('button:has-text("Join")');
  ok('Teacher joins with the invite code (any letter case)', (await says(t, `You joined School ${id}`)) && q(`select role from school_members where user_id='${T.uid}'`) === 'teacher');
  await t.reload(); await t.waitForLoadState('networkidle');
  ok('Joined teacher sees no invite code and no school report', (await t.locator('[data-testid=school-code]').count()) === 0 && (await t.locator('[data-testid=school-report]').count()) === 0);
  ok('Owner is notified', q(`select count(*) from notifications where user_id='${A.uid}' and title like 'Name eb${id} joined%'`) === '1');

  // a student can't use EDU
  const St = await signup(b, 'es' + id, 'student', errs);
  await go(St.p, '/app/school');
  ok('Student account sees that EDU is for teachers', (await St.p.locator('text=ZERLAY EDU is for teacher accounts').count()) === 1 && (await St.p.locator('#sc-name').count()) === 0);

  // ---------------------------------------------------------------- higher limits while EDU is active
  classes(A.uid, 3, 'A' + id);
  await go(a, '/app/classes');
  ok('Banner shows EDU limits', (await a.locator('[data-testid=edu-banner]').innerText()).includes('up to 30 classes'));
  await a.fill('#cl-name', 'Biology ' + id); await a.click('button:has-text("Create")'); await a.waitForURL(/\/app\/classes\/[0-9a-f-]{36}$/);
  const cA = a.url().split('/').pop();
  ok('4th class allowed with EDU (free limit is 3)', q(`select count(*) from classes where teacher_id='${A.uid}' and archived_at is null`) === '4');
  q(`insert into users (email, password_hash, username, display_name) select 'em${id}_' || g || '@zerlay.test', 'x', 'em${id}_' || g, 'Member ' || g from generate_series(1, 40) g`);
  q(`insert into class_members (class_id, user_id, status, approved_at) select '${cA}', id, 'active', now() from users where username like 'em${id}\\_%'`);
  q(`insert into class_members (class_id, user_id, status) values ('${cA}', '${St.uid}', 'pending')`);
  await go(a, `/app/classes/${cA}`);
  await a.locator(`li:has-text("Name es${id}") button:has-text("Approve")`).click();
  await a.waitForTimeout(1500);
  ok('41st student approved with EDU (free limit is 40)', q(`select status from class_members where class_id='${cA}' and user_id='${St.uid}'`) === 'active');

  // ---------------------------------------------------------------- templates
  q(`insert into class_assignments (class_id, kind, title, topic, instructions, due_date, estimate_min) values
     ('${cA}', 'task', 'Read chapter 1 ${id}', 'Cells', 'Pages 1-10', current_date + 3, 25),
     ('${cA}', 'homework', 'Essay ${id}', '', 'One page', null, 45),
     ('${cA}', 'test', 'Quiz ${id}', '', '', null, null)`);
  await go(a, `/app/classes/${cA}`);
  await a.click('[role=tab]:has-text("Assign")');
  await a.fill('#tpl-name', 'Cells unit ' + id); await a.click('button:has-text("Save template")');
  ok('Template saved: tasks and homework kept, test left out', await says(a, 'Template saved with 2 assignments. 1 deck or test was not included.'));
  const tpl = q(`select id from class_templates where owner_id='${A.uid}'`);
  ok('Template is shared with the school by default and stores days, not dates', q(`select shared::text || '/' || school_id::text from class_templates where id='${tpl}'`) === `true/${S}` &&
    q(`select string_agg(i->>'kind' || ':' || coalesce(i->>'due_in_days', '-') || ':' || (i->>'estimate_min'), ',' order by i->>'kind') from class_templates, jsonb_array_elements(items) i where id='${tpl}'`) === 'homework:-:45,task:3:25');

  // colleague applies the shared template to their own class with two students
  classes(T.uid, 1, 'B' + id);
  const cB = q(`select id from classes where teacher_id='${T.uid}'`);
  q(`insert into users (email, password_hash, username, display_name) select 'en${id}_' || g || '@zerlay.test', 'x', 'en${id}_' || g, 'Kid ' || g from generate_series(1, 2) g`);
  q(`insert into class_members (class_id, user_id, status, approved_at) select '${cB}', id, 'active', now() from users where username like 'en${id}\\_%'`);
  await go(t, `/app/classes/${cB}`);
  await t.click('[role=tab]:has-text("Assign")');
  ok('Colleague sees the shared template with its author', (await t.locator('#tpl-pick option').first().innerText()).includes(`Name ea${id}`));
  await t.click('button:has-text("Add to this class")');
  ok('Template applied', await says(t, '2 assignments added'));
  ok('Assignments created with the due date counted from today', q(`select string_agg(kind || ':' || coalesce((due_date - current_date)::text, '-') || ':' || coalesce(estimate_min::text, '-'), ',' order by kind) from class_assignments where class_id='${cB}'`) === 'homework:-:45,task:3:25');
  ok('Each student got their own task copies (2 students × 2)', q(`select count(*) from tasks k join class_assignments x on x.id = k.assignment_id where x.class_id='${cB}'`) === '4' &&
    q(`select count(*) from tasks k join class_assignments x on x.id = k.assignment_id where x.class_id='${cB}' and k.ai_target_min = 25 and k.estimate_min = 25`) === '2');
  ok('Students notified once per apply', q(`select count(*) from notifications where title like '2 new assignments: B${id}%'`) === '2');

  // ---------------------------------------------------------------- school report
  const kid = q(`select id from users where username='en${id}_1'`);
  q(`update tasks set status = 'completed', completed_at = now() where user_id='${kid}' and assignment_id in (select id from class_assignments where class_id='${cB}' and kind='task')`);
  await go(a, '/app/school');
  const rowB = (await a.locator(`[data-testid=school-report] tr:has-text("B${id} 0") td`).allInnerTexts()).map((x) => x.trim());
  ok('Report row for the colleague’s class: 2 students, 1 of 4 tasks done (25%), 0% homework', rowB[1] === `Name eb${id}` && rowB[2] === '2' && rowB[3] === '25%' && rowB[4] === '0%', rowB.join('|'));
  ok('Report lists every active class of the school (4 + 1)', (await a.locator('[data-testid=school-report] tbody tr').count()) === 5);
  ok('Report shows no student names', !(await a.locator('[data-testid=school-report]').innerText()).includes('Kid 1'));
  // Downloads through the page (the session cookie is "secure", which the bare API client won't send over http).
  const [dl] = await Promise.all([a.waitForEvent('download'), a.click('a[href="/app/school/export"]')]);
  const body = require('fs').readFileSync(await dl.path(), 'utf8');
  ok('Owner downloads the CSV report (class totals, no student names)', dl.suggestedFilename().startsWith('zerlay-School-') && body.includes('Assigned tasks done %') && body.includes(`"B${id} 0"`) && body.includes('"25"') && !body.includes('Kid 1'), body.slice(0, 80));
  const csvT = await t.evaluate(async () => (await fetch('/app/school/export')).status);
  ok('Other teachers can’t download the school CSV', csvT === 404, csvT);

  // ---------------------------------------------------------------- access ends: back to free, nothing deleted
  q(`update schools set active_until = now() - interval '1 minute', trial_ends_at = now() - interval '1 minute' where id='${S}'`);
  await go(a, '/app/school');
  ok('Ended status explains free limits and that data is kept', (await a.locator('[data-testid=edu-status]').innerText()).includes('Classes and student work are kept'));
  await go(a, '/app/classes');
  await a.fill('#cl-name', 'Fifth ' + id); await a.click('button:has-text("Create")');
  ok('New class refused with free limits after the trial', (await says(a, 'A free teacher account can run up to 3 active classes')) && q(`select count(*) from classes where teacher_id='${A.uid}' and archived_at is null`) === '4');
  await go(t, `/app/classes/${cB}`);
  await t.click('[role=tab]:has-text("Assign")');
  ok('Templates locked after the trial', (await t.locator('text=Class templates are part of ZERLAY EDU').count()) === 1 && (await t.locator('#tpl-pick').count()) === 0);
  ok('Nothing deleted when access ended', q(`select count(*) from class_members where class_id='${cA}' and status='active'`) === '41' && q(`select count(*) from class_templates where id='${tpl}'`) === '1' && q(`select count(*) from class_assignments where class_id='${cB}'`) === '2');

  // ---------------------------------------------------------------- admin extends access
  const Ad = await signup(b, 'ed' + id, 'personal', errs);
  q(`update users set role = 'admin' where id='${Ad.uid}'`);
  await go(Ad.p, '/admin?tab=schools');
  await Ad.p.locator(`li:has-text("School ${id}") button:has-text("+30 days")`).click();
  await Ad.p.waitForTimeout(1500);
  ok('Admin extends access by 30 days (logged in the audit log)', q(`select round(extract(epoch from active_until - now()) / 86400) from schools where id='${S}'`) === '30' && q(`select count(*) from admin_audit where action='extend_school_access' and target='${S}'`) === '1');
  await go(a, '/app/school');
  ok('Owner sees Active (not trial) after the extension', (await a.locator('[data-testid=edu-status]').innerText()).startsWith('ZERLAY EDU is active until'));

  // ---------------------------------------------------------------- leaving and one trial per owner
  await go(t, '/app/school');
  await t.click('button:has-text("Leave school")');
  await t.waitForTimeout(1500);
  ok('Teacher leaves; their classes stay', q(`select count(*) from school_members where user_id='${T.uid}'`) === '0' && q(`select count(*) from classes where teacher_id='${T.uid}'`) === '1');
  q(`delete from school_members where user_id='${A.uid}'`); // simulate an owner row missing: they still can't start a second trial
  await go(a, '/app/school');
  ok('An owner can’t start a second free trial', (await a.locator('text=You’ve already used your free trial').count()) === 1 && (await a.locator('#sc-name').count()) === 0);
  q(`insert into school_members (school_id, user_id, role) values ('${S}', '${A.uid}', 'owner')`);

  // ---------------------------------------------------------------- pricing and phone layout
  await go(a, '/pricing');
  ok('Pricing EDU button leads a signed-in teacher to the EDU page', (await a.locator('[data-testid=edu-cta]').getAttribute('href')) === '/app/school');
  for (const loc of ['en', 'ru', 'az']) {
    const m = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await A.ctx.storageState() });
    await m.addCookies([{ name: 'NEXT_LOCALE', value: loc, url: B }]);
    q(`update users set locale='${loc}' where id='${A.uid}'`);
    const mp = await m.newPage(); mp.on('pageerror', (e) => errs.push('390 ' + e.message.slice(0, 80)));
    await mp.goto(B + '/app/school'); await mp.waitForLoadState('networkidle');
    const w = await mp.evaluate(() => document.documentElement.scrollWidth);
    ok(`Phone width (${loc}): EDU page fits, no sideways scroll`, w <= 390, w);
    await m.close();
  }

  q(`delete from admin_audit where admin_id='${Ad.uid}'`);
  q(`delete from users where id in ('${A.uid}', '${T.uid}', '${St.uid}', '${Ad.uid}') or username like 'em${id}\\_%' or username like 'en${id}\\_%'`);
  ok('Deleting the owner removes the school', q(`select count(*) from schools where id='${S}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
