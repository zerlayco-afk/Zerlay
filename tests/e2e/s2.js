const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s)}`).toString().trim();
(async () => {
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const id = Date.now().toString().slice(-5);
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Nina Onboard'); await p.fill('#username', 'nina' + id); await p.fill('#email', `nina${id}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); ok('Signup goes to onboarding', p.url().includes('/onboarding'));
  await p.goto(B + '/app/tasks'); ok('App redirects to onboarding until done', p.url().includes('/onboarding'));
  await p.click('button:has-text("Student")'); await p.fill('#goal', 'Get IELTS 7.0 by June'); await p.click('button:has-text("Add")');
  await p.fill('#goal', 'Ship my startup MVP'); await p.click('button:has-text("Continue")');
  ok('New-user onboarding has 4 steps', (await p.locator('ol[aria-label] > li').allInnerTexts()).join('|') === 'Goals|Blockers|First plan|First focus', (await p.locator('ol[aria-label] > li').allInnerTexts()).join('|'));
  await p.click('button:has-text("Getting started")'); await p.click('button:has-text("Losing focus")'); await p.click('button:has-text("Continue")');
  // Step 3: first plan for today — a goal-based suggestion plus one written by hand
  await p.waitForSelector('[data-testid=plan-suggestions]');
  ok('Plan suggestions come from goals', (await p.locator('[data-testid=plan-suggestions] button:has-text("25 minutes on: Get IELTS 7.0 by June")').count()) === 1);
  await p.click('[data-testid=plan-suggestions] button:has-text("25 minutes on: Get IELTS 7.0 by June")');
  await p.fill('#plan-own', 'Read 10 pages'); await p.press('#plan-own', 'Enter');
  ok('Plan list shows 2 items', (await p.locator('[data-testid=plan-list] li').count()) === 2);
  await p.click('button:has-text("Create my plan")');
  // Step 4: first focus session
  await p.waitForSelector('[data-testid=first-focus]', { timeout: 15000 });
  ok('Plan tasks created for today', q(`select count(*) from tasks t join users u on u.id=t.user_id where u.username='nina${id}' and t.title in ('25 minutes on: Get IELTS 7.0 by June','Read 10 pages') and t.due_date is not null`) === '2');
  ok('First focus links to a real task', /\/app\/focus\?task=[0-9a-f-]{36}/.test(await p.getAttribute('[data-testid=first-focus]', 'href')));
  await p.click('a:has-text("Later, take me to Home")'); await p.waitForURL(/\/app\?welcome/);
  const ob = JSON.parse(q(`select onboarding from users where username='nina${id}'`));
  ok('Answers saved (goal typed but not added is kept)', ob.goals.length === 2 && ob.goals[1] === 'Ship my startup MVP' && ob.role === 'student' && ob.challenges.includes('starting'), JSON.stringify(ob));
  ok('Dashboard shows goals line', (await p.locator('[data-testid=goals-line]:has-text("Get IELTS 7.0 by June")').count()) === 1);
  ok('Dashboard shows the next task to focus on', (await p.locator('[data-testid=focus-hero]').count()) === 1 && /task=/.test(await p.getAttribute('[data-testid=start-focus]', 'href')));
  ok('Tip from top challenge', (await p.locator('text=Start with a 10-minute version').count()) === 1);
  await p.click('[data-testid=goals-line] a:has-text("Get IELTS 7.0 by June")'); await p.waitForURL(/coach/);
  ok('Goal → coach prefilled', (await p.inputValue('#coach-input')).includes('IELTS'));
  await p.goto(B + '/app/settings'); ok('Settings shows personalization summary', (await p.locator('text=Main goals: Get IELTS').count()) === 1);
  // Schedule, priorities and preferences moved to Settings → Edit answers
  await p.click('a:has-text("Edit answers")'); await p.waitForURL(/edit=1/); await p.click('button:has-text("Continue")'); await p.click('button:has-text("Continue")');
  await p.click('button:has-text("Sat")'); await p.click('button:has-text("Morning")'); await p.click('button:has-text("Continue")');
  for (const x of ['Studies & exams', 'My business or startup', 'Learning new skills', 'Health & fitness']) await p.click(`button:has-text("${x}")`);
  ok('Max 3 priorities enforced', (await p.locator('text=3/3 selected').count()) === 1);
  await p.click('button:has-text("Continue")'); await p.click('button:has-text("50 minutes")'); await p.click('button:has-text("5 tasks")'); await p.click('button:has-text("Detailed, step by step")');
  await p.click('button:has-text("Save")'); await p.waitForURL(/saved=personalization/);
  const ob2 = JSON.parse(q(`select onboarding from users where username='nina${id}'`));
  ok('Schedule saved from edit', ob2.workDays.includes(6) && ob2.preferredHours === 'morning' && ob2.goals.length === 2, JSON.stringify(ob2));
  ok('Preferences applied', q(`select daily_goal||'/'||(focus_prefs->>'focus') from users where username='nina${id}'`) === '5/50');
  ok('Edit answers round-trip', (await p.locator('text=Personalisation saved').count()) === 1);
  await p.click('button[role=switch][aria-label="Weekly summary"]'); await p.click('button:has-text("Save email preferences")'); await p.waitForTimeout(1200);
  ok('Email prefs saved', q(`select email_prefs->>'weekly_summary' from users where username='nina${id}'`) === 'false');
  // skip path
  const p2 = await b.newPage(); await p2.goto(B + '/signup'); await p2.fill('#displayName', 'Skip Er'); await p2.fill('#username', 'skip' + id); await p2.fill('#email', `skip${id}@zerlay.test`); await p2.fill('#password', 'Str0ng pass!');
  await p2.click('button[type=submit]'); await p2.waitForURL(/onboarding/); await p2.click('button:has-text("Skip for now")'); await p2.waitForURL(/\/app/);
  ok('Skip works and app opens', p2.url().includes('/app') && !p2.url().includes('onboarding'));
  ok('Existing users not forced into onboarding', q("select count(*) from users where onboarded_at is null") === '0');
  console.log(R.join('\n')); console.log('ERRORS', errs); await b.close();
})();
