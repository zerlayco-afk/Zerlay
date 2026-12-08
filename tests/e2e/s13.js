// Classroom with teacher control: codes, join requests, approval, assignments delivered to students
// (tasks land in their task list), progress without private data, removal. Plus the AZ / RU / ENG toggle.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const tab = (p, name) => p.click(`button[role=tab]:has-text("${name}")`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(b, uname, errs, viewport = { width: 1280, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const auto = (p) => p.on('dialog', (d) => d.accept());

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const T = await signup(b, 'clt' + id, errs), S = await signup(b, 'cls' + id, errs), U = await signup(b, 'clu' + id, errs);
  auto(T.p); auto(S.p);
  q(`update users set account_type = 'teacher' where id = '${T.uid}'`); // the teacher role itself is tested in s15
  const t = T.p, s = S.p;

  // ---------------------------------------------------------------- teacher creates a class
  await t.goto(B + '/app/classes'); await t.waitForLoadState('networkidle');
  ok('Classes link in navigation', (await t.locator('aside a[href="/app/classes"]').count()) === 1);
  await t.fill('#cl-name', '9B Biology ' + id); await t.fill('#cl-subject', 'Biology');
  await t.click('button:has-text("Create")');
  await t.waitForURL(/\/app\/classes\/[0-9a-f-]{36}$/);
  const classId = t.url().split('/').pop();
  const code = q(`select code from classes where id='${classId}'`);
  ok('Class created with a 6-digit code shown', /^\d{6}$/.test(code) && (await t.locator(`text=${code}`).count()) >= 1, code);

  // Teacher's own deck and test to assign later
  const deckId = q(`insert into flashcard_decks (user_id, title) values ('${T.uid}', 'Cell terms') returning id`).split('\n')[0];
  q(`insert into flashcards (deck_id, user_id, front, back) select '${deckId}', '${T.uid}', 'Q' || g, 'A' || g from generate_series(1, 5) g`);
  const testId = q(`insert into practice_tests (user_id, title, source, questions) values ('${T.uid}', 'Quiz', 'deck', '[{"type":"mcq","prompt":"2+2","options":["3","4","5","6"],"answer":1,"explanation":""},{"type":"mcq","prompt":"3+3","options":["6","7","8","9"],"answer":0,"explanation":""}]') returning id`).split('\n')[0];

  // Assigned before the student is approved: delivered on approval
  await t.reload(); await t.waitForLoadState('networkidle'); await tab(t, 'Assign');
  await t.fill('#as-title', 'Read chapter 4'); await t.fill('#as-instr', 'Answer questions 1-5.');
  await t.click('form button:has-text("Assign")');
  await t.waitForSelector('text=Assigned to no students yet');

  // ---------------------------------------------------------------- student joins with the code
  await s.goto(B + '/app/classes'); await s.waitForLoadState('networkidle');
  await s.fill('#cl-code', '000000' === code ? '111111' : '000000'); await s.click('button:has-text("Join")');
  await s.waitForSelector('text=No class with this code');
  ok('Wrong code: clear error', true);
  await s.fill('#cl-code', code.slice(0, 3) + ' ' + code.slice(3)); await s.click('button:has-text("Join")');
  await s.waitForSelector('text=Request sent');
  ok('Join creates a pending request', q(`select status from class_members where class_id='${classId}' and user_id='${S.uid}'`) === 'pending');
  ok('Teacher notified of the request', q(`select count(*) from notifications where user_id='${T.uid}' and title like 'New join request:%'`) === '1');
  await s.goto(B + `/app/classes/${classId}`);
  ok('Pending student sees a waiting message, no assignments', (await s.locator('text=Waiting for your teacher').count()) === 1 && (await s.locator('text=Read chapter 4').count()) === 0);
  ok('Nothing delivered before approval', q(`select count(*) from tasks where user_id='${S.uid}' and assignment_id is not null`) === '0');

  // ---------------------------------------------------------------- teacher approves
  await t.reload(); await t.waitForLoadState('networkidle');
  ok('Teacher sees the request', (await t.locator(`li:has-text("Name cls${id}") button:has-text("Approve")`).count()) === 1);
  await t.click('button:has-text("Approve")');
  await t.waitForSelector(`text=Name cls${id} joined the class.`);
  ok('Approved: earlier assignment delivered as a task', q(`select title || ' | ' || priority from tasks where user_id='${S.uid}' and assignment_id is not null`) === 'Read chapter 4 | high');
  ok('Task carries the teacher’s instructions and class name', q(`select description from tasks where user_id='${S.uid}' and assignment_id is not null`).includes('From your class: 9B Biology'));

  // New task assignment goes straight to the student's task list
  await tab(t, 'Assign');
  await t.fill('#as-title', 'Worksheet 2'); await t.fill('#as-due', '2030-01-15'); await t.selectOption('#as-est', '45');
  await t.click('form button:has-text("Assign")');
  await t.waitForSelector('text=Assigned to 1 student');
  ok('New task in the student’s list with due date and estimate', q(`select due_date::text || ' ' || estimate_min from tasks where user_id='${S.uid}' and title='Worksheet 2'`) === '2030-01-15 45');
  await s.goto(B + '/app/tasks?view=all');
  ok('Student sees it on the Tasks page', (await s.locator('text=Worksheet 2').count()) >= 1);
  ok('Student notified of the assignment', q(`select count(*) from notifications where user_id='${S.uid}' and title = 'New assignment: Worksheet 2'`) === '1');

  // Deck and test assignments
  await t.click('button[role=radio]:has-text("Flashcard deck")'); await t.fill('#as-title', 'Learn cell terms');
  await t.click('form button:has-text("Assign")'); await t.waitForSelector('text=Assigned to 1 student');
  const copy = q(`select id from flashcard_decks where user_id='${S.uid}' and assignment_id is not null`);
  ok('Student got their own copy of the deck (5 cards)', q(`select count(*) from flashcards where deck_id='${copy}'`) === '5');
  await t.click('button[role=radio]:has-text("Practice test")'); await t.selectOption('#as-test', testId); await t.fill('#as-title', 'Quick quiz');
  await t.click('form button:has-text("Assign")'); await t.waitForSelector('text=Assigned to 1 student');

  // ---------------------------------------------------------------- student works
  await s.goto(B + `/app/classes/${classId}`); await s.waitForLoadState('networkidle');
  ok('Student sees 4 assignments', (await s.locator('text=Assignments (4)').count()) === 1);
  ok('Student sees what the teacher can see', (await s.locator('[role=note]:has-text("What your teacher sees")').count()) === 1);
  await s.click('a:has-text("Take test")'); await s.waitForURL(/tests\/.+\?a=/);
  await s.locator('ol > li').nth(0).locator('label', { hasText: '4' }).click();
  await s.locator('ol > li').nth(1).locator('label', { hasText: '7' }).click();
  await s.click('button:has-text("Check answers")'); await s.waitForSelector('text=1 of 2 correct (50%)');
  ok('Class test attempt saved for the assignment', q(`select count(*) from practice_attempts where user_id='${S.uid}' and assignment_id is not null`) === '1');
  q(`update flashcards set repetitions = 1, interval_days = 1 where id in (select id from flashcards where deck_id='${copy}' limit 2)`);
  q(`update tasks set status = 'completed', completed_day = current_date, completed_at = now() where user_id='${S.uid}' and title='Read chapter 4'`);
  q(`insert into tasks (user_id, title) values ('${S.uid}', 'Secret personal task ${id}')`);
  q(`insert into tutor_messages (user_id, role, content, source) values ('${S.uid}', 'user', 'Private tutor question ${id}', 'ai')`);

  // ---------------------------------------------------------------- teacher sees progress, not private data
  await t.reload(); await t.waitForLoadState('networkidle'); await tab(t, 'Progress');
  const table = await t.locator('table').innerText();
  ok('Progress: task done, deck 2/5 studied, test 50%', table.includes('Done') && table.includes('2/5 studied') && table.includes('50%'), table.replace(/\s+/g, ' ').slice(0, 160));
  const page = await t.content();
  ok('Teacher page has no personal tasks or tutor chats', !page.includes(`Secret personal task ${id}`) && !page.includes(`Private tutor question ${id}`));

  // ---------------------------------------------------------------- access control
  ok('Non-member gets 404', (await U.p.goto(B + `/app/classes/${classId}`)).status() === 404);
  q('delete from rate_limits');
  for (let i = 0; i < 10; i++) { await U.p.goto(B + '/app/classes'); }
  await U.p.waitForLoadState('networkidle');
  for (let i = 0; i < 11; i++) {
    await U.p.fill('#cl-code', String(100000 + i));
    await Promise.all([U.p.waitForResponse((r) => r.request().method() === 'POST'), U.p.click('button:has-text("Join")')]);
  }
  await sleep(500);
  ok('Code guessing is rate limited', (await U.p.locator('text=Too many attempts').count()) === 1);
  q('delete from rate_limits');

  await tab(t, 'Overview');
  await t.getByRole('switch', { name: 'Accept join requests' }).click(); await sleep(1200);
  await U.p.fill('#cl-code', code); await U.p.click('button:has-text("Join")');
  await U.p.waitForSelector('text=isn’t accepting new students');
  ok('Closed class refuses new requests', q(`select count(*) from class_members where class_id='${classId}' and user_id='${U.uid}'`) === '0');

  // Delete an assignment: untouched tasks go, finished ones stay
  await tab(t, 'Assign');
  await t.locator('li:has-text("Worksheet 2") button[aria-label^="Delete assignment"]').click(); await sleep(1500);
  ok('Untouched assigned task removed from the student', q(`select count(*) from tasks where user_id='${S.uid}' and title='Worksheet 2'`) === '0');
  ok('Finished assigned task kept', q(`select count(*) from tasks where user_id='${S.uid}' and title='Read chapter 4'`) === '1');

  // Remove the student: they lose access but keep their work
  await tab(t, 'Students');
  await t.locator(`li:has-text("Name cls${id}") button:has-text("Remove")`).click(); await sleep(1500);
  ok('Removed student loses access', (await s.goto(B + `/app/classes/${classId}`)).status() === 404);
  ok('Removed student keeps tasks and deck copy', q(`select count(*) from tasks where user_id='${S.uid}' and assignment_id is not null`) === '1' && q(`select count(*) from flashcard_decks where id='${copy}'`) === '1');

  // ---------------------------------------------------------------- AZ / RU / ENG toggle
  await t.goto(B + '/app/classes'); await t.waitForLoadState('networkidle');
  const tog = t.locator('header [role=group][aria-label="Language"]');
  ok('Toggle in the app header shows AZ RU ENG', (await tog.innerText()).replace(/\s+/g, ' ').trim() === 'AZ RU ENG');
  await tog.locator('button:has-text("RU")').click();
  await t.waitForSelector('h1:has-text("Классы")');
  ok('RU: page in Russian and saved on the account', q(`select locale from users where id='${T.uid}'`) === 'ru');
  await t.locator('header [role=group] button:has-text("AZ")').click();
  await t.waitForSelector('h1:has-text("Siniflər")');
  ok('AZ: page in Azerbaijani', q(`select locale from users where id='${T.uid}'`) === 'az');
  await t.locator('header [role=group] button:has-text("ENG")').click();
  await t.waitForSelector('h1:has-text("Classes")');
  ok('ENG: back to English, current language marked', (await t.locator('header [role=group] button[aria-pressed=true]').innerText()) === 'ENG');

  const m = await b.newContext({ viewport: { width: 390, height: 844 } }); const mp = await m.newPage();
  await mp.goto(B + '/'); await mp.waitForLoadState('networkidle');
  await mp.click('button[aria-controls="mobile-menu"]');
  await mp.locator('#mobile-menu [role=group] button:has-text("AZ")').click();
  await mp.waitForURL(/\/az$/);
  const azOk = await mp.waitForFunction(() => document.documentElement.lang === 'az', null, { timeout: 8000 }).then(() => true, () => false);
  ok('Landing (phone): AZ opens /az with <html lang="az">', azOk);
  const w = await mp.evaluate(() => document.documentElement.scrollWidth);
  ok('No horizontal scroll at 390px', w <= 390, w);
  await m.close();

  // The landing language follows the URL, never the browser or cookie (no mixed-language page).
  const land = async (path, headers) => { const h = await (await fetch(B + path, { headers })).text(); return h.slice(h.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<meta [^>]*>/g, ''); };
  const cyr = (s) => /Хватит откладывать|Добрый вечер/.test(s), lat = (s) => /Stop procrastinating|Good evening/.test(s);
  const enRu = await land('/', { 'accept-language': 'ru-RU,ru;q=0.9' }), enAz = await land('/', { cookie: 'NEXT_LOCALE=az' });
  ok('Landing /: English only for a Russian browser', lat(enRu) && !cyr(enRu));
  ok('Landing /: English only with an Azerbaijani cookie', lat(enAz) && !/Təxirə salmağı/.test(enAz));
  const ruEn = await land('/ru', { 'accept-language': 'en' });
  ok('Landing /ru: Russian only for an English browser', cyr(ruEn) && !lat(ruEn));
  for (const path of ['/', '/ru', '/az']) {
    const h = await (await fetch(B + path)).text();
    const has = (re) => re.test(h);
    ok(`Landing ${path}: title, description and social tags`, has(/<title>[^<]+<\/title>/) && has(/<meta name="description" content="[^"]+"/) && has(/<meta property="og:title" content="[^"]+"/) && has(/<meta name="twitter:title" content="[^"]+"/) && has(/<meta property="og:image"/));
  }

  q(`delete from users where id in ('${T.uid}', '${S.uid}', '${U.uid}')`);
  ok('Deleting users cascades classes cleanly', q(`select count(*) from classes where id='${classId}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
