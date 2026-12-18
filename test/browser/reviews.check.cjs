// Browser checks of the public site's reviews against a fake Firebase
// (firebase-stub.js, served for the three gstatic URLs src/firebase.js loads).
// Usage, with `npm run dev` running:
//   node test/browser/reviews.check.cjs [baseUrl]   (default http://localhost:4173/)
// Prints a PASS or FAIL line per check and exits with 1 if any check fails.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const stub = fs.readFileSync(path.join(__dirname, 'firebase-stub.js'), 'utf8');
const BASE = process.argv[2] || 'http://localhost:4173/';
const DEMO = new URL('demo/', BASE).href;
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: ok ? '' : String(detail) });

// ----------------------------------------------------------------- data

const NOW = Date.now();
const MINUTE = 60000;
const DAY = 86400000;
const at = (ms) => ({ __ms: ms });

const contractor = (fields = {}) => ({
  name: 'Maple & Oak Renovations',
  services: ['kitchen', 'bathroom'],
  area: 'Toronto and Etobicoke',
  intro: 'A crew of six that has redone kitchens and bathrooms in older Toronto houses since 2012.',
  active: true,
  ...fields,
});

// A homeowner's review of contractor `about`, published `daysAgo` days ago.
const review = (jobId, about, { daysAgo = 10, ...fields } = {}) => [
  `reviews/${jobId}_homeowner`,
  {
    jobId,
    side: 'homeowner',
    authorUid: `h-${jobId}`,
    aboutUid: about,
    rating: 5,
    scores: [5, 5, 5, 5, 5],
    text: 'Clear quote, tidy site and finished on the day they said.',
    title: 'Kitchen remodel',
    service: 'kitchen',
    authorDisplay: 'Sam K.',
    completedAt: at(NOW - (daysAgo + 3) * DAY),
    createdAt: at(NOW - daysAgo * DAY),
    visibleFrom: at(NOW - daysAgo * DAY),
    ...fields,
  },
];

const c1Docs = Object.fromEntries([
  ['contractors/c1', contractor()],
  review('j1', 'c1', { daysAgo: 40, rating: 4, scores: [4, 5, 4, 3, 4], authorDisplay: 'Alex C.', service: 'kitchen', createdAt: at(NOW - 40 * DAY) }),
  review('j2', 'c1', { daysAgo: 9, rating: 5, scores: [5, 5, 5, 5, 4], authorDisplay: 'Priya S.', service: 'bathroom' }),
  // Not on the profile: still hidden, published less than 5 minutes ago, a review about c1 as a client, a review of someone else.
  review('j3', 'c1', { authorDisplay: 'Hidden H.', visibleFrom: at(NOW + 3 * DAY) }),
  review('j4', 'c1', { authorDisplay: 'Recent R.', visibleFrom: at(NOW - MINUTE) }),
  ['reviews/j5_contractor', { ...review('j5', 'c1')[1], side: 'contractor', scores: [5, 5, 5, 5], authorDisplay: 'Client C.' }],
  review('j6', 'c9', { authorDisplay: 'Other O.' }),
  // Malformed (staff edited them by hand): skipped with a console warning.
  review('j7', 'c1', { authorDisplay: 'Broken B.', rating: 6 }),
  review('j8', 'c1', { authorDisplay: 'Short S.', scores: [5, 5, 5, 5] }),
]);

// ----------------------------------------------------------------- browser

// `sdk: false` plays a visitor who cannot reach the Firebase SDK at all.
async function open(browser, { init = {}, phone = false, clockAhead = 0, sdk = true } = {}) {
  const ctx = await browser.newContext(phone ? { ...devices['iPhone 13'], reducedMotion: 'reduce' } : { viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' });
  await ctx.route('https://www.gstatic.com/**', (route) => (sdk ? route.fulfill({ status: 200, contentType: 'text/javascript', body: stub }) : route.abort()));
  await ctx.route('**/src/assistant-config.js*', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: 'export const ASSISTANT_SERVICE = "";' }));
  await ctx.addInitScript((value) => { window.__fb = value; }, { user: null, ...init });
  if (clockAhead) await ctx.addInitScript((ms) => { const real = Date.now; Date.now = () => real() + ms; }, clockAhead);
  const page = await ctx.newPage();
  const errors = [];
  const warnings = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    if (message.type() === 'warning') warnings.push(message.text());
  });
  return { ctx, page, errors, warnings };
}

// Waits until the page has finished loading what it shows.
const settle = (page) => page.waitForFunction(() => document.querySelector('main') && !document.querySelector('main .loading'), null, { timeout: 5000 }).catch(() => {});

async function go(page, url) {
  await page.goto(url);
  await settle(page);
  await page.waitForTimeout(150);
}

// The site's strings (src/content.js), read from the page before the checks run.
let copy = null;

const profileView = (page, live = copy.liveReviews) => page.evaluate((live) => {
  const text = (selector) => document.querySelector(selector)?.textContent.trim() ?? null;
  const main = document.querySelector('main')?.innerText || '';
  return {
    hash: location.hash,
    title: document.title,
    h1: text('main h1'),
    main,
    rating: text('main .big-rating b'),
    scores: [...document.querySelectorAll('main .score-list b')].map((item) => item.textContent),
    reviews: [...document.querySelectorAll('main .review')].map((item) => ({
      name: item.querySelector('.review-by b')?.textContent,
      by: [...item.querySelectorAll('.review-by span')].map((span) => span.textContent),
      text: item.querySelector('.review-text')?.textContent,
      stars: item.querySelectorAll('.stars .on').length,
    })),
    request: document.querySelector('main a[href="#match"].btn')?.textContent.trim() || null,
    tabs: document.querySelectorAll('main .tabs').length,
    save: document.querySelectorAll('main .save-button').length,
    noReviews: main.includes(live.noReviews),
    failed: text('main .reviews-total .notice') === live.reviewsFailed,
    profileFailed: main.includes(live.failed),
  };
}, live);

(async () => {
  const browser = await chromium.launch();
  copy = await (async () => {
    const { ctx, page } = await open(browser);
    await go(page, BASE);
    const strings = await page.evaluate(async () => {
      const { copy } = await import(new URL('src/content.js', location.href).href);
      return { liveReviews: copy.liveReviews || {}, notFound: copy.notFound.title, count2: copy.liveReviews?.reviewCount?.(2) ?? null };
    });
    await ctx.close();
    return strings;
  })();

  // ============================================================ a contractor with published reviews
  {
    const { ctx, page, errors, warnings } = await open(browser, { init: { docs: c1Docs } });
    await go(page, `${BASE}#profile/c1`);
    const v = await profileView(page);
    check('profile: shows the contractor\'s name, and the page title starts with it', v.h1 === 'Maple & Oak Renovations' && v.title.startsWith('Maple & Oak Renovations') && v.hash === '#profile/c1', JSON.stringify([v.h1, v.title, v.hash]));
    check('profile: shows the services, the area and the intro', v.main.includes('Kitchen remodel') && v.main.includes('Bathroom remodel') && v.main.includes('Toronto and Etobicoke') && v.main.includes('A crew of six that has redone kitchens') && v.main.includes(copy.liveReviews.servicesLabel) && v.main.includes(copy.liveReviews.areaLabel), v.main.slice(0, 500));
    check('profile: the average of the two published reviews is 4.5, from 2 reviews', v.rating === '4.5' && copy.count2 && v.main.includes(copy.count2), JSON.stringify([v.rating, copy.count2]));
    check('profile: the five area scores are averaged', v.scores.join() === '4.5,5.0,4.5,4.0,4.0', v.scores.join());
    check('profile: two review cards, newest first, with the homeowners\' display names', v.reviews.length === 2 && v.reviews.map((item) => item.name).join() === 'Priya S.,Alex C.', JSON.stringify(v.reviews));
    check('profile: each card shows the stars, the text, the service and the month, with no empty area', v.reviews.length === 2 && v.reviews[0].stars === 5 && v.reviews[1].stars === 4 && v.reviews[0].by.length === 2 && v.reviews[0].by[0] === 'Bathroom remodel' && /^[A-Z][a-z]+ \d{4}$/.test(v.reviews[0].by[1]) && v.reviews.every((item) => item.by.every(Boolean) && item.text.length > 20), JSON.stringify(v.reviews));
    check('profile: hidden, just-published, client and other contractors\' reviews are not listed', !/Hidden H\.|Recent R\.|Client C\.|Other O\./.test(v.main), v.main);
    check('profile: malformed reviews are skipped with a console warning', !/Broken B\.|Short S\./.test(v.main) && warnings.some((text) => text.includes('j7_homeowner')) && warnings.some((text) => text.includes('j8_homeowner')), warnings.join(' | '));
    check('profile: a "Send a request" link goes to the request form, no save button, no tabs', v.request === copy.liveReviews.request && v.save === 0 && v.tabs === 0, JSON.stringify([v.request, v.save, v.tabs]));
    check('profile: no "no reviews" or "could not load" line', !v.noReviews && !v.failed, JSON.stringify([v.noReviews, v.failed]));

    // Moving to another profile in the same tab, and back.
    await page.evaluate(() => { location.hash = '#profile/c1-twin'; });
    await settle(page); await page.waitForTimeout(150);
    const missing = await profileView(page);
    await page.goBack(); await settle(page); await page.waitForTimeout(150);
    const back = await profileView(page);
    check('profile: following a link to an unknown profile, then Back, shows each in turn', missing.h1 === copy.notFound && back.h1 === 'Maple & Oak Renovations' && back.reviews.length === 2, JSON.stringify([missing.h1, back.h1, back.reviews.length]));
    check('no console errors (profile)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ the same profile on a phone
  {
    const { ctx, page, errors } = await open(browser, { init: { docs: c1Docs }, phone: true });
    await go(page, `${BASE}#profile/c1`);
    const fit = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth <= innerWidth, h1: document.querySelector('main h1')?.textContent }));
    check('phone: the profile fits the screen', fit.wide && fit.h1 === 'Maple & Oak Renovations', JSON.stringify(fit));
    check('no console errors (phone profile)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ text is shown as text
  {
    const xss = '<img src=x onerror="window.__xss=1">';
    const docs = Object.fromEntries([
      ['contractors/c3', contractor({ name: 'Plain Text Builders', intro: '<b>Bold</b> claims <img src=x onerror="window.__xss=2">' })],
      review('j20', 'c3', { text: xss, authorDisplay: '<i>Eve</i> E.' }),
    ]);
    const { ctx, page, errors } = await open(browser, { init: { docs } });
    await go(page, `${BASE}#profile/c3`);
    const v = await page.evaluate(() => ({
      text: document.querySelector('.review-text')?.textContent,
      images: document.querySelectorAll('main img').length,
      italic: document.querySelectorAll('main i').length,
      main: document.querySelector('main')?.innerText || '',
      xss: window.__xss,
    }));
    check('review text with HTML is shown as text, never run', v.text === xss && v.images === 0 && v.xss === undefined, JSON.stringify(v));
    check('the intro and the display name with HTML are shown as text', v.main.includes('<b>Bold</b> claims') && v.main.includes('<i>Eve</i> E.') && v.italic === 0, JSON.stringify(v).slice(0, 400));
    check('no console errors (text as text)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ not found
  {
    const docs = { 'contractors/c2': contractor({ name: 'Inactive Ltd', active: false }), 'contractors/c4': contractor({ name: 'Refused Ltd' }) };
    const { ctx, page, errors } = await open(browser, { init: { docs, hidden: ['contractors/c4'] } });
    for (const [id, why] of [['c2', 'an inactive contractor'], ['nobody', 'an id with no contractor'], ['c4', 'a contractor the rules refuse to show']]) {
      await go(page, `${BASE}#profile/${id}`);
      const v = await profileView(page);
      check(`not found: ${why}`, v.h1 === copy.notFound && v.title.startsWith(copy.notFound) && !v.main.includes('Ltd'), JSON.stringify([v.h1, v.title]));
    }
    await go(page, `${BASE}#profile`);
    const bare = await profileView(page);
    check('#profile without an id still goes to the request form', bare.hash === '#match', bare.hash);
    check('no console errors (not found)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ the reviews cannot be loaded
  for (const [label, options] of [
    ['the query fails', { init: { docs: c1Docs, failQueries: ['reviews'] } }],
    ['the index is missing (failed-precondition)', { init: { docs: c1Docs, failQueries: ['reviews'], queryError: 'failed-precondition' } }],
    ['the visitor\'s clock runs 10 minutes ahead', { init: { docs: c1Docs }, clockAhead: 10 * MINUTE }],
  ]) {
    const { ctx, page } = await open(browser, options);
    await go(page, `${BASE}#profile/c1`);
    const v = await profileView(page);
    check(`reviews not loaded (${label}): the contractor still shows, with the "could not be loaded" line`, v.h1 === 'Maple & Oak Renovations' && v.main.includes('Toronto and Etobicoke') && v.failed && v.reviews.length === 0 && v.rating === null && v.scores.length === 0 && !v.noReviews, JSON.stringify(v).slice(0, 500));
    await ctx.close();
  }

  // ============================================================ asked for again on the next visit
  {
    const { ctx, page } = await open(browser, { init: { docs: c1Docs, failQueries: ['reviews'] } });
    await go(page, `${BASE}#profile/c1`);
    const before = await profileView(page);
    await page.evaluate(() => { window.__fb.failQueries = []; location.hash = '#match'; });
    await settle(page); await page.waitForTimeout(150);
    await page.goBack(); await settle(page); await page.waitForTimeout(150);
    const after = await profileView(page);
    check('reviews that could not be loaded are asked for again on the next visit', before.failed && after.h1 === 'Maple & Oak Renovations' && after.rating === '4.5' && after.reviews.length === 2 && !after.failed, JSON.stringify([before.failed, after.h1, after.rating, after.reviews.length, after.failed]));
    await ctx.close();
  }

  // ============================================================ the Firebase SDK cannot be reached
  {
    const { ctx, page } = await open(browser, { init: { docs: c1Docs }, sdk: false });
    await go(page, `${BASE}#profile/c1`);
    const v = await profileView(page);
    check('no connection to Firebase: says the profile could not be loaded, not that it does not exist', v.profileFailed && v.hash === '#profile/c1' && v.h1 !== copy.notFound && !v.main.includes(copy.liveReviews.loading), JSON.stringify([v.profileFailed, v.hash, v.h1, v.main.slice(0, 200)]));
    await ctx.close();
  }

  // ============================================================ no reviews yet
  {
    const docs = { 'contractors/c5': contractor({ name: 'New Leaf Contracting' }), ...Object.fromEntries([review('j30', 'c5', { visibleFrom: at(NOW + 5 * DAY) })]) };
    const { ctx, page, errors } = await open(browser, { init: { docs } });
    await go(page, `${BASE}#profile/c5`);
    const v = await profileView(page);
    check('no reviews yet: says so, with no average and no scores', v.h1 === 'New Leaf Contracting' && v.noReviews && v.main.includes(copy.liveReviews.noReviews) && v.rating === null && v.scores.length === 0 && v.reviews.length === 0 && !v.failed, JSON.stringify(v).slice(0, 500));
    check('no console errors (no reviews)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ the demo profile is unchanged
  {
    const { ctx, page, errors } = await open(browser);
    await go(page, `${DEMO}#profile/harbour-pine`);
    const head = await page.evaluate(() => ({ h1: document.querySelector('main h1')?.textContent, tabs: [...document.querySelectorAll('.tabs button')].map((b) => b.textContent.trim()), save: document.querySelectorAll('main .save-button').length }));
    await page.locator('.tabs button[data-profile-tab="reviews"]').click();
    await page.waitForTimeout(300);
    const reviews = await page.evaluate(() => [...document.querySelectorAll('.review-list .review')].map((item) => [...item.querySelectorAll('.review-by span')].map((span) => span.textContent)));
    check('demo: the profile still renders with its tabs and save button', head.h1 === 'Harbour & Pine Renovations' && head.tabs.length === 3 && /^Reviews/.test(head.tabs[1]) && head.save === 1, JSON.stringify(head));
    check('demo: its reviews still show the area, service and month', reviews.length === 4 && reviews.every((spans) => spans.length === 3 && spans.every(Boolean)) && reviews[0][0] === 'Riverdale', JSON.stringify(reviews));
    check('no console errors (demo profile)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  await browser.close();
  results.forEach(({ name, ok, detail }) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      ${detail}`}`));
  const passed = results.filter((item) => item.ok).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
