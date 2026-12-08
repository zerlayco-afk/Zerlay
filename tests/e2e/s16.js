// Classroom plus: code expiry, announcements, homework submissions, teacher feedback, class stats with
// filters, CSV export, and the server-side checks behind each (replayed requests from the wrong account).
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tab = (p, name) => p.click(`button[role=tab]:has-text("${name}")`);

async function signup(b, uname, type, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  if (type) await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const cookiesOf = async (ctx) => (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
// Records the next server-action POST whose body contains `marker`, so it can be replayed with other cookies.
function capture(p, marker) {
  const box = { req: null };
  p.on('request', (r) => { if (!box.req && r.method() === 'POST' && r.headers()['next-action'] && (r.postData() || '').includes(marker)) box.req = { headers: r.headers(), body: r.postData(), url: r.url() }; });
  return box;
}
// In-page fetch: the session cookie is Secure in production builds, so only the browser itself sends it.
const get = (p, url) => p.evaluate(async (u) => { const r = await fetch(u); return { status: r.status, ct: r.headers.get('content-type') || '', text: await r.text() }; }, url);
const replay = async (box, cookie) => box.req ? (await fetch(box.req.url, { method: 'POST', headers: { ...box.req.headers, cookie }, body: box.req.body })).text() : 'not captured';

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const T = await signup(b, 'cpt' + id, 'teacher', errs), S1 = await signup(b, 'cpa' + id, 'student', errs), S2 = await signup(b, 'cpb' + id, 'student', errs), U = await signup(b, 'cpu' + id, 'student', errs);
  const t = T.p;

  // ---------------------------------------------------------------- class + code expiry
  await t.goto(B + '/app/classes'); await t.waitForLoadState('networkidle');
  await t.fill('#cl-name', 'Plus class ' + id); await t.click('button:has-text("Create")');
  await t.waitForURL(/\/app\/classes\/[0-9a-f-]{36}$/);
  const classId = t.url().split('/').pop();
  ok('New class code never expires by default', (await t.locator('[data-testid=code-expiry]').innerText()) === 'Never expires');
  const code0 = q(`select code from classes where id='${classId}'`);
  await t.selectOption('#code-exp', '7'); await t.click('button:has-text("New code")'); await sleep(1500);
  const code1 = q(`select code from classes where id='${classId}'`);
  ok('New code with a 7-day expiry', code1 !== code0 && q(`select (code_expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour')::text from classes where id='${classId}'`) === 'true');
  ok('Teacher sees until when the code works', (await t.locator('[data-testid=code-expiry]').innerText()).startsWith('Valid until'));

  for (const S of [S1, S2]) { await S.p.goto(B + '/app/classes'); await S.p.fill('#cl-code', code1); await S.p.click('button:has-text("Join")'); await S.p.waitForSelector('text=Request sent'); }
  await t.reload(); await t.waitForLoadState('networkidle');
  for (let i = 0; i < 2; i++) { await t.locator('button:has-text("Approve")').first().click(); await sleep(1500); }
  ok('Two students approved', q(`select count(*) from class_members where class_id='${classId}' and status='active'`) === '2');

  q(`update classes set code_expires_at = now() - interval '1 hour' where id='${classId}'`);
  await U.p.goto(B + '/app/classes'); await U.p.fill('#cl-code', code1); await U.p.click('button:has-text("Join")');
  await U.p.waitForSelector('text=This class code has expired');
  ok('Expired code refused by the server', q(`select count(*) from class_members where class_id='${classId}' and user_id='${U.uid}'`) === '0');
  await t.reload(); await t.waitForLoadState('networkidle');
  ok('Teacher sees the code has expired', (await t.locator('[data-testid=code-expiry]').innerText()).includes('expired'));
  await t.selectOption('#code-exp', '0'); await t.click('button:has-text("New code")'); await sleep(1500);
  ok('Fresh code without expiry', q(`select (code_expires_at is null)::text from classes where id='${classId}'`) === 'true');

  // ---------------------------------------------------------------- announcements
  const annBox = capture(t, 'Exam on Friday');
  await t.fill('#ann-body', `Exam on Friday ${id}`); await t.click('button:has-text("Post")');
  await t.waitForSelector('text=Announcement posted');
  ok('Announcement saved', q(`select count(*) from class_announcements where class_id='${classId}'`) === '1');
  ok('Both students notified', q(`select count(*) from notifications where user_id in ('${S1.uid}','${S2.uid}') and title = 'Announcement: Plus class ${id}'`) === '2');
  await S1.p.goto(B + `/app/classes/${classId}`); await S1.p.waitForLoadState('networkidle');
  ok('Student sees the announcement', (await S1.p.locator(`section[aria-labelledby=ann-s] >> text=Exam on Friday ${id}`).count()) === 1);
  const annText = await replay(annBox, await cookiesOf(S1.ctx));
  ok('Server refuses an announcement from a student', q(`select count(*) from class_announcements where class_id='${classId}'`) === '1' && annText.includes('Class not found'), annText.slice(0, 60));

  // ---------------------------------------------------------------- homework + a task, both with topics
  await tab(t, 'Assign');
  await t.click('button[role=radio]:has-text("Homework")');
  await t.fill('#as-title', `Essay ${id}`); await t.fill('#as-topic', 'Essays'); await t.fill('#as-due', '2030-01-10');
  await t.click('form button:has-text("Assign")'); await t.waitForSelector('text=Assigned to 2 students');
  await t.click('button[role=radio]:has-text("Task")');
  await t.fill('#as-title', `Fractions sheet ${id}`); await t.fill('#as-topic', 'Fractions'); await t.fill('#as-due', '2026-01-05');
  await t.click('form button:has-text("Assign")'); await t.waitForSelector('text=Assigned to 2 students');
  const hwId = q(`select id from class_assignments where class_id='${classId}' and kind='homework'`);
  ok('Homework saved with its topic', q(`select topic from class_assignments where id='${hwId}'`) === 'Essays');
  ok('Homework also lands in each student’s task list', q(`select count(*) from tasks where assignment_id='${hwId}' and description like '%Submit your answer on the class page%'`) === '2');

  // ---------------------------------------------------------------- student submits, then edits
  const s1 = S1.p;
  await s1.reload(); await s1.waitForLoadState('networkidle');
  await s1.fill(`#hw-${hwId}`, `My first answer ${id}`); await s1.click(`li[data-assignment="Essay ${id}"] button:has-text("Submit")`);
  await s1.waitForSelector(`li[data-assignment="Essay ${id}"] >> text=Submitted`);
  ok('Homework submitted', q(`select body from class_submissions where assignment_id='${hwId}' and user_id='${S1.uid}'`) === `My first answer ${id}`);
  ok('Homework pays 20 base points once', q(`select string_agg(amount || '/' || competitive, ',') from xp_transactions where user_id='${S1.uid}' and ref_key='hw:${hwId}'`) === '20/true');
  ok('Teacher notified of the submission', q(`select count(*) from notifications where user_id='${T.uid}' and title = 'Homework submitted: Essay ${id}'`) === '1');
  const subBox = capture(s1, 'Second answer');
  await s1.click(`li[data-assignment="Essay ${id}"] button:has-text("Edit answer")`);
  await s1.fill(`#hw-${hwId}`, `Second answer ${id}`); await s1.click(`li[data-assignment="Essay ${id}"] button:has-text("Submit again")`);
  await s1.waitForSelector(`text=Second answer ${id}`);
  ok('Resubmitting replaces the answer (one row)', q(`select count(*) || ' ' || max(body) from class_submissions where assignment_id='${hwId}' and user_id='${S1.uid}'`) === `1 Second answer ${id}`);
  ok('Resubmitting does not pay again', q(`select count(*) from xp_transactions where user_id='${S1.uid}' and reason='homework'`) === '1');
  const uText = await replay(subBox, await cookiesOf(U.ctx));
  ok('Server refuses a submission from a non-member', q(`select count(*) from class_submissions where user_id='${U.uid}'`) === '0' && !uText.includes('"ok":true'));

  // ---------------------------------------------------------------- teacher: stats, filters, feedback
  await t.reload(); await t.waitForLoadState('networkidle'); await tab(t, 'Progress');
  ok('Completion: 1 of 4 student-assignments', (await t.locator('[data-testid=st-completion]').innerText()) === '25%');
  ok('Hardest topic waits for scores', (await t.locator('[data-testid=st-hardest]').innerText()) === '–');
  const od = await t.locator('[data-testid=overdue-list]').innerText();
  ok('Overdue list names both students', od.includes(`Name cpa${id}`) && od.includes(`Name cpb${id}`), od.replace(/\s+/g, ' ').slice(0, 80));
  await t.selectOption('#f-s', S2.uid);
  ok('Student filter: second student 0%', (await t.locator('[data-testid=st-completion]').innerText()) === '0%');
  await t.selectOption('#f-s', '');
  await t.selectOption('#f-a', hwId);
  ok('Assignment filter: homework 50%', (await t.locator('[data-testid=st-completion]').innerText()) === '50%');
  ok('Teacher reads the student’s answer', (await t.locator(`section[aria-labelledby=review-h] >> text=Second answer ${id}`).count()) === 1);
  const fbBox = capture(t, 'Good structure');
  await t.fill(`#fb-${hwId}-${S1.uid}`, `Good structure ${id}`); await t.fill(`#sc-${hwId}-${S1.uid}`, '85');
  await t.locator(`li[data-student="Name cpa${id}"] button:has-text("Send feedback")`).click();
  await t.waitForSelector(`text=Feedback sent to Name cpa${id}`);
  ok('Feedback and score saved', q(`select feedback || ' ' || score from class_submissions where assignment_id='${hwId}' and user_id='${S1.uid}'`) === `Good structure ${id} 85`);
  ok('Score 85 pays the +10 homework bonus once', q(`select string_agg(amount || '/' || reason, ',') from xp_transactions where user_id='${S1.uid}' and ref_key='hw-good:${hwId}'`) === '10/homework_feedback');
  ok('Student notified of feedback', q(`select count(*) from notifications where user_id='${S1.uid}' and title = 'Feedback on Essay ${id}'`) === '1');
  ok('Average score updates', (await t.locator('[data-testid=st-avg]').innerText()) === '85%');
  ok('Hardest topic from scores', (await t.locator('[data-testid=st-hardest]').innerText()) === 'Essays');
  await t.selectOption('#f-a', ''); await t.fill('#f-from', '2029-01-01');
  ok('Date filter: only the 2030 homework counts', (await t.locator('[data-testid=st-completion]').innerText()) === '50%');
  await t.fill('#f-from', '');
  const fbText = await replay(fbBox, await cookiesOf(S2.ctx));
  ok('Server refuses feedback from a student', q(`select feedback from class_submissions where assignment_id='${hwId}' and user_id='${S1.uid}'`) === `Good structure ${id}` && !fbText.includes('"ok":true'));

  // ---------------------------------------------------------------- what each student sees
  await s1.reload(); await s1.waitForLoadState('networkidle');
  const fbCard = await s1.locator('[data-testid=feedback]').innerText();
  ok('Student sees feedback and score', fbCard.includes(`Good structure ${id}`) && fbCard.includes('85%'));
  ok('Student sees own performance', (await s1.locator('section[aria-labelledby=my-perf]').innerText()).includes('50%'));
  await S2.p.goto(B + `/app/classes/${classId}`); await S2.p.waitForLoadState('networkidle');
  const html2 = await S2.p.content();
  ok('Other student sees neither the answer nor the feedback', !html2.includes(`Second answer ${id}`) && !html2.includes(`Good structure ${id}`) && (await S2.p.locator('[data-testid=feedback]').count()) === 0);

  // ---------------------------------------------------------------- CSV export
  q(`update users set display_name = '=SUM(A1)' where id='${S2.uid}'`);
  const csvRes = await get(t, `/app/classes/${classId}/export`);
  const csv = csvRes.text;
  ok('CSV export for the teacher', csvRes.status === 200 && csvRes.ct.includes('text/csv') && csv.includes('"Student","Username","Assignment"'), csvRes.status);
  ok('CSV has the score and feedback', csv.includes(`Good structure ${id}`) && csv.includes('85'));
  ok('CSV neutralises formula-like cells', csv.includes("'=SUM(A1)") && !/(^|,)"?=SUM/m.test(csv));
  const one = (await get(t, `/app/classes/${classId}/export?student=${S1.uid}`)).text;
  ok('CSV follows the student filter', one.includes(`cpa${id}`) && !one.includes(`cpb${id}`));
  ok('CSV: student of the class gets 404', (await get(S1.p, `/app/classes/${classId}/export`)).status === 404);
  ok('CSV: outsider gets 404', (await get(U.p, `/app/classes/${classId}/export`)).status === 404);
  ok('CSV: signed out gets 401', (await fetch(B + `/app/classes/${classId}/export`, { redirect: 'manual' })).status === 401);

  // ---------------------------------------------------------------- archived class refuses submissions
  q(`update classes set archived_at = now() where id='${classId}'`);
  const arch = await replay(subBox, await cookiesOf(S1.ctx));
  ok('Archived class refuses homework', arch.includes('archived') && q(`select body from class_submissions where assignment_id='${hwId}' and user_id='${S1.uid}'`) === `Second answer ${id}`, arch.slice(0, 60));
  q(`update classes set archived_at = null where id='${classId}'`);

  // ---------------------------------------------------------------- delete announcement, language, phone
  await tab(t, 'Overview');
  await t.locator('section[aria-labelledby=ann-t] button[aria-label="Delete"]').click(); await sleep(1500);
  ok('Teacher deletes the announcement', q(`select count(*) from class_announcements where class_id='${classId}'`) === '0');
  q(`update users set locale = 'ru' where id='${S1.uid}'`);
  await s1.reload(); await s1.waitForLoadState('networkidle');
  ok('RU: student page in Russian', (await s1.locator('text=Мои результаты').count()) === 1 && (await s1.locator('text=Отзыв учителя').count()) === 1);
  const m = await T.ctx.newPage(); await m.setViewportSize({ width: 390, height: 844 });
  await m.goto(B + `/app/classes/${classId}`); await m.waitForLoadState('networkidle'); await tab(m, 'Progress'); await sleep(300);
  const w = await m.evaluate(() => document.documentElement.scrollWidth);
  ok('Progress tab: no horizontal scroll at 390px', w <= 390, w);

  q(`delete from users where id in ('${T.uid}','${S1.uid}','${S2.uid}','${U.uid}')`);
  ok('Deleting users cascades announcements and submissions', q(`select count(*) from class_submissions where assignment_id='${hwId}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
