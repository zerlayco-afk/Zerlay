// Simplified product: a new user goes through the 4-step onboarding (goals → blockers → first plan →
// first focus), the plan becomes real tasks, "Start focus" opens one of them, Home answers today / next /
// progress, the menu has the 6 main items, every old address still opens, the Store has one set of
// sections with clear item states, and on a phone the Solar System comes before the galaxy object list.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 120))));
  const p = await ctx.newPage();
  const id = Date.now().toString().slice(-6); const uname = 'simp' + id;

  // ---------------------------------------------------------------- onboarding in 4 steps
  const t0 = Date.now();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Simple ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/);
  ok('Onboarding shows 4 steps', (await p.locator('ol[aria-label] > li').count()) === 4);
  await p.click('button:has-text("Student")');
  await p.fill('#goal', 'Learn Spanish'); await p.click('button:has-text("Add")'); await p.click('button:has-text("Continue")');
  await p.click('button:has-text("Getting started")'); await p.click('button:has-text("Continue")');
  await p.waitForSelector('[data-testid=plan-suggestions]');
  const chips = p.locator('[data-testid=plan-suggestions] button');
  ok('First plan offers suggestions', (await chips.count()) >= 3);
  await chips.nth(0).click(); await chips.nth(1).click();
  await p.click('button:has-text("Create my plan")');
  await p.waitForSelector('[data-testid=first-focus]', { timeout: 15000 });
  ok('Onboarding reaches first focus quickly', Date.now() - t0 < 30000, `${Date.now() - t0} ms`);
  const uid = q(`select id from users where username='${uname}'`);
  ok('2 plan tasks created for today', q(`select count(*) from tasks where user_id='${uid}' and due_date is not null`) === '2');
  ok('Onboarding marked done', q(`select onboarded_at is not null from users where id='${uid}'`) === 't');
  const ff = await p.getAttribute('[data-testid=first-focus]', 'href');
  await p.click('[data-testid=first-focus]'); await p.waitForURL(/\/app\/focus\?task=/);
  const taskId = ff.split('task=')[1];
  const title = q(`select title from tasks where id='${taskId}'`);
  ok('First focus opens the chosen task', title.length > 0 && (await p.locator(`text=${title}`).count()) >= 1, title);

  // ---------------------------------------------------------------- Home answers three questions
  await p.goto(B + '/app'); await p.waitForLoadState('networkidle');
  ok('Home: what to do today (focus hero with next task)', (await p.locator('[data-testid=focus-hero]').count()) === 1 && /task=/.test(await p.getAttribute('[data-testid=start-focus]', 'href')));
  ok('Home: coach tip for what is next', (await p.locator('[data-testid=coach-tip]').count()) === 1);
  ok('Home: progress section', (await p.locator('#your-progress').count()) === 1);
  ok('Home: goals line', (await p.locator('[data-testid=goals-line]:has-text("Learn Spanish")').count()) === 1);
  await p.click('[data-testid=start-focus]'); await p.waitForURL(/\/app\/focus\?task=/);
  ok('Start focus opens the focus page with a task', /task=[0-9a-f-]{36}/.test(p.url()));
  // Open task without a date: when nothing is due today it becomes the next thing to focus on
  q(`update tasks set due_date = null where user_id='${uid}'`); q(`update tasks set status = 'completed', completed_at = now(), completed_day = current_date where user_id='${uid}' and title <> '${title.replace(/'/g, "''")}'`);
  await p.goto(B + '/app'); await p.waitForLoadState('networkidle');
  ok('Home: undated open task becomes Next up', (await p.locator('[data-testid=focus-hero]').innerText()).includes(title) && (await p.getAttribute('[data-testid=start-focus]', 'href')) === `/app/focus?task=${taskId}`, await p.locator('[data-testid=focus-hero]').innerText());

  // ---------------------------------------------------------------- navigation
  await p.goto(B + '/app'); await p.waitForLoadState('networkidle');
  const side = (await p.locator('aside nav a').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
  ok('Sidebar starts with the 4 main items, Focus first; Galaxy and Store still there', side.slice(0, 4).join('|') === 'Focus|Home|Tasks|AI Coach' && side.includes('Galaxy') && side.includes('Store'), side.slice(0, 8).join('|'));
  ok('Settings is not in the sidebar menu', !side.includes('Settings'));
  const old = ['/app/projects', '/app/planets', '/app/xp', '/app/analytics', '/app/challenges', '/app/leaderboard', '/app/study', '/app/classes', '/app/flashcards', '/app/coach', '/app/settings', '/app/profile', '/app/billing', '/app/galaxy', '/app/store?tab=history', '/app/store?tab=inventory', '/app/store?tab=profile'];
  const bad = [];
  for (const u of old) { const r = await p.goto(B + u); if (!r || r.status() >= 400 || /onboarding|login/.test(p.url())) bad.push(`${u}:${r && r.status()}`); }
  ok('Every old address still opens', bad.length === 0, bad.join(', '));
  await p.goto(B + '/app/planets'); await p.waitForLoadState('networkidle');
  ok('Store menu item is active on the Planet Store', (await p.locator('aside nav a[href="/app/planets"][aria-current="page"]').count()) === 1);
  await p.goto(B + '/app/store?cat=rewards'); await p.waitForLoadState('networkidle');
  ok('Store menu item is active on the other Store sections', (await p.locator('aside nav a[href="/app/planets"][aria-current="page"]').count()) === 1);
  await p.goto(B + '/app/projects'); await p.waitForLoadState('networkidle');
  ok('Projects reachable as a tab of Tasks', (await p.locator('a[href="/app/tasks"]:has-text("Tasks")').count()) >= 1 && (await p.locator('a[href="/app/projects"][aria-current="page"]').count()) >= 1);

  // ---------------------------------------------------------------- store sections and item states
  q(`update users set xp_balance = 2000 where id='${uid}'`);
  await p.goto(B + '/app/store'); await p.waitForURL(/\/app\/planets$/);
  ok('Store opens on Planets', p.url().endsWith('/app/planets') && (await p.locator('a[href="/app/planets"][aria-current="page"]').count()) >= 1);
  const secs = (await p.locator('main a[href^="/app/store?cat="], main a[href="/app/planets"]').allInnerTexts()).map((s) => s.trim());
  ok('Store sections: Planets, Rewards, Other (no Themes tab)', secs.slice(0, 3).join('|') === 'Planets|Rewards|Other' && !secs.some((s) => s.includes('Themes')), secs.join('|'));
  await p.goto(B + '/app/store?cat=other'); await p.waitForLoadState('networkidle');
  ok('Accents and backgrounds are sold under Other', (await p.locator('article', { hasText: 'Emerald accent' }).count()) === 1 && (await p.locator('article', { hasText: 'Nebula background' }).count()) === 1);
  await p.goto(B + '/app/store?cat=themes'); await p.waitForLoadState('networkidle');
  ok('Old Themes link lands on Other', (await p.locator('a[href="/app/store?cat=other"][aria-current="page"]').count()) === 1);
  await p.goto(B + '/app/store?cat=rewards'); await p.waitForLoadState('networkidle');
  const card = p.locator('article', { hasText: 'Rocket avatar' });
  ok('Item shows its price', (await card.locator('text=/\\d+ XP/').count()) >= 1);
  await card.locator('button:has-text("Unlock")').click(); await p.click('dialog button:has-text("Unlock for")'); await p.waitForTimeout(1500);
  ok('Bought item is owned', q(`select count(*) from purchases where user_id='${uid}' and item_id='avatar-rocket'`) === '1');
  await p.locator('article', { hasText: 'Rocket avatar' }).locator('button:has-text("Equip")').click(); await p.waitForTimeout(1500);
  await p.click('button[role=tab]:has-text("Equipped")'); await p.waitForTimeout(300);
  ok('Equipped filter shows the equipped item', (await p.locator('article', { hasText: 'Rocket avatar' }).count()) === 1);
  await p.goto(B + '/app/store?cat=other&tab=plan'); await p.waitForLoadState('networkidle');
  ok('Plan-only item is locked with an Upgrade link', (await p.locator('article a:has-text("Upgrade")').count()) >= 1);

  // ---------------------------------------------------------------- phone: Solar System before the object list
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await ctx.storageState() });
  m.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 120))));
  const mp = await m.newPage();
  await mp.goto(B + '/app/galaxy'); await mp.waitForLoadState('networkidle');
  if ((await mp.locator('[data-galaxy-view="3d"]').count()) === 1) { await mp.locator('[data-galaxy-view] [role=group] button').nth(1).click(); await mp.waitForTimeout(500); }
  const solarY = await mp.locator('[data-testid=solar-system]').evaluate((e) => e.getBoundingClientRect().top + scrollY);
  const listY = await mp.locator('[data-testid=galaxy-objects]').evaluate((e) => e.getBoundingClientRect().top + scrollY).catch(() => null);
  ok('Phone: Solar System is above the object list', listY !== null && solarY < listY, `${solarY} < ${listY}`);
  ok('Phone: no horizontal scroll on galaxy', await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const tabs = (await mp.locator('nav[aria-label] >> visible=true').last().locator('a, button').allInnerTexts()).map((s) => s.trim());
  ok('Phone tab bar: Focus, Home, Tasks, Coach, More', tabs.join('|') === 'Focus|Home|Tasks|Coach|More', tabs.join('|'));
  await mp.goto(B + '/app'); await mp.waitForLoadState('networkidle');
  ok('Phone: no horizontal scroll on Home', await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const hero = await mp.locator('[data-testid=start-focus]').boundingBox();
  ok('Phone: Start focus is a big tap target', hero && hero.height >= 44, hero && hero.height);

  ok('No page errors', errs.length === 0, errs.join(' ; '));
  await b.close();
  console.log(R.join('\n'));
  const f = R.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${R.length - f} pass, ${f} fail`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); console.log(R.join('\n')); process.exit(1); });
