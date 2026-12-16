// Plans: the study features and limits of each plan are enforced by the server (not only hidden in the UI),
// the pricing comparison table is read from the plan config, EDU shows a free trial and "price on request" without
// a price or checkout, and teachers without EDU get the free class limits (EDU itself is covered by s34). Plans are set directly in the test database here;
// no checkout or payment runs.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { makePdf } = require('./make-pdf');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const addDays = (n) => q(`select (current_date + ${n})::text`);
const setPlan = (uid, tier) => q(`insert into subscriptions (user_id, tier, status, provider) values ('${uid}', '${tier}', 'active', 'admin') on conflict (user_id) do update set tier = excluded.tier, status = 'active'`);

async function signup(b, uname, type, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
/** Re-enables a button the UI disabled, to check that the server refuses the action by itself. */
const force = (p, sel) => p.$eval(sel, (el) => { el.disabled = false; el.removeAttribute('disabled'); });
/** Waits for an error message containing this text anywhere on the page. */
const says = (p, text) => p.waitForSelector(`text=${text}`, { timeout: 10000 }).then(() => true, () => false);
const TERMS = 'Osmosis - movement of water through a membrane\nDiffusion - spreading of particles\nMitosis - cell division into two cells\nRibosome - makes proteins\nNucleus - holds the DNA';

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);

  // ---------------------------------------------------------------- pricing page
  const pub = await (await b.newContext()).newPage();
  pub.on('pageerror', (e) => errs.push('pricing ' + e.message.slice(0, 80)));
  await pub.goto(B + '/pricing'); await pub.waitForLoadState('networkidle');
  const row = async (label) => (await pub.locator(`table tr:has(td:text-is("${label}")) td`).allInnerTexts()).slice(1).map((x) => x.trim());
  ok('Compare table: practice tests per week from the config (3 / 15 / 50 / 200)', (await row('Practice tests per week')).join(',') === '3,15,50,200', (await row('Practice tests per week')).join(','));
  ok('Compare table: exam plan length (30 / 30 / 60 / 120 days)', (await row('Exam plan length')).join(',') === '30 days,30 days,60 days,120 days');
  ok('Compare table: tests from documents only from Gold', (await pub.locator('table tr:has(td:text-is("Tests from PDFs, notes and pasted text")) [aria-label="Included"]').count()) === 2);
  ok('Compare table: old rows kept (AI requests 5 / 20 / 60 / 150)', (await row('AI requests per day')).join(',') === '5,20,60,150');
  const edu = pub.locator('[data-testid=edu]');
  ok('EDU: 3 tiers by student count, price on request, 30-day free trial with a start link', (await edu.locator('li h3').count()) === 3 && (await edu.locator('text=Price on request').count()) === 3 && (await edu.innerText()).includes('Up to 40 students') && (await edu.innerText()).includes('30 days free') && (await edu.locator('[data-testid=edu-cta]').getAttribute('href')) === '/signup');
  ok('EDU: no price and no checkout button', (await edu.locator('button').count()) === 0 && !/[$₼€]\s?\d|AZN\s?\d/.test(await edu.innerText()));
  ok('EDU: free teacher limits stated (3 classes, 40 students)', (await edu.innerText()).includes('(3 classes, up to 40 students each)'));

  // ---------------------------------------------------------------- Free student: limits shown and enforced
  const F = await signup(b, 'pf' + id, 'student', errs); const p = F.p;
  // A page opened while on Gold, submitted after the plan ended: the server decides, not the page.
  setPlan(F.uid, 'gold');
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  await p.click('[role=radio]:has-text("Text or PDF")');
  await p.fill('#t-topic', 'Cells'); await p.fill('#t-material', TERMS);
  q(`delete from subscriptions where user_id='${F.uid}'`);
  await p.click('form button[type=submit]');
  ok('Test from text refused by the server once the plan is Free', (await says(p, 'Making tests from documents, notes and pasted text is part of the Gold plan')) && q(`select count(*) from practice_tests where user_id='${F.uid}'`) === '0');
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  ok('Weekly allowance shown: 0 of 3 (Free)', (await p.locator('[data-testid=tests-week]').innerText()).includes('0 of 3 practice tests used this week (Free plan)'));
  await p.click('[role=radio]:has-text("Text or PDF")');
  ok('Text or PDF: locked on Free with a link to plans', (await p.locator('[data-testid=plan-lock]').innerText()).includes('Part of the Gold plan') && (await p.locator('[data-testid=plan-lock] a[href="/app/billing"]').count()) === 1 && (await p.locator('#t-material').count()) === 0 && (await p.locator('form button[type=submit]').first().isDisabled()));
  const pdf = await p.evaluate(async (bytes) => { const fd = new FormData(); fd.append('file', new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), 'a.pdf'); const r = await fetch('/api/study/pdf', { method: 'POST', body: fd }); return `${r.status} ${(await r.json()).error}`; }, [...makePdf([TERMS.split('\n')])]);
  ok('PDF reader refused on Free (403, names the plan)', pdf.startsWith('403 Reading PDFs is part of the Gold plan'), pdf);
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  await p.click('[role=radio]:has-text("My weak topics")');
  ok('Weak-topic tests locked on Free', (await p.locator('[data-testid=plan-lock]').count()) === 1 && (await p.locator('form button[type=submit]').first().isDisabled()));
  await p.goto(B + '/app/study/notes'); await p.waitForLoadState('networkidle');
  ok('Notes: PDF upload locked on Free', (await p.locator('#n-pdf').count()) === 0 && (await p.locator('[data-testid=plan-lock]').count()) === 1);

  // weekly test limit, counted on the server
  const deck = q(`insert into flashcard_decks (user_id, title) values ('${F.uid}', 'Cells ${id}') returning id`).split('\n')[0];
  q(`insert into flashcards (deck_id, user_id, front, back) select '${deck}', '${F.uid}', 'Term ' || g, 'Meaning ' || g from generate_series(1, 6) g`);
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  await p.click('button:text-is("Make test")'); await p.waitForURL(/\/app\/study\/tests\/[0-9a-f-]{36}$/);
  ok('Deck test allowed on Free', q(`select count(*) from practice_tests where user_id='${F.uid}'`) === '1');
  q(`insert into practice_tests (user_id, title, source, questions) select '${F.uid}', 'Old ' || g, 'deck', '[]' from generate_series(1, 2) g`);
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  ok('3 of 3 used: buttons disabled, counter warns', (await p.locator('[data-testid=tests-week]').innerText()).includes('3 of 3') && (await p.locator('button:text-is("Make test")').isDisabled()));
  await force(p, 'button:text-is("Make test")');
  await p.click('button:text-is("Make test")');
  ok('4th test this week refused by the server', (await says(p, 'Your Free plan includes 3 practice tests a week')) && q(`select count(*) from practice_tests where user_id='${F.uid}'`) === '3');
  q(`update practice_tests set created_at = now() - interval '8 days' where user_id='${F.uid}' and title like 'Old %'`);
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  ok('Older tests stop counting after 7 days', (await p.locator('[data-testid=tests-week]').innerText()).includes('1 of 3'));

  // tutor
  await p.goto(B + '/app/study/tutor'); await p.waitForLoadState('networkidle');
  const disabled = await p.$$eval('select option[disabled]', (os) => os.map((o) => o.value).sort().join(','));
  ok('Tutor on Free: advanced level, practice and “what next” locked (Gold)', disabled === 'advanced,next,practice', disabled);

  // exams: personalised plan (Silver) and rebalance (Gold)
  await p.goto(B + '/app/study/exams'); await p.waitForLoadState('networkidle');
  ok('Exam level and minutes locked on Free, with the Silver note', (await p.locator('#ex-level').isDisabled()) && (await p.locator('#ex-min').isDisabled()) && (await p.locator('[data-testid=plan-lock]').innerText()).includes('Silver'));
  await p.fill('#ex-title', 'Forced ' + id); await p.fill('#ex-date', addDays(20));
  await p.$eval('#ex-level', (el) => { el.disabled = false; });
  await p.selectOption('#ex-level', 'new');
  await p.click('form button:has-text("Add")');
  ok('Personalised plan refused by the server on Free', (await says(p, 'A personalised study plan (your level and minutes per day) is part of the Silver plan')) && q(`select count(*) from exams where user_id='${F.uid}'`) === '0');
  await p.reload(); await p.waitForLoadState('networkidle');
  await p.fill('#ex-title', 'Long ' + id); await p.fill('#ex-date', addDays(45)); await p.fill('#ex-topics', 'Cells, Genetics');
  await p.click('form button:has-text("Add")'); await p.waitForSelector('text=45 days left');
  const exam = q(`select id from exams where user_id='${F.uid}' and title='Long ${id}'`);
  ok('Basic exam (topics, default level) allowed on Free', q(`select level || ' ' || minutes_per_day from exams where id='${exam}'`) === 'some 45');
  await p.click('button:has-text("Add plan to my tasks")'); await p.waitForSelector('text=/\\d+ study tasks added/');
  ok('Free plan length: 30 days of a 45-day exam', q(`select count(*) from tasks where description='Study plan for exam ${exam}'`) === '30');
  q(`update tasks set due_date = current_date - 1 where id in (select id from tasks where description='Study plan for exam ${exam}' order by due_date limit 2)`);
  await p.reload(); await p.waitForLoadState('networkidle');
  ok('Missed tasks shown, Rebalance locked (Gold)', (await p.locator('[data-testid=missed]').count()) === 1 && (await p.locator('[data-testid=missed] button').count()) === 0 && (await p.locator('[data-testid=missed] [data-testid=plan-lock]').innerText()).includes('Gold'));

  // ---------------------------------------------------------------- Silver: personalised plan; Gold: documents; Diamond: long plan
  setPlan(F.uid, 'silver');
  await p.goto(B + '/app/study/exams'); await p.waitForLoadState('networkidle');
  ok('Silver: level and minutes open', !(await p.locator('#ex-level').isDisabled()));
  await p.fill('#ex-title', 'Silver ' + id); await p.fill('#ex-date', addDays(12)); await p.selectOption('#ex-level', 'confident'); await p.selectOption('#ex-min', '60');
  await p.click('form button:has-text("Add")'); await p.waitForSelector('text=12 days left');
  ok('Silver: personalised exam saved', q(`select level || ' ' || minutes_per_day from exams where user_id='${F.uid}' and title='Silver ${id}'`) === 'confident 60');
  ok('Silver: rebalance still Gold', (await p.locator('[data-testid=missed] [data-testid=plan-lock]').count()) === 1);
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  ok('Silver: 15 tests a week', (await p.locator('[data-testid=tests-week]').innerText()).includes('1 of 15'));

  setPlan(F.uid, 'gold');
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  await p.click('[role=radio]:has-text("Text or PDF")');
  ok('Gold: text source open', (await p.locator('[data-testid=plan-lock]').count()) === 0 && (await p.locator('#t-material').count()) === 1);
  await p.fill('#t-topic', 'Cells'); await p.fill('#t-material', TERMS); await p.selectOption('#t-count', '5');
  await p.click('form button[type=submit]'); await p.waitForURL(/\/app\/study\/tests\/[0-9a-f-]{36}$/);
  ok('Gold: test from text made', q(`select count(*) from practice_tests where user_id='${F.uid}' and source='text'`) === '1');
  const pdf2 = await p.evaluate(async (bytes) => { const fd = new FormData(); fd.append('file', new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), 'a.pdf'); const r = await fetch('/api/study/pdf', { method: 'POST', body: fd }); return r.status; }, [...makePdf([TERMS.split('\n')])]);
  ok('Gold: PDF reader works (200)', pdf2 === 200, pdf2);
  await p.goto(B + '/app/study/exams'); await p.waitForLoadState('networkidle');
  await p.locator(`li:has-text("Long ${id}") [data-testid=missed] button:has-text("Rebalance")`).click(); await p.waitForSelector('text=Moved 2 tasks');
  ok('Gold: rebalance works', q(`select count(*) from tasks where description='Study plan for exam ${exam}' and due_date < current_date`) === '0');
  await p.goto(B + '/app/study/tutor'); await p.waitForLoadState('networkidle');
  ok('Gold: tutor options open', (await p.$$eval('select option[disabled]', (os) => os.length)) === 0);

  setPlan(F.uid, 'diamond');
  q(`delete from tasks where description='Study plan for exam ${exam}'`);
  await p.goto(B + '/app/study/exams'); await p.waitForLoadState('networkidle');
  await p.locator(`li:has-text("Long ${id}") button:has-text("Add plan to my tasks")`).click(); await p.waitForSelector('text=/\\d+ study tasks added/');
  ok('Diamond: long-term plan covers all 45 days', q(`select count(*) from tasks where description='Study plan for exam ${exam}'`) === '45');

  q(`update subscriptions set status = 'expired' where user_id='${F.uid}'`);
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  ok('Expired plan falls back to Free limits', (await p.locator('[data-testid=tests-week]').innerText()).includes('of 3'));

  // ---------------------------------------------------------------- teachers: free limits until EDU
  const T = await signup(b, 'pt' + id, 'teacher', errs); const t = T.p;
  for (let i = 0; i < 3; i++) q(`insert into classes (teacher_id, name, code) values ('${T.uid}', 'C${i} ${id}', lpad((floor(random() * 1000000))::int::text, 6, '0'))`);
  await t.goto(B + '/app/classes'); await t.waitForLoadState('networkidle');
  await t.fill('#cl-name', 'Fourth ' + id); await t.click('button:has-text("Create")');
  ok('4th active class refused (free teacher limit)', (await says(t, 'A free teacher account can run up to 3 active classes')) && q(`select count(*) from classes where teacher_id='${T.uid}'`) === '3');
  const [c0, c1] = q(`select id from classes where teacher_id='${T.uid}' order by name`).split('\n');
  q(`update classes set archived_at = now() where id='${c0}'`);
  await t.reload(); await t.fill('#cl-name', 'Fourth ' + id); await t.click('button:has-text("Create")'); await t.waitForURL(/\/app\/classes\/[0-9a-f-]{36}$/);
  ok('After archiving one, a new class can be made', q(`select count(*) from classes where teacher_id='${T.uid}' and archived_at is null`) === '3');
  // 40 active students already in class c1
  q(`insert into users (email, password_hash, username, display_name) select 'pm${id}_' || g || '@zerlay.test', 'x', 'pm${id}_' || g, 'Member ' || g from generate_series(1, 40) g`);
  q(`insert into class_members (class_id, user_id, status, approved_at) select '${c1}', id, 'active', now() from users where username like 'pm${id}\\_%'`);
  const S = await signup(b, 'ps' + id, 'student', errs);
  const code = q(`select code from classes where id='${c1}'`);
  await S.p.goto(B + '/app/classes'); await S.p.fill('#cl-code', code); await S.p.click('button:has-text("Join")');
  ok('41st student can’t join (free limit 40)', (await says(S.p, 'This class is full.')) && q(`select count(*) from class_members where class_id='${c1}' and user_id='${S.uid}'`) === '0');
  q(`delete from class_members where class_id='${c1}' and user_id = (select id from users where username='pm${id}_1')`);
  await S.p.fill('#cl-code', code); await S.p.click('button:has-text("Join")'); await S.p.waitForTimeout(1200);
  ok('With a free seat the request goes in', q(`select status from class_members where class_id='${c1}' and user_id='${S.uid}'`) === 'pending');
  q(`insert into class_members (class_id, user_id, status, approved_at) select '${c1}', id, 'active', now() from users where username='pm${id}_1'`);
  await t.goto(B + `/app/classes/${c1}`); await t.waitForLoadState('networkidle');
  await t.locator(`li:has-text("Name ps${id}") button:has-text("Approve")`).click();
  ok('Approving past 40 students refused by the server', (await says(t, 'This class is full: up to 40 students')) && q(`select status from class_members where class_id='${c1}' and user_id='${S.uid}'`) === 'pending');
  await t.goto(B + '/app/classes'); await t.waitForLoadState('networkidle');
  q(`update classes set archived_at = null where id='${c0}'`);
  ok('Existing classes over the limit are kept (no data removed)', q(`select count(*) from classes where teacher_id='${T.uid}' and archived_at is null`) === '4' && q(`select count(*) from class_members where class_id='${c1}' and status='active'`) === '40');

  q(`delete from users where id in ('${F.uid}', '${T.uid}', '${S.uid}') or username like 'pm${id}\\_%'`);
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
