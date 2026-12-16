// AI coach actions: the coach proposes cards (theme, class test, homework, announcement) and nothing happens until
// the user presses Apply. Runs against the local fake Gemini API (:3197) on a second server (:3107); no real key.
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fake = require('./fake-anthropic');
const B2 = 'http://127.0.0.1:3107';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(b, uname, type, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => d.accept()); });
  const p = await ctx.newPage();
  await p.goto(B2 + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
async function coach(p, text) {
  await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
  await p.fill('#coach-input', text);
  await p.click('button[aria-label="Send"]');
  await p.waitForSelector('text=ACTIONS COACH MARKER', { timeout: 15000 }).catch(() => undefined);
}
const card = (p, text) => p.locator('li', { hasText: text }).last();
async function apply(p, text) {
  await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
  await card(p, text).locator('button:has-text("Apply")').click();
  await sleep(2500); await p.waitForLoadState('networkidle').catch(() => undefined);
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const api = await fake.start(3197);
  const env = { ...process.env, PORT: '3107', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B2, GEMINI_API_KEY: 'test-gemini-key', GEMINI_API_BASE_URL: 'http://127.0.0.1:3197', NODE_ENV: 'production' };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_API_BASE_URL; delete env.AI_PROVIDER; delete env.GEMINI_MODEL; delete env.GEMINI_MODEL_FAST;
  const srv = spawn('npx', ['next', 'start', '-p', '3107', '-H', '127.0.0.1'], { cwd: path.join(__dirname, '../..'), env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { execSync(`curl -sf -o /dev/null ${B2}/`); break; } catch { await sleep(500); } }
  let T, S;
  try {
    S = await signup(b, 'cas' + id, 'student', errs);
    T = await signup(b, 'cat' + id, 'teacher', errs); const p = T.p;
    const cls = q(`insert into classes (teacher_id, name, code) values ('${T.uid}', 'Bio ${id}', lpad((floor(random() * 1000000))::int::text, 6, '0')) returning id`).split('\n')[0];
    q(`insert into class_members (class_id, user_id, status) values ('${cls}', '${S.uid}', 'active')`);
    q(`update users set appearance = 'dark' where id = '${T.uid}'`);

    // ---------------------------------------------------------------- proposal: cards only, nothing changed yet
    await coach(p, `ACTIONS_MARKER set up my class ${id}`);
    const cr = api.requests.filter((r) => (r.body.systemInstruction?.parts || []).some((x) => x.text.includes('ZERLAY Accountability Coach'))).at(-1);
    const sys = (cr?.body.systemInstruction?.parts || []).map((x) => x.text).join('\n');
    ok('Teacher’s classes with ids sent to the AI', sys.includes(`- ${cls}: Bio ${id}`));
    ok('Schema asks for actions', (cr?.body.generationConfig?.responseJsonSchema?.required || []).includes('actions'));
    ok('Four action cards shown, each with Apply', (await p.locator('li button:has-text("Apply")').count()) === 4, await p.locator('li button:has-text("Apply")').count());
    ok('Action for a class that isn’t the teacher’s is not shown', (await p.locator('text=FOREIGN CLASS NOTE').count()) === 0);
    ok('Cards name the class', (await card(p, 'Plant cells').innerText()).includes(`Bio ${id}`));
    ok('Nothing applied before pressing Apply',
      q(`select appearance from users where id='${T.uid}'`) === 'dark' && q(`select count(*) from class_assignments where class_id='${cls}'`) === '0'
      && q(`select count(*) from class_announcements where class_id='${cls}'`) === '0' && q(`select count(*) from practice_tests where user_id='${T.uid}'`) === '0');

    if (process.env.SHOT) for (const loc of ['ru', 'az']) {
      q(`update users set locale = '${loc}' where id = '${T.uid}'`); const sp = await T.ctx.newPage(); await T.ctx.addCookies([{ name: 'NEXT_LOCALE', value: loc, url: B2 }]);
      await sp.setViewportSize({ width: 390, height: 844 }); await sp.goto(B2 + '/app/coach'); await sp.waitForLoadState('networkidle');
      await sp.locator('li', { hasText: 'Plant cells' }).last().scrollIntoViewIfNeeded();
      await sp.screenshot({ path: process.env.SHOT + '/coach-actions-' + loc + '.png' }); await sp.close();
      await T.ctx.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: B2 }]); q(`update users set locale = 'en' where id = '${T.uid}'`);
    }
    // A second tab opened now still shows the theme card as not applied (used for the double-apply check).
    const p2 = await T.ctx.newPage(); await p2.goto(B2 + '/app/coach'); await p2.waitForLoadState('networkidle');

    // ---------------------------------------------------------------- theme
    await apply(p, 'Light');
    ok('Theme: appearance saved as light', q(`select appearance from users where id='${T.uid}'`) === 'light');
    await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
    ok('Theme: card shows Done', (await card(p, 'Light').locator('text=Done').count()) === 1);

    // ---------------------------------------------------------------- double apply refused
    await card(p2, 'Light').locator('button:has-text("Apply")').click(); await sleep(2000);
    ok('Applying the same card twice is refused', (await p2.locator('text=already applied').count()) >= 1);
    await p2.close();

    // ---------------------------------------------------------------- test for the class
    await apply(p, 'Plant cells'); 
    const tid = q(`select id from practice_tests where user_id='${T.uid}' order by created_at desc limit 1`);
    ok('Test: practice test created by the AI', !!tid && q(`select count(*) from practice_tests where id='${tid}'`) === '1');
    ok('Test: assigned to the class as a test with the due date', q(`select kind || ' ' || coalesce(due_date::text,'') from class_assignments where class_id='${cls}' and test_id='${tid}'`) === 'test 2030-01-15',
      q(`select kind || ' ' || coalesce(due_date::text,'') from class_assignments where class_id='${cls}'`));
    ok('Test: teacher taken to the class page', p.url().includes(`/app/classes/${cls}`), p.url());

    // ---------------------------------------------------------------- homework
    await apply(p, 'Read chapter 4');
    ok('Homework: assignment created with instructions and time', q(`select kind || '|' || instructions || '|' || estimate_min from class_assignments where class_id='${cls}' and title='Read chapter 4'`) === 'homework|Pages 40-52|30');

    // ---------------------------------------------------------------- announcement
    await apply(p, 'bring a pencil');
    ok('Announcement posted to the class', q(`select count(*) from class_announcements where class_id='${cls}' and author_id='${T.uid}' and body like 'Test on Friday%'`) === '1');
    await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
    ok('All four cards show Done', (await p.locator('li button:has-text("Apply")').count()) === 0 && (await p.locator('li:has-text("Done")').count()) >= 4);

    // ---------------------------------------------------------------- the student sees the class work
    await S.p.goto(B2 + `/app/classes/${cls}`); await S.p.waitForLoadState('networkidle');
    const sv = await S.p.locator('main').innerText();
    ok('Student sees the homework and the announcement', sv.includes('Read chapter 4') && sv.includes('Test on Friday'));

    // ---------------------------------------------------------------- a student gets no class actions
    await coach(S.p, `ACTIONS_MARKER ${id}`);
    const sc = await S.p.locator('li:has(button:has-text("Apply"))').allInnerTexts();
    ok('Student: only personal cards (theme, own practice test), nothing for a class', sc.length === 2 && sc[0].includes('light theme') && sc[1].includes('Make a practice test') && !sc.join().includes('Bio '), JSON.stringify(sc));
    const before = q(`select count(*) from class_assignments where class_id='${cls}'`);
    await apply(S.p, 'Light');
    ok('Student: theme applied, class untouched', q(`select appearance from users where id='${S.uid}'`) === 'light' && q(`select count(*) from class_assignments where class_id='${cls}'`) === before);

    ok('No page errors', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('suite ran without exceptions', false, e.message.slice(0, 200)); }
  finally {
    await b.close(); api.server.close();
    try { process.kill(-srv.pid); } catch { /* already gone */ }
  }
  console.log(R.join('\n'));
  console.log(`\n${R.filter((x) => x.startsWith('PASS')).length} pass, ${R.filter((x) => x.startsWith('FAIL')).length} fail`);
  process.exit(0);
})();
