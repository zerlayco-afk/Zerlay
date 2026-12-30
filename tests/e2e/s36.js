// Guest mode ("Start free" opens the app without a sign-up form), the AI coach on home, the six-button phone bar,
// and colour palettes in Settings. Guests can plan and focus; the AI coach and XP need a real account.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starts a focus session on the task, pretends the full time ran with an active tab, and lets the page finish it. */
async function finishFocus(p, uid, taskId) {
  await p.goto(B + `/app/focus?task=${taskId}`); await p.waitForLoadState('networkidle');
  await p.click('button:has-text("Start focus")');
  for (let i = 0; i < 20 && !q(`select id from focus_sessions where user_id='${uid}' and status='running'`); i++) await sleep(300);
  const sid = q(`select id from focus_sessions where user_id='${uid}' and status='running'`);
  q(`update focus_sessions set started_at = now() - (planned_sec + 5) * interval '1 second', active_pings = planned_sec / 60 where id='${sid}'`);
  await p.reload(); await p.waitForLoadState('networkidle');
  for (let i = 0; i < 30 && q(`select status from focus_sessions where id='${sid}'`) === 'running'; i++) await sleep(500);
  return sid;
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-6);
  const mk = async (vp) => {
    const c = await b.newContext({ viewport: vp });
    c.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
    return { c, p: await c.newPage() };
  };
  try {
    // ---------------------------------------------------------------- "Start free" opens the app at once
    const { c, p } = await mk({ width: 1280, height: 900 });
    await p.goto(B + '/'); await p.waitForLoadState('networkidle');
    const startHref = await p.locator('main a:has-text("Start free")').first().getAttribute('href');
    ok('Landing "Start free" goes to /start, not the sign-up form', startHref === '/start', startHref);
    const secs = await p.evaluate(() => [...document.querySelectorAll('main > section[id], main section[id]')].map((x) => x.id));
    ok('Landing is shorter: no Problem, Solution, AI demo or Progress sections', !['problem', 'solution', 'demo', 'progress'].some((x) => secs.includes(x)) && ['features', 'about'].every((x) => secs.includes(x)), secs.join(' '));
    ok('No landing link points to a removed section', await p.evaluate(() => ![...document.querySelectorAll('a[href]')].some((a) => /#(problem|solution|demo|progress)$/.test(a.getAttribute('href')))));
    await p.locator('[data-testid=founders]').scrollIntoViewIfNeeded(); await sleep(800);
    const fo = await p.evaluate(() => [...document.querySelectorAll('[data-testid=founders] li')].map((li) => ({ t: li.innerText, ok: li.querySelector('img')?.complete && li.querySelector('img').naturalWidth > 0 })));
    ok('About shows both founders with their photos', fo.length === 2 && fo[0].t.includes('Nurlan Nuri') && fo[1].t.includes('Togrul Yusifzade') && fo.every((f) => f.ok && f.t.includes('Landau School')), JSON.stringify(fo.map((f) => f.ok)));
    await p.locator('main a:has-text("Start free")').first().click();
    await p.waitForURL(/\/app\/focus(\?|$)/, { timeout: 20000 });
    ok('Start free opens the focus timer straight away', (await p.locator('[data-testid=focus-card] [role=timer]').count()) === 1);
    ok('Guest lands in the app without a form', /\/app/.test(p.url()) && !(await p.locator('#password').count()));
    const cookies = await c.cookies();
    const uid = q(`select s.user_id from sessions s join users u on u.id = s.user_id where u.is_guest order by s.created_at desc limit 1`);
    ok('A guest account exists, kept for 30 days', q(`select is_guest || ':' || (guest_expires_at between now() + interval '29 days' and now() + interval '31 days') from users where id='${uid}'`) === 'true:true');
    ok('Session cookie set', cookies.some((x) => /session/i.test(x.name)));
    ok('Guest banner offers an account', await p.locator('[data-testid=guest-banner] a[href="/signup"]').isVisible());
    await p.goto(B + '/app'); await p.waitForLoadState('networkidle');
    ok('Home: AI coach card is first and asks a guest to sign up', await p.locator('[data-testid=ask-signup]').isVisible());

    // ---------------------------------------------------------------- Later, the coach character
    ok('Later sits on home next to the coach card', await p.locator('[data-testid=ask-coach] [data-testid=later-inline]').isVisible());
    ok('Floating Later is on home too', await p.locator('[data-testid=later-buddy]').isVisible());
    await p.goto(B + '/app/tasks'); await p.waitForLoadState('networkidle');
    await p.evaluate(() => { localStorage.setItem('zerlay.later.remindedAt', String(Date.now())); localStorage.removeItem('zerlay.later.pos'); });
    await p.reload(); await p.waitForLoadState('networkidle');
    const later = p.locator('[data-testid=later-button]');
    await later.click();
    ok('Tapping Later gives a tip for this page', /split it into steps/.test(await p.locator('[data-testid=later-quote]').innerText()));
    await p.locator('[data-testid=later-buddy] button[aria-label="Another line"]').click();
    const q1 = (await p.locator('[data-testid=later-quote]').innerText()).trim();
    await p.locator('[data-testid=later-buddy] button[aria-label="Another line"]').click();
    const q2 = (await p.locator('[data-testid=later-quote]').innerText()).trim();
    ok('"Another line" gives motivating lines, never the same twice', q1.length > 10 && q2.length > 10 && q1 !== q2, `${q1} / ${q2}`);
    ok('"Talk to Later" opens the coach', (await p.locator('[data-testid=later-buddy] a:has-text("Talk to Later")').getAttribute('href')) === '/app/coach');
    ok('No unfinished tasks yet: Later says so', (await p.locator('[data-testid=later-bubble]:has-text("Nothing left for today")').count()) === 1);
    await p.fill('#later-add', `Later task ${id}`); await p.locator('[data-testid=later-bubble] button[aria-label="Add task"]').click();
    await p.locator('[data-testid=later-note]').waitFor({ timeout: 8000 });
    const ltid = q(`select id from tasks where user_id='${uid}' and title='Later task ${id}' and due_date = (now() at time zone (select timezone from users where id='${uid}'))::date`);
    ok('Later adds a task for today (server side)', ltid !== '');
    await p.locator('[data-testid=later-tasks]').waitFor({ timeout: 8000 });
    ok('Later lists it as unfinished, with a Start button to focus', (await p.locator(`[data-testid=later-tasks] a[href="/app/focus?task=${ltid}"]`).count()) === 1);
    await p.keyboard.press('Escape');
    ok('Escape closes the bubble', !(await p.locator('[data-testid=later-bubble]').count()));
    // drag him somewhere else: he stays there after a reload
    const b0 = await later.boundingBox();
    await p.mouse.move(b0.x + 30, b0.y + 30); await p.mouse.down(); await p.mouse.move(b0.x - 100, b0.y - 120, { steps: 8 }); await p.mouse.move(b0.x - 170, b0.y - 210, { steps: 8 }); await p.mouse.up();
    await sleep(400);
    const b1 = await later.boundingBox();
    ok('Later can be dragged', Math.abs(b1.x - (b0.x - 200)) < 6 && Math.abs(b1.y - (b0.y - 240)) < 6, `${Math.round(b0.x)},${Math.round(b0.y)} -> ${Math.round(b1.x)},${Math.round(b1.y)}`);
    ok('Dragging does not open the bubble', !(await p.locator('[data-testid=later-bubble]').count()));
    await p.reload(); await p.waitForLoadState('networkidle');
    const b2 = await later.boundingBox();
    ok('He remembers the spot after a reload', Math.abs(b2.x - b1.x) < 3 && Math.abs(b2.y - b1.y) < 3);
    await later.focus(); await p.keyboard.press('ArrowLeft');
    await sleep(350);
    ok('Arrow keys move him too', Math.abs((await later.boundingBox()).x - (b2.x - 16)) < 3);
    // reminder about unfinished tasks
    await p.evaluate(() => localStorage.removeItem('zerlay.later.remindedAt'));
    await p.reload(); await p.waitForLoadState('networkidle');
    await p.locator('[data-testid=later-bubble]').waitFor({ timeout: 12000 });
    ok('Later reminds about unfinished tasks on his own', /You still have 1 task for today/.test(await p.locator('[data-testid=later-quote]').innerText()));
    await p.locator('[data-testid=later-stay]').click();
    ok('"Stay here" stops his walks (remembered)', (await p.locator('[data-testid=later-stay]').getAttribute('aria-pressed')) === 'true' && (await p.evaluate(() => localStorage.getItem('zerlay.later.stay'))) === '1');
    await p.locator('[data-testid=later-stay]').click();
    await p.keyboard.press('Escape');
    await p.goto(B + '/app/focus'); await p.waitForLoadState('networkidle');
    ok('Later stays away from the focus screen', !(await p.locator('[data-testid=later-buddy]').count()));
    // walking: with a fake clock, after a minute he walks somewhere and gives a tip
    {
      const w = await c.newPage();
      await w.clock.install();
      await w.goto(B + '/app/galaxy'); await w.waitForLoadState('domcontentloaded');
      await w.locator('[data-testid=later-button]').waitFor();
      await w.evaluate(() => localStorage.setItem('zerlay.later.remindedAt', String(Date.now())));
      const s0 = await w.locator('[data-testid=later-button]').boundingBox();
      await w.clock.runFor(72000);
      await w.clock.runFor(3500);
      await sleep(300);
      const s1 = await w.locator('[data-testid=later-button]').boundingBox();
      ok('Every minute or so he walks to a new spot', Math.abs(s1.x - s0.x) + Math.abs(s1.y - s0.y) > 2, `${Math.round(s0.x)},${Math.round(s0.y)} -> ${Math.round(s1.x)},${Math.round(s1.y)}`);
      ok('…and gives a tip for the page he walked on', /planet/i.test(await w.locator('[data-testid=later-quote]').innerText().catch(() => '')));
      await w.close();
    }
    await p.goto(B + '/app'); await p.waitForLoadState('networkidle');

    // ---------------------------------------------------------------- guests can plan and focus, without XP
    await p.goto(B + '/app/tasks'); await p.fill('input[placeholder^="Add a task"]', `Guest task ${id}`); await p.keyboard.press('Enter'); await sleep(1200);
    const tid = q(`select id from tasks where user_id='${uid}' and title='Guest task ${id}'`);
    ok('Guest can add a task', tid !== '');
    const sid = await finishFocus(p, uid, tid);
    ok('Guest focus session finishes', q(`select status from focus_sessions where id='${sid}'`) === 'completed');
    ok('Guest earns no XP (server side)', q(`select count(*) || ':' || (select xp_lifetime from users where id='${uid}') from xp_transactions where user_id='${uid}'`) === '0:0');
    ok('Guest is told signing up gives XP', (await p.locator('text=No XP in guest mode').count()) >= 1);

    await p.goto(B + '/app/coach'); await p.waitForLoadState('networkidle');
    ok('AI coach asks a guest to create an account', await p.locator('[data-testid=coach-guest] a[href="/signup"]').isVisible() && !(await p.locator('#coach-input').count()));
    await p.goto(B + '/app/leaderboard'); await p.waitForLoadState('networkidle');
    ok('Guest is never on leaderboards', !(await p.locator(`text=guest_`).count()) || q(`select is_public from users where id='${uid}'`) === 'f');

    // ---------------------------------------------------------------- signing up keeps the guest's work
    const uname = 'gst' + id;
    await p.goto(B + '/signup'); await p.fill('#displayName', 'Guest ' + id); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
    await p.check('input[name=accountType][value=student]');
    await p.click('button[type=submit]'); await p.waitForURL(/\/(app|onboarding)/, { timeout: 20000 });
    ok('Sign-up turns the guest into the same account', q(`select id || ':' || is_guest || ':' || (guest_expires_at is null) from users where username='${uname}'`) === `${uid}:false:true`);
    ok('Guest task is still there', q(`select count(*) from tasks where user_id='${uid}' and title='Guest task ${id}'`) === '1');
    ok('Only one account was used (no copy made)', q(`select count(*) from users where email='${uname}@zerlay.test'`) === '1');
    if (p.url().includes('onboarding')) { const s = p.locator('button:has-text("Skip for now")'); if (await s.count()) { await s.click(); await p.waitForURL(/\/app/); } }
    await p.goto(B + '/app'); await p.waitForLoadState('networkidle');
    ok('Banner gone after sign-up', !(await p.locator('[data-testid=guest-banner]').count()));
    ok('Home: ask box for a real account', await p.locator('[data-testid=ask-coach] input[name=q]').isVisible());
    await p.fill('#ask-q', 'Plan my afternoon'); await p.keyboard.press('Enter');
    await p.waitForURL(/\/app\/coach\?q=/); await p.waitForLoadState('networkidle');
    ok('Home ask box opens the coach with the question', (await p.locator('#coach-input').inputValue()) === 'Plan my afternoon');
    ok('Coach page is Later', (await p.locator('h1:has-text("Later, your AI coach")').count()) === 1 && !(await p.locator('[data-testid=later-buddy]').count()));
    const tid2 = q(`select id from tasks where user_id='${uid}' and title='Guest task ${id}'`);
    const sid2 = await finishFocus(p, uid, tid2);
    ok('After sign-up, focus earns XP', q(`select count(*) from xp_transactions where user_id='${uid}' and ref_key='focus:${sid2}'`) === '1' && Number(q(`select xp_lifetime from users where id='${uid}'`)) > 0);

    // ---------------------------------------------------------------- home: today's progress (real numbers)
    await p.goto(B + '/app'); await p.waitForLoadState('networkidle');
    ok('Home shows 4 progress cards', (await p.locator('[data-testid=today-progress] li').count()) === 4);
    const [doneT, goalT] = q(`select (select count(*) from tasks where user_id='${uid}' and parent_id is null and status='completed' and completed_day = (now() at time zone timezone)::date) || ':' || daily_goal from users where id='${uid}'`).split(':');
    ok('Tasks card shows done / daily goal from the database', (await p.locator('[data-testid=prog-tasks]').innerText()).includes(`${doneT}/${goalT}`), await p.locator('[data-testid=prog-tasks]').innerText());
    const fmin = q(`select round(coalesce(sum(actual_sec),0)/60.0) from focus_sessions where user_id='${uid}' and kind='focus' and status='completed' and local_day = (now() at time zone (select timezone from users where id='${uid}'))::date`);
    ok('Focus card shows today\'s focus minutes', Number(fmin) > 0 && (await p.locator('[data-testid=prog-focus]').innerText()).includes(`${Number(fmin)} min`), fmin);
    ok('Cards lead to their pages', (await p.locator('[data-testid=prog-tasks]').getAttribute('href')) === '/app/tasks?view=today' && (await p.locator('[data-testid=prog-focus]').getAttribute('href')) === '/app/focus');

    // ---------------------------------------------------------------- focus timer: tabs, round buttons
    const [pf, ps, pl] = q(`select coalesce((focus_prefs->>'focus')::int,25) || ':' || coalesce((focus_prefs->>'short')::int,5) || ':' || coalesce((focus_prefs->>'long')::int,15) from users where id='${uid}'`).split(':').map(Number);
    const clk = (n) => `${String(n).padStart(2, '0')}:00`;
    await p.goto(B + '/app/focus'); await p.waitForLoadState('networkidle');
    const timer = p.locator('[data-testid=focus-card] [role=timer]');
    ok('Timer starts on Pomodoro', (await timer.innerText()) === clk(pf) && (await p.locator('[data-testid=focus-tabs] button[aria-pressed=true]').innerText()) === 'Pomodoro', await timer.innerText());
    await p.click('[data-testid=focus-tabs] button:has-text("Short break")');
    ok('Short break tab shows the short break length', (await timer.innerText()) === clk(ps), await timer.innerText());
    await p.click('[data-testid=focus-tabs] button:has-text("Long break")');
    ok('Long break tab shows the long break length', (await timer.innerText()) === clk(pl), await timer.innerText());
    await p.click('[data-testid=focus-reset]');
    ok('Reset goes back to Pomodoro', (await timer.innerText()) === clk(pf) && (await p.locator('[data-testid=focus-tabs] button[aria-pressed=true]').innerText()) === 'Pomodoro');
    await p.click('[data-testid=focus-settings]');
    ok('Settings button opens the intervals dialog', await p.locator('dialog[open] #fp-l').isVisible());
    await p.keyboard.press('Escape'); await sleep(300);
    await p.click('[data-testid=focus-full]'); await sleep(500);
    await p.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {}); await sleep(300);
    ok('Full screen button works without errors', errs.length === 0, errs.slice(0, 2).join(' | '));
    await p.click('[data-testid=focus-tabs] button:has-text("Long break")');
    await p.click('[data-testid=focus-start]');
    for (let i = 0; i < 20 && !q(`select id from focus_sessions where user_id='${uid}' and status='running'`); i++) await sleep(300);
    ok('Long break starts a break of the long length (server side)', q(`select kind || ':' || planned_sec from focus_sessions where user_id='${uid}' and status='running'`) === `break:${pl * 60}`);
    await p.click('button:has-text("Cancel")');
    for (let i = 0; i < 20 && q(`select count(*) from focus_sessions where user_id='${uid}' and status='running'`) !== '0'; i++) await sleep(300);
    ok('Break can be cancelled', q(`select count(*) from focus_sessions where user_id='${uid}' and status='running'`) === '0');

    // ---------------------------------------------------------------- palettes in Settings
    await p.goto(B + '/app/settings'); await p.waitForLoadState('networkidle');
    ok('Settings show 8 palettes, Nordic Mist picked by default', (await p.locator('[data-testid=palette-picker] input[type=radio]').count()) === 8 && (await p.locator('input[name=palette][value=sage]').isChecked()));
    ok('New accounts get Nordic Mist (server side)', q(`select palette from users where id='${uid}'`) === 'sage');
    const sageAcc = await p.evaluate(() => getComputedStyle(document.querySelector('.zapp')).getPropertyValue('--color-violet').trim().toLowerCase());
    ok('Nordic Mist accent is used', ['#4d6872', '#9fb2d3'].includes(sageAcc), sageAcc);
    for (const [mode, bg] of [['light', '#eef1f7'], ['dark', '#141a24']]) {
      await p.evaluate((m) => document.querySelector('.zapp').setAttribute('data-theme', m), mode);
      const got = await p.evaluate(() => getComputedStyle(document.querySelector('.zapp')).getPropertyValue('--color-ink-950').trim().toLowerCase());
      ok(`Mist ${mode} mode background is ${bg}`, got === bg, got);
    }
    await p.reload(); await p.waitForLoadState('networkidle');
    await p.locator('[data-testid=palette-picker] label:has-text("Ocean")').click();
    ok('Palette previews at once', (await p.locator('.zapp').getAttribute('data-palette')) === 'ocean');
    await p.click('button:has-text("Save preferences")'); await sleep(1500);
    ok('Palette saved', q(`select palette from users where id='${uid}'`) === 'ocean');
    await p.reload(); await p.waitForLoadState('networkidle');
    const accent = await p.evaluate(() => getComputedStyle(document.querySelector('.zapp')).getPropertyValue('--color-violet').trim().toLowerCase());
    ok('Palette applies after reload', (await p.locator('.zapp').getAttribute('data-palette')) === 'ocean' && accent === '#2563eb', accent);
    q(`update users set palette='momentum' where id='${uid}'`);
    await p.reload(); await p.waitForLoadState('networkidle');
    const mom = await p.evaluate(() => getComputedStyle(document.querySelector('.zapp')).getPropertyValue('--color-violet').trim().toLowerCase());
    ok('Momentum accent is #7657f6', mom === '#7657f6', mom);
    await c.close();

    // ---------------------------------------------------------------- phone: six buttons at the bottom
    const m = await mk({ width: 390, height: 844 });
    await m.p.goto(B + '/start'); await m.p.waitForURL(/\/app\/focus(\?|$)/, { timeout: 20000 }); await m.p.goto(B + '/app'); await m.p.waitForLoadState('networkidle');
    const tabs = m.p.locator('nav.fixed.bottom-0 li');
    ok('Phone bar has 6 buttons, coach and galaxy among them', (await tabs.count()) === 6 && (await m.p.locator('nav.fixed.bottom-0 a[href="/app/galaxy"]').count()) === 1 && (await m.p.locator('nav.fixed.bottom-0 a[href="/app/coach"]').count()) === 1);
    const small = await m.p.evaluate(() => [...document.querySelectorAll('nav.fixed.bottom-0 a, nav.fixed.bottom-0 button')].filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length);
    await m.p.click('nav.fixed.bottom-0 button[aria-controls=more-sheet]'); await sleep(400);
    ok('More holds Store and Leaderboard', (await m.p.locator('#more-sheet a[href="/app/planets"]').count()) === 1 && (await m.p.locator('#more-sheet a[href="/app/leaderboard"]').count()) === 1);
    await m.p.goto(B + '/app'); await m.p.waitForLoadState('networkidle');
    ok('Phone bar buttons are at least 44px', small === 0, `${small} small`);
    ok('No sideways scroll on phone home', await m.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await m.c.close();

    // ---------------------------------------------------------------- expired guests are removed, real users never
    const gid = q(`insert into users (email, password_hash, username, display_name, is_guest, guest_expires_at, onboarded_at) values ('old-${id}@guest.zerlay.app', 'x', 'old_${id}', 'Old', true, now() - interval '1 day', now()) returning id`).split('\n')[0];
    const res = await fetch(`${B}/api/cron/daily`, { headers: { authorization: 'Bearer cron-test-secret-0123456789' } });
    ok('Daily job runs', res.ok, res.status);
    ok('Expired guest removed', q(`select count(*) from users where id='${gid}'`) === '0');
    ok('Signed-up user kept', q(`select count(*) from users where id='${uid}'`) === '1');

    ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  } catch (e) { ok('run without crash', false, e.message.slice(0, 300)); }
  await b.close();
  console.log(R.join('\n'));
  process.exit(0);
})();
