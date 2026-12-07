// Flashcards: decks, cards, bulk paste, spaced-repetition reviews scheduled on the server, isolation between users.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100'; const R = []; const ok = (n, c, x = '') => R.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? `  (${x})` : ''}`);
const q = (s) => execSync(`${process.env.TEST_PSQL || 'psql -h 127.0.0.1 -p 5433 -U postgres zerlay'} -tAc ${JSON.stringify(s.replace(/\s+/g, ' '))}`).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(b, uname, errs) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errs.push(pg.url() + ' ' + e.message.slice(0, 80))));
  const p = await ctx.newPage();
  await p.goto(B + '/signup'); await p.fill('#displayName', 'Cards ' + uname); await p.fill('#username', uname); await p.fill('#email', `${uname}@zerlay.test`); await p.fill('#password', 'Str0ng pass!');
  await p.click('button[type=submit]'); await p.waitForURL(/onboarding/); await p.click('button:has-text("Skip for now")'); await p.waitForURL(/\/app/);
  return { ctx, p, uid: q(`select id from users where username='${uname}'`) };
}

(async () => {
  q('delete from rate_limits');
  const b = await chromium.launch(); const errs = [];
  const id = Date.now().toString().slice(-5);
  const A = await signup(b, 'fca' + id, errs);
  const p = A.p;

  await p.goto(B + '/app/flashcards');
  ok('Flashcards link in navigation', (await p.locator('a[href="/app/flashcards"]').count()) >= 1);
  ok('Empty state for a new user', (await p.locator('text=No decks yet').count()) === 1);
  ok('No review button when nothing is due', (await p.locator('a[href="/app/flashcards/review"]').count()) === 0);

  await p.waitForLoadState('networkidle');
  ok('Create form is open for a first deck', await p.locator('#deck-title').isVisible());
  await p.fill('#deck-title', 'Biology ' + id); await p.fill('#deck-subject', 'Biology');
  await p.click('button:has-text("Create deck")');
  await p.waitForURL(/\/app\/flashcards\/[0-9a-f-]{36}$/);
  const deckId = p.url().split('/').pop();
  ok('Deck created and owned by the user', q(`select count(*) from flashcard_decks where id='${deckId}' and user_id='${A.uid}' and subject='Biology'`) === '1');

  await p.fill('#c-front', 'What does a mitochondrion do?'); await p.fill('#c-back', 'Produces energy');
  await p.click('button:has-text("Add card")');
  await p.waitForSelector('text=Card added.');
  ok('Single card saved', q(`select count(*) from flashcards where deck_id='${deckId}'`) === '1');

  await p.fill('textarea[aria-label="Paste many cards"]', 'mitosis - cell division\nosmosis\twater through a membrane\nno separator here\nDNA; genetic code');
  await p.click('button:has-text("Add cards")');
  await p.waitForSelector('text=3 cards added.');
  ok('Bulk paste adds 3 cards and skips the bad line', q(`select count(*) from flashcards where deck_id='${deckId}'`) === '4');
  ok('Card list shows all 4 as new', (await p.locator('li:has-text("New")').count()) === 4);

  // Edit one card through the list
  await p.click('button[aria-label="Edit: DNA"]');
  await p.locator('li textarea[aria-label="Answer"]').fill('deoxyribonucleic acid');
  await p.click('li button:has-text("Save")');
  await p.waitForSelector('text=deoxyribonucleic acid');
  ok('Card edited', q(`select back from flashcards where deck_id='${deckId}' and front='DNA'`) === 'deoxyribonucleic acid');

  // Review session: Space shows the answer, keys 1-4 answer
  await p.click('a:has-text("Study 4 due")');
  await p.waitForURL(/review\?deck=/);
  ok('Session starts with 4 cards', (await p.locator('text=0 of 4').count()) >= 1);
  await p.click('button:has-text("Show answer")');
  ok('Grade buttons show the next intervals', (await p.locator('button:has-text("Again"):has-text("10 min")').count()) === 1 && (await p.locator('button:has-text("Easy"):has-text("4 d")').count()) === 1);
  await p.click('button:has-text("Good")'); await p.waitForSelector('text=1 of 4');
  await p.keyboard.press(' '); await p.keyboard.press('1'); await p.waitForSelector('text=2 of 4');
  await p.keyboard.press(' '); await p.keyboard.press('4'); await p.waitForSelector('text=3 of 4');
  await p.click('button:has-text("Show answer")'); await p.click('button:has-text("Hard")');
  await p.waitForSelector('text=Session complete');
  ok('Done screen counts the forgotten card', (await p.locator('text=1 cards come back in 10 minutes').count()) === 1);

  ok('4 reviews written with grades 2,0,3,1', q(`select string_agg(grade::text, ',' order by reviewed_at) from flashcard_reviews where user_id='${A.uid}'`) === '2,0,3,1');
  ok('Good on a new card: due in 1 day', q(`select count(*) from flashcards f join flashcard_reviews r on r.card_id=f.id where r.grade=2 and f.interval_days=1 and f.repetitions=1 and f.due_at between now()+interval '23 hours' and now()+interval '25 hours'`) === '1');
  ok('Again: due in 10 minutes, lapse counted', q(`select count(*) from flashcards f join flashcard_reviews r on r.card_id=f.id where r.grade=0 and f.user_id='${A.uid}' and f.repetitions=0 and f.lapses=1 and f.due_at between now()+interval '8 minutes' and now()+interval '11 minutes'`) === '1');
  ok('Easy: due in 4 days, ease raised', q(`select count(*) from flashcards f join flashcard_reviews r on r.card_id=f.id where r.grade=3 and f.user_id='${A.uid}' and f.interval_days=4 and f.ease > 2.6`) === '1');
  ok('Nothing is due right after the session', q(`select count(*) from flashcards where user_id='${A.uid}' and due_at <= now()`) === '0');
  ok('Flashcards do not touch the XP ledger', q(`select count(*) from xp_transactions where user_id='${A.uid}'`) === '0');

  await p.goto(B + '/app/flashcards');
  ok('Stats show 4 reviewed today', (await p.locator('text=4 reviewed today').count()) === 1);
  ok('Deck card shows counts', (await p.locator(`a[href="/app/flashcards/${deckId}"]:has-text("4 cards")`).count()) === 1);

  // The forgotten card comes back once it is due
  q(`update flashcards set due_at = now() - interval '1 minute' where user_id='${A.uid}' and lapses = 1`);
  await p.goto(B + '/app/flashcards');
  ok('Forgotten card is due again', (await p.locator('a:has-text("Review 1 due")').count()) === 1);
  await p.goto(B + '/app/flashcards/' + deckId);
  ok('Relearned card shows as learning', (await p.locator('li:has-text("Learning")').count()) >= 1);

  // Second user: cannot see or change the first user's deck or cards
  const Bu = await signup(b, 'fcb' + id, errs);
  const r404 = await Bu.p.goto(B + '/app/flashcards/' + deckId);
  ok("Another user's deck returns 404", r404.status() === 404);
  await Bu.p.goto(B + '/app/flashcards/review?deck=' + deckId);
  ok("Another user's deck id gives an empty session", (await Bu.p.locator('text=Nothing to review').count()) === 1);
  await Bu.p.goto(B + '/app/flashcards');
  ok('Second user sees no decks', (await Bu.p.locator('text=No decks yet').count()) === 1);
  ok('No reviews leaked to the second user', q(`select count(*) from flashcard_reviews where user_id='${Bu.uid}'`) === '0');

  // Delete a card, then the deck
  await p.goto(B + '/app/flashcards/' + deckId);
  await p.click('button[aria-label="Delete: osmosis"]');
  await sleep(1200);
  ok('Card deleted', q(`select count(*) from flashcards where deck_id='${deckId}'`) === '3');
  p.once('dialog', (d) => d.accept());
  await p.click('button:has-text("Delete deck")');
  await p.waitForURL(/\/app\/flashcards$/);
  ok('Deck delete removes cards and reviews', q(`select count(*) from flashcards where deck_id='${deckId}'`) === '0' && q(`select count(*) from flashcard_reviews where user_id='${A.uid}'`) === '0');

  // Russian UI renders the page without missing keys
  q(`update users set locale = 'ru' where id='${A.uid}'`);
  await p.goto(B + '/app/flashcards');
  ok('Russian page renders', (await p.locator('h1:has-text("Карточки")').count()) === 1, await p.locator('h1').first().textContent());

  q(`delete from users where id in ('${A.uid}', '${Bu.uid}')`);
  ok('User delete cascades cleanly', q(`select count(*) from flashcard_decks where user_id in ('${A.uid}', '${Bu.uid}')`) === '0');
  ok('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.join('\n'));
})().catch((e) => { console.log(R.join('\n')); console.log('FAIL  crashed: ' + e.message); process.exit(1); });
