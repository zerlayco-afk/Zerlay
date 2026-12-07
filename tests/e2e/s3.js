const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s)}`).toString().trim();
const W = async (p, ms) => { await p.waitForTimeout(ms); for (let i=0;i<3;i++){ if (await p.locator('#focus-done-title').count()) { await p.click('button:has-text("Continue")').catch(()=>{}); await p.waitForTimeout(400);} else if (await p.locator('#lvl-title').count()) { await p.click('button:has-text("Keep going")').catch(()=>{}); await p.waitForTimeout(400);} else break; } };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const id = Date.now().toString().slice(-5), uname = 'core' + id;
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Core Tester'); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);
  const xp = () => Number(q(`select xp_balance from users where id='${uid}'`));

  // high-priority bonus
  await p.goto(B + '/app/tasks'); await p.click('button:has-text("New task")'); await W(p, 300);
  await p.fill('#t-title', 'Urgent report'); await p.selectOption('#t-prio', 'high'); await p.click('button[type=submit]:has-text("Create task")'); await W(p, 1200);
  await p.click('button[aria-label="Complete “Urgent report”"]'); await W(p, 1500);
  ok('Completing a task pays no XP (only the First Step achievement: 10)', xp() === 10 && q(`select count(*) from xp_transactions where user_id='${uid}' and reason='task_complete'`) === '0', xp());

  // project completion
  await p.goto(B + '/app/projects'); await p.click('button:has-text("Create a project")'); await p.fill('#p-name', 'Essay'); await p.click('dialog button[type=submit]'); await W(p, 1200);
  const pid = q(`select id from projects where user_id='${uid}'`);
  await p.goto(`${B}/app/projects/${pid}`);
  for (const t of ['Research', 'Outline', 'Draft']) { await p.fill('input[placeholder^="Add a task to Essay"]', t); await p.keyboard.press('Enter'); await W(p, 900); }
  ok('No complete button while tasks open', (await p.locator('button:has-text("Complete project")').count()) === 0);
  for (const t of ['Research', 'Outline', 'Draft']) { await p.click(`button[aria-label="Complete “${t}”"]`); await W(p, 1400); if (await p.locator('#lvl-title').count()) await p.click('button:has-text("Keep going")'); }
  const before = xp();
  await p.click('button:has-text("Complete project")'); await W(p, 1800); if (await p.locator('#lvl-title').count()) await p.click('button:has-text("Keep going")');
  const projXp = q(`select coalesce(sum(amount),0) from xp_transactions where user_id='${uid}' and reason='project_complete'`);
  ok('Project completion XP once (100)', projXp === '100', projXp);
  await p.click('button:has-text("Reopen project")'); await W(p, 1200);
  await p.click('button:has-text("Complete project")'); await W(p, 1500);
  ok('Reopen + complete again gives no XP', q(`select count(*) from xp_transactions where user_id='${uid}' and reason='project_complete'`) === '1');

  // execution mode (free user)
  await p.goto(B + '/app/tasks'); await p.fill('input[placeholder^="Add a task"]', 'Prepare slides'); await p.keyboard.press('Enter'); await W(p, 1000);
  const tid = q(`select id from tasks where user_id='${uid}' and title='Prepare slides'`);
  await p.goto(`${B}/app/execute/${tid}`);
  ok('Execution Mode open on Free', (await p.locator('text=Objective').count()) === 1 && (await p.locator('text=Adaptive replanning (Gold)').count()) === 1);
  await p.click('button:has-text("Ask AI for the next small step")'); await W(p, 1500);
  ok('Next step suggestion (offline) shown', (await p.locator('text=AI not configured').count()) === 1);
  await p.click('button:has-text("Add as a step")'); await W(p, 1200);
  await p.fill('input[aria-label="New step"]', 'Pick a template'); await p.click('form button:has-text("Add")'); await W(p, 1200);
  ok('Steps added; next step highlighted', q(`select count(*) from tasks where parent_id='${tid}'`) === '2' && (await p.locator('#next-step + div').count()) >= 1);
  await p.click('button[aria-label^="Mark “"]'); await W(p, 1000);
  ok('Progress updates', (await p.locator('text=1 of 2 steps done').count()) === 1);
  ok('AI requests logged (planner)', Number(q(`select count(*) from ai_requests where user_id='${uid}' and source='planner'`)) >= 1);

  // coach
  await p.goto(B + '/app/coach'); await p.click('button:has-text("Plan my day")'); await W(p, 2500);
  ok('Plan my day available on Free with time check', (await p.locator('text=/plan for the time left today \\(until \\d\\d:\\d\\d\\)|but you have about \\d+ left|Your day starts at \\d\\d:\\d\\d|Your working day is over|You have about \\d+ minutes left today/').count()) >= 1);
  await p.click('button:has-text("Weekly review")'); await W(p, 800);
  ok('Weekly review locked on Free', (await p.locator('text=Weekly review needs a higher plan').count()) === 1);

  // focus XP (test config: min 1 minute, 1 rewarded session/day)
  await p.goto(B + '/app/focus'); await W(p, 800); await p.getByLabel('Custom minutes').fill('1'); await p.click('button:has-text("Start focus")'); await p.waitForTimeout(64000);
  ok('Timer completes itself and celebrates', (await p.locator('#focus-done-title').count()) === 1); await W(p, 300);
  ok('Focus session XP awarded', q(`select coalesce(sum(amount),0) from xp_transactions where user_id='${uid}' and reason='focus_session'`) === '15');
  await p.getByLabel('Custom minutes').fill('1'); await p.click('button:has-text("Start focus")'); await W(p, 64000);
  ok('Daily focus XP limit respected', q(`select count(*) from xp_transactions where user_id='${uid}' and reason='focus_session'`) === '1');
  await p.getByLabel('Custom minutes').fill('5'); await p.click('button:has-text("Start focus")'); await W(p, 3000);
  await p.click('button:has-text("End early")'); await W(p, 1500);
  ok('Short "finish early" session earns nothing', q(`select count(*) from xp_transactions where user_id='${uid}' and reason='focus_session'`) === '1');
  await p.click('button:has-text("Intervals & sound")'); await p.click('button[role=switch][aria-label="Sound when a session ends"]'); await p.click('dialog button:has-text("Save")'); await W(p, 1200);
  ok('Sound preference saved', q(`select focus_prefs->>'sound' from users where id='${uid}'`) === 'true');

  // sorting
  await p.goto(B + '/app/tasks?view=all'); await p.selectOption('select[aria-label="Sort tasks"]', 'newest'); await W(p, 300);
  const first = await p.locator('ul li span.block.truncate').first().textContent();
  ok('Sort by newest', first.includes('Prepare slides'), first);
  console.log(R.join('\n')); console.log('ERRORS', errs); await b.close();
})();
