// AI-given tasks match what the app does with them: estimate, focus target, timer, due date, priority, difficulty,
// steps, the task list, recurring copies and class homework. Uses the local fake Gemini (:3198) on a second server (:3108).
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fake = require('./fake-anthropic');
const B2 = 'http://127.0.0.1:3108';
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
async function coach(p, text, marker) {
  await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
  await p.fill('#coach-input', text); await p.click('button[aria-label="Send"]');
  await p.waitForSelector(`text=${marker}`, { timeout: 15000 }).catch(() => undefined);
}
async function exec(p, id) { await p.goto(B2 + `/app/execute/${id}`); await p.waitForLoadState('networkidle'); }
const timer = (p) => p.locator('[role=timer]').first().innerText();

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const api = await fake.start(3198);
  const env = { ...process.env, PORT: '3108', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B2, GEMINI_API_KEY: 'test-gemini-key', GEMINI_API_BASE_URL: 'http://127.0.0.1:3198', NODE_ENV: 'production' };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_API_BASE_URL; delete env.AI_PROVIDER; delete env.GEMINI_MODEL; delete env.GEMINI_MODEL_FAST;
  const srv = spawn('npx', ['next', 'start', '-p', '3108', '-H', '127.0.0.1'], { cwd: path.join(__dirname, '../..'), env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { execSync(`curl -sf -o /dev/null ${B2}/`); break; } catch { await sleep(500); } }
  try {
    const U = await signup(b, 'tim' + id, 'student', errs); const p = U.p;
    const focusPref = Number(q(`select (focus_prefs->>'focus') from users where id='${U.uid}'`));

    // ---------------------------------------------------------------- the plan as the AI gave it
    await coach(p, `TIMING_MARKER plan my study ${id}`, 'TIMING COACH MARKER');
    const plan = await p.locator('text=TIMING COACH MARKER').locator('xpath=ancestor::div[1]/..').innerText().catch(() => '');
    ok('Plan card shows each task’s minutes and day', (await p.locator('text=15 min · today').count()) >= 1 && (await p.locator('text=50 min · tomorrow').count()) >= 1 && (await p.locator('text=35 min · this week').count()) >= 1, plan.slice(0, 120));
    await p.locator('button:has-text("to my list")').click(); await sleep(2000);

    const row = (title) => q(`select coalesce(estimate_min::text,'-') || '|' || coalesce(ai_target_min::text,'-') || '|' || priority || '|' || difficulty || '|' || coalesce(due_date::text,'-') || '|' || id from tasks where user_id='${U.uid}' and title='${title}' and parent_id is null`).split('|');
    const today = q(`select (now() at time zone timezone)::date::text from users where id='${U.uid}'`);
    const tomorrow = q(`select ((now() at time zone timezone)::date + 1)::text from users where id='${U.uid}'`);
    const sunday = q(`select ((now() at time zone timezone)::date + ((7 - extract(dow from (now() at time zone timezone))::int) % 7))::text from users where id='${U.uid}'`);
    const A = row('Read chapter 3'), Bt = row('Write essay draft'), C = row('Revise formulas'), D = row('Tidy desk');
    ok('Task 1: 15 min, high, medium, due today', A.slice(0, 5).join('|') === `15|15|high|medium|${today}`, A.join('|'));
    ok('Task 2: 50 min, low, difficult, due tomorrow', Bt.slice(0, 5).join('|') === `50|50|low|difficult|${tomorrow}`, Bt.join('|'));
    ok('Task 3: 35 min, medium, easy, due this Sunday', C.slice(0, 5).join('|') === `35|35|medium|easy|${sunday}`, C.join('|'));
    ok('Task 4: AI gave 0 minutes → the plan card’s 15 min is used, no due date', D.slice(0, 5).join('|') === '15|15|low|easy|-' && (await p.locator('text=15 min · later').count()) >= 1, D.join('|'));
    ok('Steps became sub-tasks in order', q(`select string_agg(title, ' / ' order by created_at) from tasks where parent_id='${A[5]}'`) === 'Skim headings / Read pages 30-40 / Write 3 key points');

    // ---------------------------------------------------------------- task list shows the same minutes
    await p.goto(B2 + '/app/tasks?view=all'); await p.waitForLoadState('networkidle');
    const li = (t) => p.locator('li', { hasText: t }).first();
    ok('Task list: 0/15m for the 15-minute task', (await li('Read chapter 3').innerText()).includes('0/15m'), (await li('Read chapter 3').innerText()).replace(/\n/g, ' ').slice(0, 120));
    ok('Task list: 0/50m for the 50-minute task', (await li('Write essay draft').innerText()).includes('0/50m'));

    // ---------------------------------------------------------------- the timer starts at the task’s minutes
    await exec(p, A[5]);
    ok('Timer for the 15-minute task shows 15:00', (await timer(p)) === '15:00', await timer(p));
    ok('15 min preset is selected', (await p.locator('button[aria-pressed="true"]', { hasText: '15 min' }).count()) === 1);
    ok('Goal text uses the AI’s 15 minutes', (await p.locator('text=80% of its 15-minute AI estimate').count()) === 1);
    await exec(p, Bt[5]);
    ok('Timer for the 50-minute task shows 50:00', (await timer(p)) === '50:00', await timer(p));
    q(`update tasks set time_spent_sec = 600 where id='${Bt[5]}'`);
    await exec(p, Bt[5]);
    ok('After 10 focused minutes the timer offers the remaining 40:00', (await timer(p)) === '40:00', await timer(p));
    const plain = q(`insert into tasks (user_id, title) values ('${U.uid}', 'Plain task ${id}') returning id`).split('\n')[0];
    await exec(p, plain);
    ok('Task without minutes: timer uses the user’s usual length', (await timer(p)) === `${String(focusPref).padStart(2, '0')}:00`, await timer(p));

    // Starting the session really plans 15 minutes.
    await exec(p, A[5]);
    await p.locator('button:has-text("Start")').first().click(); await sleep(1500);
    ok('Started session is 15 minutes for this task', q(`select planned_sec || ' ' || task_id from focus_sessions where user_id='${U.uid}' order by started_at desc limit 1`) === `900 ${A[5]}`,
      q(`select planned_sec || ' ' || coalesce(task_id::text,'') from focus_sessions where user_id='${U.uid}' order by started_at desc limit 1`));
    q(`update focus_sessions set ended_at = now(), status = 'abandoned' where user_id='${U.uid}' and ended_at is null`);

    // ---------------------------------------------------------------- a repeating AI task keeps its minutes
    q(`update tasks set recurrence = 'daily' where id='${C[5]}'`);
    await p.goto(B2 + '/app/tasks?view=all'); await p.waitForLoadState('networkidle');
    await p.locator('button[aria-label^="Complete"][aria-label*="Revise formulas"]').first().click(); await sleep(1500);
    ok('Next copy of a daily AI task keeps 35 minutes', q(`select coalesce(estimate_min::text,'-') || '|' || coalesce(ai_target_min::text,'-') from tasks where recurrence_source='${C[5]}' limit 1`) === '35|35',
      q(`select coalesce(estimate_min::text,'-') || '|' || coalesce(ai_target_min::text,'-') from tasks where recurrence_source='${C[5]}' limit 1`));

    // ---------------------------------------------------------------- class homework from the AI reaches the student with the same minutes
    const T = await signup(b, 'tit' + id, 'teacher', errs);
    const cls = q(`insert into classes (teacher_id, name, code) values ('${T.uid}', 'Tm ${id}', lpad((floor(random() * 1000000))::int::text, 6, '0')) returning id`).split('\n')[0];
    q(`insert into class_members (class_id, user_id, status) values ('${cls}', '${U.uid}', 'active')`);
    await coach(T.p, `ACTIONS_MARKER ${id}`, 'ACTIONS COACH MARKER');
    await T.p.locator('li', { hasText: 'Read chapter 4' }).last().locator('button:has-text("Apply")').click(); await sleep(2500);
    const hw = q(`select coalesce(estimate_min::text,'-') || '|' || coalesce(ai_target_min::text,'-') || '|' || coalesce(due_date::text,'-') || '|' || id from tasks where user_id='${U.uid}' and title='Read chapter 4'`).split('|');
    ok('Student’s homework task: 30 min, due 2030-01-16', hw.slice(0, 3).join('|') === '30|30|2030-01-16', hw.join('|'));
    await exec(p, hw[3]);
    ok('Student’s timer for the homework shows 30:00', (await timer(p)) === '30:00', await timer(p));

    ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  } catch (e) { ok('suite ran without exceptions', false, e.message.slice(0, 200)); }
  finally { await b.close(); api.server.close(); try { process.kill(-srv.pid); } catch { /* gone */ } }
  console.log(R.join('\n'));
  console.log(`\n${R.filter((x) => x.startsWith('PASS')).length} pass, ${R.filter((x) => x.startsWith('FAIL')).length} fail`);
  process.exit(0);
})();
