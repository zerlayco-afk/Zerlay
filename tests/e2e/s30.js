// Google Gemini as the AI service: the coach and study notes answer through Gemini's generateContent API when only
// GEMINI_API_KEY is set. Runs against the local fake API (:3196) on a second server (:3106); no real key or model.
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fake = require('./fake-anthropic');
const B2 = 'http://127.0.0.1:3106';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(b, uname, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B2 + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check('input[name=accountType][value=student]');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const sysText = (r) => (r.body.systemInstruction?.parts || []).map((x) => x.text).join('\n');
const userText = (r) => JSON.stringify(r.body.contents || []);
async function coach(p, text) {
  await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
  await p.fill('#coach-input', text);
  await p.click('button[aria-label="Send"]');
  await sleep(2500);
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const api = await fake.start(3196);
  const env = { ...process.env, PORT: '3106', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B2, GEMINI_API_KEY: 'test-gemini-key', GEMINI_API_BASE_URL: 'http://127.0.0.1:3196', NODE_ENV: 'production' };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_API_BASE_URL; delete env.AI_PROVIDER; delete env.GEMINI_MODEL; delete env.GEMINI_MODEL_FAST;
  const srv = spawn('npx', ['next', 'start', '-p', '3106', '-H', '127.0.0.1'], { cwd: path.join(__dirname, '../..'), env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { execSync(`curl -sf -o /dev/null ${B2}/`); break; } catch { await sleep(500); } }
  let A;
  try {
    A = await signup(b, 'gem' + id, errs); const p = A.p;

    // ---------------------------------------------------------------- coach answers through Gemini
    await coach(p, `Help me plan my evening ${id}`);
    ok('Coach reply comes from Gemini (not the offline planner)', (await p.locator('text=GEMINI COACH MARKER').count()) >= 1 && (await p.locator('text=ZERLAY planner').count()) === 0);
    ok('Coach plan from Gemini can be added', (await p.locator('button:has-text("to my list")').count()) >= 1);
    const cr = api.requests.filter((r) => sysText(r).includes('ZERLAY Accountability Coach')).at(-1);
    ok('Request goes to generateContent with the default model', cr?.path === '/v1beta/models/gemini-3.5-flash-lite:generateContent', cr?.path);
    ok('Key sent in the x-goog-api-key header, not the URL', cr?.headers['x-goog-api-key'] === 'test-gemini-key' && !cr.path.includes('key='));
    ok('No Anthropic request was made', api.requests.every((r) => !r.path.startsWith('/v1/messages')));
    ok('JSON output asked for with the coach schema', cr?.body.generationConfig?.responseMimeType === 'application/json' && (cr.body.generationConfig.responseJsonSchema?.required || []).join(',') === 'reply,plan_title,tasks,actions');
    ok('User message sent with role "user"', cr?.body.contents?.at(-1)?.role === 'user' && userText(cr).includes(`Help me plan my evening ${id}`));
    ok('Logged: Gemini model, cost 0, tokens counted, status ok',
      q(`select model || ' ' || cost_usd::float || ' ' || input_tokens || ' ' || output_tokens || ' ' || status from ai_requests where user_id='${A.uid}' and source='ai' order by created_at desc limit 1`) === 'gemini-3.5-flash-lite 0 120 80 ok',
      q(`select model || ' ' || cost_usd::float || ' ' || input_tokens || ' ' || output_tokens || ' ' || status from ai_requests where user_id='${A.uid}' and source='ai' order by created_at desc limit 1`));
    ok('Daily AI limit counted', q(`select coalesce(sum(count),0) from ai_usage where user_id='${A.uid}'`) === '1');

    // ---------------------------------------------------------------- earlier turns go as "model"
    await coach(p, `And tomorrow ${id}`);
    const cr2 = api.requests.filter((r) => sysText(r).includes('ZERLAY Accountability Coach')).at(-1);
    ok('History: earlier coach answers sent with role "model"', (cr2?.body.contents || []).some((c) => c.role === 'model' && JSON.stringify(c).includes('GEMINI COACH MARKER')));

    // ---------------------------------------------------------------- refusal
    await coach(p, `REFUSE this ${id}`);
    ok('Blocked answer: fixed polite reply shown', (await p.locator('text=I can’t help with that one').count()) >= 1);
    ok('Blocked answer logged as refused and not counted', q(`select count(*) from ai_requests where user_id='${A.uid}' and status='refused'`) === '1' && q(`select coalesce(sum(count),0) from ai_usage where user_id='${A.uid}'`) === '2');

    // ---------------------------------------------------------------- busy (429 every time): friendly message, refund
    await coach(p, `BUSY_MARKER ${id}`);
    await p.waitForSelector('text=busy right now', { timeout: 15000 }).catch(() => undefined);
    const busyTries = api.requests.filter((r) => userText(r).includes('BUSY_MARKER')).length;
    ok('Busy (429): retried, then a friendly "busy" message', busyTries === 4 && (await p.locator('text=busy right now').count()) >= 1, busyTries);
    ok('Busy request not counted toward the limit', q(`select coalesce(sum(count),0) from ai_usage where user_id='${A.uid}'`) === '2');

    // ---------------------------------------------------------------- bad key: no retry, clear message
    await coach(p, `BADKEY_MARKER ${id}`);
    const badTries = api.requests.filter((r) => userText(r).includes('BADKEY_MARKER')).length;
    ok('Invalid key: not retried, "not configured correctly" shown', badTries === 1 && (await p.locator('text=configured correctly').count()) >= 1, badTries);
    ok('Errors logged with status error', q(`select count(*) from ai_requests where user_id='${A.uid}' and status='error'`) === '2');

    // ---------------------------------------------------------------- retry after 503 once
    await coach(p, `RETRY_ONCE_MARKER_${id} plan my week`);
    const tries = api.requests.filter((r) => userText(r).includes(`RETRY_ONCE_MARKER_${id}`)).length;
    ok('503 once: retried and the coach answered', tries === 2 && (await p.locator('text=GEMINI COACH MARKER').count()) >= 1, tries);

    // ---------------------------------------------------------------- study notes through Gemini (+ cache)
    const TEXT = `Photosynthesis ${id} happens in the chloroplasts of plant cells. Light energy is turned into chemical energy. Water and carbon dioxide become glucose and oxygen.`;
    const notesCalls = () => api.requests.filter((r) => sysText(r).includes('revision notes')).length;
    const n0 = notesCalls();
    for (let i = 0; i < 2; i++) {
      await p.goto(B2 + '/app/study/notes'); await p.waitForLoadState('networkidle');
      await p.fill('#n-text', TEXT);
      await p.click('button:has-text("Make notes")');
      await p.waitForURL(/\/app\/study\/notes\/[0-9a-f-]{36}$/, { timeout: 30000 });
    }
    ok('Study notes made through Gemini', (await p.locator('text=Summary').count()) >= 1 && notesCalls() === n0 + 1, notesCalls() - n0);
    ok('Same text again served from the cache', q(`select count(*) from ai_requests where user_id='${A.uid}' and kind='notes' and source='cache'`) === '1');

    // ---------------------------------------------------------------- admin shows the service
    q(`update users set role='admin' where id='${A.uid}'`);
    await p.goto(B2 + '/admin'); await p.waitForLoadState('networkidle');
    ok('Admin names Google Gemini as the AI service', (await p.locator('text=Google Gemini').count()) >= 1);
    q(`update users set role='user' where id='${A.uid}'`);
  } finally {
    try { if (A) q(`delete from users where id='${A.uid}'`); } catch { /* ignore */ }
    try { process.kill(-srv.pid); } catch { /* already gone */ }
    api.server.close();
  }
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
  process.exit(0);
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message); process.exit(1); });
