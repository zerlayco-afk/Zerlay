// Design audit (not part of run-all): screenshots of every page at 390 / 768 / 1280 in light and dark, plus
// automatic checks: horizontal scroll, elements past the right edge, clipped text, small tap targets on phones,
// page errors and failed requests. Usage: node tests/e2e/audit-shots.js <out-dir> [filter]
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const OUT = process.argv[2]; const FILTER = process.argv[3] || '';
const WIDTHS = [390, 768, 1280]; const THEMES = ['light', 'dark'];
fs.mkdirSync(OUT, { recursive: true });

const PUBLIC = ['/', '/ru', '/az', '/pricing', '/login', '/signup', '/forgot-password', '/privacy', '/terms', '/demo'];
const APP = ['/app', '/app/tasks', '/app/projects', '/app/focus', '/app/coach', '/app/galaxy', '/app/planets', '/app/store', '/app/study',
  '/app/study/calendar', '/app/study/exams', '/app/study/notes', '/app/study/tests', '/app/study/tests/history', '/app/study/tutor', '/app/study/wrapped',
  '/app/flashcards', '/app/xp', '/app/analytics', '/app/challenges', '/app/leaderboard', '/app/notifications', '/app/profile', '/app/settings', '/app/billing'];
const TEACHER = ['/app/classes', '/app/school'];

async function checks(p, w) {
  return p.evaluate((w) => {
    const out = [];
    const vw = window.innerWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`hscroll ${document.documentElement.scrollWidth - vw}px`);
    // Visually hidden text for screen readers (sr-only: clipped, 1px) is not a finding.
    const srOnly = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); if ((s.clip && s.clip !== 'auto') || (s.clipPath && s.clipPath !== 'none' && s.position === 'absolute') || (r.width <= 1 && r.height <= 1)) return true; } return false; };
    const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1 && !srOnly(el); };
    // A button may be small but have a bigger invisible hit area (::before with negative inset).
    const hit = (el) => { const r = el.getBoundingClientRect(); const b = getComputedStyle(el, '::before'); let w = r.width, h = r.height; if (b.content && b.content !== 'none' && b.position === 'absolute') { w -= (parseFloat(b.left) || 0) + (parseFloat(b.right) || 0); h -= (parseFloat(b.top) || 0) + (parseFloat(b.bottom) || 0); } return { w, h }; };
    // Inside a scroll row (overflow-x auto/scroll) things may pass the edge on purpose.
    const inScroller = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true; } return false; };
    const name = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ''} "${(el.innerText || '').trim().slice(0, 30).replace(/\n/g, ' ')}"`;
    let past = 0;
    for (const el of document.querySelectorAll('body *')) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 && !inScroller(el) && past < 4) { out.push(`past-edge ${Math.round(r.right - vw)}px ${name(el)}`); past++; }
    }
    // Text cut off without an ellipsis (overflow hidden, single line, content wider than the box).
    let clip = 0;
    for (const el of document.querySelectorAll('h1,h2,h3,p,span,a,button,label,li,td,th')) {
      if (!vis(el) || clip >= 4 || el.children.length > 2) continue;
      const s = getComputedStyle(el);
      if ((s.overflow === 'hidden' || s.overflowX === 'hidden') && el.scrollWidth > el.clientWidth + 2 && s.textOverflow !== 'ellipsis' && (el.innerText || '').trim()) { out.push(`clipped ${name(el)}`); clip++; }
    }
    if (w <= 400) {
      let small = 0;
      for (const el of document.querySelectorAll('a[href], button, [role=button], input:not([type=hidden]), select')) {
        if (!vis(el) || small >= 4) continue;
        // Links inside running text are exempt (WCAG target-size exception for inline links).
        if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') continue;
        const r = hit(el);
        if ((r.w < 32 || r.h < 32) && r.w * r.h > 0) { out.push(`small-tap ${Math.round(r.w)}x${Math.round(r.h)} ${name(el)}`); small++; }
      }
    }
    return out;
  }, w);
}

async function shoot(ctx, path, label, report, setTheme, themes = THEMES) {
  for (const theme of themes) {
    await setTheme(theme);
    for (const w of WIDTHS) {
      const p = await ctx.newPage(); const errs = [];
      p.on('pageerror', (e) => errs.push('pageerror ' + e.message.slice(0, 100)));
      p.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(B) && !r.url().includes('favicon')) errs.push(`http ${r.status()} ${r.url().slice(B.length, B.length + 60)}`); });
      await p.setViewportSize({ width: w, height: w === 390 ? 844 : w === 768 ? 1024 : 900 });
      try {
        await p.goto(B + path, { waitUntil: 'networkidle', timeout: 30000 });
        await p.waitForTimeout(600);
        const found = [...(await checks(p, w)), ...errs];
        const file = `${label}-${theme}-${w}.png`.replace(/[^\w.-]+/g, '_');
        await p.screenshot({ path: `${OUT}/${file}`, fullPage: true });
        report.push({ path, label, theme, w, file, found, final: p.url().slice(B.length) });
      } catch (e) { report.push({ path, label, theme, w, found: ['load-failed ' + e.message.slice(0, 80)] }); }
      await p.close();
    }
  }
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const report = [];
  const id = Date.now().toString().slice(-6);
  const want = (path) => !FILTER || path.includes(FILTER);

  // Public pages follow the system setting (no saved choice), so each theme gets its own context.
  for (const path of PUBLIC.filter(want)) {
    for (const theme of THEMES) {
      const c = await b.newContext({ colorScheme: theme });
      await shoot(c, path, 'pub' + (path === '/' ? '-home' : path.replace(/\//g, '-')), report, async () => {}, [theme]);
      await c.close();
    }
  }

  // Demo student with sample data.
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(B + '/demo'); await p.locator('form button[type=submit]').first().click(); await p.waitForURL(/\/app/, { timeout: 30000 });
  const uid = q(`select id from users where is_demo order by created_at desc limit 1`).split('\n')[0];
  const uname = q(`select username from users where id='${uid}'`);
  await p.close();
  const firstTask = q(`select id from tasks where user_id='${uid}' and parent_id is null order by created_at limit 1`);
  const firstDeck = q(`select id from flashcard_decks where user_id='${uid}' limit 1`);
  const extra = [firstTask && `/app/execute/${firstTask}`, firstDeck && `/app/flashcards/${firstDeck}`, `/u/${uname}`].filter(Boolean);
  const setApp = (u) => async (t) => { q(`update users set appearance='${t}' where id='${u}'`); };
  for (const path of [...APP, ...extra].filter(want)) await shoot(ctx, path, 'demo' + path.replace(/\//g, '-').replace(/-[0-9a-f-]{36}$/, '-id'), report, setApp(uid));
  await ctx.close();

  // A brand-new empty student (empty states).
  const e = await b.newContext({ viewport: { width: 1280, height: 900 } }); const ep = await e.newPage(); const en = 'aud' + id;
  await ep.goto(B + '/signup'); await ep.fill('#displayName', 'Ann'); await ep.fill('#username', en); await ep.fill('#email', `${en}@zerlay.test`); await ep.fill('#password', 'Str0ng pass!');
  await ep.check('input[name=accountType][value=student]'); await ep.click('button[type=submit]'); await ep.waitForURL(/onboarding/);
  if (want('/onboarding')) await shoot(e, '/onboarding', 'new-onboarding', report, setApp(q(`select id from users where username='${en}'`)));
  await ep.click('button:has-text("Skip for now")'); await ep.waitForURL(/\/app/); await ep.close();
  const eid = q(`select id from users where username='${en}'`);
  for (const path of ['/app', '/app/tasks', '/app/projects', '/app/study', '/app/flashcards', '/app/analytics', '/app/notifications', '/app/coach'].filter(want)) await shoot(e, path, 'empty' + path.replace(/\//g, '-'), report, setApp(eid));
  await e.close();

  // Teacher with a class.
  const t = await b.newContext({ viewport: { width: 1280, height: 900 } }); const tp = await t.newPage(); const tn = 'aut' + id;
  await tp.goto(B + '/signup'); await tp.fill('#displayName', 'Mr Teacher'); await tp.fill('#username', tn); await tp.fill('#email', `${tn}@zerlay.test`); await tp.fill('#password', 'Str0ng pass!');
  await tp.check('input[name=accountType][value=teacher]'); await tp.click('button[type=submit]'); await tp.waitForURL(/onboarding/); await tp.click('button:has-text("Skip for now")'); await tp.waitForURL(/\/app/); await tp.close();
  const tid = q(`select id from users where username='${tn}'`);
  const cls = q(`insert into classes (teacher_id, name, subject, code) values ('${tid}', 'Biology 9A', 'Biology', lpad((floor(random() * 1000000))::int::text, 6, '0')) returning id`).split('\n')[0];
  q(`insert into class_members (class_id, user_id, status) values ('${cls}', '${uid}', 'active')`);
  for (const path of [...TEACHER, `/app/classes/${cls}`].filter(want)) await shoot(t, path, 'teacher' + path.replace(/\//g, '-').replace(/-[0-9a-f-]{36}$/, '-id'), report, setApp(tid));
  await t.close();

  await b.close();
  fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
  const bad = report.filter((r) => r.found.length);
  console.log(`${report.length} shots, ${bad.length} with findings`);
  for (const r of bad) console.log(`${r.label} ${r.theme} ${r.w}: ${r.found.join(' | ')}`);
  process.exit(0);
})();
