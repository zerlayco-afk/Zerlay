// AI infrastructure: the 24-hour cache for identical requests (per user), retry after an "overloaded" answer,
// the fast model for grading, and usage per feature in the admin AI page.
// Runs against the local fake Anthropic API (:3199) on a second server (:3105); no real key or model is used.
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fake = require('./fake-anthropic');
const B2 = 'http://127.0.0.1:3105';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jq = (o) => JSON.stringify(o).replace(/'/g, "''");

async function signup(b, uname, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B2 + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check('input[name=accountType][value=student]');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const notesCalls = (api) => api.requests.filter((r) => r.body.system?.some((s) => s.text.includes('revision notes'))).length;
async function makeNotes(p, text) {
  await p.goto(B2 + '/app/study/notes'); await p.waitForLoadState('networkidle');
  await p.fill('#n-text', text);
  await p.click('button:has-text("Make notes")');
  await p.waitForURL(/\/app\/study\/notes\/[0-9a-f-]{36}$/, { timeout: 30000 });
  return p.url().split('/').pop();
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const TEXT = `Photosynthesis ${id} happens in the chloroplasts of plant cells. Light energy is turned into chemical energy. Water and carbon dioxide become glucose and oxygen.`;
  const api = await fake.start(3199);
  const env = { ...process.env, PORT: '3105', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B2, ANTHROPIC_API_KEY: 'test-dummy-key', ANTHROPIC_API_BASE_URL: 'http://127.0.0.1:3199', AI_MODEL_FAST: 'fast-test-model', NODE_ENV: 'production' };
  const srv = spawn('npx', ['next', 'start', '-p', '3105', '-H', '127.0.0.1'], { cwd: path.join(__dirname, '../..'), env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { execSync(`curl -sf -o /dev/null ${B2}/`); break; } catch { await sleep(500); } }
  let A, C;
  try {
    // ---------------------------------------------------------------- landing preview: reset brings back the example
    {
      const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const l = await ctx.newPage();
      l.on('pageerror', (e) => errs.push('landing ' + e.message.slice(0, 80)));
      await l.goto(B2 + '/'); await l.waitForLoadState('networkidle');
      const tasks = () => l.locator('#dashboard li').count();
      const before = await tasks();
      await l.fill('#dash-new-task', 'Read chapter 4 30m'); await l.press('#dash-new-task', 'Enter');
      await l.waitForSelector('#dashboard >> text=Read chapter 4');
      const added = await tasks();
      await l.click('[data-testid=dash-reset]');
      ok('Landing preview: task added, Reset restores the example', added === before + 1 && (await tasks()) === before && (await l.locator('#dashboard >> text=Read chapter 4').count()) === 0, `${before}/${added}`);
      await ctx.close();
    }

    A = await signup(b, 'aic' + id, errs); const p = A.p;

    // ---------------------------------------------------------------- cache: same user, same text
    const n0 = notesCalls(api);
    const first = await makeNotes(p, TEXT);
    ok('First notes: one model request', notesCalls(api) === n0 + 1, notesCalls(api) - n0);
    ok('Answer stored in the cache (24 h)', q(`select count(*) from ai_cache where user_id='${A.uid}' and kind='notes'`) === '1');
    const second = await makeNotes(p, TEXT);
    ok('Same text again: no new model request', notesCalls(api) === n0 + 1, notesCalls(api) - n0);
    ok('Cache hit logged as "cache", no cost and no tokens', q(`select count(*) || ' ' || (coalesce(sum(cost_usd),0) = 0) || ' ' || coalesce(sum(input_tokens),0) from ai_requests where user_id='${A.uid}' and kind='notes' and source='cache'`) === '1 true 0');
    ok('Cache hit does not use up the daily AI limit', q(`select coalesce(sum(count),0) from ai_usage where user_id='${A.uid}'`) === '1');
    ok('Cached notes saved as a new note with the same summary', first !== second && q(`select count(distinct summary) || ' ' || count(*) from study_notes where user_id='${A.uid}'`) === '1 2');
    await makeNotes(p, TEXT + ' Plants also need minerals.');
    ok('Different text: a new model request', notesCalls(api) === n0 + 2);

    // ---------------------------------------------------------------- cache is per user
    C = await signup(b, 'aid' + id, errs);
    await makeNotes(C.p, TEXT);
    ok('Another user with the same text: no shared cache (new request)', notesCalls(api) === n0 + 3 && q(`select count(*) from ai_requests where user_id='${C.uid}' and source='cache'`) === '0');

    // ---------------------------------------------------------------- old cache entries are not used
    q(`update ai_cache set created_at = now() - interval '25 hours' where user_id='${A.uid}'`);
    await makeNotes(p, TEXT);
    ok('Entry older than 24 hours: asks the model again', notesCalls(api) === n0 + 4);

    // ---------------------------------------------------------------- retry after "overloaded"
    const m0 = api.requests.length;
    await makeNotes(p, `RETRY_ONCE_MARKER_${id} ` + TEXT);
    const tries = api.requests.slice(m0).filter((r) => JSON.stringify(r.body.messages || []).includes(`RETRY_ONCE_MARKER_${id}`)).length;
    ok('Overloaded (529) once: retried and the notes were made', tries === 2 && (await p.locator('text=Summary').count()) >= 1, tries);
    ok('No error logged for the retried request', q(`select count(*) from ai_requests where user_id='${A.uid}' and status='error'`) === '0');

    // ---------------------------------------------------------------- grading uses the fast model
    const testId = q(`insert into practice_tests (user_id, title, source, questions) values ('${A.uid}', 'Written ${id}', 'deck', '${jq([
      { type: 'written', prompt: 'Why does photosynthesis matter?', answer: 'It makes oxygen and food.', explanation: '', topic: 'Products' },
    ])}') returning id`).split('\n')[0];
    await p.goto(B2 + `/app/study/tests/${testId}`); await p.waitForLoadState('networkidle');
    await p.fill('textarea[aria-label="Your answer to question 1"]', 'Animals breathe the oxygen and eat the food plants make.');
    await p.click('button:has-text("Check answers")');
    await p.waitForSelector('text=WRITTEN FEEDBACK MARKER');
    const grader = api.requests.filter((r) => r.body.system?.some((s) => s.text.includes('written answers'))).at(-1);
    ok('Written answers graded with the fast model', grader?.body.model === 'fast-test-model', grader?.body.model);
    const notesReq = api.requests.filter((r) => r.body.system?.some((s) => s.text.includes('revision notes'))).at(-1);
    ok('Notes use the main model', notesReq?.body.model && notesReq.body.model !== 'fast-test-model', notesReq?.body.model);
    ok('Grading logged under its own kind', q(`select count(*) from ai_requests where user_id='${A.uid}' and kind='grade_written' and source='ai'`) === '1');

    // ---------------------------------------------------------------- admin: usage per feature with cache hits
    q(`update users set role='admin' where id='${A.uid}'`);
    await p.goto(B2 + '/admin?tab=ai'); await p.waitForLoadState('networkidle');
    const row = await p.locator('[data-kind=notes]').innerText().catch(() => '');
    ok('Admin AI page: notes row shows cached requests', /cached/.test(row), row.replace(/\s+/g, ' '));
    ok('Admin AI page: grading has its own row', (await p.locator('[data-kind=grade_written]').count()) === 1);
    q(`update users set role='user' where id='${A.uid}'`);

    // ---------------------------------------------------------------- deleting the user removes the cache
    q(`delete from users where id in ('${A.uid}', '${C.uid}')`);
    ok('Deleting users removes their cache entries', q(`select count(*) from ai_cache where user_id in ('${A.uid}', '${C.uid}')`) === '0');
  } finally {
    try { process.kill(-srv.pid); } catch { /* already gone */ }
    api.server.close();
  }
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
  process.exit(0);
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message); process.exit(1); });
