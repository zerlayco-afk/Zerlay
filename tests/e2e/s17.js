// Study tools v2: true/false and written questions (pending without AI, rubric-graded with AI), results by topic,
// test timer, tests from text/PDF without AI, the PDF reader and its limits, test history and weak topics,
// tutor levels and modes, exam topics plan, readiness, rebalance and countdown reminders.
// The AI part runs against the local fake Anthropic API (:3198); no real key or model is used.
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fake = require('./fake-anthropic');
const { makePdf } = require('./make-pdf');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100', B2 = 'http://127.0.0.1:3104';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const addDays = (n) => q(`select (current_date + ${n})::text`);

async function signup(b, base, uname, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(base + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check('input[name=accountType][value=student]');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const TERMS = ['Osmosis - movement of water through a membrane', 'Diffusion - spreading of particles from high to low concentration', 'Mitosis - cell division into two identical cells', 'Ribosome - makes proteins', 'Nucleus - holds the DNA', 'Chlorophyll - green pigment that absorbs light'];
// Tests from text/PDF, weak topics, the advanced tutor and rebalancing are Gold features (s18 checks the limits).
const gold = (uid) => q(`insert into subscriptions (user_id, tier, status, provider) values ('${uid}', 'gold', 'active', 'admin') on conflict (user_id) do update set tier = 'gold', status = 'active'`);
const jq = (o) => JSON.stringify(o).replace(/'/g, "''");

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const A = await signup(b, B, 'sva' + id, errs); const p = A.p; gold(A.uid);

  // ---------------------------------------------------------------- test from pasted text without AI, with a timer
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  ok('Source choice: topic / text or PDF / notes / weak topics', (await p.locator('[role=radiogroup][aria-label="Source"] [role=radio]').count()) === 4);
  await p.click('[role=radio]:has-text("Text or PDF")');
  await p.fill('#t-topic', 'Cells'); await p.fill('#t-material', TERMS.join('\n'));
  await p.selectOption('#t-count', '5'); await p.selectOption('#t-timer', '5');
  await p.click('button:text-is("Make test without AI")');
  await p.waitForURL(/\/app\/study\/tests\/[0-9a-f-]{36}$/);
  const textTest = p.url().split('/').pop();
  ok('Test from text saved as "text", with a 5-minute limit', q(`select source || ' ' || time_limit_min || ' ' || jsonb_array_length(questions) from practice_tests where id='${textTest}'`) === 'text 5 5');
  ok('Labelled “Made without AI”, timer shown', (await p.locator('text=Made without AI').count()) >= 1 && /^[45]:\d\d$/.test((await p.locator('[data-testid=timer]').innerText()).trim()));
  ok('Answers not sent to the browser', !/"answer":|"explanation":/.test(await p.content()));

  // ---------------------------------------------------------------- PDF reader
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  await p.click('[role=radio]:has-text("Text or PDF")');
  await p.setInputFiles('#t-pdf', { name: 'cells.pdf', mimeType: 'application/pdf', buffer: makePdf([TERMS.slice(0, 3), TERMS.slice(3)]) });
  await p.waitForSelector('[data-testid=pdf-status]');
  ok('PDF read: 2 pages, text in the form', (await p.locator('[data-testid=pdf-status]').innerText()).includes('Read 2 pages') && (await p.inputValue('#t-material')).includes('Chlorophyll - green pigment'));
  await p.setInputFiles('#t-pdf', { name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello, not a pdf at all') });
  await p.waitForSelector('[data-testid=pdf-status]:has-text("isn’t a PDF")');
  ok('Not a PDF (checked by content): refused', true);
  await p.setInputFiles('#t-pdf', { name: 'long.pdf', mimeType: 'application/pdf', buffer: makePdf(Array.from({ length: 51 }, (_, i) => [`Page ${i + 1} text about cells`])) });
  await p.waitForSelector('[data-testid=pdf-status]:has-text("50 pages")');
  ok('More than 50 pages: refused', true);
  const big = await p.evaluate(async () => { const fd = new FormData(); fd.append('file', new Blob([new Uint8Array(11 * 1024 * 1024)], { type: 'application/pdf' }), 'big.pdf'); const r = await fetch('/api/study/pdf', { method: 'POST', body: fd }); return r.status; });
  ok('Over 10 MB: refused by the server (413)', big === 413, big);
  ok('Signed out: 401', (await fetch(B + '/api/study/pdf', { method: 'POST' })).status === 401);
  const cookie = (await A.ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  const fd = new FormData(); fd.append('file', new Blob([makePdf([TERMS])], { type: 'application/pdf' }), 'x.pdf');
  ok('Other site (Origin mismatch): 403', (await fetch(B + '/api/study/pdf', { method: 'POST', body: fd, headers: { cookie, origin: 'https://evil.example' } })).status === 403);
  await p.goto(B + '/app/study/notes'); await p.waitForLoadState('networkidle');
  ok('Notes form has the PDF option', (await p.locator('#n-pdf').count()) === 1);

  // ---------------------------------------------------------------- true/false + written without AI
  const mixed = q(`insert into practice_tests (user_id, title, source, questions) values ('${A.uid}', 'Mixed ${id}', 'deck', '${jq([
    { type: 'tf', prompt: 'Plants release oxygen.', answer: true, explanation: 'By-product.', topic: 'Gases' },
    { type: 'tf', prompt: 'The nucleus makes proteins.', answer: false, explanation: 'Ribosomes do.', topic: 'Cell parts' },
    { type: 'written', prompt: 'Why does photosynthesis matter?', answer: 'It makes oxygen and food.', explanation: '', topic: 'Products' },
  ])}') returning id`).split('\n')[0];
  await p.goto(B + `/app/study/tests/${mixed}`); await p.waitForLoadState('networkidle');
  await p.locator('ol > li').nth(0).locator('label', { hasText: 'True' }).click();
  await p.locator('ol > li').nth(1).locator('label', { hasText: 'True' }).click();
  await p.fill('textarea[aria-label="Your answer to question 3"]', 'Animals need oxygen and food from plants.');
  await p.click('button:has-text("Check answers")');
  await p.waitForSelector('[data-testid=score]');
  ok('True/false graded exactly; written left out of the score', (await p.locator('[data-testid=score]').innerText()).startsWith('1 of 2 correct'));
  ok('Written answer: self-check with the model answer', (await p.locator('[data-testid=self-check]').innerText()).includes('It makes oxygen and food.') && (await p.locator('[data-testid=pending-note]').count()) === 1);
  ok('Results by topic shown', (await p.locator('[data-testid=by-topic] li').count()) === 2);
  ok('Stored: total 2, written pending, topics kept', q(`select score || '/' || total || ' ' || (results->2->>'pending') || ' ' || (results->0->>'topic') from practice_attempts where test_id='${mixed}'`) === '1/2 true Gases');
  const onlyWritten = q(`insert into practice_tests (user_id, title, source, questions) values ('${A.uid}', 'Essay only', 'deck', '${jq([{ type: 'written', prompt: 'Explain osmosis.', answer: 'Water moves through a membrane.', explanation: '' }])}') returning id`).split('\n')[0];
  await p.goto(B + `/app/study/tests/${onlyWritten}`); await p.fill('textarea[aria-label="Your answer to question 1"]', 'Water goes through.');
  await p.click('button:has-text("Check answers")'); await p.waitForSelector('[data-testid=score]');
  ok('Only written answers: nothing auto-scored (total 0 stored)', (await p.locator('[data-testid=score]').innerText()) === 'Nothing auto-scored' && q(`select total from practice_attempts where test_id='${onlyWritten}'`) === '0');

  // ---------------------------------------------------------------- timer auto-submit (fake clock)
  q(`update practice_tests set time_limit_min = 1 where id='${mixed}'`);
  const tp = await A.ctx.newPage();
  await tp.clock.install();
  await tp.goto(B + `/app/study/tests/${mixed}`); await tp.waitForLoadState('networkidle');
  await tp.locator('ol > li').nth(0).locator('label', { hasText: 'True' }).click();
  for (let i = 0; i < 62; i++) await tp.clock.runFor(1000);
  await tp.waitForSelector('text=Time’s up', { timeout: 15000 });
  ok('Timer reaches zero: answers so far submitted', q(`select count(*) from practice_attempts where test_id='${mixed}'`) === '2');
  await tp.close();

  // ---------------------------------------------------------------- history + weak topics
  for (let i = 0; i < 3; i++) {
    q(`insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by, finished_at) values ('${mixed}', '${A.uid}', '[]', '${jq([{ correct: false, topic: 'Genetics' }, { correct: false, topic: 'Genetics' }, { correct: true, topic: 'Cells' }])}', 1, 3, 'match', now() - interval '${5 - i} days')`);
  }
  await p.goto(B + '/app/study/tests/history'); await p.waitForLoadState('networkidle');
  ok('History: attempts, average and chart', Number(await p.locator('[data-testid=h-attempts]').innerText()) >= 5 && /%$/.test(await p.locator('[data-testid=h-average]').innerText()) && (await p.locator('svg').count()) >= 1);
  ok('History: Genetics is a weak topic', (await p.locator('[data-testid=h-weak-list]').innerText()).includes('Genetics'));
  ok('History: results by topic', (await p.locator('[data-testid=h-topics] li').count()) >= 3);
  await p.goto(B + '/app/study/tests#weak'); await p.waitForLoadState('networkidle');
  ok('“My weak topics” source lists them', (await p.locator('[data-testid=weak-list]').innerText()).includes('Genetics'));

  // ---------------------------------------------------------------- tutor controls (no AI here: disabled but present)
  await p.goto(B + '/app/study/tutor'); await p.waitForLoadState('networkidle');
  const modes = await p.locator('select[aria-label="Mode"] option').allTextContents();
  ok('Tutor: 5 modes and 3 levels', modes.length === 5 && modes.includes('Practice exercise') && (await p.locator('select[aria-label="Level"] option').count()) === 3);

  // ---------------------------------------------------------------- exams: topics plan, countdown, readiness, rebalance
  await p.goto(B + '/app/study/exams'); await p.waitForLoadState('networkidle');
  await p.fill('#ex-title', 'Bio final ' + id); await p.fill('#ex-subject', 'Biology'); await p.fill('#ex-date', addDays(10));
  await p.fill('#ex-topics', 'Cells, Genetics, Ecology'); await p.selectOption('#ex-level', 'new'); await p.selectOption('#ex-min', '30');
  await p.click('form button:has-text("Add")'); await p.waitForSelector('text=10 days left');
  const examId = q(`select id from exams where user_id='${A.uid}' and title='Bio final ${id}'`);
  ok('Exam saved with topics, level and minutes', q(`select topics::text || ' ' || level || ' ' || minutes_per_day from exams where id='${examId}'`) === '["Cells", "Genetics", "Ecology"] new 30');
  ok('Countdown: 10 days', (await p.locator('[data-testid=countdown]').innerText()) === '10');
  ok('Readiness from real data (tests on these topics)', /^\d+%$/.test(await p.locator('[data-testid=readiness]').innerText()), await p.locator('[data-testid=readiness]').innerText());
  await p.click('button:has-text("Add plan to my tasks")'); await p.waitForSelector('text=/\\d+ study tasks added/');
  const titles = q(`select string_agg(title, ' | ' order by due_date) from tasks where user_id='${A.uid}' and description='Study plan for exam ${examId}'`);
  ok('Plan: 10 days, topics spread, mock test, review at the end', q(`select count(*) from tasks where description='Study plan for exam ${examId}'`) === '10' && titles.includes('study Cells') && titles.includes('Ecology') && titles.includes('take a mock test') && titles.split(' | ').at(-1).includes('review all topics'), titles.slice(0, 120));
  ok('Plan tasks use the minutes per day', q(`select string_agg(distinct estimate_min::text, ',') from tasks where description='Study plan for exam ${examId}'`) === '30');
  q(`update tasks set due_date = current_date - 2 where id in (select id from tasks where description='Study plan for exam ${examId}' order by due_date limit 2)`);
  await p.reload(); await p.waitForLoadState('networkidle');
  ok('Missed plan tasks shown', (await p.locator('[data-testid=missed]').innerText()).includes('2 plan tasks'));
  await p.click('[data-testid=missed] button:has-text("Rebalance")'); await p.waitForSelector('text=Moved 2 tasks');
  ok('Rebalance moves them to today and tomorrow', q(`select string_agg(due_date::text, ',' order by due_date) from tasks where description='Study plan for exam ${examId}' and due_date < current_date + 2`) === `${addDays(0)},${addDays(1)}`);
  q(`insert into exams (user_id, title, exam_date) values ('${A.uid}', 'Chem quiz ${id}', current_date + 3)`);
  await p.goto(B + '/app'); await p.waitForLoadState('networkidle');
  ok('Countdown reminder 3 days before', q(`select count(*) from notifications where user_id='${A.uid}' and title = 'Exam in 3 days: Chem quiz ${id}'`) === '1');

  // ---------------------------------------------------------------- privacy
  const O = await signup(b, B, 'svo' + id, errs);
  await O.p.goto(B + '/app/study/tests/history'); await O.p.waitForLoadState('networkidle');
  const oh = await O.p.content();
  ok('Another user’s history shows none of this', !oh.includes('Mixed ' + id) && (await O.p.locator('text=No attempts yet').count()) === 1, `${oh.includes('Genetics')} ${await O.p.locator('text=No attempts yet').count()} ${O.p.url()}`);
  ok('Another user’s test is 404', (await O.p.goto(B + `/app/study/tests/${mixed}`)).status() === 404);

  // ---------------------------------------------------------------- AI path (fake API): question types, written grading, tutor level
  const api = await fake.start(3198);
  const env = { ...process.env, PORT: '3104', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B2, ANTHROPIC_API_KEY: 'test-dummy-key', ANTHROPIC_API_BASE_URL: 'http://127.0.0.1:3198', NODE_ENV: 'production' };
  const srv = spawn('npx', ['next', 'start', '-p', '3104', '-H', '127.0.0.1'], { cwd: path.join(__dirname, '../..'), env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { execSync(`curl -sf -o /dev/null ${B2}/`); break; } catch { await sleep(500); } }
  try {
    const C = await signup(b, B2, 'svc' + id, errs); const c = C.p; gold(C.uid);
    await c.goto(B2 + '/app/study/tests'); await c.waitForLoadState('networkidle');
    await c.fill('#t-topic', 'Photosynthesis');
    for (const v of ['tf', 'short', 'written']) await c.check(`input[name=qtype][value=${v}]`);
    await c.click('button:has-text("Generate test")');
    await c.waitForURL(/\/app\/study\/tests\/[0-9a-f-]{36}$/);
    const gen = api.requests.filter((r) => r.body.system?.some((s) => s.text.includes('write practice tests'))).at(-1);
    const sent = String(gen?.body.messages?.[0]?.content ?? '');
    ok('AI asked for all 4 types', ['multiple choice', 'true/false', 'short answer', 'written answer'].every((x) => sent.includes(x)));
    ok('AI test: 5 valid questions with topics (broken dropped)', (await c.locator('ol > li').count()) === 5 && q(`select count(*) from practice_tests t, jsonb_array_elements(t.questions) x where t.user_id='${C.uid}' and x->>'topic' <> ''`) === '5');
    await c.locator('ol > li').nth(0).locator('label', { hasText: 'Chloroplast' }).click();
    await c.locator('ol > li').nth(1).locator('label', { hasText: 'Oxygen' }).click();
    await c.fill('input[aria-label="Your answer to question 3"]', 'sugar');
    await c.locator('ol > li').nth(3).locator('label', { hasText: 'True' }).click();
    await c.fill('textarea[aria-label="Your answer to question 5"]', 'Animals breathe the oxygen and eat the food plants make.');
    await c.click('button:has-text("Check answers")');
    await c.waitForSelector('text=WRITTEN FEEDBACK MARKER');
    ok('Written answer graded with the rubric by AI and counted', (await c.locator('[data-testid=score]').innerText()).startsWith('4 of 5 correct') && (await c.locator('[data-testid=self-check]').count()) === 0);
    const grader = api.requests.find((r) => r.body.system?.some((s) => s.text.includes('written answers')));
    ok('Rubric sent to the grader', String(grader?.body.messages?.[0]?.content ?? '').includes('Model answer and rubric: It makes oxygen and food'));

    await c.goto(B2 + '/app/study/tutor'); await c.waitForLoadState('networkidle');
    await c.selectOption('select[aria-label="Mode"]', 'next'); await c.selectOption('select[aria-label="Level"]', 'advanced');
    q(`insert into practice_attempts (test_id, user_id, answers, results, score, total, graded_by) select id, '${C.uid}', '[]', '${jq([{ correct: false, topic: 'Respiration' }, { correct: false, topic: 'Respiration' }])}', 0, 2, 'match' from practice_tests where user_id='${C.uid}' limit 1`);
    await c.fill('textarea[aria-label="Your question"]', 'What next?'); await c.click('button[aria-label="Send"]');
    await c.waitForSelector('text=level seen: ADVANCED');
    ok('Tutor gets the level, the "what next" mode and the weak topics', (await c.locator('text=/mode seen: WHAT NEXT; level seen: ADVANCED; weak seen: Respiration \\(0%\\)/').count()) === 1);
    q(`delete from users where id='${C.uid}'`);
  } finally {
    try { process.kill(-srv.pid); } catch { /* already gone */ }
    api.server.close();
  }

  q(`delete from users where id in ('${A.uid}', '${O.uid}')`);
  ok('Deleting users cascades tests, attempts and exams', q(`select count(*) from practice_attempts where test_id='${mixed}'`) === '0' && q(`select count(*) from exams where id='${examId}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
