// The coach picks the minutes of every step, and can change almost anything in the app (tasks, settings, focus,
// Shield, study, XP, classes) after the user presses Apply. Uses the local fake Gemini (:3199) on a second server (:3109).
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const path = require('path');
const fake = require('./fake-anthropic');
const B2 = 'http://127.0.0.1:3109';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(b, uname, type, errs, dialogs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))); pg.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); }); });
  const p = await ctx.newPage();
  await p.goto(B2 + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
async function coach(p, text, marker) {
  q('delete from ai_usage; delete from rate_limits'); // the Free plan's 5 AI requests a day are not what this suite tests
  await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
  await p.fill('#coach-input', text); await p.click('button[aria-label="Send"]');
  await p.waitForSelector(`text=${marker}`, { timeout: 15000 }).catch(() => undefined);
}
const card = (p, text) => p.locator('li', { hasText: text }).last();
async function apply(p, text, button = 'Apply') {
  await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
  const c = card(p, text);
  if (!(await c.count())) return false;
  await c.locator(`button:has-text("${button}")`).click();
  await sleep(2500); await p.waitForLoadState('networkidle').catch(() => undefined);
  const toast = await p.locator('[role=alert], [role=status]').allInnerTexts().catch(() => []);
  if (toast.length) console.error('toast after', text, '→', toast.join(' / ').slice(0, 200));
  return true;
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = []; const dialogs = [];
  const id = Date.now().toString().slice(-5);
  const api = await fake.start(3199);
  const env = { ...process.env, PORT: '3109', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B2, GEMINI_API_KEY: 'test-gemini-key', GEMINI_API_BASE_URL: 'http://127.0.0.1:3199', NODE_ENV: 'production' };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_API_BASE_URL; delete env.AI_PROVIDER; delete env.GEMINI_MODEL; delete env.GEMINI_MODEL_FAST;
  const srv = spawn('npx', ['next', 'start', '-p', '3109', '-H', '127.0.0.1'], { cwd: path.join(__dirname, '../..'), env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { execSync(`curl -sf -o /dev/null ${B2}/`); break; } catch { await sleep(500); } }
  try {
    const U = await signup(b, 'cev' + id, 'student', errs, dialogs); const p = U.p;

    // ---------------------------------------------------------------- the AI picks each step's minutes
    await coach(p, `MINUTES_MARKER plan my essay ${id}`, 'MINUTES COACH MARKER');
    ok('Plan card shows each step with its own minutes', (await p.locator('text=Outline · 10 min').count()) === 1 && (await p.locator('text=Draft · 40 min').count()) === 1 && (await p.locator('text=Edit · 15 min').count()) === 1);
    ok('Task total is the sum of the steps (65), not 25', (await p.locator('text=65 min · today').count()) >= 1);
    await p.locator('button:has-text("to my list")').click(); await sleep(2000);
    const [eid, est, target] = q(`select id || '|' || estimate_min || '|' || ai_target_min from tasks where user_id='${U.uid}' and title='Essay with steps' and parent_id is null`).split('|');
    ok('Task saved with 65 minutes', est === '65' && target === '65', `${est}/${target}`);
    ok('Steps saved with 10 / 40 / 15 minutes', q(`select string_agg(title || ':' || coalesce(estimate_min::text,'-'), ' ' order by created_at) from tasks where parent_id='${eid}'`) === 'Outline:10 Draft:40 Edit:15');
    await p.goto(B2 + `/app/execute/${eid}`); await p.waitForLoadState('networkidle');
    const tm = await p.locator('[role=timer]').first().innerText();
    ok('Execute timer starts at the first step’s 10:00', tm === '10:00', tm);
    ok('Execute page shows the step minutes', (await p.locator('text=40 min').count()) >= 1);
    q(`update tasks set completed_at = now(), status = 'completed' where parent_id='${eid}' and title='Outline'`);
    await p.reload(); await p.waitForLoadState('networkidle');
    const tm2 = await p.locator('[role=timer]').first().innerText();
    ok('After the first step is done the timer offers the next step’s 40:00', tm2 === '40:00', tm2);

    // ---------------------------------------------------------------- things the coach can point at
    const essay = q(`insert into tasks (user_id, title) values ('${U.uid}', 'Essay ${id}') returning id`).split('\n')[0];
    const lab = q(`insert into tasks (user_id, title, estimate_min) values ('${U.uid}', 'Lab ${id}', 20) returning id`).split('\n')[0];
    const proj = q(`insert into projects (user_id, name) values ('${U.uid}', 'School ${id}') returning id`).split('\n')[0];
    const deck = q(`insert into flashcard_decks (user_id, title) values ('${U.uid}', 'Bio ${id}') returning id`).split('\n')[0];

    // ---------------------------------------------------------------- tasks
    await coach(p, `EVERY_MARKER_A ${id}`, 'EVERY COACH MARKER A');
    const cardsA = await p.locator('li:has(button:has-text("Apply"))').allInnerTexts();
    ok('Made-up label T99 is dropped; five real cards shown', cardsA.length === 5, cardsA.map((x) => x.split('\n')[0]).join(' | '));
    ok('Cards name the user’s own tasks', cardsA.some((x) => x.includes(`Move “Essay ${id}” to 2030-02-01`)) && cardsA.some((x) => x.includes(`Mark “Lab ${id}” done`)));
    ok('Nothing changed before Apply', q(`select coalesce(due_date::text,'-') from tasks where id='${essay}'`) === '-');
    await apply(p, 'Move “Essay');
    ok('move_task: due date set', q(`select due_date::text from tasks where id='${essay}'`) === '2030-02-01');
    await apply(p, 'Change “Lab');
    ok('update_task: minutes and priority changed', q(`select estimate_min || '|' || priority from tasks where id='${lab}'`) === '45|high', q(`select estimate_min || '|' || priority from tasks where id='${lab}'`));
    await apply(p, 'Add a step');
    ok('add_step: sub-task with 20 minutes', q(`select title || ':' || estimate_min from tasks where parent_id='${essay}'`) === 'Find sources:20');
    ok('add_step: goes to the task', p.url().includes(`/app/execute/${essay}`), p.url());
    await apply(p, 'Coach new task');
    ok('create_task: in the project, 30 minutes', q(`select coalesce(project_id::text,'-') || '|' || estimate_min || '|' || ai_target_min from tasks where user_id='${U.uid}' and title='Coach new task'`) === `${proj}|30|30`);
    await apply(p, 'Mark “Lab');
    ok('complete_task: done', q(`select status from tasks where id='${lab}'`) === 'completed');

    // ---------------------------------------------------------------- settings, Shield
    await coach(p, `EVERY_MARKER_B ${id}`, 'EVERY COACH MARKER B');
    await apply(p, 'Focus timer: 40 min');
    ok('set_focus_timer: 40 / 7, long break kept', q(`select (focus_prefs->>'focus') || '|' || (focus_prefs->>'short') || '|' || coalesce(focus_prefs->>'long','-') from users where id='${U.uid}'`).match(/^40\|7\|\d+$/) !== null, q(`select focus_prefs::text from users where id='${U.uid}'`));
    await apply(p, 'Change your goals');
    ok('set_goals: 4 a day, 18 a week', q(`select daily_goal || '|' || weekly_goal from users where id='${U.uid}'`) === '4|18');
    await apply(p, 'Change privacy');
    ok('set_privacy: public profile', q(`select is_public from users where id='${U.uid}'`) === 't');
    await apply(p, 'Change Focus Shield');
    ok('shield_sites: youtube.com blocked and list on', q(`select enabled::text || '|' || array_to_string(domains, ',') from shield_lists where user_id='${U.uid}'`).match(/^true\|.*youtube\.com/) !== null, q(`select enabled::text || '|' || array_to_string(domains, ',') from shield_lists where user_id='${U.uid}'`));
    await apply(p, 'Turn all notifications off');
    ok('set_notifications: everything off', q(`select count(*) from users u, jsonb_each(u.notification_prefs) e where u.id='${U.uid}' and e.value = 'true'::jsonb`) === '0' && q(`select count(*) from users u, jsonb_each(u.notification_prefs) e where u.id='${U.uid}'`) !== '0');

    // ---------------------------------------------------------------- study, focus, XP
    await coach(p, `EVERY_MARKER_C ${id}`, 'EVERY COACH MARKER C');
    await apply(p, 'Coach deck');
    const cdeck = q(`select id from flashcard_decks where user_id='${U.uid}' and title='Coach deck'`);
    ok('create_deck: deck with 2 cards', cdeck !== '' && q(`select count(*) from flashcards where deck_id='${cdeck}'`) === '2');
    ok('create_deck: opens the deck', p.url().includes(`/app/flashcards/${cdeck}`), p.url());
    await apply(p, 'Coach exam');
    ok('create_exam: exam on 2027-06-01', q(`select exam_date::text from exams where user_id='${U.uid}' and title='Coach exam'`) === '2027-06-01');
    await apply(p, 'Coach notes');
    ok('create_notes: notes saved', q(`select count(*) from study_notes where user_id='${U.uid}' and title='Coach notes'`) === '1' || q(`select count(*) from study_notes where user_id='${U.uid}'`) !== '0');
    await apply(p, 'Focus 30 min');
    ok('start_focus: opens the task’s focus page', p.url().includes(`/app/execute/${essay}`), p.url());
    const xp0 = q(`select coalesce(xp_balance, 0) from users where id='${U.uid}'`);
    await apply(p, 'Streak Freeze');
    await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
    const freezeCard = await card(p, 'Streak Freeze').innerText().catch(() => '');
    ok('buy_streak_freeze with no XP: refused, card can be tried again, no XP taken', freezeCard.includes('Apply') && q(`select coalesce(xp_balance, 0) from users where id='${U.uid}'`) === xp0, `${freezeCard.replace(/\n/g, ' ')} xp=${xp0}`);

    // ---------------------------------------------------------------- delete (with confirm), projects, challenges
    await coach(p, `EVERY_MARKER_D ${id}`, 'EVERY COACH MARKER D');
    const cardsD = await p.locator('li:has(button:has-text("Apply")), li:has(button:has-text("Delete"))').allInnerTexts();
    ok('Student: teacher-only create_class card dropped', !cardsD.some((x) => x.includes('Coach class')), cardsD.map((x) => x.split('\n')[0]).join(' | '));
    ok('Delete cards use a Delete button', (await p.locator('li button:has-text("Delete")').count()) === 2);
    const nd = dialogs.length;
    await apply(p, `Delete task “Essay`, 'Delete');
    ok('delete_task asks first', dialogs.length === nd + 1 && dialogs.at(-1).includes(`Essay ${id}`), dialogs.at(-1));
    ok('delete_task: task gone', q(`select count(*) from tasks where id='${essay}'`) === '0');
    await apply(p, `Delete deck`, 'Delete');
    ok('delete_deck: deck gone', q(`select count(*) from flashcard_decks where id='${deck}'`) === '0');
    await apply(p, 'Finish project');
    ok('complete_project with an open task: refused, nothing changed', q(`select (completed_at is null)::text from projects where id='${proj}'`) === 'true' && (await card(p, 'Finish project').locator('button:has-text("Apply")').count()) === 1);
    q(`update tasks set status = 'completed', completed_at = now() where project_id='${proj}'`);
    await apply(p, 'Finish project');
    ok('complete_project: completed', q(`select (completed_at is not null)::text from projects where id='${proj}'`) === 'true');
    await apply(p, 'Join challenge');
    ok('join_challenge: joined', Number(q(`select count(*) from challenge_participants where user_id='${U.uid}'`)) >= 1);

    // ---------------------------------------------------------------- applying twice is refused
    const p2 = await U.ctx.newPage(); await p2.goto(B2 + '/app/coach'); await p2.waitForLoadState('networkidle');
    await coach(p, `EVERY_MARKER_E ${id}`, 'EVERY COACH MARKER E');
    await p2.goto(B2 + '/app/coach'); await p2.waitForLoadState('networkidle');
    await apply(p, 'Switch the app to Russian');
    ok('set_language: saved as ru', q(`select locale from users where id='${U.uid}'`) === 'ru');
    await card(p2, 'Switch the app to Russian').locator('button:has-text("Apply")').click(); await sleep(2000);
    ok('Applying the same card twice is refused', (await p2.locator('text=/already applied|уже применили/').count()) >= 1);
    await p.goto(B2 + '/app/coach'); await p.waitForLoadState('networkidle');
    ok('App is now in Russian', (await p.locator('html[lang=ru]').count()) === 1);

    // ---------------------------------------------------------------- teachers can create a class
    const T = await signup(b, 'cet' + id, 'teacher', errs, dialogs);
    await coach(T.p, `EVERY_MARKER_D ${id}`, 'EVERY COACH MARKER D');
    await apply(T.p, 'Create class “Coach class”');
    const cid = q(`select id from classes where teacher_id='${T.uid}' and name='Coach class'`);
    ok('create_class: class created and opened', cid !== '' && T.p.url().includes(`/app/classes/${cid}`), T.p.url());

    ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  } catch (e) { ok('run without crash', false, e.message.slice(0, 300)); }
  await b.close(); api.server.close();
  try { process.kill(-srv.pid); } catch { /* gone */ }
  console.log(R.join('\n'));
  process.exit(0);
})();
