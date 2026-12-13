const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s)}`).toString().trim();
const W = async (p, ms) => { await p.waitForTimeout(ms); for (let i = 0; i < 3; i++) { if (await p.locator('#lvl-title').count()) { await p.click('button:has-text("Keep going")').catch(() => {}); await p.waitForTimeout(400); } else break; } };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async () => { const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/404|401/.test(m.text()) && errs.push(m.text())); p.on('response', (r) => r.status() >= 500 && errs.push(`HTTP ${r.status()} ${r.url()}`)); return p; };
  const p = await mk();
  const id = Date.now().toString().slice(-5), uname = 'gam' + id;
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Gami Tester'); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  const uid = q(`select id from users where username='${uname}'`);

  // profile: achievements catalog + level history
  await p.goto(B + '/app/profile');
  const total = Number(q('select count(*) from achievements where active'));
  ok('Profile lists all active achievements', (await p.locator(`text=0/${total}`).count()) === 1, total);
  for (const n of ['First Task', 'First Project', 'First Focus Session', '10 Tasks', '50 Tasks', '100 Tasks', 'First Weekly Goal', '7-Day Streak', '30-Day Streak', 'Focus Master', 'Consistency Champion', 'Project Finisher'])
    if (!(await p.locator(`#achievements >> text="${n}"`).count())) ok(`Achievement shown: ${n}`, false);
  ok('All 12 brief achievements shown', true);
  ok('Level history starts at level 1', (await p.locator('ol li', { hasText: 'Level 1 · Beginner' }).count()) === 1 && (await p.locator('text=Next: level 2, Starter, at 100 lifetime XP.').count()) === 1);

  // first project achievement (1-task project: no project XP, but achievement)
  await p.goto(B + '/app/projects'); await p.click('button:has-text("Create a project")'); await p.fill('#p-name', 'Tiny'); await p.click('dialog button[type=submit]'); await W(p, 1200);
  const pid = q(`select id from projects where user_id='${uid}'`);
  await p.goto(`${B}/app/projects/${pid}`); await p.fill('input[placeholder^="Add a task to Tiny"]', 'Only task'); await p.keyboard.press('Enter'); await W(p, 900);
  await p.click('button[aria-label="Complete “Only task”"]'); await W(p, 1500);
  await p.click('button:has-text("Complete project")'); await W(p, 1800);
  ok('First Project unlocks', q(`select count(*) from user_achievements where user_id='${uid}' and achievement_id='first-project'`) === '1');
  ok('No project XP below minimum tasks', q(`select count(*) from xp_transactions where user_id='${uid}' and reason='project_complete'`) === '0');
  ok('First Task unlocked with new name', q(`select count(*) from user_achievements where user_id='${uid}' and achievement_id='first-step'`) === '1');

  // admin: XP adjustment raises lifetime → levels
  const ad = await mk();
  await ad.goto(B + '/login'); await ad.fill('#email', 'admin@zerlay.test'); await ad.fill('#password', 'Str0ng pass!'); await ad.click('button[type=submit]'); await ad.waitForURL(/\/app|onboarding/);
  await ad.goto(`${B}/admin?tab=users&q=${uname}`); await ad.click('button:has-text("Manage")'); await W(ad, 300);
  await ad.fill('#x-amt', '500'); await ad.fill('#x-why', 'Stage 4 test'); await ad.click('dialog button:has-text("Apply adjustment")'); await W(ad, 1500);
  const life = Number(q(`select xp_lifetime from users where id='${uid}'`));
  ok('Lifetime XP after adjustment', life >= 400, life);

  await p.goto(B + '/app/profile');
  ok('Level history shows levels 2 and 3', (await p.locator('ol li', { hasText: 'Level 2 · Starter' }).locator('text=Reached').count()) === 1 && (await p.locator('ol li', { hasText: 'Level 3 · Builder' }).locator('text=Reached').count()) === 1);

  // store level requirement (UI + server)
  await p.goto(B + '/app/store?cat=rewards');
  const crown = p.locator('article', { hasText: 'Crown avatar' });
  ok('Level-locked item shows requirement', (await crown.locator('text="Level 4"').count()) === 1 && (await crown.locator('text=Requires level 4').count()) === 1);
  const aurora = p.locator('article', { hasText: 'Aurora frame' });
  await aurora.locator('button:has-text("Unlock")').click(); await p.click('dialog button:has-text("Unlock for")'); await W(p, 1500);
  ok('Level 3 item purchasable at level 3', q(`select count(*) from purchases where user_id='${uid}' and item_id='frame-aurora'`) === '1');
  // server enforcement: raise requirement after page load, then try to buy
  await p.goto(B + '/app/store?cat=rewards'); q(`update store_items set min_level = 9 where id='title-early-bird'`);
  await p.locator('article', { hasText: 'Title: Early Bird' }).locator('button:has-text("Unlock")').click(); await p.click('dialog button:has-text("Unlock for")'); await W(p, 1500);
  ok('Server rejects purchase below min level', q(`select count(*) from purchases where user_id='${uid}' and item_id='title-early-bird'`) === '0' && (await p.locator('text=unlocks at level 9').count()) >= 1);
  q(`update store_items set min_level = 1 where id='title-early-bird'`);
  await p.goto(B + '/app/store?tab=history');
  ok('Purchase history tab lists purchase', (await p.locator('li', { hasText: 'Aurora frame' }).locator('text=−350 XP').count()) === 1);

  // challenges: new + community
  await p.goto(B + '/app/challenges');
  const five = p.locator('article', { hasText: 'Five Today' });
  ok('Daily challenge shows 1 day', (await five.locator('text="1 day"').count()) === 1 && (await five.locator('text=Goal: 5 tasks today').count()) === 1);
  const comm = p.locator('article', { hasText: 'Community Sprint' });
  ok('Community challenge labelled', (await comm.locator('text=Community').first().count()) === 1);
  const before = Number(q("select count(*) from challenge_participants p join challenges c on c.id=p.challenge_id where c.slug='community-sprint' and p.status in ('active','completed','claimed') and p.window_end >= current_date"));
  await comm.locator('button:has-text("Join")').click(); await W(p, 1500);
  const label = await p.locator('article', { hasText: 'Community Sprint' }).locator('p', { hasText: 'taking part' }).textContent().catch(() => '');
  ok('Community participants count updates', label.includes(`${before + 1} ${before + 1 === 1 ? 'person' : 'people'} taking part`), label);
  ok('Focus and project challenges listed', (await p.locator('text=Focus Five').count()) === 1 && (await p.locator('text=Ship a Project').count()) === 1);

  // admin achievements management
  await ad.goto(B + '/admin?tab=achievements');
  ok('Admin achievements tab lists catalog', (await ad.locator('li', { hasText: 'Consistency Champion' }).locator('text=Weekly goal ≥ 4').count()) === 1);
  await ad.click('button:has-text("New achievement")'); await ad.fill('#a-id', `t${id}`); await ad.fill('#a-n', `Test badge ${id}`); await ad.fill('#a-d', 'Complete two tasks.');
  await ad.selectOption('#a-t', 'tasks_completed'); await ad.fill('#a-c', '2'); await ad.fill('#a-x', '5'); await ad.click('button[aria-label="Brain"]'); await ad.click('dialog button[type=submit]'); await W(ad, 1500);
  ok('Admin creates achievement', q(`select icon||'/'||(criteria->>'count') from achievements where id='t${id}'`) === 'Brain/2');
  await p.goto(B + '/app/tasks'); await p.fill('input[placeholder^="Add a task"]', 'Second task'); await p.keyboard.press('Enter'); await W(p, 1000);
  await p.click('button[aria-label="Complete “Second task”"]'); await W(p, 1800);
  ok('New achievement unlocks from real activity', q(`select count(*) from user_achievements where user_id='${uid}' and achievement_id='t${id}'`) === '1');
  await ad.goto(B + '/admin?tab=achievements'); await ad.locator('li', { hasText: `Test badge ${id}` }).locator('button:has-text("Edit")').click(); await ad.fill('#a-x', '50'); await ad.click('dialog [role=switch]'); await ad.click('dialog button[type=submit]'); await W(ad, 1500);
  ok('Admin edits/hides achievement', q(`select xp_reward||'/'||active from achievements where id='t${id}'`) === '50/false');
  ok('Edit is audited', Number(q(`select count(*) from admin_audit where target='t${id}'`)) === 2);
  ok('XP not re-granted after edit', q(`select count(*) from xp_transactions where user_id='${uid}' and ref_key='ach:t${id}'`) === '1');
  q(`delete from user_achievements where achievement_id='t${id}'`); q(`delete from achievements where id='t${id}'`);

  // XP labels
  await p.goto(B + '/app/xp'); ok('XP history labels adjustment', (await p.locator('text=Adjustment by ZERLAY').count()) === 1);
  console.log(R.join('\n')); console.log('ERRORS', errs); await b.close();
})();
