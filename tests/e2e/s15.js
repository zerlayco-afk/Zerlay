// Account types: choice at signup, role-based menu and home page, teacher-only class creation (server-side),
// switching in Settings, and the Russian labels.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();

async function signup(b, uname, type, errs, viewport = { width: 1280, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Name ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  if (type) await p.check(`input[name=accountType][value=${type}]`);
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}
const navHrefs = (p) => p.locator('aside nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);

  // ---------------------------------------------------------------- signup choice
  const pg0 = await (await b.newContext()).newPage();
  await pg0.goto(B + '/signup');
  ok('Signup offers Student / Teacher / Personal', (await pg0.locator('input[name=accountType]').count()) === 3 && await pg0.locator('input[name=accountType][value=personal]').isChecked());
  await pg0.context().close();

  const S = await signup(b, 'rls' + id, 'student', errs), T = await signup(b, 'rlt' + id, 'teacher', errs), P = await signup(b, 'rlp' + id, null, errs);
  ok('Account types saved on signup', q(`select string_agg(account_type, ',' order by username) from users where id in ('${S.uid}','${T.uid}','${P.uid}')`) === 'personal,student,teacher');

  // ---------------------------------------------------------------- menus
  const sn = await navHrefs(S.p), tn = await navHrefs(T.p), pn = await navHrefs(P.p);
  const MAIN = ['/app/focus', '/app', '/app/tasks', '/app/coach']; const head = (n, k) => n.slice(0, k).join(' ');
  ok('Student menu: 4 main items, then Study; the rest under More', head(sn, 5) === [...MAIN, '/app/study'].join(' ') && sn.indexOf('/app/classes') > 5 && sn.includes('/app/galaxy'), sn.join(' '));
  ok('Teacher menu: 4 main items, then Classes; the rest under More', head(tn, 5) === [...MAIN, '/app/classes'].join(' ') && tn.indexOf('/app/study') > 5 && tn.includes('/app/galaxy'), tn.join(' '));
  ok('Personal menu: 4 main items, everything else under More', head(pn, 4) === MAIN.join(' ') && pn.indexOf('/app/study') > 4 && pn.indexOf('/app/classes') > 4 && pn.includes('/app/galaxy') && pn.includes('/app/planets'), pn.join(' '));
  ok('Every page stays reachable for every type', ['/app/study', '/app/classes', '/app/tasks', '/app/focus', '/app/analytics'].every((h) => sn.includes(h) && tn.includes(h) && pn.includes(h)));

  // ---------------------------------------------------------------- home pages
  await S.p.goto(B + '/app'); await S.p.waitForLoadState('networkidle');
  ok('Student home shows the study block', (await S.p.locator('#rh-student').count()) === 1 && (await S.p.locator('text=No open class assignments.').count()) === 1);
  ok('Personal home has no role block', (await P.p.locator('#rh-student, #rh-teacher').count()) === 0);

  // ---------------------------------------------------------------- teacher-only classes
  await S.p.goto(B + '/app/classes'); await S.p.waitForLoadState('networkidle');
  ok('Student sees no create form, with a link to switch', (await S.p.locator('#cl-name').count()) === 0 && (await S.p.locator('a[href="/app/settings#account-type"]').count()) === 1);
  // Server check: call the action directly by posting the form a teacher would see (use the teacher page's action id).
  await T.p.goto(B + '/app/classes'); await T.p.waitForLoadState('networkidle');
  await T.p.fill('#cl-name', 'Role class ' + id); await T.p.click('button:has-text("Create")');
  await T.p.waitForURL(/\/app\/classes\/[0-9a-f-]{36}$/);
  const classId = T.p.url().split('/').pop();
  const code = q(`select code from classes where id='${classId}'`);
  ok('Teacher can create a class', /^\d{6}$/.test(code));
  // Replay the teacher's create request with the student's cookies: the server must refuse it.
  let captured = null;
  T.p.on('request', (r) => { if (r.method() === 'POST' && r.headers()['next-action'] && (r.postData() || '').includes('Replay')) captured = { headers: r.headers(), body: r.postData(), url: r.url() }; });
  await T.p.goto(B + '/app/classes'); await T.p.waitForLoadState('networkidle');
  await T.p.fill('#cl-name', 'Replay ' + id); await T.p.click('button:has-text("Create")'); await T.p.waitForURL(/\/app\/classes\/[0-9a-f-]{36}$/);
  const sCookies = (await S.ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  const before = q(`select count(*) from classes where teacher_id='${S.uid}'`);
  const res = captured ? await fetch(captured.url, { method: 'POST', headers: { ...captured.headers, cookie: sCookies }, body: captured.body }) : null;
  const text = res ? await res.text() : '';
  ok('Server refuses class creation for a student account', captured && q(`select count(*) from classes where teacher_id='${S.uid}'`) === before && text.includes('Only teacher accounts'), text.slice(0, 80));

  // Students can still join a teacher's class
  await S.p.goto(B + '/app/classes'); await S.p.fill('#cl-code', code); await S.p.click('button:has-text("Join")'); await S.p.waitForTimeout(1200);
  ok('Student can join a class', q(`select status from class_members where class_id='${classId}' and user_id='${S.uid}'`) === 'pending');

  await T.p.goto(B + '/app'); await T.p.waitForLoadState('networkidle');
  ok('Teacher home shows classes and the join request', (await T.p.locator('#rh-teacher').count()) === 1 && (await T.p.locator('section[aria-labelledby=rh-teacher] li:has-text("Join requests")').first().textContent()).includes('1'));

  // ---------------------------------------------------------------- switching
  await P.p.goto(B + '/app/settings'); await P.p.waitForLoadState('networkidle');
  await P.p.check('input[name=account-type][value=teacher]'); await P.p.click('button:has-text("Save account type")');
  await P.p.waitForTimeout(1500);
  ok('Switch account type in Settings', q(`select account_type from users where id='${P.uid}'`) === 'teacher');
  await P.p.goto(B + '/app'); await P.p.waitForLoadState('networkidle');
  ok('Menu follows the new type', (await navHrefs(P.p))[4] === '/app/classes');

  // ---------------------------------------------------------------- Russian + phone
  q(`update users set locale='ru' where id='${S.uid}'`);
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await S.ctx.storageState() });
  const mp = await m.newPage(); mp.on('pageerror', (e) => errs.push('m ' + e.message.slice(0, 80)));
  await mp.goto(B + '/app'); await mp.waitForLoadState('networkidle');
  ok('Russian student home', (await mp.locator('text=Учёба на сегодня').count()) === 1);
  const tabs = await mp.locator('nav[aria-label] a[href="/app/study"]').count();
  ok('Student phone tab bar has Study', tabs >= 1);
  const w = await mp.evaluate(() => document.documentElement.scrollWidth);
  ok('No horizontal scroll at 390px', w <= 390, w);
  await m.close();
  const sp = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await sp.goto(B + '/signup'); await sp.waitForLoadState('networkidle');
  ok('Signup fits a phone with the role picker', (await sp.evaluate(() => document.documentElement.scrollWidth)) <= 390);

  q(`delete from users where id in ('${S.uid}', '${T.uid}', '${P.uid}')`);
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message.split('\n')[0]); process.exit(1); });
