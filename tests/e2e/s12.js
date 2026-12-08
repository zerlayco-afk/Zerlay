// Study tools: notes, cards from notes, deck tests, exams, calendar, league (no AI on :3100), then the AI
// path (tutor, AI tests with AI grading, AI notes, language, quota, refusal) on a second server (:3102)
// that talks to a local fake of the Anthropic API (:3197). No real key or model is used here.
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fake = require('./fake-anthropic');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100', B2 = 'http://127.0.0.1:3102';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const addDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function signup(b, base, uname, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'UTC' });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(base + '/signup'); await p.fill('#displayName', 'Study ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  q(`update users set timezone='UTC' where id='${uid}'`);
  return { ctx, p, uid };
}

const TEXT = `The cell is the basic unit of life. Every living thing is made of one or more cells. Cells take in food and turn it into energy.
Nucleus - holds the cell's DNA
Mitochondria - release energy from food
Ribosome - builds proteins
Membrane - controls what enters and leaves the cell
Chloroplasts capture light so plants can make sugar. Animal cells do not have chloroplasts.`;

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const A = await signup(b, B, 'sta' + id, errs); const p = A.p;

  // ---------------------------------------------------------------- hub, no AI
  await p.goto(B + '/app/study');
  ok('Study link in navigation is active', (await p.locator('aside a[href="/app/study"][aria-current="page"]').count()) === 1);
  ok('Study tabs shown', (await p.locator('nav[aria-label="Study sections"] a').count()) === 8);
  ok('AI-off banner explains offline tools', (await p.locator('[role=note]:has-text("AI isn’t set up on this server")').count()) === 1);

  await p.goto(B + '/app/study/tutor');
  ok('Tutor is disabled without AI', await p.locator('textarea[aria-label="Your question"]').isDisabled());

  // ---------------------------------------------------------------- notes without AI
  await p.goto(B + '/app/study/notes'); await p.waitForLoadState('networkidle');
  await p.fill('#n-title', 'Cell basics'); await p.fill('#n-text', TEXT);
  await p.click('button:has-text("Make notes")');
  await p.waitForURL(/\/app\/study\/notes\/[0-9a-f-]{36}$/);
  ok('Notes saved as offline', q(`select source from study_notes where user_id='${A.uid}'`) === 'offline');
  ok('Labelled “Made without AI”', (await p.locator('text=Made without AI').count()) >= 1);
  ok('Summary from the first sentences', (await p.locator('text=The cell is the basic unit of life.').count()) >= 1);
  ok('5 terms found (4 lines + 1 definition)', (await p.locator('dl dt').count()) === 5, await p.locator('dl dt').count());

  await p.click('button:has-text("Use the 5 key terms")');
  ok('Picker shows 5 cards, nothing saved yet', (await p.locator('input[aria-label^="Question of card"]').count()) === 5 && q(`select count(*) from flashcards where user_id='${A.uid}'`) === '0');
  await p.locator('input[aria-label="Answer of card 4"]').fill('controls what goes in and out');
  await p.click('button:has-text("Save 5 cards")');
  await p.waitForURL(/\/app\/flashcards\/[0-9a-f-]{36}$/);
  const deckId = p.url().split('/').pop();
  ok('Cards saved to a new deck, edits kept', q(`select count(*) from flashcards where deck_id='${deckId}'`) === '5' && q(`select back from flashcards where deck_id='${deckId}' and front='Membrane'`) === 'controls what goes in and out');

  // ---------------------------------------------------------------- test from the deck
  await p.goto(B + '/app/study/tests'); await p.waitForLoadState('networkidle');
  ok('Without AI the test form offers a test from text', (await p.locator('button:text-is("Make test without AI")').count()) === 1 && (await p.locator('[role=note]:has-text("Without AI the test is multiple choice")').count()) === 1);
  await p.selectOption('#t-dcount', '5');
  await p.click('button:text-is("Make test")');
  await p.waitForURL(/\/app\/study\/tests\/[0-9a-f-]{36}$/);
  const testId = p.url().split('/').pop();
  const html = await p.content();
  ok('Answers are not sent to the browser', !/"answer":|"explanation":/.test(html));
  const qs = await p.locator('ol > li').count();
  ok('Test has one question per card (5)', qs === 5, qs);
  const cards = Object.fromEntries(q(`select front || '|' || back from flashcards where deck_id='${deckId}'`).split('\n').map((l) => l.split('|')));
  for (let i = 0; i < qs; i++) {
    const li = p.locator('ol > li').nth(i);
    const prompt = (await li.locator('legend span').nth(1).textContent()).trim();
    const right = cards[prompt];
    const target = i === 0 ? li.locator('label').filter({ hasNotText: right }).first() : li.locator('label', { hasText: right }).first();
    await target.click();
  }
  await p.click('button:has-text("Check answers")');
  await p.waitForSelector('text=4 of 5 correct (80%)');
  ok('Score 4/5 with explanations', (await p.locator('text=Not quite. Correct answer:').count()) === 1);
  ok('Attempt stored with server score', q(`select score || '/' || total || ' ' || graded_by from practice_attempts where test_id='${testId}'`) === '4/5 match');

  // ---------------------------------------------------------------- exams + plan tasks + calendar
  await p.goto(B + '/app/study/exams'); await p.waitForLoadState('networkidle');
  await p.fill('#ex-title', 'Biology final'); await p.fill('#ex-date', addDays(10)); await p.selectOption('#ex-deck', deckId);
  await p.click('form button:has-text("Add")');
  await p.waitForSelector('text=10 days left');
  ok('Exam card: countdown and daily target', (await p.locator('text=Today: 1 cards (0 due + 1 new)').count()) === 1 || (await p.locator('text=/Today: \\d+ cards/').count()) === 1);
  await p.click('button:has-text("Add plan to my tasks")');
  await p.waitForSelector('text=/\\d+ study tasks added/');
  const planned = q(`select count(*) from tasks where user_id='${A.uid}' and description like 'Study plan for exam %'`);
  ok('10 study tasks (today to the day before the exam)', planned === '10', planned);
  await p.waitForLoadState('networkidle');
  ok('Plan is not added twice', (await p.locator('button:has-text("Add plan to my tasks")').count()) === 0 && q(`select count(*) from tasks where user_id='${A.uid}' and description like 'Study plan for exam %'`) === '10');

  await p.goto(B + `/app/study/calendar?m=${addDays(10).slice(0, 7)}`);
  const examDay = p.locator(`button[aria-label*="1 exam"]`);
  ok('Calendar marks the exam day', (await examDay.count()) === 1);
  await examDay.click();
  ok('Day details list the exam', (await p.locator('text=Exam: Biology final').count()) === 1);

  // ---------------------------------------------------------------- league + isolation
  q(`update users set is_public = true where id='${A.uid}'`);
  await p.goto(B + '/app/study');
  ok('League shows the user with 10 points (one test)', (await p.locator('li:has-text("You"):has-text("10 pts")').count()) === 1);

  const O = await signup(b, B, 'sto' + id, errs);
  ok("Another user's test is 404", (await O.p.goto(B + '/app/study/tests/' + testId)).status() === 404);
  ok("Another user's notes are 404", (await O.p.goto(B + '/app/study/notes/' + q(`select id from study_notes where user_id='${A.uid}'`))).status() === 404);

  // ---------------------------------------------------------------- AI path against the fake API
  const api = await fake.start(3197);
  const env = { ...process.env, PORT: '3102', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B2, ANTHROPIC_API_KEY: 'test-dummy-key', ANTHROPIC_API_BASE_URL: 'http://127.0.0.1:3197', NODE_ENV: 'production' };
  const srv = spawn('npx', ['next', 'start', '-p', '3102', '-H', '127.0.0.1'], { cwd: path.join(__dirname, '../..'), env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { execSync(`curl -sf -o /dev/null ${B2}/`); break; } catch { await sleep(500); } }
  try {
    const C = await signup(b, B2, 'stc' + id, errs); const c = C.p;
    await c.goto(B2 + '/app/study/tutor'); await c.waitForLoadState('networkidle');
    ok('No AI-off banner when AI is configured', (await c.locator('[role=note]:has-text("AI isn’t set up")').count()) === 0);
    await c.fill('input[aria-label="Subject"]', 'Algebra');
    await c.selectOption('select[aria-label="Mode"]', 'hint');
    await c.fill('textarea[aria-label="Your question"]', 'How do I solve 2x + 5 = 17?');
    await c.click('button[aria-label="Send"]');
    await c.waitForSelector('text=Step 1: subtract 5');
    const tr = api.requests.find((r) => r.body.system?.some((s) => s.text.includes('ZERLAY AI Tutor')));
    ok('Tutor call: server sent key header, JSON schema and hint mode', Boolean(tr) && (tr.headers['x-api-key'] === 'test-dummy-key' || tr.headers.authorization === 'Bearer test-dummy-key') && tr.body.output_config?.format?.type === 'json_schema' && tr.body.system.some((s) => s.text.includes('Mode: HINT')) && tr.body.system.some((s) => s.text.includes('Subject: Algebra')), tr ? JSON.stringify({ k: tr.headers['x-api-key'], f: tr.body.output_config, sys: tr.body.system.map((s) => s.text.slice(-80)) }).slice(0, 400) : 'no request');
    ok('Check question appended to the reply', (await c.locator('text=What is x if 2x + 5 = 21?').count()) === 1);
    ok('Tutor messages stored privately (2 rows)', q(`select count(*) from tutor_messages where user_id='${C.uid}'`) === '2');
    ok('AI call logged with tokens and cost', q(`select count(*) from ai_requests where user_id='${C.uid}' and kind='tutor_hint' and status='ok' and source='ai' and cost_usd > 0`) === '1');
    ok('Quota used: 1', q(`select count from ai_usage where user_id='${C.uid}'`) === '1');

    // Second turn carries the history
    await c.fill('textarea[aria-label="Your question"]', 'And then?');
    await c.click('button[aria-label="Send"]');
    await c.waitForFunction(() => document.querySelectorAll('p.whitespace-pre-wrap').length >= 4);
    const tr2 = api.requests.filter((r) => r.body.system?.some((s) => s.text.includes('ZERLAY AI Tutor'))).at(-1);
    ok('Follow-up sends the earlier turns', tr2.body.messages.length === 3, tr2.body.messages.length);

    // Refusal: no reply saved, quota refunded
    const usedBefore = q(`select count from ai_usage where user_id='${C.uid}'`);
    await c.fill('textarea[aria-label="Your question"]', 'REFUSE this please');
    await c.click('button[aria-label="Send"]');
    await c.waitForSelector('text=The AI can’t help with that request');
    ok('Refusal: friendly error, nothing stored, quota refunded', q(`select count(*) from tutor_messages where user_id='${C.uid}'`) === '4' && q(`select count from ai_usage where user_id='${C.uid}'`) === usedBefore);

    // AI test: malformed question dropped, short answer graded by AI
    await c.goto(B2 + '/app/study/tests'); await c.waitForLoadState('networkidle');
    await c.fill('#t-topic', 'Photosynthesis'); await c.selectOption('#t-count', '5');
    await c.check('input[name=qtype][value=short]');
    await c.click('button:has-text("Generate test")');
    await c.waitForURL(/\/app\/study\/tests\/[0-9a-f-]{36}$/);
    ok('AI test saved with 3 valid questions (broken one dropped)', (await c.locator('ol > li').count()) === 3 && (await c.locator('text=Made with AI').count()) >= 1);
    await c.locator('ol > li').nth(0).locator('label', { hasText: 'Chloroplast' }).click();
    await c.locator('ol > li').nth(1).locator('label', { hasText: 'Oxygen' }).click();
    await c.fill('input[aria-label="Your answer to question 3"]', 'sugar');
    await c.click('button:has-text("Check answers")');
    await c.waitForSelector('text=2 of 3 correct');
    ok('Short answer accepted by meaning (AI grading)', (await c.locator('text=Right: sugar is glucose.').count()) === 1 && (await c.locator('text=checked by meaning with AI').count()) === 1);
    ok('Attempt graded_by ai', q(`select graded_by from practice_attempts where user_id='${C.uid}'`) === 'ai');

    // AI notes, then AI card suggestions (Free plan allows 5 AI requests a day: start a fresh day for the rest)
    ok('4 AI requests counted (2 tutor, 1 test, 1 grading; refusal refunded)', q(`select count from ai_usage where user_id='${C.uid}'`) === '4');
    q(`update ai_usage set count = 0 where user_id='${C.uid}'`);
    await c.goto(B2 + '/app/study/notes'); await c.waitForLoadState('networkidle');
    await c.fill('#n-text', TEXT); await c.click('button:has-text("Make notes")');
    await c.waitForURL(/\/app\/study\/notes\/[0-9a-f-]{36}$/);
    ok('AI notes saved and labelled', (await c.locator('text=AI SUMMARY MARKER').count()) === 1 && (await c.locator('text=Made with AI').count()) >= 1 && q(`select title from study_notes where user_id='${C.uid}'`) === 'The cell (AI notes)');
    await c.click('button:has-text("Suggest cards with AI")');
    await c.waitForSelector('input[aria-label="Question of card 2"]');
    ok('AI suggested 2 cards for review', (await c.locator('input[aria-label^="Question of card"]').count()) === 2);

    // Language: a Russian user gets the language instruction
    q(`update users set locale='ru' where id='${C.uid}'`);
    await c.goto(B2 + '/app/study/tutor'); await c.waitForLoadState('networkidle');
    await c.fill('textarea[aria-label="Ваш вопрос"]', 'Что такое клетка?');
    await c.click('button[aria-label="Отправить"]');
    await sleep(1500);
    const tr3 = api.requests.filter((r) => r.body.system?.some((s) => s.text.includes('ZERLAY AI Tutor'))).at(-1);
    ok('Russian users: model told to answer in Russian', tr3.body.system.some((s) => s.text.includes('in Russian')));

    // Quota exhausted: no call to the API
    const calls = api.requests.length;
    q(`update ai_usage set count = 999 where user_id='${C.uid}'`);
    await c.fill('textarea[aria-label="Ваш вопрос"]', 'Ещё вопрос');
    await c.click('button[aria-label="Отправить"]');
    await c.waitForSelector('text=Вы использовали все AI-запросы');
    ok('Quota reached: translated error and no API call', api.requests.length === calls);

    // Demo-style safety: the key never reaches the browser
    const page = await c.content();
    ok('API key not in any page', !page.includes('test-dummy-key'));
    q(`delete from users where id='${C.uid}'`);
  } finally {
    try { process.kill(-srv.pid); } catch { /* already gone */ }
    api.server.close();
  }

  q(`delete from users where id in ('${A.uid}', '${O.uid}')`);
  ok('User delete cascades cleanly', q(`select count(*) from study_notes where user_id='${A.uid}'`) === '0' && q(`select count(*) from practice_tests where user_id='${A.uid}'`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
  process.exit(0);
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
