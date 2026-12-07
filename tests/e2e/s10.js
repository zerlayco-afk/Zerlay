// Sign in with Google, end to end, against a local fake Google (no real Google account or keys involved).
// Starts its own production server on :3101 with Google switched on (the main :3100 server keeps it off),
// plus a fake authorization + token endpoint on :3198 that also checks the PKCE verifier.
const { chromium } = require('playwright');
const { execSync, spawn } = require('child_process');
const http = require('http');
const crypto = require('crypto');
const path = require('path');

const MAIN = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
const B = 'http://127.0.0.1:3101', FAKE = 'http://127.0.0.1:3198';
const CLIENT_ID = 'e2e-client.apps.googleusercontent.com', CLIENT_SECRET = 'e2e-not-a-real-secret';
const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

// ---------- fake Google ----------
let next = null; // what the next sign-in returns: { sub, email, verified, name, nonce?, aud?, exp?, deny? }
const codes = new Map(); const seen = [];
const fake = http.createServer((req, res) => {
  const u = new URL(req.url, FAKE);
  if (req.method === 'GET' && u.pathname === '/auth') {
    const p = Object.fromEntries(u.searchParams); seen.push(p);
    const back = new URL(p.redirect_uri);
    if (next.deny) back.search = new URLSearchParams({ error: 'access_denied', state: p.state }).toString();
    else { const code = crypto.randomBytes(12).toString('hex'); codes.set(code, { p, profile: next }); back.search = new URLSearchParams({ code, state: p.state }).toString(); }
    res.writeHead(302, { Location: back.toString() }); return res.end();
  }
  if (req.method === 'POST' && u.pathname === '/token') {
    let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
      const f = Object.fromEntries(new URLSearchParams(body)); const entry = codes.get(f.code); codes.delete(f.code);
      const pkce = entry && crypto.createHash('sha256').update(f.code_verifier || '').digest('base64url') === entry.p.code_challenge;
      if (!entry || f.client_id !== CLIENT_ID || f.client_secret !== CLIENT_SECRET || f.redirect_uri !== entry.p.redirect_uri || !pkce || f.grant_type !== 'authorization_code') {
        res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"error":"invalid_grant"}');
      }
      const now = Math.floor(Date.now() / 1000), pr = entry.profile;
      const claims = { iss: 'https://accounts.google.com', aud: pr.aud || CLIENT_ID, azp: pr.aud || CLIENT_ID, sub: pr.sub, email: pr.email, email_verified: pr.verified !== false, name: pr.name || 'Google Tester', nonce: pr.nonce || entry.p.nonce, iat: now, exp: pr.exp || now + 3600 };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ access_token: 'x', token_type: 'Bearer', expires_in: 3600, id_token: `${b64u({ alg: 'RS256' })}.${b64u(claims)}.sig` }));
    }); return;
  }
  res.writeHead(404); res.end();
});

(async () => {
  await new Promise((r) => fake.listen(3198, '127.0.0.1', r));
  const root = path.join(__dirname, '../..');
  const env = { ...process.env, PORT: '3101', DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/zerlay', APP_URL: B,
    GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: CLIENT_SECRET, GOOGLE_TEST_ENDPOINTS: '1', GOOGLE_AUTH_URL: `${FAKE}/auth`, GOOGLE_TOKEN_URL: `${FAKE}/token` };
  const srv = spawn('npx', ['next', 'start', '-p', '3101', '-H', '127.0.0.1'], { cwd: root, env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { try { const r = await fetch(B + '/login'); if (r.ok) break; } catch {} await sleep(500); }
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const fresh = async (opts = {}) => { const c = await b.newContext({ viewport: { width: 420, height: 900 }, ...opts }); c.on('page', (pg) => pg.on('pageerror', (e) => errs.push(e.message.slice(0, 80)))); return c; };
  const id = Date.now().toString().slice(-6);
  const google = async (ctx, profile, from = '/login') => { next = profile; const p = await ctx.newPage(); await p.goto(B + from); await p.click('button:has-text("Continue with Google")'); await p.waitForLoadState('networkidle'); return p; };
  const path_ = (p) => new URL(p.url()).pathname + new URL(p.url()).search;
  const signedIn = async (ctx) => { const p = await ctx.newPage(); await p.goto(B + '/app/settings'); const s = !/\/login/.test(p.url()); await p.close(); return s; };
  const alertText = async (p) => (await p.locator('[role=alert]').allTextContents()).join(' ');

  try {
    // ---------- 1. The button ----------
    const c0 = await fresh();
    const pl = await c0.newPage(); await pl.goto(B + '/login');
    ok('Login shows "Continue with Google" when configured', (await pl.locator('button:has-text("Continue with Google")').count()) === 1);
    await pl.goto(B + '/signup');
    ok('Signup shows it too', (await pl.locator('button:has-text("Continue with Google")').count()) === 1);
    const pm = await c0.newPage(); await pm.goto(MAIN + '/login');
    ok('No Google button at all when not configured (no dead button)', (await pm.locator('text=Continue with Google').count()) === 0);
    const cru = await fresh(); await cru.addCookies([{ name: 'NEXT_LOCALE', value: 'ru', url: B }]);
    const pru = await cru.newPage(); await pru.goto(B + '/login');
    ok('Russian visitor sees "Продолжить с Google"', (await pru.locator('button:has-text("Продолжить с Google")').count()) === 1);
    const caz = await fresh({ locale: 'az-AZ', extraHTTPHeaders: { 'Accept-Language': 'az' } });
    const paz = await caz.newPage(); await paz.goto(B + '/login');
    ok('Azerbaijani visitor sees "Google ilə davam et"', (await paz.locator('button:has-text("Google ilə davam et")').count()) === 1);
    await cru.close(); await caz.close();

    // ---------- 2. New account through Google ----------
    const newEmail = `g${id}@gmail.test`;
    const c1 = await fresh({ timezoneId: 'Asia/Baku' });
    const p1 = await google(c1, { sub: `sub-new-${id}`, email: newEmail.toUpperCase(), name: 'Leyla Aliyeva' }, '/signup');
    const req = seen[seen.length - 1];
    ok('Request to Google: code flow, PKCE S256, state, nonce, openid email profile', req.response_type === 'code' && req.code_challenge_method === 'S256' && req.code_challenge?.length === 43 && req.state?.length >= 40 && req.nonce?.length >= 40 && req.scope === 'openid email profile' && req.client_id === CLIENT_ID);
    ok('Redirect URI is APP_URL + /api/auth/google/callback', req.redirect_uri === `${B}/api/auth/google/callback`);
    ok('New Google user lands in onboarding', /\/onboarding/.test(p1.url()), path_(p1));
    const nu = q(`select u.id||'|'||(u.email_verified_at is not null)||'|'||u.password_hash||'|'||u.username||'|'||u.display_name||'|'||u.timezone||'|'||(select count(*) from subscriptions s where s.user_id=u.id) from users u where email='${newEmail}'`).split('|');
    ok('Account created with the email lower-cased and marked verified', nu[1] === 'true', nu.slice(1, 2).join());
    ok('No usable password (cannot be guessed or used)', nu[2] === '!google');
    ok('Username generated from the email, name and timezone from Google/browser', nu[3] === `g${id}` && nu[4] === 'Leyla Aliyeva' && nu[5] === 'Asia/Baku', nu.slice(3, 6).join(' '));
    ok('Free subscription row created like a normal sign-up', nu[6] === '1');
    ok('Identity stored by Google subject', q(`select count(*) from user_identities where provider='google' and subject='sub-new-${id}' and user_id='${nu[0]}'`) === '1');
    ok('Flow cookie cleared after use', !(await c1.cookies()).some((c) => c.name === 'zerlay_google' && c.value));

    // ---------- 3. Signing in again ----------
    q(`update users set onboarded_at = now() where id='${nu[0]}'`); // settings sit behind onboarding
    const c1b = await fresh();
    const p1b = await google(c1b, { sub: `sub-new-${id}`, email: newEmail });
    ok('Returning Google user signs in to the same account', (await signedIn(c1b)) && q(`select count(*) from users where email='${newEmail}'`) === '1', path_(p1b));
    const ps = await c1b.newPage(); await ps.goto(B + '/app/settings');
    ok('Settings: shows Google connected and how to add a password', (await ps.locator(`text=Connected to ${newEmail}`).count()) === 1 && (await ps.locator('text=don’t have a password yet').count()) === 1);
    ok('Settings: no "Disconnect" while there is no password (no lock-out)', (await ps.locator('button:has-text("Disconnect Google")').count()) === 0);

    // ---------- 4. Existing account, verified email → linked ----------
    const vEmail = `v${id}@zerlay.test`;
    const cs = await fresh(); const sp = await cs.newPage();
    await sp.goto(B + '/signup'); await sp.fill('#displayName', 'Verified'); await sp.fill('#username', `v${id}`); await sp.fill('#email', vEmail); await sp.fill('#password', 'Str0ng pass!'); await sp.press('#password', 'Enter'); await sp.waitForURL(/onboarding/);
    const vid = q(`select id from users where email='${vEmail}'`); q(`update users set email_verified_at = now(), onboarded_at = now() where id='${vid}'`);
    const c2 = await fresh();
    const p2 = await google(c2, { sub: `sub-v-${id}`, email: vEmail });
    ok('Verified email: linked automatically and told so', /\/app\/settings\?google=linked/.test(p2.url()) && (await p2.locator('text=Google sign-in is now connected').count()) === 1, path_(p2));
    ok('Verified email: password kept, other session kept', q(`select password_hash like 'scrypt$%' from users where id='${vid}'`) === 't' && (await signedIn(cs)));
    const dis = p2.locator('button:has-text("Disconnect Google")');
    ok('Settings: "Disconnect Google" offered when a password exists', (await dis.count()) === 1);
    await dis.click(); await sleep(1200);
    ok('Disconnect removes the link', q(`select count(*) from user_identities where user_id='${vid}'`) === '0');

    // ---------- 5. Existing account, unverified email → linked, password removed, sessions ended ----------
    const uEmail = `u${id}@zerlay.test`;
    const ca = await fresh(); const ap = await ca.newPage();
    await ap.goto(B + '/signup'); await ap.fill('#displayName', 'Squatter'); await ap.fill('#username', `u${id}`); await ap.fill('#email', uEmail); await ap.fill('#password', 'Attacker pass1'); await ap.press('#password', 'Enter'); await ap.waitForURL(/onboarding/);
    const uid = q(`select id from users where email='${uEmail}'`); q(`update users set onboarded_at = now() where id='${uid}'`);
    ok('Setup: the earlier sign-up is signed in, email unverified', (await signedIn(ca)) && q(`select email_verified_at is null from users where id='${uid}'`) === 't');
    const c3 = await fresh();
    const p3 = await google(c3, { sub: `sub-u-${id}`, email: uEmail });
    ok('Unverified email: linked and warned', /\/app\/settings\?google=reset/.test(p3.url()) && (await p3.locator('text=we removed the old password').count()) === 1, path_(p3));
    ok('Unverified email: now verified, old password removed', q(`select (email_verified_at is not null)||'|'||password_hash from users where id='${uid}'`) === `true|!reset-by-google`);
    ok('Unverified email: every other session ended', !(await signedIn(ca)));
    ok('Unverified email: Google user stays signed in', await signedIn(c3));
    const lp = await (await fresh()).newPage(); await lp.goto(B + '/login'); await lp.fill('#email', uEmail); await lp.fill('#password', 'Attacker pass1'); await lp.press('#password', 'Enter'); await sleep(1200);
    ok('Unverified email: the old password no longer signs in', /\/login/.test(lp.url()) && /don’t match/.test(await alertText(lp)));

    // ---------- 6. Rejections: nothing is signed in ----------
    const reject = async (label, profile, code) => {
      const c = await fresh(); const p = await google(c, profile);
      ok(label, new URL(p.url()).searchParams.get('error') === `google_${code}` && !(await signedIn(c)) && (await alertText(p)).length > 10, `${path_(p)} | ${(await alertText(p)).slice(0, 60)}`);
      await c.close();
    };
    await reject('Wrong nonce (replayed token) is refused', { sub: `sub-x1-${id}`, email: `x1${id}@gmail.test`, nonce: 'evil-nonce' }, 'claims');
    await reject('Token for another app (aud) is refused', { sub: `sub-x2-${id}`, email: `x2${id}@gmail.test`, aud: 'someone-else.apps.googleusercontent.com' }, 'claims');
    await reject('Expired token is refused', { sub: `sub-x3-${id}`, email: `x3${id}@gmail.test`, exp: Math.floor(Date.now() / 1000) - 5 }, 'claims');
    await reject('Unverified Google email is refused', { sub: `sub-x4-${id}`, email: `x4${id}@gmail.test`, verified: false }, 'unverified');
    await reject('Cancel on Google shows a calm message', { deny: true }, 'cancelled');
    ok('Refused attempts created no accounts', q(`select count(*) from users where email like 'x_${id}@gmail.test'`) === '0');
    q(`update users set disabled_at = now() where id='${nu[0]}'`);
    await reject('Disabled account cannot sign in with Google', { sub: `sub-new-${id}`, email: newEmail }, 'disabled');
    q(`update users set disabled_at = null where id='${nu[0]}'`);

    // ---------- 7. Forged / replayed callbacks ----------
    const c4 = await fresh(); const p4 = await c4.newPage();
    await p4.goto(`${B}/api/auth/google/callback?code=abc&state=forged`);
    ok('Callback without our cookie is refused (state)', new URL(p4.url()).searchParams.get('error') === 'google_state' && !(await signedIn(c4)));
    next = { sub: `sub-new-${id}`, email: newEmail };
    let cbUrl = null;
    const c5 = await fresh(); const p5 = await c5.newPage();
    p5.on('request', (r) => { if (r.url().includes('/api/auth/google/callback')) cbUrl = r.url(); });
    await p5.goto(B + '/login'); await p5.click('button:has-text("Continue with Google")'); await p5.waitForLoadState('networkidle');
    // Same browser (already signed in, so /login would bounce to /app): check where the callback itself sends us.
    const again = await c5.request.get(cbUrl, { maxRedirects: 0 });
    ok('The same callback URL cannot be used twice (single-use flow)', again.status() >= 300 && again.status() < 400 && /error=google_state/.test(again.headers()['location'] || ''), `${again.status()} → ${again.headers()['location']}`);
    const c6 = await fresh(); const p6 = await c6.newPage(); await p6.goto(cbUrl);
    ok('A stolen callback URL does not sign in another browser', new URL(p6.url()).searchParams.get('error') === 'google_state' && !(await signedIn(c6)));
    const c7 = await fresh(); const p7 = await c7.newPage(); await p7.goto(B + '/login?error=google_<b>x</b>');
    ok('Unknown error codes are not echoed into the page', !/Google|x<\/b>|<b>/.test(await alertText(p7)) && (await p7.locator('b:text("x")').count()) === 0);

    ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  } catch (e) {
    ok('suite ran to the end', false, e.message.slice(0, 200));
  } finally {
    await b.close();
    try { process.kill(-srv.pid); } catch {}
    fake.close();
    console.log(R.join('\n'));
    process.exit(0);
  }
})();
