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
    await p.locator('main a:has-text("Start free")').first().click();
    await p.waitForURL(/\/app(\?|$)/, { timeout: 20000 });
    ok('Guest lands in the app without a form', /\/app/.test(p.url()) && !(await p.locator('#password').count()));
    const cookies = await c.cookies();
    const uid = q(`select s.user_id from sessions s join users u on u.id = s.user_id where u.is_guest order by s.created_at desc limit 1`);
    ok('A guest account exists, kept for 30 days', q(`select is_guest || ':' || (guest_expires_at between now() + interval '29 days' and now() + interval '31 days') from users where id='${uid}'`) === 'true:true');
    ok('Session cookie set', cookies.some((x) => /session/i.test(x.name)));
    ok('Guest banner offers an account', await p.locator('[data-testid=guest-banner] a[href="/signup"]').isVisible());
    ok('Home: AI coach card is first and asks a guest to sign up', await p.locator('[data-testid=ask-signup]').isVisible());

    // ---------------------------------------------------------------- Later, the coach character
    ok('Later sits on home next to the coach card', await p.locator('[data-testid=ask-coach] [data-testid=later-inline]').isVisible());
    ok('Floating Later is hidden on home (he is in the coach card)', !(await p.locator('[data-testid=later-buddy]').count()));
    await p.goto(B + '/app/tasks'); await p.waitForLoadState('networkidle');
    await p.locator('[data-testid=later-buddy] > button').click();
    const q1 = (await p.locator('[data-testid=later-quote]').innerText()).trim();
    ok('Tapping Later shows a motivating line', q1.length > 10, q1);
    await p.locator('[data-testid=later-buddy] button[aria-label="Another line"]').click();
    const q2 = (await p.locator('[data-testid=later-quote]').innerText()).trim();
    ok('Another tap gives a different line', q2 !== q1 && q2.length > 10, q2);
    ok('"Talk to Later" opens the coach', (await p.locator('[data-testid=later-buddy] a:has-text("Talk to Later")').getAttribute('href')) === '/app/coach');
    await p.keyboard.press('Escape');
    ok('Escape closes the bubble', !(await p.locator('[data-testid=later-quote]').count()));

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

    // ---------------------------------------------------------------- palettes in Settings
    await p.goto(B + '/app/settings'); await p.waitForLoadState('networkidle');
    ok('Settings show 5 palettes, Momentum picked', (await p.locator('[data-testid=palette-picker] input[type=radio]').count()) === 5 && (await p.locator('input[name=palette][value=momentum]').isChecked()));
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
    await m.p.goto(B + '/start'); await m.p.waitForURL(/\/app(\?|$)/, { timeout: 20000 }); await m.p.waitForLoadState('networkidle');
    const tabs = m.p.locator('nav.fixed.bottom-0 li');
    ok('Phone bar has 6 buttons, coach among them', (await tabs.count()) === 6 && (await m.p.locator('nav.fixed.bottom-0 a[href="/app/coach"]').count()) === 1);
    const small = await m.p.evaluate(() => [...document.querySelectorAll('nav.fixed.bottom-0 a, nav.fixed.bottom-0 button')].filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length);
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
