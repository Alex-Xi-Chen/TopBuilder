// Browser checks of the public site's reviews against a fake Firebase
// (firebase-stub.js, served for the three gstatic URLs src/firebase.js loads).
// Usage, with `npm run dev` running:
//   node test/browser/reviews.check.cjs [baseUrl]   (default http://localhost:4173/)
// Prints a PASS or FAIL line per check and exits with 1 if any check fails.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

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
  // Not on the profile: still hidden, a future deadline, a review about c1 as a client, a review of someone else.
  review('j3', 'c1', { authorDisplay: 'Hidden H.', visibleFrom: at(NOW + 3 * DAY) }),
  review('j4', 'c1', { authorDisplay: 'Recent R.', visibleFrom: at(NOW + 3 * MINUTE) }),
  ['reviews/j5_contractor', { ...review('j5', 'c1')[1], side: 'contractor', scores: [5, 5, 5, 5], authorDisplay: 'Client C.' }],
  review('j6', 'c9', { authorDisplay: 'Other O.' }),
  // Malformed (staff edited them by hand): skipped with a console warning.
  review('j7', 'c1', { authorDisplay: 'Broken B.', rating: 6 }),
  review('j8', 'c1', { authorDisplay: 'Short S.', scores: [5, 5, 5, 5] }),
]);

// Account → Reviews. A finished job between homeowner h1 and contractor c1,
// completed three days ago unless `fields` say otherwise.
const job = (id, fields = {}) => [
  `jobs/${id}`,
  {
    homeownerUid: 'h1',
    contractorUid: 'c1',
    contractorName: 'Maple & Oak Renovations',
    homeownerDisplay: 'Alex C.',
    title: 'Kitchen remodel',
    service: 'kitchen',
    completedAt: at(NOW - 3 * DAY),
    ...fields,
  },
];

// The contractor's review of the homeowner for job `jobId`, hidden until the
// end of the review period unless `fields` say otherwise.
const clientReview = (jobId, fields = {}) => [
  `reviews/${jobId}_contractor`,
  {
    jobId,
    side: 'contractor',
    authorUid: 'c1',
    aboutUid: 'h1',
    rating: 4,
    scores: [4, 5, 3, 5],
    text: 'Clear about what they wanted, and paid on the day we finished.',
    service: 'kitchen',
    authorDisplay: 'Maple & Oak Renovations',
    completedAt: at(NOW - 3 * DAY),
    createdAt: at(NOW - 2 * DAY),
    visibleFrom: at(NOW + 11 * DAY),
    ...fields,
  },
];

// The homeowner's review of the contractor for job `jobId`.
const ownReview = (jobId, fields = {}) => [
  `reviews/${jobId}_homeowner`,
  { ...review(jobId, 'c1', { authorUid: 'h1', authorDisplay: 'Alex C.' })[1], ...fields },
];

const homeowner = { uid: 'h1', email: 'alex@example.com', displayName: 'Alex Chen' };
// A review with a link of about 150 characters and two paragraphs: on a phone it must wrap, not widen the page.
const LONG_URL = 'https://photos.example.com/shared/albums/2026/maple-and-oak-kitchen-remodel/before-and-after/IMG_20261203_141522_full_resolution_original.jpg?share=a1b2c3';
const LONG_TEXT = `They took the old kitchen down to the studs and rebuilt it in five weeks.\n\nPhotos of the finished kitchen: ${LONG_URL}`;
// The page fits the device's screen. With a phone's viewport, innerWidth grows with wide content, so it cannot tell.
const fitsScreen = (page) => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, screen: screen.width, fits: document.documentElement.scrollWidth <= screen.width }));
const TEXT30 = 'Tidy work, on time, on budget.';
const FIELDS = ['jobId', 'side', 'authorUid', 'aboutUid', 'rating', 'scores', 'text', 'service', 'authorDisplay', 'completedAt', 'createdAt', 'visibleFrom'];

// ----------------------------------------------------------------- browser

// `sdk: false` plays a visitor who cannot reach the Firebase SDK at all.
// `sendTimeout` cuts the forms' 15-second wait for a write (SEND_TIMEOUT) to that many
// milliseconds, so a slow connection (the stub's writeDelay) can be played quickly.
// `checkEvery` cuts an open profile's 10-minute count check (PROFILE_CHECK_MS) to that
// many milliseconds of real time, for checks that need the real clock (a fast device clock),
// and counts in window.__checks how many such checks have started.
// `device` opens the page with that Playwright device (or `{ viewport }`) in place of the two usual sizes.
async function open(browser, { init = {}, phone = false, device = null, motion = false, clockAhead = 0, sdk = true, sendTimeout = 0, checkEvery = 0 } = {}) {
  const reducedMotion = motion ? 'no-preference' : 'reduce';
  const ctx = await browser.newContext(device ? { ...device, reducedMotion } : phone ? { ...devices['iPhone 13'], reducedMotion } : { viewport: { width: 1280, height: 860 }, reducedMotion });
  await ctx.route('https://www.gstatic.com/**', (route) => (sdk ? route.fulfill({ status: 200, contentType: 'text/javascript', body: stub }) : route.abort()));
  await ctx.route('**/src/assistant-config.js*', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: 'export const ASSISTANT_SERVICE = "";' }));
  await ctx.addInitScript((value) => { window.__fb = value; }, { user: null, ...init });
  if (clockAhead) await ctx.addInitScript((ms) => { const real = Date.now; Date.now = () => real() + ms; }, clockAhead);
  if (sendTimeout) await ctx.addInitScript((ms) => { const real = window.setTimeout; window.setTimeout = (callback, delay, ...args) => real(callback, delay === 15000 ? ms : delay, ...args); }, sendTimeout);
  if (checkEvery) await ctx.addInitScript((ms) => {
    const real = window.setTimeout;
    const counted = (callback) => (...args) => { window.__checks = (window.__checks || 0) + 1; return callback(...args); };
    window.setTimeout = (callback, delay, ...args) => (delay === 600000 ? real(counted(callback), ms, ...args) : real(callback, delay, ...args));
  }, checkEvery);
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

// The parts the assistant button keeps clear: the home page's first buttons,
// the labels of its drawing and its row of services, and a 3D tour's viewer.
// The site marks them with data-keep-clear; the checks find them by this list,
// not by those marks, so that a page that marks more or less than these shows.
const KEEP_CLEAR = '.hero .actions, .hero-figure .zone-tag, .hero .schedule, .tour-stage';

// What the assistant button in the corner covers on the screen now: the links,
// buttons, fields and labels under it, and the text. It is round on a phone and
// a pill elsewhere, and is measured by that shape, not by its box. `mark` tags
// the controls under it with data-under-launcher; `focused` says whether the
// focused element is one of them; `within` looks only inside the elements that
// selector finds, and with `boxes` counts their own boxes too (the drawing's
// labels). It waits for the assistant to draw its button (it loads after the
// page): `present` says it did, `shown` that it can be seen (it is not stepped
// aside, which makes it transparent), and `nothingNear` that it is drawn and
// that, by the button's own rule with 3px to spare, nothing it keeps clear is
// under it, where it must be shown. The rule: a part in its column within 8px
// of it; on a phone (680px wide or less), also a gap of less than 300px between
// two such parts.
const underLauncher = async (page, { mark = false, within = null, boxes = false } = {}) => {
  await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
  return page.evaluate(measureLauncher, { mark, within, boxes, keep: KEEP_CLEAR });
};
const measureLauncher = ({ mark = false, within = null, boxes = false, keep }) => {
  const launcher = document.querySelector('.assistant-launcher');
  const drawn = Boolean(launcher && launcher.getClientRects().length);
  let nothingNear = false;
  if (drawn) {
    const room = 8 + 3;
    const stacked = matchMedia('(max-width: 680px)').matches ? 300 + 3 : 0;
    const at = launcher.getBoundingClientRect();
    const spans = [];
    [...document.querySelectorAll(keep)]
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => (rect.width || rect.height) && rect.right > at.left - room && rect.left < at.right + room)
      .sort((a, b) => a.top - b.top)
      .forEach((rect) => {
        const last = spans[spans.length - 1];
        if (last && rect.top - last.bottom < stacked) last.bottom = Math.max(last.bottom, rect.bottom);
        else spans.push({ top: rect.top, bottom: rect.bottom });
      });
    nothingNear = !spans.some((span) => span.bottom > at.top - room && span.top < at.bottom + room);
  }
  const look = drawn ? getComputedStyle(launcher) : null;
  if (!drawn || look.visibility === 'hidden' || Number(look.opacity) === 0) return { present: Boolean(launcher), shown: false, hits: [], focused: false, nothingNear };
  const box = launcher.getBoundingClientRect();
  const radius = Math.min(box.width, box.height) / 2;
  const left = box.left + radius;
  const right = box.right - radius;
  const middle = box.top + box.height / 2;
  const inside = (x, y) => (x - Math.max(left, Math.min(right, x))) ** 2 + (y - middle) ** 2 <= radius ** 2;
  const covers = (rect) => {
    for (let x = Math.max(rect.left, box.left) + 0.5; x < Math.min(rect.right, box.right); x += 2) {
      for (let y = Math.max(rect.top, box.top) + 0.5; y < Math.min(rect.bottom, box.bottom); y += 2) if (inside(x, y)) return true;
    }
    return false;
  };
  const apart = (element) => element.closest('#assistant-root, #toast-root');
  const seen = (element) => { const style = getComputedStyle(element); return style.visibility !== 'hidden' && Number(style.opacity) > 0; };
  const say = (text) => text.trim().replace(/\s+/g, ' ').slice(0, 60);
  const hits = [];
  let focused = false;
  const scopes = within ? [...document.querySelectorAll(within)] : [document.body];
  for (const element of scopes.flatMap((scope) => [...scope.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, label, [tabindex]:not([tabindex="-1"])')])) {
    if (apart(element) || !seen(element) || ![...element.getClientRects()].some(covers)) continue;
    hits.push(`${element.tagName.toLowerCase()} "${say(element.innerText || element.value || element.getAttribute('aria-label') || '')}"`);
    if (mark && element.matches('a[href], button, input, select, textarea, summary')) element.dataset.underLauncher = '';
    if (element === document.activeElement) focused = true;
  }
  if (boxes) for (const scope of scopes) if (seen(scope) && [...scope.getClientRects()].some(covers)) hits.push(`box "${say(scope.textContent)}"`);
  for (const scope of scopes) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || apart(node.parentElement) || !seen(node.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      if ([...range.getClientRects()].some(covers)) hits.push(`text "${say(node.textContent)}"`);
    }
  }
  return { present: true, shown: true, hits, focused, nothingNear };
};

// Waits until the page has drawn what a scroll or a change leads to, and the
// observers it set off have run.
const frames = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));

// An init script that looks at every frame just before it is painted, and lists
// in window.__overClear each frame where the assistant button can be seen while
// a part it must keep clear (`keep`, KEEP_CLEAR) is under it (their boxes
// overlap), unless it has the keyboard focus. It counts the frames in
// window.__frames, those with the button drawn in window.__drawn, and those in
// which it is partly seen (fading in) in window.__fading. A ResizeObserver's callback runs after
// layout and before paint; a 1px element that changes width in every animation
// frame makes it run in each one. Add it with page.addInitScript(watchFrames, KEEP_CLEAR).
const watchFrames = (keep) => {
  window.__overClear = [];
  window.__frames = 0;
  window.__drawn = 0;
  window.__fading = 0;
  const tick = document.createElement('div');
  tick.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  // Init scripts run before the page has an element; this one starts once it has
  // a body (long before the assistant draws its button).
  const start = () => {
    if (!document.body) return false;
    document.documentElement.append(tick);
    return true;
  };
  if (!start()) new MutationObserver((records, observer) => { if (start()) observer.disconnect(); }).observe(document, { childList: true, subtree: true });
  new ResizeObserver(() => {
    window.__frames += 1;
    const launcher = document.querySelector('.assistant-launcher');
    if (!launcher || !launcher.getClientRects().length) return;
    window.__drawn += 1;
    const look = getComputedStyle(launcher);
    if (Number(look.opacity) > 0 && Number(look.opacity) < 1) window.__fading += 1;
    if (launcher.matches(':focus-visible') || look.visibility === 'hidden' || Number(look.opacity) === 0) return;
    const box = launcher.getBoundingClientRect();
    const over = [...document.querySelectorAll(keep)].filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width && rect.height && rect.right > box.left && rect.left < box.right && rect.bottom > box.top && rect.top < box.bottom;
    });
    if (over.length) window.__overClear.push(`frame ${window.__frames} at ${Math.round(scrollY)}px, opacity ${look.opacity}: ${over.map((element) => element.getAttribute('class')).join(', ')}`);
  }).observe(tick);
  let wide = false;
  const flip = () => {
    wide = !wide;
    tick.style.width = wide ? '2px' : '1px';
    requestAnimationFrame(flip);
  };
  requestAnimationFrame(flip);
};

// Scrolls the page slowly, 4px a frame, from one height to another, and waits
// for the last frame. Each step is made in the frame (in a requestAnimationFrame
// callback, as a script would scroll): the page answers it in the next frame, so
// the button's 8px of room must take it. Returns the number of steps.
const slowScroll = (page, from, to) => page.evaluate(([from, to]) => new Promise((resolve) => {
  const way = from < to ? 4 : -4;
  let y = from;
  let steps = 0;
  window.scrollTo(0, y);
  const step = () => {
    y = way > 0 ? Math.min(to, y + way) : Math.max(to, y + way);
    steps += 1;
    window.scrollTo(0, y);
    if (y !== to) requestAnimationFrame(step);
    else requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => resolve(steps), 0)));
  };
  requestAnimationFrame(step);
}), [from, to]);

// Scrolls the page `step` px a frame, as a visitor's swipe or wheel comes in:
// each step between two frames (in a task after one is painted), so that the
// next frame shows it together with the page's answer to it. Returns the number of steps.
const swipe = (page, from, to, step) => page.evaluate(([from, to, step]) => new Promise((resolve) => {
  const way = from < to ? step : -step;
  let y = from;
  let steps = 0;
  window.scrollTo(0, y);
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    y = way > 0 ? Math.min(to, y + way) : Math.max(to, y + way);
    steps += 1;
    window.scrollTo(0, y);
    if (y !== to) requestAnimationFrame(() => channel.port2.postMessage(0));
    else requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { channel.port1.close(); resolve(steps); }, 0)));
  };
  requestAnimationFrame(() => requestAnimationFrame(() => channel.port2.postMessage(0)));
}), [from, to, step]);

// Reads a PNG as Chromium's screencast sends it (8 bits a channel, RGB or RGBA,
// not interlaced): its width, its height, and the colour of a pixel.
const readPng = (buffer) => {
  let at = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const data = [];
  while (at < buffer.length) {
    const length = buffer.readUInt32BE(at);
    const kind = buffer.toString('ascii', at + 4, at + 8);
    const chunk = buffer.subarray(at + 8, at + 8 + length);
    if (kind === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[chunk[9]] || 0;
      if (chunk[8] !== 8 || chunk[12] !== 0 || !channels) throw new Error('a PNG this reader does not read');
    }
    if (kind === 'IDAT') data.push(chunk);
    at += length + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? out[y * stride + x - channels] : 0;
      const up = y ? out[(y - 1) * stride + x] : 0;
      const corner = x >= channels && y ? out[(y - 1) * stride + x - channels] : 0;
      let value = raw[y * (stride + 1) + 1 + x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const guess = left + up - corner;
        const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
        value += a <= b && a <= c ? left : b <= c ? up : corner;
      }
      out[y * stride + x] = value & 255;
    }
  }
  return { width, height, pixel: (x, y) => [...out.subarray((y * width + x) * channels, (y * width + x) * channels + 3)] };
};

// Records the frames the browser draws, as it draws them (a screencast): also
// those of a visitor's wheel or swipe that it shows before the page has
// answered. Each has the page's scroll offset in it. `shots` is the list so far
// (empty it between passes); `stop()` ends the recording.
const record = async (page) => {
  const cdp = await page.context().newCDPSession(page);
  const shots = [];
  cdp.on('Page.screencastFrame', (frame) => {
    shots.push({ data: frame.data, y: frame.metadata.scrollOffsetY, width: frame.metadata.deviceWidth, top: frame.metadata.offsetTop });
    cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  return { cdp, shots, stop: () => cdp.send('Page.stopScreencast').catch(() => {}) };
};

// Paints the assistant button magenta, so that a recorded frame shows whether
// it is drawn (an init script).
const paintLauncher = () => {
  const style = document.createElement('style');
  style.textContent = '.assistant-launcher { background: #f0f !important; border-color: #f0f !important; box-shadow: none !important; }';
  const add = () => (document.head ? document.head.append(style) : setTimeout(add, 5));
  add();
};

// Whether a recorded frame shows the button, painted magenta, in its box (`box`,
// in the page's pixels): more than a few of a grid of points inside it are magenta.
const drawnIn = (shot, box) => {
  const png = readPng(Buffer.from(shot.data, 'base64'));
  const scale = png.width / shot.width;
  let all = 0;
  let magenta = 0;
  for (let x = Math.ceil(box.left + 4); x < box.right - 4; x += 3) {
    for (let y = Math.ceil(box.top + 4); y < box.bottom - 4; y += 3) {
      const [r, g, b] = png.pixel(Math.floor(x * scale), Math.floor((y + shot.top) * scale));
      all += 1;
      if (r > 150 && g < 120 && b > 150) magenta += 1;
    }
  }
  return magenta / all > 0.15;
};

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
    ratingSr: document.querySelector('main .big-rating .sr-only')?.textContent.trim() ?? null,
    listHeading: (() => { const list = document.querySelector('main .review-list'); const heading = list?.previousElementSibling; return heading?.tagName === 'H2' ? heading.textContent.trim() : null; })(),
    tabs: document.querySelectorAll('main .tabs').length,
    save: document.querySelectorAll('main .save-button').length,
    noReviews: main.includes(live.noReviews),
    failed: text('main .reviews-total .notice') === live.reviewsFailed,
    profileFailed: main.includes(live.failed),
  };
}, live);

// A string from content.js that takes arguments ("reviews.completed", say),
// made in the page. `{ ms }` arguments become dates written as the site writes them.
const say = (page, key, ...args) => page.evaluate(async ({ key, args }) => {
  const { copy } = await import(new URL('src/content.js', location.href).href);
  const day = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
  const make = key.split('.').reduce((value, part) => value?.[part], copy);
  return typeof make === 'function' ? make(...args.map((arg) => (arg && typeof arg === 'object' ? day.format(new Date(arg.ms)) : arg))) : null;
}, { key, args });

// Opens Account → Reviews and waits until it has loaded.
async function openReviews(page) {
  await go(page, `${BASE}#account`);
  await page.waitForSelector('[data-account-tab]', { timeout: 5000 }).catch(() => {});
  await press(page, '[data-account-tab="reviews"]');
  await settle(page);
  await page.waitForTimeout(150);
}

const reviewsView = (page) => page.evaluate(() => {
  const panel = document.querySelector('.account-content');
  return {
    tabs: [...document.querySelectorAll('[data-account-tab]')].map((button) => button.textContent.trim()),
    text: panel?.innerText || '',
    titles: [...document.querySelectorAll('.account-content .sub-title')].map((title) => title.textContent.trim()),
    cards: [...document.querySelectorAll('.account-content .review-pairs > li')].map((card) => ({
      id: card.id,
      pair: card.classList.contains('review-pair'),
      text: card.innerText,
      start: card.querySelector('[data-review-start]')?.textContent.trim() || null,
      links: [...card.querySelectorAll('a[href^="#profile/"]')].map((link) => link.getAttribute('href')),
    })),
    profileLinks: [...document.querySelectorAll('.account-content a[href^="#profile/"]')].map((link) => [link.getAttribute('href'), link.textContent.trim()]),
    rating: document.querySelector('.account-content .client-rating .big-rating b')?.textContent ?? null,
    ratingText: document.querySelector('.account-content .client-rating')?.innerText ?? null,
    ratingLabels: [...document.querySelectorAll('.account-content .client-rating .score-list dt')].map((label) => label.textContent),
    ratingScores: [...document.querySelectorAll('.account-content .client-rating .score-list b')].map((score) => score.textContent),
    focus: document.activeElement?.id || document.activeElement?.name || null,
  };
});

const formView = (page) => page.evaluate(() => ({
  labels: [...document.querySelectorAll('form[data-form="review"] .score-input .label')].map((label) => label.textContent),
  errors: ['#review-rating-error', '#review-scores-error', '#review-text-error'].map((id) => document.querySelector(id)?.textContent.trim() || null),
  text: document.querySelector('form[data-form="review"] textarea')?.value ?? null,
  focus: document.activeElement?.name || null,
}));

// The website's review forms have no check box for the Terms: a line says that
// sending a review agrees to them, with a link that opens them in a new tab.
const TERMS_LINE = 'By sending your review you agree to the Terms, including the rules for reviews.';
const termsLine = (page) => page.evaluate(() => {
  const form = document.querySelector('form[data-form="review"]');
  const link = form?.querySelector('a[href="#terms"]');
  return { text: form?.innerText.replace(/\s+/g, ' ') || '', label: link?.textContent.trim() || null, target: link?.target || null };
});

// Overall rating, then one score per area, then the text.
async function fillReview(page, { rating, scores, text }) {
  const form = page.locator('form[data-form="review"]');
  if (!(await form.count())) return;
  await form.locator('.star-input').first().locator('.star').nth(rating - 1).click();
  for (const [index, score] of scores.entries()) await form.locator('.score-input').nth(index).locator('.star').nth(score - 1).click();
  await form.locator('textarea').fill(text);
}

// Clicks, or does nothing if the control is not there (the check then fails on what it finds).
const press = (page, selector) => page.locator(selector).first().click({ timeout: 2000 }).catch(() => {});
const submitReview = (page) => press(page, 'form[data-form="review"] [type="submit"]');
const stored = (page, path) => page.evaluate((path) => window.__fb.docs[path] ?? null, path);
const reviewWrites = (page) => page.evaluate(() => (window.__fb.log || []).filter((entry) => entry.path?.startsWith('reviews/')));
// "set reviews/j1_homeowner", "update reviews/j1_contractor (refused)", ... in the order sent.
const writeList = (writes) => writes.map((write) => `${write.op} ${write.path}${write.refused ? ' (refused)' : ''}`).join(', ');
const PUBLISH_PUBLIC = '{"visibleFrom":{"__serverTimestamp":true},"paired":true}';
const PUBLISH = '{"visibleFrom":{"__serverTimestamp":true}}';
const toastText = (page) => page.locator('#toast-root .toast').textContent({ timeout: 2500 }).catch(() => null);
// True once the toast says `text` (a later toast replaces an earlier one), within `timeout` ms.
const waitForToast = (page, text, timeout = 5000) => page.waitForFunction((text) => document.querySelector('#toast-root .toast')?.textContent === text, text, { timeout }).then(() => true, () => false);
// Waits for the review to be stored and the tab to show it again.
const waitForReload = (page, path) => page.waitForFunction((path) => window.__fb.docs[path] && !document.querySelector('main .loading') && !document.querySelector('form[data-form="review"]'), path, { timeout: 8000 }).then(() => page.waitForTimeout(200)).catch(() => {});

(async () => {
  const browser = await chromium.launch();
  copy = await (async () => {
    const { ctx, page } = await open(browser);
    await go(page, BASE);
    const strings = await page.evaluate(async () => {
      const { copy } = await import(new URL('src/content.js', location.href).href);
      return { liveReviews: copy.liveReviews || {}, reviews: copy.reviews, errors: copy.errors, notFound: copy.notFound.title, count2: copy.liveReviews?.reviewCount?.(2) ?? null, assistantLauncher: copy.assistant.launcher };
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
    check('profile: hidden, future, client and other contractors\' reviews are not listed', !/Hidden H\.|Recent R\.|Client C\.|Other O\./.test(v.main), v.main);
    check('profile: malformed reviews are skipped with a console warning', !/Broken B\.|Short S\./.test(v.main) && warnings.some((text) => text.includes('j7_homeowner')) && warnings.some((text) => text.includes('j8_homeowner')), warnings.join(' | '));
    check('profile: a "Send a request" link goes to the request form, no save button, no tabs', v.request === copy.liveReviews.request && v.save === 0 && v.tabs === 0, JSON.stringify([v.request, v.save, v.tabs]));
    check('profile: next to it, requests go to TopBuilder and can name this contractor', v.main.includes(await say(page, 'liveReviews.requestNote', 'Maple & Oak Renovations')), v.main.slice(0, 600));
    check('profile: a "Reviews" heading above the list, and the average is read as out of 5', v.listHeading === copy.liveReviews.reviewsTitle && /out of 5/.test(v.ratingSr || ''), JSON.stringify([v.listHeading, v.ratingSr]));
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
    const docs = { ...c1Docs, ...Object.fromEntries([review('j9', 'c1', { daysAgo: 2, authorDisplay: 'Lee W.', text: LONG_TEXT })]) };
    const { ctx, page, errors } = await open(browser, { init: { docs }, phone: true });
    await go(page, `${BASE}#profile/c1`);
    const fit = await fitsScreen(page);
    const shown = await page.evaluate(() => ({ h1: document.querySelector('main h1')?.textContent, texts: [...document.querySelectorAll('main .review-text')].map((item) => item.innerText) }));
    const long = shown.texts.find((text) => text.includes('photos.example.com')) || '';
    check('phone: the profile fits the screen, with a review holding a 150-character link', fit.fits && fit.screen === 390 && shown.h1 === 'Maple & Oak Renovations' && long.includes(LONG_URL) && LONG_URL.length >= 145, JSON.stringify([fit, shown.h1, LONG_URL.length]));
    check('phone: a review\'s paragraphs stay apart', /five weeks\.\n+Photos/.test(long), JSON.stringify(long));
    check('no console errors (phone profile)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ text is shown as text
  {
    const xss = '<img src=x onerror="window.__xss=1">';
    const docs = Object.fromEntries([
      ['contractors/c3', contractor({ name: '<i>Plain</i> Text Builders', intro: '<b>Bold</b> claims <img src=x onerror="window.__xss=2">' })],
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
    check('the name, the intro and the display name with HTML are shown as text, in the request note too', v.main.includes('<b>Bold</b> claims') && v.main.includes('<i>Eve</i> E.') && v.main.includes(await say(page, 'liveReviews.requestNote', '<i>Plain</i> Text Builders')) && v.italic === 0, JSON.stringify(v).slice(0, 400));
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

  // ============================================================ the profile's meta description, and a contractor without a name
  {
    const FIRST = 'We are a family firm of carpenters and tilers that has rebuilt kitchens, bathrooms and basements in older Toronto houses since 2012, working room by room so that families can stay at home while we work.';
    const typed = FIRST.replace('family firm', 'family  firm').replace('since 2012,', 'since\t2012,');
    const docs = {
      ...c1Docs,
      'contractors/d1': contractor({ name: 'Long Story Builders', intro: `\n${typed}\n\nWe also take on small additions.\nAsk us about permits.` }),
      'contractors/d2': contractor({ name: 'Quiet Co', intro: '' }),
      'contractors/d3': contractor({ name: 'Blank Lines Inc', intro: ' \n \n ' }),
      'contractors/n1': contractor({ name: '' }),
      'contractors/n2': contractor({ name: '  \n ' }),
      'contractors/n3': contractor({ name: undefined }),
    };
    const { ctx, page, errors, warnings } = await open(browser, { init: { docs } });
    const description = () => page.evaluate(() => document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null);
    await go(page, `${BASE}#profile/d1`);
    const long = await description();
    const shown = await profileView(page);
    check('profile description: the first paragraph of a long intro, spaces collapsed, cut after a whole word with "…", at most 160 characters', long === 'We are a family firm of carpenters and tilers that has rebuilt kitchens, bathrooms and basements in older Toronto houses since 2012, working room by room so…' && long.length <= 160 && shown.h1 === 'Long Story Builders' && shown.main.includes('We also take on small additions.'), JSON.stringify([long, long?.length]));
    await go(page, `${BASE}#profile/c1`);
    const short = await description();
    check('profile description: a short intro is used as it is', short === contractor().intro, JSON.stringify(short));
    for (const [id, name, why] of [['d2', 'Quiet Co', 'an empty intro'], ['d3', 'Blank Lines Inc', 'an intro of blank lines']]) {
      await go(page, `${BASE}#profile/${id}`);
      const fallback = await description();
      const expected = await say(page, 'liveReviews.profileDescription', name);
      check(`profile description: ${why} gives a line built from the name`, expected !== null && fallback === expected && fallback.startsWith(name), JSON.stringify([fallback, expected]));
    }
    for (const [id, why] of [['n1', 'an empty name'], ['n2', 'a name of spaces and a line break'], ['n3', 'no name']]) {
      await go(page, `${BASE}#profile/${id}`);
      const v = await profileView(page);
      check(`not found: an active contractor with ${why}, with a console warning for staff`, v.h1 === copy.notFound && v.title.startsWith(copy.notFound) && v.request !== copy.liveReviews.request && warnings.some((text) => text.split(' ').includes(id)), JSON.stringify([v.h1, v.title, v.request, warnings]));
    }
    check('no console errors (description and name)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ a mangled profile link
  {
    // Ids Firestore cannot hold. The SDK's doc() throws for a slash (a leading one
    // would read contractors/c1 instead), and the server refuses a reserved, dot
    // or over-long id. Each is not found, and nothing is read.
    const bad = [
      ['a%2Fb', 'a slash'],
      ['a%2F%2Fb', 'two slashes'],
      ['%2F', 'only a slash'],
      ['%2Fc1', 'a slash before a real id'],
      ['__x__', 'a reserved id'],
      ['.', 'a single dot'],
      ['..', 'two dots'],
      ['x'.repeat(1501), '1,501 characters'],
      [encodeURIComponent('\u00e9'.repeat(751)), '751 characters but 1,502 bytes'],
    ];
    const { ctx, page, errors } = await open(browser, { init: { docs: c1Docs } });
    const gets = () => page.evaluate(() => window.__fb.gets || 0);
    for (const [id, why] of bad) {
      const before = await gets();
      await go(page, `${BASE}#profile/${id}`);
      const v = await profileView(page);
      const read = (await gets()) - before;
      check(`mangled profile link (${why}): the not-found page, with nothing read`, v.h1 === copy.notFound && v.title.startsWith(copy.notFound) && !v.profileFailed && read === 0, JSON.stringify([v.h1, v.title, v.profileFailed, read]));
    }
    await go(page, `${BASE}#profile/c1`);
    const real = await profileView(page);
    check('mangled profile link: a real profile opened next still shows', real.h1 === 'Maple & Oak Renovations' && real.reviews.length === 2, JSON.stringify([real.h1, real.reviews.length]));
    check('no console errors (mangled profile links)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // An id that passes the page's check but that the server refuses as invalid.
    const docs = { 'contractors/c8': contractor({ name: 'Refused Ltd' }) };
    const { ctx, page, errors } = await open(browser, { init: { docs, hidden: ['contractors/c8'], readError: 'invalid-argument' } });
    await go(page, `${BASE}#profile/c8`);
    const v = await profileView(page);
    check('not found: a read refused as invalid-argument, not a connection error', v.h1 === copy.notFound && v.title.startsWith(copy.notFound) && !v.profileFailed && !v.main.includes('Ltd'), JSON.stringify([v.h1, v.title, v.profileFailed]));
    check('no console errors (read refused as invalid-argument)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ the reviews cannot be loaded
  for (const [label, options] of [
    ['the query fails', { init: { docs: c1Docs, failQueries: ['reviews'] } }],
    ['the index is missing (failed-precondition)', { init: { docs: c1Docs, failQueries: ['reviews'], queryError: 'failed-precondition' } }],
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

  // ============================================================ a profile opened again is refreshed after a minute
  {
    const { ctx, page, errors } = await open(browser, { init: { docs: c1Docs } });
    await go(page, `${BASE}#profile/c1`);
    const first = await profileView(page);
    // A timed release that did not involve a second submission.
    await page.evaluate((entry) => { window.__fb.docs[entry[0]] = entry[1]; }, review('j11', 'c1', { daysAgo: 0, authorDisplay: 'New N.', createdAt: at(NOW - 20 * MINUTE), visibleFrom: at(NOW - 10 * MINUTE) }));
    const away = async () => {
      await page.evaluate(() => { location.hash = '#how'; });
      await page.waitForTimeout(150);
      await page.evaluate(() => { location.hash = '#profile/c1'; });
    };
    await away();
    await settle(page); await page.waitForTimeout(150);
    const soon = await profileView(page);
    // A minute and a bit later, on a slow connection.
    await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 61000; window.__fb.readDelay = 700; });
    await away();
    await page.waitForTimeout(200);
    const meanwhile = await profileView(page);
    await page.waitForFunction(() => document.querySelectorAll('main .review').length === 3, null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(150);
    const later = await profileView(page);
    check('profile: opened again within a minute, it shows what it loaded', first.reviews.length === 2 && soon.reviews.length === 2, JSON.stringify([first.reviews.length, soon.reviews.length]));
    check('profile: opened again after a minute, it is loaded again, keeping what it showed until then', meanwhile.h1 === 'Maple & Oak Renovations' && meanwhile.reviews.length === 2 && !meanwhile.main.includes(copy.liveReviews.loading) && later.reviews.length === 3 && later.reviews[0].name === 'New N.', JSON.stringify([meanwhile.h1, meanwhile.reviews.length, later.reviews.map((item) => item.name)]));
    check('no console errors (profile refreshed)', errors.length === 0, errors.join(' | '));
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

  // ============================================================ a service staff typed wrong
  {
    // A review copies its job's service as staff typed it: a typo, a name every
    // JavaScript object has, empty, or missing (undefined is left out of the stored review).
    const odd = ['constructor', 'toString', '__proto__', 'plumbing', '', undefined];
    const docs = { 'contractors/c6': contractor({ name: 'Odd Jobs Ltd' }), ...Object.fromEntries(odd.map((service, i) => review(`jo${i}`, 'c6', { daysAgo: 10 + i, authorDisplay: `Odd ${i}.`, service }))) };
    const { ctx, page, errors } = await open(browser, { init: { docs } });
    await go(page, `${BASE}#profile/c6`);
    const v = await profileView(page);
    check('profile: a review whose service the site does not know shows only its month, with no empty part or function text', v.reviews.length === odd.length && v.reviews.every((item) => item.by.length === 1 && /^[A-Z][a-z]+ \d{4}$/.test(item.by[0])) && !/function|native code|\[object/.test(v.main), JSON.stringify(v.reviews.map((item) => item.by)));
    check('no console errors (unknown service on the profile)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // The same publication reaches the profile whether it is a new homeowner
  // review or the release of one sent earlier. No reload or clock advance.
  for (const first of [true, false]) {
    const docs = { ...c1Docs };
    const [path, posted] = review('just', 'c1', { daysAgo: 0, paired: true, authorDisplay: 'Just In.' });
    if (first) docs[path] = review('just', 'c1', { visibleFrom: at(NOW + DAY), authorDisplay: 'Just In.' })[1];
    const { ctx, page, errors } = await open(browser, { init: { docs }, phone: first, clockAhead: (first ? 10 : -10) * MINUTE });
    await go(page, `${BASE}#profile/c1`);
    const initial = await profileView(page);
    check('live profile: clock skew still shows history and keeps unpaired reviews hidden', !initial.failed && initial.reviews.length === 2 && !initial.main.includes('Just In.'), initial.main);
    await page.evaluate(async ([path, doc]) => {
      window.__fb.docs[path] = doc;
      await window.__fb.notify(path);
      await window.__fb.notify(path);
    }, [path, posted]);
    const live = await profileView(page);
    check(`live profile: homeowner ${first ? 'first' : 'second'} updates once without a timer or reload`, live.reviews.length === 3 && live.reviews[0].name === 'Just In.' && live.rating === '4.7' && !(await page.evaluate(() => window.__fb.counts)), live.main);
    await page.evaluate(async (path) => {
      delete window.__fb.docs[path];
      await window.__fb.notify(path);
    }, path);
    const removed = await profileView(page);
    check('live profile: a removed review leaves the list and the average immediately', removed.reviews.length === 2 && removed.rating === '4.5' && !errors.length, [removed.main, errors]);
    await ctx.close();
  }

  // A one-sided review becomes eligible without a Firestore write. The open
  // profile counts every 10 minutes, a minute behind the clock.
  const TICK = 10 * MINUTE + 1000;
  const reads = (page) => page.evaluate(() => ({ counts: window.__fb.counts || 0, lists: window.__fb.lists || 0, gets: window.__fb.gets || 0, listens: window.__fb.listens || 0 }));
  const shownNames = (page) => page.evaluate(() => [...document.querySelectorAll('main .review .review-by b')].map((b) => b.textContent));
  // Without j4 (released three minutes after NOW): nothing changes on its own.
  const quietDocs = Object.fromEntries(Object.entries(c1Docs).filter(([path]) => path !== 'reviews/j4_homeowner'));
  {
    const docs = { ...quietDocs, ...Object.fromEntries([review('j4', 'c1', { authorDisplay: 'Recent R.', visibleFrom: at(NOW + 13 * MINUTE) })]) };
    const { ctx, page, errors } = await open(browser, { init: { docs } });
    await page.clock.install({ time: new Date(NOW) });
    await go(page, `${BASE}#profile/c1`);
    const firstCard = await page.locator('main .review').first().elementHandle();
    await page.clock.fastForward(9 * MINUTE);
    const none = await reads(page);
    await page.clock.fastForward(MINUTE + 1000);
    const early = await profileView(page);
    const first = await reads(page);
    check('open profile: nothing is checked for 10 minutes; then the index is checked without a redraw or early disclosure', none.counts === 0 && first.counts > 0 && first.counts <= 2 && await firstCard.evaluate((el) => el.isConnected) && early.reviews.length === 2, JSON.stringify([none, first, early.reviews.length]));
    await page.clock.fastForward(TICK);
    const later = await profileView(page);
    check('open profile: automatically adds the newly eligible review, updates the average and keeps private reviews out', later.reviews.length === 3 && later.rating === '4.7' && later.main.includes('Recent R.') && !/Hidden H\.|Client C\.|Other O\./.test(later.main), later.main);
    await page.evaluate(([path, doc]) => {
      delete window.__fb.docs['reviews/j1_homeowner'];
      window.__fb.docs[path] = doc;
    }, review('j10', 'c1', { authorDisplay: 'New N.', visibleFrom: at(NOW + 25 * MINUTE) }));
    await page.clock.fastForward(TICK);
    const replaced = await profileView(page);
    check('open profile: one removal plus one release updates the list even when the count stays the same', replaced.reviews.length === 3 && replaced.main.includes('New N.') && !replaced.main.includes('Alex C.'), replaced.main);
    await page.evaluate(() => { location.hash = '#how'; });
    await page.waitForSelector('#how-reviews');
    const count = await page.evaluate(() => window.__fb.counts);
    await page.clock.fastForward(TICK);
    check('open profile: stops checking and listening once the visitor leaves', count === await page.evaluate(() => window.__fb.counts) && !(await page.evaluate(() => window.__fb.watches.size)) && !errors.length, errors);
    await ctx.close();
  }

  // A device clock that runs a little fast, or jumps ahead while the profile is open:
  // the count check still works (a minute behind, and corrected by the site's Date header
  // when refused), and a review released at its deadline appears.
  for (const [label, clockAhead, jump] of [['a clock 400 ms fast', 400, 0], ['a clock that jumps 2 minutes ahead after the load', 0, 2 * MINUTE]]) {
    const { ctx, page, errors, warnings } = await open(browser, { init: { docs: quietDocs, readDelay: 700 }, clockAhead, checkEvery: 1000 });
    await go(page, `${BASE}#profile/c1`);
    await page.evaluate((jump) => {
      window.__fb.readDelay = 0;
      if (jump) { const real = Date.now; Date.now = () => real() + jump; }
    }, jump);
    const released = Date.now() - 2 * MINUTE;
    await page.evaluate(([path, doc]) => { window.__fb.docs[path] = doc; }, review('jt', 'c1', { authorDisplay: 'Timed T.', createdAt: at(released - DAY), visibleFrom: at(released) }));
    await page.waitForFunction(() => [...document.querySelectorAll('main .review .review-by b')].some((b) => b.textContent === 'Timed T.'), null, { timeout: 8000 }).catch(() => {});
    const names = await shownNames(page);
    const checks = warnings.filter((text) => text.includes('Could not check'));
    check(`fast clock (${label}): the open profile's count check is not refused and shows a review released at its deadline`, names.includes('Timed T.') && names.length === 3 && checks.length === 0 && (await reads(page)).counts > 0 && !errors.length, JSON.stringify([names, checks.length, errors]));
    await ctx.close();
  }

  // The site's clock is asked for with a HEAD request to the site root (siteTime).
  const SITE = new URL('/', BASE).href;
  const siteAsks = (page) => {
    const asks = [];
    page.on('request', (request) => { if (request.method() === 'HEAD' && request.url() === SITE) asks.push(request.url()); });
    return asks;
  };
  // Plays a device clock set right while the page is open: Date.now() is the real time again.
  const setClockRight = (page) => page.evaluate(() => { Date.now = () => new Date().getTime(); });

  // A device clock 5 minutes fast: the first time list is refused and the offset is
  // taken from the site's Date header. Then the clock is set right while the profile
  // is open, as a time sync does. A review whose cutoff (a minute behind) passes 3
  // seconds later appears at the next check, not 5 minutes late, and never before
  // its cutoff. Once the clock agrees with the site's, the requests to it stop.
  {
    const { ctx, page, errors, warnings } = await open(browser, { init: { docs: quietDocs }, clockAhead: 5 * MINUTE, checkEvery: 1000 });
    const asks = siteAsks(page);
    // Also counted in the page, where a check and its request start in the same task,
    // so they compare exactly with the checks started (window.__checks).
    await page.addInitScript((site) => {
      const real = window.fetch;
      window.fetch = (input, init) => {
        if (init?.method === 'HEAD' && new URL(String(input), location.href).href === site) window.__siteAsks = (window.__siteAsks || 0) + 1;
        return real.call(window, input, init);
      };
    }, SITE);
    const counted = () => page.evaluate(() => ({ checks: window.__checks || 0, asks: window.__siteAsks || 0 }));
    await go(page, `${BASE}#profile/c1`);
    const loaded = await shownNames(page);
    const learned = asks.length;
    const before = await counted();
    await page.waitForTimeout(2500);
    const after = await counted();
    const fastChecks = after.checks - before.checks;
    const fastAsks = after.asks - before.asks;
    await setClockRight(page);
    const visibleFrom = await page.evaluate(([path, doc]) => {
      const at = Date.now() - 57000;
      window.__fb.docs[path] = { ...doc, createdAt: { __ms: at - 86400000 }, visibleFrom: { __ms: at } };
      const seen = () => [...document.querySelectorAll('main .review .review-by b')].some((b) => b.textContent === 'Timed T.');
      new MutationObserver(() => { if (!window.__seenAt && seen()) window.__seenAt = Date.now(); }).observe(document.body, { childList: true, subtree: true });
      return at;
    }, review('jt', 'c1', { authorDisplay: 'Timed T.' }));
    const seenAt = await page.waitForFunction(() => window.__seenAt, null, { timeout: 10000 }).then((handle) => handle.jsonValue()).catch(() => null);
    const names = await shownNames(page);
    const afterRight = asks.length;
    await page.waitForTimeout(2500);
    const settled = asks.length - afterRight;
    const checks = warnings.filter((text) => text.includes('Could not check'));
    check('clock set right while a profile is open: the offset learned from a refused list is in use, measured again at each check (one request each)', loaded.length === 2 && learned === 1 && fastChecks >= 1 && fastAsks === fastChecks, JSON.stringify([loaded, learned, fastChecks, fastAsks]));
    check('clock set right while a profile is open: a review released just after appears at the next check, not only after a reload, and not before its cutoff', seenAt !== null && seenAt - visibleFrom >= 60000 && names.includes('Timed T.') && names.length === 3, JSON.stringify([seenAt && seenAt - visibleFrom, names]));
    check('clock set right while a profile is open: once it agrees with the site, the page stops asking the site for the time', seenAt !== null && settled === 0 && checks.length === 0 && !errors.length, JSON.stringify([settled, checks, errors]));
    await ctx.close();
  }

  // The same correction, then another profile is opened before any check: its list
  // uses the clock as it is now, not the offset learned before.
  {
    const docs = { ...quietDocs, 'contractors/c2': contractor({ name: 'Birch Line Builders' }) };
    const { ctx, page, errors } = await open(browser, { init: { docs }, clockAhead: 5 * MINUTE });
    const asks = siteAsks(page);
    await go(page, `${BASE}#profile/c1`);
    const learned = asks.length;
    await setClockRight(page);
    await page.evaluate(([path, doc]) => {
      const at = Date.now() - 2 * 60000;
      window.__fb.docs[path] = { ...doc, createdAt: { __ms: at - 86400000 }, visibleFrom: { __ms: at } };
    }, review('jb', 'c2', { authorDisplay: 'Timed B.' }));
    await go(page, `${BASE}#profile/c2`);
    const v = await profileView(page);
    check('clock set right, then another profile opened: its list uses the current clock and shows a review released two minutes ago', learned === 1 && v.h1 === 'Birch Line Builders' && v.reviews.length === 1 && v.reviews[0].name === 'Timed B.' && asks.length === 2 && !errors.length, JSON.stringify([learned, v.h1, v.reviews.map((item) => item.name), asks.length, errors]));
    await ctx.close();
  }

  // While the offset is in use, each check and each load asks the site for the time
  // before it sets its cutoff. A request that never answers is given up after 5
  // seconds (siteTime): the checks go on, and another profile still opens with its
  // reviews, by the offset as it was. Also without AbortSignal.timeout (older browsers).
  for (const nativeTimeout of [true, false]) {
    const label = nativeTimeout ? '' : ', without AbortSignal.timeout';
    const docs = { ...quietDocs, 'contractors/c2': contractor({ name: 'Birch Line Builders' }), ...Object.fromEntries([review('jb', 'c2', { authorDisplay: 'Birch B.' })]) };
    const { ctx, page, errors, warnings } = await open(browser, { init: { docs }, clockAhead: 5 * MINUTE, checkEvery: 1000 });
    if (!nativeTimeout) await page.addInitScript(() => { delete AbortSignal.timeout; });
    const asks = siteAsks(page);
    await go(page, `${BASE}#profile/c1`);
    const learned = asks.length;
    // From now on the site takes each request for its time and never answers it.
    await page.route(SITE, (route) => (route.request().method() === 'HEAD' ? undefined : route.fallback()));
    const stalled = await page.evaluate(() => window.__checks || 0);
    // The next check starts only once the one before has counted.
    let started = Date.now();
    const checked = await page.waitForFunction((n) => window.__checks >= n + 2, stalled, { timeout: 15000 }).then(() => Date.now() - started, () => null);
    const chained = await reads(page);
    started = Date.now();
    await page.evaluate(() => { location.hash = '#profile/c2'; });
    const opened = await page.waitForFunction(() => document.querySelector('main h1')?.textContent === 'Birch Line Builders' && !document.querySelector('main .loading') && document.querySelectorAll('main .review').length > 0, null, { timeout: 8000 }).then(() => Date.now() - started, () => null);
    const v = await profileView(page);
    const failed = warnings.filter((text) => text.includes('Could not check'));
    check(`site's clock never answers${label}: the open profile's checks give up on it and go on counting`, learned === 1 && checked !== null && chained.counts > 0 && failed.length === 0, JSON.stringify([learned, checked, chained, failed]));
    check(`site's clock never answers${label}: another profile still opens and lists its reviews`, opened !== null && asks.length > learned + 2 && v.h1 === 'Birch Line Builders' && v.reviews.map((item) => item.name).join() === 'Birch B.' && !v.failed && !errors.length, JSON.stringify([opened, asks.length, v.h1, v.reviews.map((item) => item.name), v.failed, errors]));
    await ctx.close();
  }

  // A device whose clock is right never has a time query refused, so it never asks
  // the site for the time: not at a load, not at a check.
  {
    const docs = { ...quietDocs, 'contractors/c2': contractor({ name: 'Birch Line Builders' }) };
    const { ctx, page, errors } = await open(browser, { init: { docs }, checkEvery: 300 });
    const asks = siteAsks(page);
    await go(page, `${BASE}#profile/c1`);
    await page.waitForFunction(() => (window.__fb.counts || 0) >= 6, null, { timeout: 8000 }).catch(() => {});
    await go(page, `${BASE}#profile/c2`);
    await go(page, `${BASE}#profile/c1`);
    const { counts } = await reads(page);
    check('a device clock that is right: no requests to the site for the time, at loads or checks', counts >= 6 && asks.length === 0 && !errors.length, JSON.stringify([counts, asks.length, errors]));
    await ctx.close();
  }

  // Cost of a profile left open: at most two count queries per 10 minutes, no other
  // reads while nothing changes, none for a paired review the listener has shown,
  // and no checking at all after two hours until the tab is shown again.
  {
    const { ctx, page, errors } = await open(browser, { init: { docs: quietDocs } });
    await page.clock.install({ time: new Date(NOW) });
    await go(page, `${BASE}#profile/c1`);
    const steps = async (n) => { for (let i = 0; i < n; i += 1) { await page.clock.fastForward(TICK); await page.waitForTimeout(30); } };
    const start = await reads(page);
    await steps(3);
    const idle = await reads(page);
    check('open profile, idle for 30 minutes: at most 2 count queries per 10 minutes and no other reads', start.listens === 1 && idle.counts > start.counts && idle.counts - start.counts <= 6 && idle.lists === start.lists && idle.gets === start.gets && idle.listens === start.listens, JSON.stringify([start, idle]));
    await page.evaluate(async ([path, doc]) => { window.__fb.docs[path] = doc; await window.__fb.notify(path); }, review('jp', 'c1', { paired: true, authorDisplay: 'Paired P.', createdAt: at(NOW + 31 * MINUTE), visibleFrom: at(NOW + 31 * MINUTE) }));
    const shown = await shownNames(page);
    await steps(2);
    const paired = await reads(page);
    check('open profile: a paired review the listener showed causes no reload at the next checks', shown[0] === 'Paired P.' && paired.lists === start.lists && paired.gets === start.gets && paired.listens === start.listens && paired.counts - idle.counts <= 4 && (await shownNames(page))[0] === 'Paired P.', JSON.stringify([shown, idle, paired]));
    await steps(9);
    const capped = await reads(page);
    await steps(3);
    const after = await reads(page);
    check('open profile: checks stop after two hours with no change of page or tab', after.counts === capped.counts && capped.counts - start.counts <= 24 && after.lists === start.lists, JSON.stringify([start, capped, after]));
    await page.evaluate(() => {
      for (const hidden of [true, false]) {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange'));
      }
    });
    await page.waitForTimeout(100);
    await steps(1);
    const resumed = await reads(page);
    check('open profile: checking resumes when the tab is shown again', resumed.counts > after.counts && resumed.counts - after.counts <= 4 && !errors.length, JSON.stringify([after, resumed, errors]));
    await ctx.close();
  }

  // The time list is refused (no composite index) while the paired query works:
  // only the "could not be loaded" line, as before the listener existed, and no
  // listener until a later check loads the list.
  {
    const docs = { ...quietDocs, ...Object.fromEntries([review('jp', 'c1', { daysAgo: 1, paired: true, authorDisplay: 'Paired P.', rating: 2, scores: [2, 1, 2, 2, 3] })]) };
    const { ctx, page } = await open(browser, { init: { docs, failTimeQueries: ['list', 'count'], queryError: 'failed-precondition' } });
    await page.clock.install({ time: new Date(NOW) });
    await go(page, `${BASE}#profile/c1`);
    await page.waitForTimeout(100);
    const v = await profileView(page);
    const start = await reads(page);
    check('time list refused, paired query allowed: only the "could not be loaded" line, with no breakdown, no cards and no listener', v.failed && v.rating === null && v.scores.length === 0 && v.reviews.length === 0 && !v.main.includes('Paired P.') && start.listens === 0, JSON.stringify([v.failed, v.rating, v.scores, v.reviews, start]));
    for (let i = 0; i < 2; i += 1) { await page.clock.fastForward(TICK); await page.waitForTimeout(30); }
    const retried = await reads(page);
    const still = await profileView(page);
    check('time list refused: tried again every 10 minutes, still with no listener and no cards', retried.listens === 0 && retried.lists - start.lists === 2 && still.failed && still.reviews.length === 0, JSON.stringify([start, retried]));
    await page.evaluate(() => { window.__fb.failTimeQueries = []; });
    await page.clock.fastForward(TICK);
    await page.waitForTimeout(100);
    const loaded = await profileView(page);
    check('time list refused: once a later check loads it, the reviews and the listener are back', !loaded.failed && loaded.reviews.length === 3 && loaded.main.includes('Paired P.') && (await reads(page)).listens === 1, JSON.stringify([loaded.failed, loaded.reviews.map((item) => item.name)]));
    await ctx.close();
  }

  // A background refresh that fails keeps the profile and its listener; one that
  // succeeds keeps the listener too, with the paired reviews it has shown.
  {
    const { ctx, page } = await open(browser, { init: { docs: quietDocs } });
    await page.clock.install({ time: new Date(NOW) });
    await go(page, `${BASE}#profile/c1`);
    // Published as a pair just now by the server's clock: shown by the listener, later than any time list's cutoff.
    await page.evaluate(async ([path, doc]) => { window.__fb.docs[path] = doc; await window.__fb.notify(path); }, review('jp', 'c1', { paired: true, authorDisplay: 'Paired P.', createdAt: at(NOW + 100 * MINUTE), visibleFrom: at(NOW + 100 * MINUTE) }));
    // Released at its deadline, which the count check notices; the list then fails twice.
    await page.evaluate(([path, doc]) => { window.__fb.docs[path] = doc; window.__fb.failTimeQueries = ['list']; window.__fb.queryError = 'unavailable'; }, review('jt', 'c1', { authorDisplay: 'Timed T.', visibleFrom: at(NOW + 2 * MINUTE) }));
    const start = await reads(page);
    for (let i = 0; i < 2; i += 1) { await page.clock.fastForward(TICK); await page.waitForTimeout(30); }
    const failed = await reads(page);
    const kept = await profileView(page);
    check('a failed background refresh keeps the profile and its listener, with no new subscription', failed.lists - start.lists === 2 && failed.listens === 1 && (await page.evaluate(() => window.__fb.watches.size)) === 1 && !kept.failed && kept.reviews.length === 3 && kept.main.includes('Paired P.'), JSON.stringify([start, failed, kept.failed, kept.reviews.map((item) => item.name)]));
    await page.evaluate(() => { window.__fb.failTimeQueries = []; });
    await page.clock.fastForward(TICK);
    await page.waitForTimeout(100);
    const names = await shownNames(page);
    check('a background refresh that succeeds keeps the listener and the paired review it showed', names.includes('Timed T.') && names.includes('Paired P.') && names.length === 4 && (await reads(page)).listens === 1, JSON.stringify(names));
    await ctx.close();
  }

  // ============================================================ account → reviews: nothing to review yet
  {
    const { ctx, page, errors } = await open(browser, { init: { user: { uid: 'u0', email: 'u0@example.com' } } });
    await openReviews(page);
    const v = await reviewsView(page);
    check('account: the public account has a Reviews tab', v.tabs.join('|') === 'Requests|Reviews|Profile', v.tabs.join('|'));
    check('account reviews, no jobs: says reviews appear after a project, with no profile link and no client rating', v.text.includes(copy.reviews.empty) && v.cards.length === 0 && v.profileLinks.length === 0 && v.ratingText === null, JSON.stringify(v).slice(0, 500));
    check('no console errors (no jobs)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // A contractor whose approval was withdrawn: no contractor view, and their jobs as a contractor are not listed.
    const docs = Object.fromEntries([['contractors/c2', contractor({ active: false })], job('jz', { contractorUid: 'c2', homeownerUid: 'h9' })]);
    const { ctx, page } = await open(browser, { init: { user: { uid: 'c2', email: 'c2@example.com' }, docs } });
    await openReviews(page);
    const v = await reviewsView(page);
    check('account reviews, inactive contractor: the empty state without a contractor view', v.text.includes(copy.reviews.empty) && v.cards.length === 0 && v.profileLinks.length === 0, JSON.stringify(v).slice(0, 500));
    await ctx.close();
  }

  // ============================================================ account → reviews: a homeowner writes the first review
  {
    // Completed three days ago, at a time with nanoseconds: visibleFrom must be exactly 14 days later.
    const completed = { __s: Math.floor((NOW - 3 * DAY) / 1000), __ns: 123456789 };
    const deadline = completed.__s * 1000 + 14 * DAY;
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs: Object.fromEntries([job('j1', { completedAt: completed })]) } });
    await openReviews(page);
    let v = await reviewsView(page);
    const card = v.cards[0] || {};
    check('homeowner: a job waiting for a review shows the deadline and a "Write your review" button', v.cards.length === 1 && card.id === 'review-j1' && card.text.includes('Kitchen remodel') && card.text.includes(await say(page, 'liveReviews.deadline', { ms: deadline })) && card.start === copy.reviews.write && v.titles[0] === copy.reviews.waitingTitle, JSON.stringify(v).slice(0, 600));
    check('homeowner: the card links to the contractor\'s profile; there is no profile of their own', card.links?.join() === '#profile/c1' && v.profileLinks.every(([, label]) => label !== copy.liveReviews.yourProfile), JSON.stringify(v.profileLinks));
    check('homeowner: the client rating card shows, with no rating yet', v.ratingText?.includes(copy.reviews.clientRating) && v.ratingText.includes(copy.liveReviews.clientRatingNone) && v.rating === null, v.ratingText);

    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    let f = await formView(page);
    check('homeowner: the form asks for the overall rating and the five areas, starting at the stars', f.labels.join('|') === copy.reviews.categories.join('|') && f.focus === 'rating', JSON.stringify(f));
    const terms = await termsLine(page);
    check('homeowner: the form says that sending a review agrees to the Terms, which open in a new tab', terms.text.includes(TERMS_LINE) && terms.label === 'Terms' && terms.target === '_blank', JSON.stringify(terms));
    await submitReview(page);
    await page.waitForTimeout(200);
    f = await formView(page);
    check('homeowner: an empty form shows the three errors and sends nothing', f.errors.join('|') === [copy.reviews.errors.rating, copy.reviews.errors.scores, copy.reviews.errors.text].join('|') && (await reviewWrites(page)).length === 0, JSON.stringify(f));
    // The rules cannot check what a text says: a phone number is refused before anything is sent.
    await fillReview(page, { rating: 5, scores: [5, 4, 5, 4, 5], text: 'Tidy and on time. Call me at 416-555-0199 to see it.' });
    await submitReview(page);
    await page.waitForTimeout(200);
    f = await formView(page);
    check('homeowner: a text with a phone number shows the contact error, at the text, and sends nothing', f.errors[0] === null && f.errors[1] === null && f.errors[2] === copy.reviews.errors.contact && f.focus === 'text' && (await reviewWrites(page)).length === 0 && (await stored(page, 'reviews/j1_homeowner')) === null, JSON.stringify(f));

    await fillReview(page, { rating: 5, scores: [5, 4, 5, 4, 5], text: `  ${TEXT30}  ` });
    await submitReview(page);
    await waitForReload(page, 'reviews/j1_homeowner');
    const written = await stored(page, 'reviews/j1_homeowner');
    const writes = await reviewWrites(page);
    check('homeowner: writes reviews/j1_homeowner once, on its own', writes.length === 1 && writes[0].op === 'set' && writes[0].path === 'reviews/j1_homeowner' && !writes[0].refused, JSON.stringify(writes));
    check('homeowner: the review holds exactly the fields the rules ask for', written && Object.keys(written).sort().join() === [...FIELDS].sort().join(), JSON.stringify(written));
    check('homeowner: side, author, subject, rating, five scores and the trimmed text', written?.jobId === 'j1' && written.side === 'homeowner' && written.authorUid === 'h1' && written.aboutUid === 'c1' && written.rating === 5 && JSON.stringify(written.scores) === '[5,4,5,4,5]' && written.text === TEXT30, JSON.stringify(written));
    check('homeowner: service, completion date and display name copied from the job, and no title (reviews are public)', written?.service === 'kitchen' && JSON.stringify(written.completedAt) === JSON.stringify(completed) && written.authorDisplay === 'Alex C.' && !('title' in written), JSON.stringify(written));
    check('homeowner: hidden until the end of the review period (completion + 14 days to the nanosecond), created at write time', JSON.stringify(written?.visibleFrom) === JSON.stringify({ __s: completed.__s + 14 * 86400, __ns: completed.__ns }) && writes[0]?.data?.createdAt?.__serverTimestamp === true, JSON.stringify(written?.visibleFrom));
    v = await reviewsView(page);
    const sent = v.cards[0] || {};
    check('homeowner: the card then says the review is in and when it is published, and shows it', v.cards.length === 1 && sent.text.includes(await say(page, 'liveReviews.sent', 'Maple & Oak Renovations', { ms: deadline })) && sent.text.includes(TEXT30) && !sent.start && !sent.pair, JSON.stringify(v).slice(0, 600));
    check('homeowner: the focus moves to the card', v.focus === 'review-j1', v.focus);
    check('no console errors (homeowner, first review)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: the contractor has already reviewed the homeowner
  {
    const docs = Object.fromEntries([job('j1'), clientReview('j1')]);
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs } });
    await openReviews(page);
    let v = await reviewsView(page);
    check('homeowner: the card says the contractor has already reviewed you, without showing it', v.cards.length === 1 && v.cards[0].text.includes(await say(page, 'liveReviews.theyWroteHidden', 'Maple & Oak Renovations', { ms: NOW + 11 * DAY })) && !v.text.includes('paid on the day'), JSON.stringify(v).slice(0, 600));
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 4, scores: [4, 4, 5, 3, 4], text: TEXT30 });
    const before = Date.now();
    await submitReview(page);
    await waitForReload(page, 'reviews/j1_homeowner');
    const writes = await reviewWrites(page);
    check('homeowner second: sets j1_homeowner on its own, then updates only visibleFrom of j1_contractor', writeList(writes) === 'set reviews/j1_homeowner, update reviews/j1_contractor' && writes[0].data.visibleFrom?.__serverTimestamp === true && JSON.stringify(writes[1].data) === PUBLISH, JSON.stringify(writes));
    const mine = await stored(page, 'reviews/j1_homeowner');
    const theirs = await stored(page, 'reviews/j1_contractor');
    check('homeowner second: both reviews visible from the time of writing', mine?.visibleFrom?.__ms >= before - 1000 && mine.visibleFrom.__ms <= Date.now() && theirs?.visibleFrom?.__ms >= mine.visibleFrom.__ms && theirs.visibleFrom.__ms <= Date.now() && mine.paired === true && Object.keys(mine).sort().join() === [...FIELDS, 'paired'].sort().join(), JSON.stringify([mine?.visibleFrom, theirs?.visibleFrom]));
    v = await reviewsView(page);
    const pair = v.cards[0] || {};
    check('homeowner second: the published pair shows both texts', v.cards.length === 1 && pair.pair && pair.text.includes(TEXT30) && pair.text.includes('paid on the day we finished') && v.titles.includes(copy.reviews.publishedTitle) && pair.text.includes(await say(page, 'reviews.theyWrote', 'Maple & Oak Renovations')), JSON.stringify(v).slice(0, 600));
    check('homeowner second: the card says the review reaches the contractor\'s profile as soon as it is published', pair.text.includes(copy.liveReviews.onProfile), pair.text);
    check('homeowner second: the client rating now comes from that review', v.rating === '4.0' && v.ratingScores.join() === '4.0,5.0,3.0,5.0', JSON.stringify([v.rating, v.ratingScores]));
    check('no console errors (homeowner, second review)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: both send within seconds
  for (const failWrites of [1, 2]) {
    const { ctx, page } = await open(browser, { init: { user: homeowner, docs: Object.fromEntries([job('j1')]) } });
    await openReviews(page);
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 5, scores: [5, 5, 5, 5, 5], text: TEXT30 });
    // The contractor's review lands first, so the rules refuse a review that waits for the deadline.
    await page.evaluate(({ failWrites, other }) => Object.assign(window.__fb, { failWrites, meanwhile: { 'reviews/j1_contractor': other } }), { failWrites, other: clientReview('j1')[1] });
    await submitReview(page);
    if (failWrites === 1) {
      await waitForReload(page, 'reviews/j1_homeowner');
      const writes = await reviewWrites(page);
      const v = await reviewsView(page);
      check('race: a refused write is checked again, sent once more as the second review, then publishes the other', writeList(writes) === 'set reviews/j1_homeowner (refused), set reviews/j1_homeowner, update reviews/j1_contractor' && writes[1].data.visibleFrom?.__serverTimestamp === true, JSON.stringify(writes));
      check('race: both reviews end up published', v.cards[0]?.pair && v.cards[0].text.includes(TEXT30) && v.cards[0].text.includes('paid on the day we finished'), JSON.stringify(v).slice(0, 600));
    } else {
      const toast = await toastText(page);
      await page.waitForTimeout(200);
      const f = await formView(page);
      const writes = await reviewWrites(page);
      check('race: refused twice, it says the review could not be accepted (not a connection error) and keeps what was typed', toast === copy.liveReviews.refused && f.text === TEXT30 && writes.length === 2 && writes.every((write) => write.refused) && !(await stored(page, 'reviews/j1_homeowner')), JSON.stringify([toast, f.text, writes.length]));
    }
    await ctx.close();
  }

  // ============================================================ account → reviews: a slow connection
  // The form stops waiting after 2 seconds (SEND_TIMEOUT, cut down by `sendTimeout`)
  // and says the review will be sent; the write reaches the server after 3.
  const slowSend = async ({ writes = {}, docs = {} } = {}) => {
    const opened = await open(browser, { init: { user: homeowner, docs: { ...Object.fromEntries([job('j1')]), ...docs } }, sendTimeout: 2000 });
    await openReviews(opened.page);
    await press(opened.page, '[data-review-start="j1"]');
    await opened.page.waitForTimeout(150);
    await fillReview(opened.page, { rating: 5, scores: [5, 5, 5, 5, 5], text: TEXT30 });
    await opened.page.evaluate((writes) => Object.assign(window.__fb, { writeDelay: 3000 }, writes), writes);
    await submitReview(opened.page);
    return { ...opened, slow: await waitForToast(opened.page, copy.errors.sendSlow) };
  };
  const sentLine = (page) => say(page, 'liveReviews.sent', 'Maple & Oak Renovations', { ms: NOW + 11 * DAY });
  for (const away of [false, true]) {
    const { ctx, page, slow } = await slowSend();
    const waiting = { form: await formView(page), stored: await stored(page, 'reviews/j1_homeowner') };
    if (!away) {
      check('slow connection: the form stops waiting, says the review will be sent and stays open, with nothing stored yet', slow && waiting.form.text === TEXT30 && !waiting.stored, JSON.stringify([slow, waiting]));
      await waitForReload(page, 'reviews/j1_homeowner');
    } else {
      // Left the account before the review was stored, and came back.
      await page.evaluate(() => { location.hash = '#how'; });
      await page.waitForFunction(() => window.__fb.docs['reviews/j1_homeowner'], null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(200);
      await openReviews(page);
    }
    const v = await reviewsView(page);
    const writes = await reviewWrites(page);
    const label = away ? 'on the next visit to the account' : 'the tab shows it';
    check(`slow connection: once the review is stored, ${label} without sending it again`, slow && writes.length === 1 && !writes[0].refused && v.cards.length === 1 && v.cards[0].text.includes(await sentLine(page)) && v.cards[0].text.includes(TEXT30) && !v.cards[0].start && (await formView(page)).text === null, JSON.stringify([writes, v.cards]).slice(0, 600));
    await ctx.close();
  }
  {
    const { ctx, page, slow } = await slowSend();
    // Pressed again while the first is still on its way.
    await submitReview(page);
    const sent = await waitForToast(page, copy.liveReviews.sentToast);
    await waitForReload(page, 'reviews/j1_homeowner');
    const writes = await reviewWrites(page);
    const v = await reviewsView(page);
    check('slow connection: pressing Send again waits for the same review and reports it sent, instead of sending a second one', slow && sent && writes.length === 1 && !writes[0].refused && v.cards.length === 1 && v.cards[0].text.includes(await sentLine(page)) && !v.cards[0].start, JSON.stringify([slow, sent, writes, v.cards]).slice(0, 600));
    await ctx.close();
  }
  {
    // Refused twice, both after the form stopped waiting.
    const { ctx, page, slow } = await slowSend({ writes: { writeDelay: 1500, failWrites: 2 } });
    const failed = await waitForToast(page, copy.liveReviews.refused);
    const f = await formView(page);
    const writes = await reviewWrites(page);
    check('slow connection: a review refused after the form stopped waiting is reported as not accepted, and the text is kept', slow && failed && f.text === TEXT30 && writes.length === 2 && writes.every((write) => write.refused) && !(await stored(page, 'reviews/j1_homeowner')), JSON.stringify([slow, failed, f.text, writes.length]));
    await ctx.close();
  }

  // A review the form stopped waiting for is stored while the review of another
  // job is being written. That job's card shows it where it is, without loading
  // the tab again; the other form keeps its stars, text, focus and selection,
  // and its "Sending…" state while it is on its way.
  const DRAFT = 'Half written while the first one was on its way.';
  const lateWhileWriting = async ({ sendTimeout, slowDelay }) => {
    const docs = Object.fromEntries([job('slow', { title: 'Back deck' }), job('draft', { title: 'Hall bathroom' })]);
    const opened = await open(browser, { init: { user: homeowner, docs }, sendTimeout });
    const { page } = opened;
    await openReviews(page);
    await press(page, '[data-review-start="slow"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 5, scores: [5, 5, 5, 5, 5], text: TEXT30 });
    await page.evaluate((ms) => { window.__fb.writeDelay = ms; }, slowDelay);
    await submitReview(page);
    const slow = await waitForToast(page, copy.errors.sendSlow, sendTimeout + 3000);
    // Writing the other job's review takes the place of the open form.
    await press(page, '[data-review-start="draft"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 3, scores: [4, 3, 2, 3, 4], text: DRAFT });
    await page.locator('form[data-form="review"] textarea').evaluate((el) => el.setSelectionRange(5, 12));
    return { ...opened, slow, early: Boolean(await stored(page, 'reviews/slow_homeowner')), lists: await page.evaluate(() => window.__fb.lists) };
  };
  const draftForm = (page) => page.evaluate(() => {
    const form = document.querySelector('form[data-form="review"]');
    const el = form?.querySelector('textarea');
    const send = form?.querySelector('[type="submit"]');
    return form && [form.dataset.job, el.value, el === document.activeElement, el.selectionStart, el.selectionEnd, ...[...form.querySelectorAll('input:checked')].map((radio) => Number(radio.value)), send.getAttribute('aria-busy') === 'true' ? send.textContent : ''];
  });
  // The form logs the send it stopped waiting for; any other console error is a fault.
  const unexpected = (errors) => errors.filter((text) => !text.includes('app/timeout'));
  {
    const { ctx, page, errors, slow, early, lists } = await lateWhileWriting({ sendTimeout: 1500, slowDelay: 5000 });
    await page.waitForFunction(() => window.__fb.docs['reviews/slow_homeowner'], null, { timeout: 8000 }).catch(() => {});
    await page.waitForFunction(() => !document.querySelector('[data-review-start="slow"]'), null, { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(200);
    const v = await reviewsView(page);
    const card = v.cards.find((item) => item.id === 'review-slow') || {};
    const field = await draftForm(page);
    check('late send, another review open: the sent job\'s card shows the review as sent, without loading the tab again', slow && !early && card.text?.includes(await sentLine(page)) && card.text.includes(TEXT30) && !card.start && (await page.evaluate(() => window.__fb.lists)) === lists, JSON.stringify([slow, early, lists, await page.evaluate(() => window.__fb.lists), v.cards]).slice(0, 700));
    check('late send, another review open: that form keeps its stars, text, focus and selection', JSON.stringify(field) === JSON.stringify(['draft', DRAFT, true, 5, 12, 3, 4, 3, 2, 3, 4, '']), JSON.stringify(field));
    await press(page, '[data-action="review-cancel"]');
    await page.waitForTimeout(200);
    const after = await reviewsView(page);
    check('late send, another review open: closing that form leaves both cards as stored, with nothing sent for it', writeList(await reviewWrites(page)) === 'set reviews/slow_homeowner' && after.cards.find((item) => item.id === 'review-slow')?.text.includes(TEXT30) && after.cards.find((item) => item.id === 'review-draft')?.start === copy.reviews.write, JSON.stringify([writeList(await reviewWrites(page)), after.cards]).slice(0, 700));
    check('no console errors but the timed-out send (late send, another review open)', unexpected(errors).length === 0 && errors.length === 1, errors.join(' | '));
    await ctx.close();
  }
  {
    // The first review is stored while the other one is on its way: the form
    // stays as it is until that one is answered, and the tab then shows both.
    const { ctx, page, errors, slow, early } = await lateWhileWriting({ sendTimeout: 5000, slowDelay: 8000 });
    await page.evaluate(() => { window.__fb.writeDelay = 3500; });
    await submitReview(page);
    await page.waitForFunction(() => window.__fb.docs['reviews/slow_homeowner'], null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    const during = { field: await draftForm(page), draftStored: Boolean(await stored(page, 'reviews/draft_homeowner')) };
    const sent = await waitForToast(page, copy.liveReviews.sentToast);
    await waitForReload(page, 'reviews/draft_homeowner');
    const v = await reviewsView(page);
    const byId = Object.fromEntries(v.cards.map((card) => [card.id, card]));
    check('late send while another review is on its way: that form keeps "Sending…" until it is answered', slow && !early && !during.draftStored && JSON.stringify(during.field) === JSON.stringify(['draft', DRAFT, false, 5, 12, 3, 4, 3, 2, 3, 4, copy.liveReviews.sending]), JSON.stringify([slow, early, during]));
    check('late send while another review is on its way: once it is sent, the tab shows both reviews as sent', sent && writeList(await reviewWrites(page)) === 'set reviews/slow_homeowner, set reviews/draft_homeowner' && byId['review-slow']?.text.includes(TEXT30) && byId['review-draft']?.text.includes(DRAFT) && !byId['review-slow'].start && !byId['review-draft'].start, JSON.stringify([sent, v.cards]).slice(0, 700));
    check('no console errors but the timed-out send (late send while another review is on its way)', unexpected(errors).length === 0 && errors.length === 1, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: the review is already stored
  {
    // Stored while the form was open: sent from another tab, or by a send this page stopped waiting for.
    const earlier = ownReview('j1', { completedAt: at(NOW - 3 * DAY), createdAt: at(NOW - MINUTE), visibleFrom: at(NOW + 11 * DAY), text: 'Sent a minute ago, from another tab.' })[1];
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs: Object.fromEntries([job('j1')]) } });
    await openReviews(page);
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 5, scores: [5, 5, 5, 5, 5], text: TEXT30 });
    await page.evaluate((review) => { window.__fb.docs['reviews/j1_homeowner'] = review; }, earlier);
    await submitReview(page);
    const sent = await waitForToast(page, copy.liveReviews.sentToast);
    await waitForReload(page, 'reviews/j1_homeowner');
    const writes = await reviewWrites(page);
    const v = await reviewsView(page);
    check('already stored: the refused send counts as sent, and the tab shows the stored review', sent && writes.length === 2 && writes.every((write) => write.op === 'set' && write.refused) && v.cards.length === 1 && v.cards[0].text.includes('Sent a minute ago, from another tab.') && !v.cards[0].start, JSON.stringify([sent, writes.length, v.cards]).slice(0, 600));
    check('no console errors (already stored)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // Sent first from another tab, so it waited for the deadline; the other side then
  // sent theirs and published it (publishFields). The refused send says it is published.
  for (const isClient of [true, false]) {
    const user = isClient ? homeowner : { uid: 'c1', email: 'c1@example.com' };
    const side = isClient ? 'homeowner' : 'contractor';
    const sentFirst = { completedAt: at(NOW - 3 * DAY), createdAt: at(NOW - 5 * MINUTE), visibleFrom: at(NOW - MINUTE), text: 'Sent first from another tab, published since.' };
    const sentSecond = { completedAt: at(NOW - 3 * DAY), createdAt: at(NOW - MINUTE), visibleFrom: at(NOW - MINUTE) };
    // The homeowner's side carries the public marker, whichever way it was published.
    const landed = isClient ? [ownReview('j1', { ...sentFirst, paired: true }), clientReview('j1', sentSecond)] : [clientReview('j1', sentFirst), ownReview('j1', { ...sentSecond, paired: true })];
    const { ctx, page, errors } = await open(browser, { init: { user, docs: Object.fromEntries([['contractors/c1', contractor()], job('j1')]) } });
    await openReviews(page);
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 5, scores: isClient ? [5, 5, 5, 5, 5] : [5, 5, 5, 5], text: TEXT30 });
    await page.evaluate((landed) => landed.forEach(([path, review]) => { window.__fb.docs[path] = review; }), landed);
    await submitReview(page);
    const published = await waitForToast(page, copy.reviews.published);
    const toast = await toastText(page);
    await waitForReload(page, `reviews/j1_${side}`);
    const writes = await reviewWrites(page);
    const v = await reviewsView(page);
    check(`already stored and published since by the other side (${side}): the refused send says it is published, and the tab shows the pair`, published && writeList(writes) === `set reviews/j1_${side} (refused), set reviews/j1_${side} (refused)` && v.cards[0]?.pair && v.cards[0].text.includes(sentFirst.text), JSON.stringify([toast, writeList(writes), v.cards]).slice(0, 600));
    check(`no console errors (already stored and published, ${side})`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: the publish step does not get through
  {
    // The review is stored, but the update that publishes the contractor's is refused once.
    const docs = Object.fromEntries([job('j1'), clientReview('j1')]);
    const { ctx, page, errors, warnings } = await open(browser, { init: { user: homeowner, docs, failUpdates: 1 } });
    await openReviews(page);
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 4, scores: [4, 4, 5, 3, 4], text: TEXT30 });
    await submitReview(page);
    const toast = await waitForToast(page, copy.reviews.published);
    await page.waitForFunction(() => document.querySelector('#review-j1.review-pair'), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    const writes = await reviewWrites(page);
    const v = await reviewsView(page);
    check('publish step refused: the review still counts as sent, and the tab publishes the other on load', toast && writeList(writes) === 'set reviews/j1_homeowner, update reviews/j1_contractor (refused), update reviews/j1_contractor' && v.cards[0]?.pair && v.cards[0].text.includes('paid on the day we finished') && warnings.some((text) => text.includes('j1_contractor')), JSON.stringify([toast, writeList(writes), v.cards, warnings]).slice(0, 700));
    check('no console errors (publish step refused)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: the other review is already visible
  {
    // Published long ago; staff removed the homeowner's half of the pair, so they can write again.
    const docs = Object.fromEntries([job('j1'), clientReview('j1', { createdAt: at(NOW - 2 * DAY), visibleFrom: at(NOW - DAY) })]);
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs } });
    await openReviews(page);
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 4, scores: [4, 4, 5, 3, 4], text: TEXT30 });
    await submitReview(page);
    await waitForReload(page, 'reviews/j1_homeowner');
    const writes = await reviewWrites(page);
    const v = await reviewsView(page);
    check('other already visible: only the own review is written, visible at once, with no update', writeList(writes) === 'set reviews/j1_homeowner' && writes[0].data.visibleFrom?.__serverTimestamp === true && v.cards[0]?.pair && v.cards[0].text.includes(TEXT30), JSON.stringify([writeList(writes), v.cards]).slice(0, 600));
    check('no console errors (other already visible)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: a pair left half-published is finished on load
  {
    // jr1: the homeowner sent theirs second, but the update that publishes the contractor's never arrived.
    // jr2: both sent at the same moment, so each waits for the deadline.
    // jr3: the same as jr1, after the deadline: both are visible already, nothing to do.
    const late = { completedAt: at(NOW - 20 * DAY) };
    const docs = Object.fromEntries([
      job('jr1', { title: 'Hall bathroom' }), ownReview('jr1', { completedAt: at(NOW - 3 * DAY), createdAt: at(NOW - DAY), visibleFrom: at(NOW - DAY), text: 'Sent second, published at once.' }), clientReview('jr1', { text: 'Sent first, still hidden from the homeowner.' }),
      job('jr2', { title: 'Back deck' }), ownReview('jr2', { completedAt: at(NOW - 3 * DAY), createdAt: at(NOW - DAY), visibleFrom: at(NOW + 11 * DAY), text: 'Sent at the same moment as theirs.' }), clientReview('jr2', { text: 'Also sent at that moment, both hidden.' }),
      job('jr3', { title: 'Old porch', ...late }), ownReview('jr3', { ...late, createdAt: at(NOW - 19 * DAY), visibleFrom: at(NOW - 19 * DAY), text: 'An old pair, published by the deadline.' }), clientReview('jr3', { ...late, createdAt: at(NOW - 19 * DAY), visibleFrom: at(NOW - 6 * DAY) }),
    ]);
    for (const refuse of [false, true]) {
      const { ctx, page, errors, warnings } = await open(browser, { init: { user: homeowner, docs, failUpdates: refuse ? 9 : 0 } });
      await openReviews(page);
      if (!refuse) await page.waitForFunction(() => document.querySelectorAll('.account-content .review-pair').length === 3, null, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(800);
      const writes = await reviewWrites(page);
      const v = await reviewsView(page);
      const byId = Object.fromEntries(v.cards.map((card) => [card.id, card]));
      const sent = writeList(writes).split(', ').sort().join(', ');
      if (!refuse) {
        check('repair: on load, the tab publishes the other\'s hidden review, and both of a pair sent at the same moment, once each', sent === 'update reviews/jr1_contractor, update reviews/jr2_contractor, update reviews/jr2_homeowner' && writes.every((write) => JSON.stringify(write.data) === (write.path.endsWith('_homeowner') ? PUBLISH_PUBLIC : PUBLISH)), JSON.stringify(writes));
        check('repair: the tab then shows the published pairs, with nothing left to send', ['review-jr1', 'review-jr2', 'review-jr3'].every((id) => byId[id]?.pair) && byId['review-jr1'].text.includes('Sent first, still hidden') && byId['review-jr2'].text.includes('Also sent at that moment'), JSON.stringify(v.cards).slice(0, 700));
        // Opened again: everything is published, so nothing is sent.
        await page.evaluate(() => { location.hash = '#how'; });
        await page.waitForTimeout(200);
        await openReviews(page);
        await page.waitForTimeout(500);
        check('repair: opening the tab again sends nothing more', (await reviewWrites(page)).length === 3, writeList(await reviewWrites(page)));
      } else {
        check('repair refused: tried once per review, the refusals are only logged, and the tab still shows', sent === 'update reviews/jr1_contractor (refused), update reviews/jr2_contractor (refused), update reviews/jr2_homeowner (refused)' && v.cards.length === 3 && !byId['review-jr1']?.pair && byId['review-jr3']?.pair && warnings.length >= 3 && !(await toastText(page)), JSON.stringify([sent, v.cards.map((card) => card.id), warnings.length]).slice(0, 700));
      }
      check(`no console errors (repair${refuse ? ' refused' : ''})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  }

  // ============================================================ account → reviews: a connection error
  {
    const { ctx, page } = await open(browser, { init: { user: homeowner, docs: Object.fromEntries([job('j1')]) } });
    await openReviews(page);
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 5, scores: [5, 5, 5, 5, 5], text: TEXT30 });
    await page.evaluate(() => Object.assign(window.__fb, { failWrites: 1, writeError: 'unavailable' }));
    await submitReview(page);
    const toast = await toastText(page);
    const f = await formView(page);
    check('a connection error keeps the "check your connection" message and the typed text', toast === copy.errors.sendFailed && f.text === TEXT30 && (await reviewWrites(page)).length === 1, JSON.stringify([toast, f.text]));
    await ctx.close();
  }

  // Both submission orders. No re-opening the tab or reloading the page.
  for (const isClient of [true, false]) {
    const user = isClient ? homeowner : { uid: 'c1', email: 'c1@example.com' };
    const [mine, theirs] = isClient ? [ownReview, clientReview] : [clientReview, ownReview];
    const docs = Object.fromEntries([['contractors/c1', contractor()], job('waiting'), job('draft'), mine('waiting', { visibleFrom: at(NOW + 11 * DAY) })]);
    const { ctx, page, errors } = await open(browser, { init: { user, docs } });
    const side = isClient ? 'homeowner' : 'contractor';
    await openReviews(page);
    await press(page, '[data-review-start="draft"]');
    const scores = isClient ? [5, 3, 4, 5, 5] : [5, 3, 4, 5];
    await fillReview(page, { rating: 4, scores, text: TEXT30 });
    await page.locator('form[data-form="review"] textarea').evaluate((el) => el.setSelectionRange(3, 7));
    const hidden = theirs('draft', { visibleFrom: at(NOW + 11 * DAY), text: 'This feedback must not appear in the other account yet.' });
    await page.evaluate(([path, review]) => {
      window.__fb.docs[path] = review;
      return window.__fb.notify(path);
    }, hidden);
    await page.waitForTimeout(450);
    const notice = await page.locator('#review-draft .notice').innerText();
    check(`auto (${side}): a protected review changes the notice without disclosing its contents`, /already reviewed/.test(notice) && !(await reviewsView(page)).text.includes(hidden[1].text), notice);
    const peer = theirs('waiting', { visibleFrom: at(NOW - 5000) });
    // The other side sends theirs second, then publishes this side's (publishFields).
    const published = { visibleFrom: at(NOW - 4000), ...(isClient ? { paired: true } : {}) };
    await page.evaluate(([path, review, ownPath, fields]) => {
      const fb = window.__fb;
      fb.docs[path] = review;
      Object.assign(fb.docs[ownPath], fields);
      // The original stream still refuses a review the server now allows.
      fb.stale = [path];
      return fb.notify(path);
    }, [...peer, `reviews/waiting_${side}`, published]);
    await page.locator('#review-waiting .pair-theirs').waitFor({ timeout: 4000 });
    const updated = await reviewsView(page);
    const field = await page.evaluate(() => {
      const form = document.querySelector('form[data-form="review"]');
      const el = form.querySelector('textarea');
      return [el.value, el === document.activeElement, el.selectionStart, el.selectionEnd, ...[...form.querySelectorAll('input:checked')].map((radio) => Number(radio.value))];
    });
    check(`auto (${side}): the waiting pair and rating update without another write`, updated.text.includes(peer[1].text) && (!isClient || updated.rating === '4.0') && (await reviewWrites(page)).length === 0 && (await page.evaluate(() => window.__fb.transactions)) === 1, updated.text);
    check(`auto (${side}): preserves the other draft, scores, focus and selection`, JSON.stringify(field) === JSON.stringify([TEXT30, true, 3, 7, 4, ...scores]), field);
    check(`auto (${side}): the completed watches have stopped`, (await page.evaluate(() => window.__fb.watches.size)) === 0 && !errors.length, errors);
    await ctx.close();
  }

  // A tab may miss the push notification while hidden or offline.
  {
    const docs = Object.fromEntries([job('wait'), ownReview('wait', { visibleFrom: at(NOW + 11 * DAY) }), job('idle')]);
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs } });
    await openReviews(page);
    const watchCount = () => page.evaluate(() => window.__fb.watches.size);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    check('auto: offline pauses listeners', (await watchCount()) === 0);
    await page.evaluate(([path, data]) => {
      window.__fb.docs[path] = data;
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('pageshow'));
    }, clientReview('wait', { visibleFrom: at(NOW - DAY) }));
    await page.locator('#review-wait .pair-theirs').waitFor({ timeout: 4000 });
    check('auto: reconnect catches missed changes, with no duplicate listeners', (await watchCount()) === 1);
    await press(page, '[data-account-tab="messages"]');
    check('auto: leaving Reviews removes remaining listeners', (await watchCount()) === 0 && !errors.length, errors);
    await ctx.close();
  }

  // No document changes when the 14-day clock alone makes a review visible.
  {
    const docs = Object.fromEntries([job('ends', { completedAt: at(NOW - 14 * DAY + MINUTE) }), clientReview('ends', { visibleFrom: at(NOW + MINUTE) })]);
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs } });
    await page.clock.install({ time: new Date(NOW) });
    await openReviews(page);
    const before = await reviewsView(page);
    await page.clock.fastForward(2 * MINUTE);
    const after = await reviewsView(page);
    check('auto: a one-sided review appears at the deadline without a server write', !before.text.includes(docs['reviews/ends_contractor'].text) && after.text.includes(docs['reviews/ends_contractor'].text) && after.rating === '4.0' && !errors.length, [before.text, after.text, errors]);
    await ctx.close();
  }

  // ============================================================ account → reviews: the other side's publish step never arrives
  // The homeowner's review waits hidden. The contractor's lands, visible, but the
  // update that should publish the homeowner's does not (their tab closed). The
  // open tab publishes it, with the public marker, and only then says it is on
  // the contractor's profile. Refused, the pair shows without that line.
  // The published review's visibleFrom is the server's time, which a device
  // clock behind the server's (by 5 s here; by a fraction of a millisecond
  // happens too) has not reached yet: the line still shows at once. When the
  // contractor's own publish step lands first, this tab's update is refused;
  // the pair is read again and the card says what is stored.
  const waiting = ownReview('waiting', { visibleFrom: at(NOW + 11 * DAY) });
  for (const mode of ['slow write', 'refused', 'slow clock', 'published first']) {
    const docs = Object.fromEntries([job('waiting'), waiting]);
    const { ctx, page, errors, warnings } = await open(browser, { init: { user: homeowner, docs }, clockAhead: mode === 'slow clock' ? -5000 : 0 });
    await openReviews(page);
    const setup = {
      'slow write': { writeDelay: 800 },
      refused: { failUpdates: 1 },
      'slow clock': {},
      'published first': { failWrites: 1, meanwhile: { [waiting[0]]: { ...waiting[1], visibleFrom: at(NOW - 1000), paired: true } } },
    }[mode];
    await page.evaluate(([path, review, setup]) => {
      Object.assign(window.__fb, setup);
      window.__fb.docs[path] = review;
      return window.__fb.notify(path);
    }, [...clientReview('waiting', { createdAt: at(NOW - 5000), visibleFrom: at(NOW - 5000) }), setup]);
    await page.waitForTimeout(500);
    const during = await reviewsView(page);
    // The repair's update has been answered and the pair is drawn.
    await page.waitForFunction(() => (window.__fb.log || []).some((entry) => entry.path === 'reviews/waiting_homeowner') && document.querySelector('#review-waiting .pair-theirs'), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    const after = await reviewsView(page);
    const writes = await reviewWrites(page);
    const mine = await stored(page, 'reviews/waiting_homeowner');
    if (mode === 'slow write') {
      check('live repair: the open tab publishes the homeowner\'s hidden review once the contractor\'s is visible, with the public marker', writeList(writes) === 'update reviews/waiting_homeowner' && JSON.stringify(writes[0].data) === PUBLISH_PUBLIC && mine?.paired === true && mine.visibleFrom.__ms <= Date.now(), JSON.stringify([writes, mine]));
      check('live repair: "on the contractor\'s public profile" shows only once the homeowner\'s review is published', !during.text.includes(copy.liveReviews.onProfile) && after.cards[0]?.pair && after.text.includes('paid on the day we finished') && after.text.includes(copy.liveReviews.onProfile), JSON.stringify([during.text, after.text]));
    } else if (mode === 'refused') {
      check('live repair refused: tried once, and the pair shows without saying the review is on the profile', writeList(writes) === 'update reviews/waiting_homeowner (refused)' && after.cards[0]?.pair && after.text.includes('paid on the day we finished') && !after.text.includes(copy.liveReviews.onProfile) && mine.visibleFrom.__ms > Date.now() && warnings.some((text) => text.includes('waiting_homeowner')), JSON.stringify([writeList(writes), after.text, mine?.visibleFrom]));
    } else if (mode === 'slow clock') {
      check('live repair, device clock 5 s behind the server: "on the contractor\'s public profile" shows as soon as the pair is published', writeList(writes) === 'update reviews/waiting_homeowner' && mine?.paired === true && after.cards[0]?.pair && after.text.includes('paid on the day we finished') && after.text.includes(copy.liveReviews.onProfile), JSON.stringify([writeList(writes), after.text, mine?.visibleFrom]));
    } else {
      check('live repair refused because the contractor published the pair first: read again, the card says the review is on the profile', writeList(writes) === 'update reviews/waiting_homeowner (refused)' && mine?.paired === true && after.cards[0]?.pair && after.text.includes('paid on the day we finished') && after.text.includes(copy.liveReviews.onProfile) && warnings.some((text) => text.includes('waiting_homeowner')), JSON.stringify([writeList(writes), after.text, mine?.visibleFrom]));
    }
    check(`no console errors (live repair${mode === 'slow write' ? '' : mode === 'refused' ? ' refused' : `, ${mode}`})`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: the review period ends while writing
  // By this device's clock. The form, the text, the focus and the selection stay,
  // with a notice above the send button; the server decides on the review.
  {
    const T0 = Date.now();
    const docs = Object.fromEntries([job('late', { completedAt: at(T0 + 2 * MINUTE - 14 * DAY) })]);
    const { ctx, page } = await open(browser, { init: { user: homeowner, docs } });
    await page.clock.install({ time: new Date(T0) });
    await openReviews(page);
    await press(page, '[data-review-start="late"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 4, scores: [4, 4, 5, 3, 4], text: TEXT30 });
    await page.locator('form[data-form="review"] textarea').evaluate((el) => el.setSelectionRange(3, 7));
    const noneBefore = await page.locator('#review-late-note').count();
    await page.clock.fastForward(2 * MINUTE + 1000);
    await page.waitForTimeout(200);
    const v = await reviewsView(page);
    const f = await formView(page);
    const field = await page.evaluate(() => {
      const el = document.querySelector('form[data-form="review"] textarea');
      const note = document.getElementById('review-late-note');
      const send = document.querySelector('form[data-form="review"] [type="submit"]');
      return { focus: el === document.activeElement, start: el?.selectionStart, end: el?.selectionEnd, note: note?.textContent.trim() ?? null, above: Boolean(note && send && note.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING), describes: send?.getAttribute('aria-describedby') };
    });
    check('deadline while writing: the form stays with the typed text, focus and selection, not moved to "Review period ended"', f.text === TEXT30 && field.focus && field.start === 3 && field.end === 7 && !v.titles.includes(copy.liveReviews.closedTitle) && v.cards[0]?.id === 'review-late', JSON.stringify([f, field, v.titles]));
    check('deadline while writing: a notice above the send button says the period has ended by this device\'s clock', noneBefore === 0 && field.note === copy.liveReviews.lateNote && field.above && field.describes === 'review-late-note', JSON.stringify(field));
    await submitReview(page);
    const refused = await waitForToast(page, copy.liveReviews.refused);
    await page.waitForTimeout(100);
    const sent = await formView(page);
    check('deadline while writing: it can still be sent; refused by the server, it says it could not be accepted and keeps the text', refused && sent.text === TEXT30 && writeList(await reviewWrites(page)) === 'set reviews/late_homeowner (refused), set reviews/late_homeowner (refused)', JSON.stringify([refused, sent.text, writeList(await reviewWrites(page))]));
    await ctx.close();
  }

  // ============================================================ account → reviews: nothing is read while a review is on its way
  {
    const docs = Object.fromEntries([job('draft'), job('waiting'), ownReview('waiting', { visibleFrom: at(NOW + 11 * DAY) })]);
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs } });
    await openReviews(page);
    await press(page, '[data-review-start="draft"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 5, scores: [5, 5, 5, 5, 5], text: TEXT30 });
    await page.evaluate(() => { window.__fb.writeDelay = 2500; });
    await submitReview(page);
    await page.waitForTimeout(200);
    const readCount = () => page.evaluate(() => (window.__fb.gets || 0) + (window.__fb.transactions || 0) + (window.__fb.lists || 0));
    const before = await readCount();
    // Meanwhile the contractor sends theirs for the other job, and publishes the homeowner's.
    await page.evaluate(([path, review]) => {
      const fb = window.__fb;
      fb.docs[path] = review;
      Object.assign(fb.docs['reviews/waiting_homeowner'], { visibleFrom: { __ms: Date.now() - 1000 }, paired: true });
      return fb.notify(path);
    }, clientReview('waiting', { visibleFrom: at(Date.now() - 1000) }));
    await page.waitForTimeout(1800);
    const during = await readCount();
    check('a review on its way: the other cards read nothing until it is stored (the listener\'s own read only)', during - before <= 1, JSON.stringify([before, during]));
    await waitForReload(page, 'reviews/draft_homeowner');
    const v = await reviewsView(page);
    const byId = Object.fromEntries(v.cards.map((card) => [card.id, card]));
    check('a review on its way: once it is stored, the tab shows both jobs as they are', byId['review-waiting']?.pair && byId['review-waiting'].text.includes('paid on the day we finished') && byId['review-draft']?.text.includes(TEXT30) && !errors.length, JSON.stringify([v.cards, errors]).slice(0, 600));
    await ctx.close();
  }

  // ============================================================ account → reviews: loaded again when opened again
  {
    const { ctx, page } = await open(browser, { init: { user: homeowner, docs: Object.fromEntries([job('j1')]) } });
    await openReviews(page);
    const before = await reviewsView(page);
    // Meanwhile the contractor writes theirs.
    await page.evaluate((review) => { window.__fb.docs['reviews/j1_contractor'] = review; }, clientReview('j1')[1]);
    await press(page, '[data-account-tab="messages"]');
    await page.waitForTimeout(200);
    await press(page, '[data-account-tab="reviews"]');
    await settle(page); await page.waitForTimeout(200);
    const tab = await reviewsView(page);
    const hidden = await say(page, 'liveReviews.theyWroteHidden', 'Maple & Oak Renovations', { ms: NOW + 11 * DAY });
    check('reload: opening the Reviews tab again shows what changed since', !before.text.includes(hidden) && tab.text.includes(hidden), JSON.stringify([before.text.slice(0, 200), tab.text.slice(0, 300)]));
    // And coming back to the account from another page.
    await page.evaluate(() => { delete window.__fb.docs['reviews/j1_contractor']; location.hash = '#how'; });
    await page.waitForTimeout(200);
    await page.evaluate(() => { location.hash = '#account'; });
    await settle(page); await page.waitForTimeout(200);
    const back = await reviewsView(page);
    check('reload: coming back to the account loads the Reviews tab again', back.cards.length === 1 && !back.text.includes(hidden) && back.text.includes(await say(page, 'liveReviews.deadline', { ms: NOW + 11 * DAY })), back.text.slice(0, 300));
    // Not while a review is being written: the form and its text stay.
    await press(page, '[data-review-start="j1"]');
    await page.waitForTimeout(150);
    await page.locator('form[data-form="review"] textarea').fill('Half a sentence');
    await page.evaluate(() => { location.hash = '#how'; });
    await page.waitForTimeout(200);
    await page.evaluate(() => { location.hash = '#account'; });
    await page.waitForTimeout(300);
    check('reload: not while a review is being written', (await formView(page)).text !== null && (await reviewWrites(page)).length === 0, JSON.stringify(await formView(page)));
    await ctx.close();
  }

  // ============================================================ account → reviews: a contractor
  {
    const docs = Object.fromEntries([['contractors/c1', contractor()], job('j5', { homeownerUid: 'h9', homeownerDisplay: 'Jo P.', completedAt: at(NOW - 2 * DAY) })]);
    const { ctx, page, errors } = await open(browser, { init: { user: { uid: 'c1', email: 'c1@example.com' }, docs } });
    await openReviews(page);
    const v = await reviewsView(page);
    check('contractor: a link to their own public profile', v.profileLinks.some(([href, label]) => href === '#profile/c1' && label === copy.liveReviews.yourProfile), JSON.stringify(v.profileLinks));
    check('contractor: the job names the homeowner, with no client rating card', v.cards.length === 1 && v.cards[0].text.includes('Jo P.') && v.cards[0].links.length === 0 && v.ratingText === null, JSON.stringify(v).slice(0, 600));
    await press(page, '[data-review-start="j5"]');
    await page.waitForTimeout(150);
    let f = await formView(page);
    check('contractor: the form asks for the four client areas', f.labels.join('|') === copy.reviews.clientCategories.join('|'), f.labels.join('|'));
    await submitReview(page);
    await page.waitForTimeout(200);
    f = await formView(page);
    check('contractor: an empty form asks for each of the four areas', f.errors[1] === copy.liveReviews.clientScoresError && Boolean(f.errors[0]) && Boolean(f.errors[2]), JSON.stringify(f.errors));
    await fillReview(page, { rating: 4, scores: [4, 5, 4, 5], text: TEXT30 });
    await submitReview(page);
    await waitForReload(page, 'reviews/j5_contractor');
    const written = await stored(page, 'reviews/j5_contractor');
    check('contractor: writes reviews/j5_contractor about the homeowner, with four scores and the business name', written?.side === 'contractor' && written.authorUid === 'c1' && written.aboutUid === 'h9' && JSON.stringify(written.scores) === '[4,5,4,5]' && written.authorDisplay === 'Maple & Oak Renovations' && written.visibleFrom?.__ms === NOW + 12 * DAY && Object.keys(written).sort().join() === [...FIELDS].sort().join(), JSON.stringify(written));
    check('no console errors (contractor)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: a contractor writes second
  {
    const done = { homeownerUid: 'h9', homeownerDisplay: 'Jo P.', completedAt: at(NOW - 2 * DAY) };
    const theirs = ['reviews/j6_homeowner', { ...review('j6', 'c1', { authorUid: 'h9', authorDisplay: 'Jo P.' })[1], completedAt: at(NOW - 2 * DAY), createdAt: at(NOW - DAY), visibleFrom: at(NOW + 12 * DAY), text: 'Careful work, and they kept us posted every day.' }];
    const docs = Object.fromEntries([['contractors/c1', contractor()], job('j6', done), theirs]);
    const { ctx, page, errors } = await open(browser, { init: { user: { uid: 'c1', email: 'c1@example.com' }, docs } });
    await openReviews(page);
    let v = await reviewsView(page);
    check('contractor second: the card says the homeowner has already reviewed them, without showing it', v.cards[0]?.text.includes(await say(page, 'liveReviews.theyWroteHidden', 'Jo P.', { ms: NOW + 12 * DAY })) && !v.text.includes('kept us posted'), JSON.stringify(v.cards).slice(0, 500));
    await press(page, '[data-review-start="j6"]');
    await page.waitForTimeout(150);
    await fillReview(page, { rating: 5, scores: [5, 5, 4, 5], text: TEXT30 });
    await submitReview(page);
    await waitForReload(page, 'reviews/j6_contractor');
    const writes = await reviewWrites(page);
    v = await reviewsView(page);
    const written = await stored(page, 'reviews/j6_contractor');
    check('contractor second: sets j6_contractor on its own, then publishes j6_homeowner', writeList(writes) === 'set reviews/j6_contractor, update reviews/j6_homeowner' && writes[0].data.visibleFrom?.__serverTimestamp === true && JSON.stringify(writes[1].data) === PUBLISH_PUBLIC && written?.aboutUid === 'h9' && Object.keys(written).sort().join() === [...FIELDS].sort().join(), JSON.stringify(writes));
    check('contractor second: the published pair shows both texts, with no line about a profile', v.cards[0]?.pair && v.cards[0].text.includes(TEXT30) && v.cards[0].text.includes('kept us posted') && !v.cards[0].text.includes(copy.liveReviews.onProfile), JSON.stringify(v.cards).slice(0, 500));
    check('no console errors (contractor second)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: closed, upcoming, and a job staff typed wrong
  {
    const docs = Object.fromEntries([
      job('jc', { title: 'Basement finish', completedAt: at(NOW - 20 * DAY) }),
      job('ju', { title: 'Deck rebuild', completedAt: at(NOW + 2 * DAY) }),
      job('jx', { title: 'Typed by hand', completedAt: '2026-12-01' }),
      // Typed in the console as a number: a time, but not a timestamp the rules can use.
      job('jn', { title: 'Typed as a number', completedAt: NOW - 3 * DAY }),
    ]);
    const { ctx, page, errors, warnings } = await open(browser, { init: { user: homeowner, docs } });
    await openReviews(page);
    const v = await reviewsView(page);
    const byId = Object.fromEntries(v.cards.map((card) => [card.id, card]));
    check('closed: a job completed 20 days ago without a review says the review period has ended', byId['review-jc']?.text.includes(await say(page, 'liveReviews.closed', { ms: NOW - 6 * DAY })) && !byId['review-jc'].start, JSON.stringify(byId['review-jc']));
    check('upcoming: a job completing in 2 days says when reviews open', byId['review-ju']?.text.includes(await say(page, 'liveReviews.upcoming', { ms: NOW + 2 * DAY })) && !byId['review-ju'].start, JSON.stringify(byId['review-ju']));
    check('jobs whose completion date is text or a number are not shown, with one console warning each', v.cards.length === 2 && !v.text.includes('Typed by hand') && !v.text.includes('Typed as a number') && warnings.length === 2 && warnings.some((text) => text.includes('jx')) && warnings.some((text) => text.includes('jn')), JSON.stringify([v.cards.map((card) => card.id), warnings]));
    check('no console errors (closed and upcoming)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account: a service staff typed wrong
  {
    const done = { completedAt: at(NOW - 20 * DAY) };
    const docs = Object.fromEntries([
      job('jq', { title: 'Typo in the service', service: 'kitchn' }),
      job('jr', { title: 'A name every object has', service: 'constructor', ...done }),
      job('js', { title: 'Published pair', service: 'toString', ...done }),
      ownReview('js', { service: 'toString' }),
      clientReview('js', { ...done, service: 'toString', visibleFrom: at(NOW - 6 * DAY) }),
      // A request the visitor sent, and one stored with a service the site does not know.
      ['inquiries/q1', { uid: 'h1', contractorId: 'topbuilder-match', contractorName: 'TopBuilder', service: 'kitchen', status: 'new', message: 'A kitchen request.', createdAt: at(NOW - DAY) }],
      ['inquiries/q2', { uid: 'h1', contractorId: 'topbuilder-match', contractorName: 'TopBuilder', service: 'constructor', status: 'new', message: 'An odd request.', createdAt: at(NOW - 2 * DAY) }],
    ]);
    const { ctx, page, errors } = await open(browser, { init: { user: homeowner, docs } });
    await go(page, `${BASE}#account`);
    await page.waitForSelector('.inquiry-item', { timeout: 5000 }).catch(() => {});
    const requests = await page.evaluate(() => [...document.querySelectorAll('.inquiry-item .inquiry-meta')].map((meta) => [...meta.querySelectorAll('span')].map((span) => span.textContent)));
    check('requests: one with a service the site does not know shows only its date', requests.length === 2 && requests[0][0] === 'Kitchen remodel' && requests[0].length === 2 && requests[1].length === 1 && requests[1][0] !== '' && !/function|native code/.test(requests.flat().join()), JSON.stringify(requests));
    await press(page, '[data-account-tab="reviews"]');
    await settle(page); await page.waitForTimeout(150);
    const cards = await page.evaluate(() => [...document.querySelectorAll('.account-content .review-pairs > li')].map((card) => ({ id: card.id, spans: [...card.querySelectorAll('.inquiry-meta span')].map((span) => span.textContent), text: card.innerText })));
    const completed = { 'review-jq': await say(page, 'reviews.completed', { ms: NOW - 3 * DAY }), 'review-jr': await say(page, 'reviews.completed', { ms: NOW - 20 * DAY }), 'review-js': await say(page, 'reviews.completed', { ms: NOW - 20 * DAY }) };
    check('account reviews: a job whose service the site does not know shows the contractor and the date only, with no empty part or function text', cards.length === 3 && cards.every((card) => card.spans.length === 1 && card.spans[0] === completed[card.id]) && !cards.some((card) => /function|native code/.test(card.text)), JSON.stringify(cards.map((card) => [card.id, card.spans])));
    check('no console errors (unknown service in the account)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: a job whose review slot another account holds
  {
    // Staff entered h1 as job jm's homeowner after another account had written
    // its review there, still hidden: the rules refuse that review to h1.
    const docs = Object.fromEntries([
      job('jg', { title: 'Deck stain' }),
      job('jm', { title: 'Basement finish', completedAt: at(NOW - 4 * DAY) }),
      ownReview('jm', { authorUid: 'h-other', authorDisplay: 'Other O.', completedAt: at(NOW - 4 * DAY), createdAt: at(NOW - DAY), visibleFrom: at(NOW + 10 * DAY) }),
    ]);
    const { ctx, page, errors, warnings } = await open(browser, { init: { user: homeowner, docs } });
    await openReviews(page);
    const v = await reviewsView(page);
    check('account reviews: a job whose own review the rules refuse is left out with a warning, and the other jobs load', v.cards.length === 1 && v.cards[0].id === 'review-jg' && !v.text.includes(copy.liveReviews.loadFailed) && warnings.some((text) => text.includes('Skipped a job whose review this account cannot read')), JSON.stringify({ cards: v.cards.map((card) => card.id), text: v.text.slice(0, 300), warnings }));
    check('no console errors (a job whose review slot another account holds)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ============================================================ account → reviews: a device clock past the deadline before the server
  {
    // Both reviews were sent on their own, so both wait for the deadline, five minutes away on the server.
    const completed = { completedAt: at(NOW - 14 * DAY + 5 * MINUTE) };
    const deadline = NOW + 5 * MINUTE;
    const docs = Object.fromEntries([job('jt', completed), ownReview('jt', { ...completed, visibleFrom: at(deadline) }), clientReview('jt', { ...completed, visibleFrom: at(deadline) })]);
    const { ctx, page } = await open(browser, { init: { user: homeowner, docs }, clockAhead: 10 * MINUTE });
    await openReviews(page);
    const v = await reviewsView(page);
    check('a clock 10 minutes ahead, past the deadline: the job stays waiting while the server hides the other review', v.cards.length === 1 && !v.cards[0].pair && v.cards[0].text.includes(await say(page, 'liveReviews.sent', 'Maple & Oak Renovations', { ms: deadline })) && !v.text.includes(await say(page, 'liveReviews.didNotReview', 'Maple & Oak Renovations')), JSON.stringify(v.cards).slice(0, 500));
    await ctx.close();
  }

  // ============================================================ account → reviews: published pairs and the client rating
  {
    const done = { completedAt: at(NOW - 20 * DAY) };
    const xss = '<img src=x onerror="window.__xss=1">';
    const docs = Object.fromEntries([
      job('ja', { title: 'Kitchen remodel', ...done }),
      job('jb', { title: '<b>Bathroom</b> refit', service: 'bathroom', ...done }),
      job('jm', { title: 'Hall closet', ...done }),
      ownReview('ja', { text: 'They kept to the quote and cleaned up every day.' }),
      ownReview('jb', { text: 'Good work on the tile, a few days late.' }),
      ownReview('jm', { text: LONG_TEXT }),
      clientReview('ja', { ...done, visibleFrom: at(NOW - 6 * DAY) }),
      clientReview('jb', { ...done, rating: 5, scores: [5, 5, 4, 5], text: `Clear brief. ${xss}`, visibleFrom: at(NOW - 6 * DAY) }),
      // Changed by hand into five scores: shown, but not counted.
      clientReview('jm', { ...done, rating: 1, scores: [1, 1, 1, 1, 1], text: 'Malformed scores from a hand edit.', visibleFrom: at(NOW - 6 * DAY) }),
    ]);
    for (const phone of [false, true]) {
      const { ctx, page, errors, warnings } = await open(browser, { init: { user: homeowner, docs }, phone });
      await openReviews(page);
      const v = await reviewsView(page);
      if (phone) {
        const fit = await fitsScreen(page);
        const long = await page.evaluate(() => [...document.querySelectorAll('#review-jm .review-text')].map((item) => item.innerText).find((text) => text.includes('photos.example.com')) || '');
        check('phone: Account → Reviews fits the screen, with a 150-character link in a published pair', fit.fits && fit.screen === 390 && v.cards.length === 3 && long.includes(LONG_URL) && /five weeks\.\n+Photos/.test(long), JSON.stringify([fit, v.cards.length, long]));
      } else {
        check('client rating: two well-formed contractor reviews give the average and four area scores', v.rating === '4.5' && v.ratingScores.join() === '4.5,5.0,3.5,5.0' && v.ratingLabels.join('|') === copy.reviews.clientCategories.join('|') && v.ratingText.includes(await say(page, 'reviews.clientRatingCount', 2)) && v.ratingText.includes(copy.liveReviews.clientRatingNote), JSON.stringify([v.rating, v.ratingScores, v.ratingText]));
        check('client rating: a malformed review is left out with a console warning', warnings.some((text) => text.includes('jm_contractor')) && v.cards.some((card) => card.id === 'review-jm' && card.text.includes('Malformed scores')), warnings.join(' | '));
        check('published pairs: each shows what you wrote and what the contractor wrote', v.cards.length === 3 && v.cards.every((card) => card.pair) && v.cards.find((card) => card.id === 'review-ja')?.text.includes('cleaned up every day') && v.cards.find((card) => card.id === 'review-ja')?.text.includes('paid on the day we finished'), JSON.stringify(v.cards).slice(0, 600));
        const raw = await page.evaluate(() => ({ images: document.querySelectorAll('main img').length, bold: [...document.querySelectorAll('.account-content b')].some((item) => item.textContent === 'Bathroom'), xss: window.__xss }));
        check('published pairs: titles and texts with HTML are shown as text', v.text.includes(xss) && v.text.includes('<b>Bathroom</b> refit') && raw.images === 0 && !raw.bold && raw.xss === undefined, JSON.stringify(raw));
      }
      check(`no console errors (published pairs${phone ? ', phone' : ''})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  }

  // ============================================================ account → reviews: the jobs cannot be loaded
  {
    const { ctx, page } = await open(browser, { init: { user: homeowner, docs: Object.fromEntries([job('j1')]), failQueries: ['jobs'] } });
    await openReviews(page);
    const v = await reviewsView(page);
    const retry = await page.locator('.account-content button[data-action="live-retry"]').textContent().catch(() => null);
    check('jobs not loaded: an error line with a "Try again" button', v.text.includes(copy.liveReviews.loadFailed) && retry?.trim() === copy.liveReviews.retry && v.cards.length === 0, JSON.stringify([v.text, retry]));
    await page.evaluate(() => { window.__fb.failQueries = []; });
    await press(page, '.account-content button[data-action="live-retry"]');
    await settle(page);
    await page.waitForTimeout(150);
    const after = await reviewsView(page);
    check('jobs not loaded: "Try again" loads them', after.cards.length === 1 && after.cards[0].id === 'review-j1' && !after.text.includes(copy.liveReviews.loadFailed), JSON.stringify(after).slice(0, 400));
    await ctx.close();
  }

  // ============================================================ the demo account's Reviews tab is unchanged
  {
    const { ctx, page, errors } = await open(browser);
    await go(page, `${DEMO}#login`);
    await page.fill('[name=email]', 'alex.morgan@example.com');
    await page.fill('[name=password]', 'demo-password');
    await page.click('.auth-submit');
    await page.waitForFunction(() => location.hash === '#account', null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(450);
    await press(page, '[data-account-tab="reviews"]');
    await page.waitForTimeout(300);
    const v = await reviewsView(page);
    check('demo account: its tabs and its Reviews tab are unchanged (one waiting project, two published pairs, rating 5.0)', v.tabs.join('|') === 'Saved|Requests|Reviews|Profile' && v.cards.filter((card) => !card.pair).length === 1 && v.cards.filter((card) => card.pair).length === 2 && v.rating === '5.0' && /stays hidden until you send yours/.test(v.text) && v.ratingText.includes('Contractors see this when you send them a request.'), JSON.stringify(v).slice(0, 600));
    await press(page, '[data-review-start]');
    await page.waitForTimeout(150);
    const terms = await termsLine(page);
    check('demo account: the review form says that sending a review agrees to the Terms, which open in a new tab', terms.text.includes(TERMS_LINE) && terms.label === 'Terms' && terms.target === '_blank', JSON.stringify(terms));
    check('no console errors (demo account)', errors.length === 0, errors.join(' | '));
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

  // ============================================================ public wording, Privacy Policy and Terms
  {
    const PUBLIC_POINTS = [
      'Homeowners rate workmanship, communication, schedule, budget, and tidiness.',
      'Contractors rate how clear the scope was, communication, site access, and payment.',
      'Neither review is shown until both are in, or 14 days after the job is finished. Nobody writes theirs in reply to the other.',
      'Reviews of contractors are public on their profile. A homeowner\'s rating is seen only by that homeowner and the contractor who wrote it.',
      'Reviews are written within 14 days of the job being finished. A published review cannot be edited.',
    ];
    const DEMO_POINTS = [
      ...PUBLIC_POINTS.slice(0, 3),
      'Reviews of contractors are public on their profile. A homeowner\'s rating is shown only to contractors that homeowner contacts.',
      'A contractor can post one public reply to a review of its work. A published review cannot be edited.',
    ];
    const HELP = {
      reviewsHow: 'After a project, the homeowner and the contractor review each other from their account. Neither review is shown until both are in, or 14 days after the job is finished, so nobody writes theirs in reply to the other. Reviews of contractors appear on their profile.',
      reviewsClient: 'Yes. Contractors rate how clear the scope was, communication, site access, and payment. Only you and the contractor who wrote the review can see it. It is never on a public page.',
      proReviews: 'Yes. After each project you rate the client on scope, communication, site access, and payment, and they rate you. Both reviews are published together, or 14 days after the job is finished.',
    };
    // On the website too, the answer on deleting an account says what Delete account in the app does.
    const HELP_DELETE = ['How do I delete my account?', 'Send us a message through the Contact page and we will delete your account and the information attached to it. In the TopBuilder app, Account → Profile → Delete account starts this for you.'];
    const DEMO_HELP = {
      reviewsHow: 'After a project, the homeowner and the contractor review each other. Neither review is shown until both are in, or 14 days after the job is finished, so nobody writes theirs in reply to the other.',
      reviewsClient: 'Yes. Contractors rate how clear the scope was, communication, site access, and payment. Your client rating is shown only to contractors you contact, never on a public page.',
      proReviews: 'Yes. After each project you rate the client on scope, communication, site access, and payment, and they rate you. Both reviews are published together. Before you take on a request you can see how other contractors rated that homeowner.',
    };
    // The public site has no replies to reviews; the demo keeps its caption word for word.
    const PROFILE_CAPTION = 'Reviews on a contractor\'s profile, with scores for each area.';
    const DEMO_PROFILE_CAPTION = 'Reviews on a contractor\'s profile, with scores for each area and the contractor\'s reply.';
    const captions = (page) => page.evaluate(() => [...document.querySelectorAll('#how-reviews figcaption')].map((el) => el.textContent.replace(/\s+/g, ' ').trim()));
    const PRIVACY = [
      'Reviews: when we register a finished project, the homeowner and the contractor can review each other. The project record holds a short title, the service and the date the project was finished, and only the two of them see it. A review holds your ratings and text, the project\'s service and completion date, and the date it was written.',
      'A review of a contractor is public on that contractor\'s profile, with the homeowner\'s first name and last initial, the service, the month and the review. Each public review is stored with the date the project was finished, the date it was written and an identifier of the account that wrote it, and these are public as well. A review of a homeowner is seen only by that homeowner and the contractor who wrote it.',
      'When you ask us to delete your account, we also remove the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and the requests you sent while logged in, within 30 days.',
      'In the TopBuilder app, Account → Profile → Delete account starts this for you.',
    ];
    // Terms → Reviews: all of its paragraphs, in order.
    const TERMS_REVIEWS = [
      'Write about your own experience of the project, honestly, and leave out personal details such as phone numbers and addresses.',
      'A review cannot be edited once it is sent. We may remove a review that breaks these terms or the law.',
      'Do not post threats, harassment, hateful or discriminatory remarks, sexual content, insults aimed at a person, profanity, personal details such as phone numbers or email or home addresses, links or web addresses, or reviews that are false, copied or paid for. We do not tolerate abusive content or abusive users: we remove such reviews and may close the accounts that post them.',
      'By sending a review, you allow TopBuilder to show it on the website and in the app, and to remove it.',
      'Report a review through the contact page, or with Report in the app. We look at every report within 24 hours. In the app you can also block a person, which hides their reviews on your phone.',
    ];
    // For contractors: the public site's lines on profiles and on reviews. The
    // demo has the same benefits with its own lines on these in their place
    // (demoCopy.pros in content.js, which copies the public list by position):
    // its profiles show past projects and 3D tours, the public ones do not.
    const PROS_PROFILE = ['A profile that shows your work', 'Your services, the areas you cover, an introduction to your company, and the reviews your clients write after each job.'];
    const DEMO_PROS_PROFILE = ['A profile that shows your work', 'Past projects with the materials you used, 3D tours of finished rooms, your services, and the areas you cover.'];
    const PROS_REVIEWS = ['Reviews that go both ways', 'You review each client after the job, and they review you. Only you and that client see your review of them.'];
    const DEMO_PROS_REVIEWS = ['Reviews that go both ways', 'You review each client, and you can see how other contractors rated a homeowner before you take on their request.'];
    const benefits = (page) => page.evaluate(() => [...document.querySelectorAll('main .benefits li')].map((li) => [li.querySelector('h2')?.textContent.trim(), li.querySelector('p')?.textContent.trim()]));
    const reviewsStep = (page) => page.evaluate(() => {
      const step = document.querySelector('#how-reviews');
      return { points: [...step.querySelectorAll('.how-points li')].map((li) => li.textContent.trim()), status: step.querySelector('.status-lines')?.textContent.replace(/\s+/g, ' ').trim() || '' };
    });
    const answers = (page) => page.evaluate(() => {
      const out = {};
      for (const item of document.querySelectorAll('.faq-item')) out[item.querySelector('summary span').textContent.trim()] = item.querySelector('p').textContent.trim();
      return out;
    });
    const { ctx, page, errors } = await open(browser);
    await go(page, BASE);
    const feature = await page.evaluate(() => [...document.querySelectorAll('.feature-status')].map((el) => el.textContent.trim()));
    check('public home: the reviews feature card says "Open for finished projects"', feature.includes('Open for finished projects') && !feature.includes('Opens as contractors join'), feature.join(' | '));
    await go(page, `${BASE}#how`);
    const how = await reviewsStep(page);
    check('public How it works: "Two-way reviews" is Open now, with the public points', how.status.includes('Two-way reviews') && how.status.includes('Open now') && JSON.stringify(how.points) === JSON.stringify(PUBLIC_POINTS), JSON.stringify(how));
    const howCaptions = await captions(page);
    check('public How it works: the profile caption has no reply in it', howCaptions.includes(`${PROFILE_CAPTION} Demo screen with example data.`) && !howCaptions.some((text) => /reply/i.test(text)), JSON.stringify(howCaptions));
    await go(page, `${BASE}#help`);
    const help = await answers(page);
    check('public Help: the three review answers use the public wording', Object.values(HELP).every((text) => Object.values(help).includes(text)), JSON.stringify(Object.values(help).filter((t) => /review/i.test(t))));
    check('public Help: the answer on deleting an account names Delete account in the app', help[HELP_DELETE[0]] === HELP_DELETE[1], help[HELP_DELETE[0]]);
    await go(page, `${BASE}#privacy`);
    const privacy = await page.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' '));
    check('public Privacy Policy: collects, shares and deletes reviews as they are stored, and the app starts a deletion, dated December 23, 2026', PRIVACY.every((text) => privacy.includes(text)) && !privacy.includes('title and service') && privacy.includes('Last updated December 23, 2026'), PRIVACY.filter((text) => !privacy.includes(text)).join(' | ') || privacy.slice(0, 300));
    await go(page, `${BASE}#terms`);
    const terms = await page.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' '));
    check('public Terms: they cover the app, with a Reviews section on what is not allowed and how to report, dated December 23, 2026', terms.includes('These terms apply when you use topbuilderhome.com or the TopBuilder app.') && terms.includes(`Reviews ${TERMS_REVIEWS.join(' ')} Liability`) && terms.includes('Last updated December 23, 2026'), terms);
    check('public Terms: use and liability cover the website and the app', terms.includes('or interfere with the website or the app.') && terms.includes('for losses arising from your use of TopBuilder, on the website or in the app.') && !terms.includes('the site.'), terms);
    await go(page, `${BASE}#pros`);
    const pros = await benefits(page);
    check('public For contractors: reviews go both ways, with nothing on how other contractors rated a homeowner', pros.some((benefit) => JSON.stringify(benefit) === JSON.stringify(PROS_REVIEWS)) && !JSON.stringify(pros).includes('how other contractors rated'), JSON.stringify(pros));
    check('public For contractors: the profile is what a live profile shows, with no past projects or 3D tours', pros.some((benefit) => JSON.stringify(benefit) === JSON.stringify(PROS_PROFILE)) && !/past projects|3D tours/i.test(JSON.stringify(pros)), JSON.stringify(pros));
    check('no console errors (public wording)', errors.length === 0, errors.join(' | '));
    await ctx.close();

    const demo = await open(browser);
    await go(demo.page, `${DEMO}#how`);
    const dhow = await reviewsStep(demo.page);
    const dcaptions = await captions(demo.page);
    check('demo How it works: the profile caption is the current text, with the reply', dcaptions.includes(DEMO_PROFILE_CAPTION), JSON.stringify(dcaptions));
    await go(demo.page, `${DEMO}#help`);
    const dhelp = await answers(demo.page);
    check('demo How it works: the review step\'s points are the current text, with no status lines', JSON.stringify(dhow.points) === JSON.stringify(DEMO_POINTS) && dhow.status === '', JSON.stringify(dhow));
    check('demo Help: reviewsHow, reviewsClient and proReviews are the current text', Object.values(DEMO_HELP).every((text) => Object.values(dhelp).includes(text)), JSON.stringify(Object.values(dhelp).filter((t) => /review/i.test(t))));
    await go(demo.page, `${DEMO}#pros`);
    const dpros = await benefits(demo.page);
    check('demo For contractors: the public site\'s benefits, with the demo\'s own lines on profiles and on reviews in place of the public ones', JSON.stringify(dpros) === JSON.stringify(pros.map((benefit) => (benefit[0] === PROS_REVIEWS[0] ? DEMO_PROS_REVIEWS : benefit[0] === PROS_PROFILE[0] ? DEMO_PROS_PROFILE : benefit))) && dpros.some((benefit) => benefit[0] === PROS_REVIEWS[0]) && dpros.some((benefit) => benefit[0] === PROS_PROFILE[0]), JSON.stringify(dpros));
    check('no console errors (demo wording)', demo.errors.length === 0, demo.errors.join(' | '));
    await demo.ctx.close();
  }

  // ============================================================ the assistant button in the corner
  // It floats over the page: on a long page it covers a little of what scrolls
  // under it, but never what is at the end of a page. The log-in pages are short,
  // and on a phone or in a low window their fields, buttons and links would sit
  // under it, so it is not shown there. Keyboard focus scrolls clear of it, and
  // the margin that keeps for it does not move the page under the 3D tour. Where
  // the home page's first buttons and links or a 3D tour come under it, it steps
  // aside until they have scrolled on.
  {
    const SIZES = {
      'iPhone SE': devices['iPhone SE'],
      'iPhone 13': devices['iPhone 13'],
      'Galaxy S9+': devices['Galaxy S9+'],
      'iPhone 13 landscape': devices['iPhone 13 landscape'],
      '800x500': { viewport: { width: 800, height: 500 } },
      '1024x600': { viewport: { width: 1024, height: 600 } },
      '1280x800': { viewport: { width: 1280, height: 800 } },
    };
    for (const name of ['iPhone SE', 'iPhone 13', 'Galaxy S9+', 'iPhone 13 landscape', '800x500', '1280x800']) {
      const { ctx, page, errors } = await open(browser, { device: SIZES[name] });
      const covered = [];
      for (const url of [`${BASE}#login`, `${BASE}#register`, `${DEMO}#login`, `${DEMO}#register`]) {
        await go(page, url);
        const { present, shown, hits } = await underLauncher(page);
        if (!present || shown || hits.length) covered.push(`${url.replace(BASE, '')}: ${!present ? 'the assistant drew no button' : `shown, over ${hits.join(', ') || 'nothing'}`}`);
      }
      check(`log-in pages, ${name}: the assistant button is not shown there, so it covers none of their fields, buttons, links or text`, covered.length === 0, covered.join(' | '));
      check(`no console errors (log-in pages, ${name})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    const PAGES = ['', '#match', '#how', '#guides', '#guide/whole-home-budget', '#checklists', '#help', '#pros', '#about', '#review', '#contact', '#privacy', '#terms', '#profile/c1', '#nope'].map((hash) => BASE + hash)
      .concat([DEMO, `${DEMO}#search`, `${DEMO}#profile/harbour-pine`]);
    for (const name of ['iPhone 13', 'iPhone SE', '1280x800']) {
      const covered = [];
      const marks = [];
      const visitor = await open(browser, { device: SIZES[name], init: { docs: c1Docs } });
      const member = await open(browser, { device: SIZES[name], init: { user: homeowner, docs: Object.fromEntries([job('j1')]) } });
      for (const [{ page }, url] of [...PAGES.map((url) => [visitor, url]), [member, `${BASE}#account`]]) {
        await go(page, url);
        // What the page marks for the button to keep clear is what it should keep clear.
        const marked = await page.evaluate((keep) => {
          const marked = new Set([...document.querySelectorAll('[data-keep-clear]')].flatMap((element) => (element.dataset.keepClear ? [...element.querySelectorAll(element.dataset.keepClear)] : [element])));
          const listed = new Set(document.querySelectorAll(keep));
          const name = (element) => element.getAttribute('class') || element.tagName.toLowerCase();
          return { more: [...marked].filter((element) => !listed.has(element)).map(name), fewer: [...listed].filter((element) => !marked.has(element)).map(name) };
        }, KEEP_CLEAR);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(100);
        const { present, shown, hits, nothingNear } = await underLauncher(page);
        const where = url.replace(BASE, '') || '/';
        if (marked.more.length || marked.fewer.length) marks.push(`${where}: ${marked.more.length ? `marks ${marked.more.join(', ')}` : ''}${marked.more.length && marked.fewer.length ? '; ' : ''}${marked.fewer.length ? `does not mark ${marked.fewer.join(', ')}` : ''}`);
        if (!present) covered.push(`${where}: the assistant drew no button`);
        else if (hits.length) covered.push(`${where}: ${hits.join(', ')}`);
        else if (nothingNear && !shown) covered.push(`${where}: stepped aside with nothing to keep clear near it`);
      }
      check(`end of every page, ${name}: the assistant button covers nothing there, and is shown`, covered.length === 0, covered.join(' | '));
      check(`every page, ${name}: the parts marked for the assistant button to keep clear are the home page's first buttons, its drawing's labels and its services, and a 3D tour's viewer, no more and no fewer`, marks.length === 0, marks.join(' | '));
      check(`no console errors (ends of pages, ${name})`, visitor.errors.length === 0 && member.errors.length === 0, [...visitor.errors, ...member.errors].join(' | '));
      await visitor.ctx.close();
      await member.ctx.close();
    }

    // A control that lies under the button when the page opens gets the focus:
    // the page scrolls it up clear of the button. A text box is scrolled only as
    // far as its caret, so it is typed in first: the page keeps it clear of the
    // button as the text grows (the contact form's message, here).
    for (const [name, url] of [['1280x800', `${BASE}#guides`], ['1024x600', `${BASE}#contact`], ['iPhone 13', `${BASE}#help`]]) {
      const { ctx, page, errors } = await open(browser, { device: SIZES[name] });
      await go(page, url);
      const before = await underLauncher(page, { mark: true });
      const target = page.locator('[data-under-launcher]').first();
      const found = (await target.count()) > 0;
      if (found) await target.focus();
      if (found && (await target.evaluate((element) => element.matches('textarea')))) {
        for (let line = 1; line <= 7; line += 1) await page.keyboard.type(`${line === 1 ? '' : '\n'}Line ${line} of the message, with enough words to reach the right edge of the box.`);
      }
      await page.waitForTimeout(100);
      const after = await underLauncher(page);
      const active = await page.evaluate(() => document.activeElement?.hasAttribute('data-under-launcher') ?? false);
      check(`keyboard focus, ${name} ${url.replace(BASE, '') || '/'}: a control under the assistant button scrolls clear of it`, found && active && !after.focused, JSON.stringify({ before: before.hits, found, active, after: after.hits }));
      check(`no console errors (keyboard focus, ${name})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // The panel can be open when a log-in page comes up: the Back button on a
    // phone, where the panel covers the page, or the header's Log in on a wide
    // screen, where it does not. Closed there, by Esc or by its Close button, it
    // leaves the focus on the page, not on nothing.
    for (const [name, how] of [['iPhone 13', 'Back button, then Esc'], ['1280x800', 'header Log in, then Close']]) {
      const { ctx, page, errors } = await open(browser, { device: SIZES[name] });
      let wasOpen = false;
      let where = {};
      try {
        await go(page, `${BASE}#login`);
        await page.evaluate(() => { location.hash = '#help'; });
        await page.waitForSelector('main:not(.auth)');
        await page.click('.assistant-launcher', { timeout: 5000 });
        await page.waitForSelector('.assistant-panel', { timeout: 5000 });
        if (name === 'iPhone 13') await page.evaluate(() => history.back());
        else await page.click('.site-header .nav-account');
        await page.waitForSelector('main.auth');
        wasOpen = await page.evaluate(() => Boolean(document.querySelector('.assistant-panel')));
        if (name === 'iPhone 13') await page.keyboard.press('Escape');
        else await page.click('.assistant-panel [data-assistant="close"]', { timeout: 5000 });
        await page.waitForTimeout(100);
        where = await page.evaluate(() => ({ panel: Boolean(document.querySelector('.assistant-panel')), focus: document.activeElement === document.querySelector('main') ? 'main' : document.activeElement?.outerHTML.slice(0, 80) }));
      } catch (error) {
        where.error = `the assistant button on Help could not be used: ${error.message.split('\n')[0]}`;
      }
      check(`assistant closed on a log-in page (${name}: ${how}): the focus goes to the page`, wasOpen && !where.panel && where.focus === 'main', JSON.stringify({ wasOpen, ...where }));
      check(`no console errors (assistant closed on a log-in page, ${name})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // The 3D tour on How it works moves the focus between its markers, its note
    // and its picture. With the picture's lower edge just above the bottom of the
    // window, opening a note and closing it (Close, then Esc) leaves the page where
    // it is. A marker scrolled out of the window comes back when the focus goes to it.
    {
      const gl = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
      const { ctx, page, errors } = await open(gl, { device: SIZES['1280x800'] });
      await go(page, `${BASE}#how`);
      const box = page.locator('.tour-box').first();
      await box.scrollIntoViewIfNeeded();
      await box.locator('[data-action="start-tour"]').click();
      const live = await page.waitForSelector('.tour-box.is-live', { timeout: 15000 }).then(() => true, () => false);
      await page.waitForTimeout(1500);
      const moves = [];
      let back = null;
      if (live) {
        await page.evaluate(() => { const r = document.querySelector('.tour-box.is-live canvas').getBoundingClientRect(); window.scrollBy(0, r.bottom - (innerHeight - 40)); });
        await page.waitForTimeout(250);
        const lowest = () => page.evaluate(() => {
          const r = [...document.querySelectorAll('.tour-box.is-live .tour-marker')].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect()).sort((a, b) => b.top - a.top)[0];
          return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        const scrolled = () => page.evaluate(() => Math.round(scrollY));
        const start = await scrolled();
        const marker = await lowest();
        if (marker) {
          await page.mouse.click(marker.x, marker.y);
          await page.waitForTimeout(250);
          moves.push(['open a note', (await scrolled()) - start]);
          await page.click('.tour-box.is-live .tour-note-close');
          await page.waitForTimeout(250);
          moves.push(['Close', (await scrolled()) - start]);
          const again = await lowest();
          if (again) {
            await page.mouse.click(again.x, again.y);
            await page.waitForTimeout(250);
            await page.keyboard.press('Escape');
            await page.waitForTimeout(250);
            moves.push(['Esc', (await scrolled()) - start]);
          }
        }
        // The highest marker that can be clicked: open its note, put the focus on
        // the note's close button, scroll the marker out of the window, press Esc.
        const highest = await page.evaluate(() => {
          const list = [...document.querySelectorAll('.tour-box.is-live .tour-marker')].filter((b) => !b.hidden).map((b) => [b, b.getBoundingClientRect()]);
          const hit = list.filter(([b, r]) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b).sort((a, b) => a[1].top - b[1].top)[0];
          return hit && { x: hit[1].left + hit[1].width / 2, y: hit[1].top + hit[1].height / 2 };
        });
        if (highest) {
          await page.mouse.click(highest.x, highest.y);
          await page.waitForTimeout(250);
          await page.focus('.tour-box.is-live .tour-note-close');
          await page.evaluate(() => window.scrollBy(0, document.querySelector('.tour-box.is-live .tour-marker.is-open').getBoundingClientRect().bottom + 20));
          await page.waitForTimeout(250);
          const out = await page.evaluate(() => document.querySelector('.tour-box.is-live .tour-marker.is-open').getBoundingClientRect().bottom < 0);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(250);
          back = { out, ...(await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return { marker: document.activeElement.classList.contains('tour-marker'), inWindow: r.top >= 0 && r.bottom <= innerHeight }; })) };
        }
      }
      check('3D tour: opening and closing a note near the bottom of the window does not move the page', live && moves.length === 3 && moves.every(([, moved]) => moved === 0), JSON.stringify({ live, moves }));
      check('3D tour: Esc in a note whose marker is out of the window brings the marker back into it', Boolean(back && back.out && back.marker && back.inWindow), JSON.stringify({ live, back }));
      check('no console errors (3D tour)', errors.length === 0, errors.join(' | '));
      await ctx.close();
      await gl.close();
    }

    // The home page as it opens: the button sits on none of its first buttons
    // (Get matched, Read the guides), the labels of its drawing (their boxes, not
    // only their words) or the links of its row of services. Where none of them
    // is near it, it is shown; in a wide window it is.
    const MORE = {
      ...SIZES,
      'iPhone 11': devices['iPhone 11'],
      'iPhone 15': devices['iPhone 15'],
      'Pixel 7': devices['Pixel 7'],
      'iPhone 14 Pro Max': devices['iPhone 14 Pro Max'],
      'iPad Mini': devices['iPad Mini'],
      'iPad Mini landscape': devices['iPad Mini landscape'],
      '1024x768': { viewport: { width: 1024, height: 768 } },
      '1280x720': { viewport: { width: 1280, height: 720 } },
      '1366x768': { viewport: { width: 1366, height: 768 } },
      '1440x900': { viewport: { width: 1440, height: 900 } },
      '1920x1080': { viewport: { width: 1920, height: 1080 } },
    };
    // What the button covers of the home page's first screen: the controls of
    // its first buttons and its services, and the boxes of its drawing's labels.
    const heroUnder = async (page) => {
      const measured = await page.evaluate(measureLauncher, { within: '.hero .actions, .hero .schedule', keep: KEEP_CLEAR });
      const labels = await page.evaluate(measureLauncher, { within: '.hero .zone-tag', boxes: true, keep: KEEP_CLEAR });
      return { ...measured, hits: [...measured.hits.filter((hit) => !hit.startsWith('text ')), ...labels.hits.map((hit) => `drawing label ${hit}`)] };
    };
    for (const name of Object.keys(MORE)) {
      const { ctx, page, errors } = await open(browser, { device: MORE[name] });
      const covered = [];
      const shown = [];
      for (const url of [BASE, DEMO]) {
        await go(page, url);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
        await frames(page);
        const measured = await heroUnder(page);
        const where = url.replace(BASE, '') || '/';
        if (!measured.present) covered.push(`${where}: the assistant drew no button`);
        else if (measured.hits.length) covered.push(`${where}: ${measured.hits.join(', ')}`);
        else if (measured.nothingNear && !measured.shown) covered.push(`${where}: stepped aside with nothing to keep clear near it`);
        shown.push(measured.shown);
      }
      check(`home page as it opens, ${name}: the assistant button sits on none of its first buttons, its drawing's labels or its services, and is shown where none is near`, covered.length === 0, covered.join(' | '));
      if (['1440x900', '1920x1080'].includes(name)) check(`home page as it opens, ${name}: with nothing to keep clear under it, the assistant button is shown`, shown.every(Boolean), JSON.stringify(shown));
      check(`no console errors (home page as it opens, ${name})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // Down the home page's first screen in 12px steps: the button never sits on
    // what it keeps clear, is shown wherever none of it is near, and once it has
    // stepped aside it comes back once, after the services, not in each gap
    // between them (on a phone they are stacked close together).
    for (const name of ['iPhone SE', 'iPhone 13', 'Pixel 7', 'iPhone 14 Pro Max', '1024x768', '1280x800']) {
      const { ctx, page, errors } = await open(browser, { device: MORE[name] });
      const wrong = [];
      const runs = {};
      for (const url of [BASE, DEMO]) {
        await go(page, url);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
        const where = url.replace(BASE, '') || '/';
        const end = await page.evaluate(() => Math.ceil(document.querySelector('.hero').getBoundingClientRect().bottom + window.scrollY + 200));
        const states = [];
        for (let y = 0; y <= end; y += 12) {
          await page.evaluate((y) => window.scrollTo(0, y), y);
          await frames(page);
          const measured = await heroUnder(page);
          if (measured.hits.length) wrong.push(`${where} ${y}px: on ${measured.hits.join(', ')}`);
          if (measured.nothingNear && !measured.shown) wrong.push(`${where} ${y}px: aside with nothing near`);
          if (states[states.length - 1]?.shown !== measured.shown) states.push({ shown: measured.shown, from: y });
        }
        runs[where] = states.map((state) => `${state.shown ? 'shown' : 'aside'} from ${state.from}px`).join(', ');
        const comebacks = states.filter((state, index) => state.shown && index > 0).length;
        if (comebacks > 1) wrong.push(`${where}: back ${comebacks} times`);
      }
      check(`home page scrolled, ${name}: the assistant button sits on nothing it keeps clear, is shown where none is near, and comes back once`, wrong.length === 0, `${wrong.slice(0, 8).join(' | ')} || ${JSON.stringify(runs)}`);
      check(`no console errors (home page scrolled, ${name})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // The button comes and goes with what is under it: on Help it is shown; on
    // the home page, over the row of services, it steps aside; in a wide window it
    // is back; scrolled past the services it is back; while it has the keyboard
    // focus it stays; once the focus moves on it steps aside again.
    {
      const { ctx, page, errors } = await open(browser, { device: SIZES['1280x800'] });
      const isShown = async () => { await frames(page); return (await underLauncher(page)).shown; };
      const seen = {};
      await go(page, `${BASE}#help`);
      seen.help = await isShown();
      await page.evaluate(() => { location.hash = '#home'; });
      await page.waitForSelector('main .hero');
      seen.home = await isShown();
      await page.setViewportSize({ width: 1920, height: 1080 });
      seen.wide = await isShown();
      await page.setViewportSize({ width: 1280, height: 800 });
      seen.narrowAgain = await isShown();
      await page.evaluate(() => window.scrollTo(0, document.querySelector('.hero').getBoundingClientRect().bottom + window.scrollY + 10));
      seen.scrolled = await isShown();
      await page.focus('.assistant-launcher');
      await page.evaluate(() => window.scrollTo(0, 0));
      seen.focused = await isShown();
      await page.evaluate(() => document.getElementById('main').focus({ preventScroll: true }));
      seen.focusGone = await isShown();
      check('assistant button on the way: shown on Help, aside over the services, back in a wide window, back below them, kept while focused', seen.help && !seen.home && seen.wide && !seen.narrowAgain && seen.scrolled && seen.focused && !seen.focusGone, JSON.stringify(seen));
      check('no console errors (assistant button on the way)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // Opened in a wide window, where it is shown, then narrowed to 1280x800: the
    // button steps aside over the services.
    {
      const { ctx, page, errors } = await open(browser, { device: MORE['1920x1080'] });
      await go(page, BASE);
      await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
      await frames(page);
      const wide = (await underLauncher(page)).shown;
      await page.setViewportSize({ width: 1280, height: 800 });
      await frames(page);
      const narrowed = await heroUnder(page);
      check('home page opened wide, then narrowed to 1280x800: the assistant button steps aside over the services', wide && !narrowed.shown && !narrowed.hits.length, JSON.stringify({ wide, narrowed: narrowed.shown, hits: narrowed.hits }));
      check('no console errors (home page opened wide, then narrowed)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // The home page drawn again, with the same parts in new elements: a checklist
    // ticked in another tab of the browser redraws it. The button watches the new
    // ones, and stays aside over the services.
    {
      const { ctx, page, errors } = await open(browser, { device: SIZES['1280x800'] });
      let seen = {};
      try {
        await go(page, BASE);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
        await frames(page);
        seen.before = await page.evaluate(() => {
          document.querySelector('.hero .schedule').dataset.drawnBefore = '';
          return document.querySelector('.assistant-launcher').classList.contains('is-aside');
        });
        const other = await ctx.newPage();
        await go(other, `${BASE}#checklists`);
        await other.click('main label.check:has([data-check])', { timeout: 5000 });
        await other.close();
        await page.waitForTimeout(500);
        seen.redrawn = await page.evaluate(() => !document.querySelector('.hero .schedule').hasAttribute('data-drawn-before'));
        const measured = await heroUnder(page);
        seen.after = { aside: await page.evaluate(() => document.querySelector('.assistant-launcher').classList.contains('is-aside')), shown: measured.shown, hits: measured.hits };
      } catch (error) {
        seen.error = error.message.split('\n')[0];
      }
      check('home page drawn again with the same parts (a checklist ticked in another tab): the assistant button stays aside over the services', Boolean(!seen.error && seen.before && seen.redrawn && seen.after.aside && !seen.after.shown && !seen.after.hits.length), JSON.stringify(seen));
      check('no console errors (home page drawn again)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // The panel closed over the home page's row of services. From the keyboard
    // (Esc), the focus goes back to the button, which shows while it has it and
    // steps aside once it moves on. With a click on Close, the focus goes back to
    // it too, but it steps aside at once, so that a click there goes to the
    // service under it, as a tap would.
    {
      const { ctx, page, errors } = await open(browser, { device: SIZES['1280x800'] });
      const openOverHome = async () => {
        await go(page, `${BASE}#help`);
        await page.click('.assistant-launcher', { timeout: 5000 });
        await page.waitForSelector('.assistant-panel', { timeout: 5000 });
        await page.evaluate(() => { location.hash = '#home'; });
        await page.waitForSelector('main .hero');
      };
      const after = () => page.evaluate(() => ({ panel: Boolean(document.querySelector('.assistant-panel')), focus: document.activeElement?.className || document.activeElement?.tagName }));
      let esc = null;
      let click = null;
      let phase = 'esc';
      try {
        await openOverHome();
        await page.keyboard.press('Escape');
        await frames(page);
        esc = { ...(await after()), kept: (await underLauncher(page)).shown };
        await page.evaluate(() => document.getElementById('main').focus({ preventScroll: true }));
        await frames(page);
        esc.later = (await underLauncher(page)).shown;
        phase = 'click';
        await openOverHome();
        await page.click('.assistant-panel [data-assistant="close"]', { timeout: 5000 });
        await frames(page);
        click = { ...(await after()), shown: (await underLauncher(page)).shown };
        const at = await page.evaluate(() => { const box = document.querySelector('.assistant-launcher').getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2, under: document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest('a')?.textContent.trim().slice(0, 30) || null }; });
        await page.mouse.click(at.x, at.y);
        await page.waitForTimeout(300);
        click.under = at.under;
        click.went = await page.evaluate(() => ({ hash: location.hash, panel: Boolean(document.querySelector('.assistant-panel')) }));
      } catch (error) {
        const message = error.message.split('\n')[0];
        if (phase === 'esc') esc = { ...(esc || {}), error: message };
        else click = { ...(click || {}), error: message };
      }
      check('assistant closed with Esc over the home page: the focus is back on the button, which shows until the focus moves on', Boolean(esc && !esc.error && !esc.panel && /assistant-launcher/.test(esc.focus) && esc.kept && !esc.later), JSON.stringify(esc));
      check('assistant closed with a click over the home page: the focus is back on the button, which steps aside, so a click there goes to the service under it', Boolean(click && !click.error && !click.panel && /assistant-launcher/.test(click.focus) && !click.shown && click.under && click.went.hash !== '#home' && !click.went.panel), JSON.stringify(click));
      check('no console errors (assistant closed over the home page)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // From the keyboard and for a screen reader the stepped-aside button is still
    // there: a screen reader finds it, as it would a shown one; Shift+Tab from the
    // top of the home page reaches it, and it shows while it has the focus.
    {
      const { ctx, page, errors } = await open(browser, { device: SIZES['1280x800'] });
      await go(page, BASE);
      await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
      await frames(page);
      const start = await page.evaluate(() => document.activeElement?.tagName);
      const before = (await underLauncher(page)).shown;
      const read = await page.locator('#assistant-root').ariaSnapshot().catch((error) => `error: ${error.message.split('\n')[0]}`);
      check('assistant button stepped aside: a screen reader still finds it, by its name', !before && read.includes(`button "${copy.assistantLauncher}"`), JSON.stringify({ before, read }));
      await page.keyboard.press('Shift+Tab');
      await frames(page);
      const reached = await page.evaluate(() => Boolean(document.activeElement?.classList.contains('assistant-launcher')));
      const shown = (await underLauncher(page)).shown;
      // Even marked as stepped aside, a button with the keyboard focus is seen and can be clicked.
      const styled = await page.evaluate(() => {
        const launcher = document.querySelector('.assistant-launcher');
        launcher.classList.add('is-aside');
        const look = getComputedStyle(launcher);
        return { opacity: Number(look.opacity), pointer: look.pointerEvents };
      });
      check('assistant button from the keyboard: aside at the top of the home page, Shift+Tab reaches it, and it shows', start === 'BODY' && !before && reached && shown, JSON.stringify({ start, before, reached, shown }));
      check('assistant button with the keyboard focus: even marked as stepped aside, it is seen and can be clicked', styled.opacity === 1 && styled.pointer !== 'none', JSON.stringify(styled));
      check('no console errors (assistant button from the keyboard)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // After a click or a tap on Close the focus is back on the button, which
    // steps aside over what it keeps clear, also when the visitor typed in the
    // panel before. A key pressed then (Shift, here) makes that focus keyboard
    // focus: the button shows, with its focus ring, so that the focus is never
    // left on something nobody can see. Ctrl, Alt or Cmd alone, or a shortcut
    // with them (Ctrl+C, Cmd+C, Alt+C), does not. Over the home page's services, and
    // over the 3D tour's viewer.
    {
      const { ctx, page, errors } = await open(browser, { device: SIZES['1280x800'] });
      const state = () => page.evaluate(() => {
        const launcher = document.querySelector('.assistant-launcher');
        const look = getComputedStyle(launcher);
        return { focused: document.activeElement === launcher, opacity: Number(look.opacity), ring: launcher.matches(':focus-visible') && look.outlineStyle !== 'none' };
      });
      const seen = {};
      for (const where of ['services', 'tour']) {
        try {
          if (where === 'services') {
            await go(page, `${BASE}#help`);
            await page.click('.assistant-launcher', { timeout: 5000 });
            await page.waitForSelector('.assistant-panel', { timeout: 5000 });
            await page.evaluate(() => { location.hash = '#home'; });
            await page.waitForSelector('main .hero');
          } else {
            await go(page, `${BASE}#how`);
            await frames(page);
            await page.click('.assistant-launcher', { timeout: 5000 });
            await page.waitForSelector('.assistant-panel', { timeout: 5000 });
            // The page scrolled under the open panel, with the tour's viewer where the button will be.
            await page.evaluate(() => {
              const stage = document.querySelector('.tour-box .tour-stage').getBoundingClientRect();
              window.scrollBy(0, stage.top + stage.height / 2 - (window.innerHeight - 48));
            });
          }
          await page.waitForTimeout(200);
          await page.focus('#assistant-input');
          await page.keyboard.type('a');
          await page.click('.assistant-panel [data-assistant="close"]', { timeout: 5000 });
          await frames(page);
          const closed = await state();
          const shortcut = {};
          for (const key of ['Control', 'Alt', 'Meta', 'Control+c', 'Meta+c', 'Alt+c']) {
            await page.keyboard.press(key);
            await frames(page);
            await page.waitForTimeout(250);
            shortcut[key] = await state();
          }
          await page.keyboard.press('Shift');
          await frames(page);
          await page.waitForTimeout(250);
          seen[where] = { closed, shortcut, key: await state() };
        } catch (error) {
          seen[where] = { error: error.message.split('\n')[0] };
        }
      }
      const fine = (result) => Boolean(result && !result.error && result.closed.focused && result.closed.opacity === 0 && Object.values(result.shortcut).every((after) => after.opacity === 0) && result.key.focused && result.key.opacity === 1 && result.key.ring);
      check('assistant closed with a click over the services, then a key: the button, which has the focus, shows with its focus ring (not for Ctrl, Alt or Cmd, alone or in a shortcut)', fine(seen.services), JSON.stringify(seen.services));
      check('assistant closed with a click over the 3D tour, then a key: the button, which has the focus, shows with its focus ring (not for Ctrl, Alt or Cmd, alone or in a shortcut)', fine(seen.tour), JSON.stringify(seen.tour));
      check('no console errors (a key after the assistant closed with a click)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // The same on a phone, with taps: after a tap on Close (the visitor typed in
    // the panel first) the focus is back on the button, which steps aside over the
    // home page's first screen, so that a tap there reaches the page, not the button.
    {
      const { ctx, page, errors } = await open(browser, { device: MORE['iPhone 13'] });
      let seen = {};
      try {
        await go(page, `${BASE}#help`);
        await page.tap('.assistant-launcher', { timeout: 5000 });
        await page.waitForSelector('.assistant-panel', { timeout: 5000 });
        await page.evaluate(() => { location.hash = '#home'; });
        await page.waitForSelector('main .hero');
        await page.waitForTimeout(200);
        await page.tap('#assistant-input', { timeout: 5000 });
        await page.keyboard.type('a');
        await page.tap('.assistant-panel [data-assistant="close"]', { timeout: 5000 });
        await frames(page);
        seen = await page.evaluate(() => {
          const launcher = document.querySelector('.assistant-launcher');
          const box = launcher.getBoundingClientRect();
          return { focused: document.activeElement === launcher, aside: launcher.classList.contains('is-aside'), opacity: Number(getComputedStyle(launcher).opacity), x: box.left + box.width / 2, y: box.top + box.height / 2 };
        });
        await page.touchscreen.tap(seen.x, seen.y);
        await page.waitForTimeout(300);
        seen.panel = await page.evaluate(() => Boolean(document.querySelector('.assistant-panel')));
      } catch (error) {
        seen.error = error.message.split('\n')[0];
      }
      check('assistant closed with a tap over the home page on a phone (after typing in it): the focus is back on the button, which steps aside, so a tap there reaches the page', Boolean(!seen.error && seen.focused && seen.aside && seen.opacity === 0 && seen.panel === false), JSON.stringify(seen));
      check('no console errors (assistant closed with a tap on a phone)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // In a browser without :focus-visible (there, matches(':focus-visible')
    // throws, and the page's rule for it is dropped), the button tells keyboard
    // focus by the last input: closed with Esc over the services, it shows; then,
    // in the same page, opened and closed with clicks, it steps aside, and stays
    // aside after Ctrl+C, Cmd+C and Alt+C; a key then brings it back. Shift+Tab from the top of the home page reaches it, and it
    // shows; so does Option+Tab, with which Safari reaches buttons, after a click
    // on the page. (Chromium does not move the focus for Option+Tab: the check
    // moves it, as Safari would.)
    {
      const { ctx, page, errors } = await open(browser, { device: SIZES['1280x800'] });
      await page.addInitScript(() => {
        const matches = Element.prototype.matches;
        Element.prototype.matches = function (selector) {
          if (String(selector).includes(':focus-visible')) throw new DOMException(`'${selector}' is not a valid selector`, 'SyntaxError');
          return matches.call(this, selector);
        };
      });
      // Such a browser drops the page's rule that shows the stepped-aside button while it has the focus.
      const dropRule = () => page.evaluate(() => {
        let dropped = 0;
        for (const sheet of document.styleSheets) {
          let rules = [];
          try {
            rules = sheet.cssRules;
          } catch {
            continue;
          }
          for (let index = rules.length - 1; index >= 0; index -= 1) {
            if (rules[index].selectorText?.includes('.assistant-launcher') && rules[index].selectorText.includes(':focus-visible')) {
              sheet.deleteRule(index);
              dropped += 1;
            }
          }
        }
        return dropped;
      });
      const state = () => page.evaluate(() => {
        const launcher = document.querySelector('.assistant-launcher');
        return { focused: Boolean(launcher && document.activeElement === launcher), aside: launcher?.classList.contains('is-aside') ?? null, opacity: launcher ? Number(getComputedStyle(launcher).opacity) : null };
      });
      const openOverHome = async () => {
        await page.evaluate(() => { location.hash = '#help'; });
        await page.waitForSelector('main .hero', { state: 'detached' });
        await frames(page);
        await page.click('.assistant-launcher', { timeout: 5000 });
        await page.waitForSelector('.assistant-panel', { timeout: 5000 });
        await page.evaluate(() => { location.hash = '#home'; });
        await page.waitForSelector('main .hero');
        await page.waitForTimeout(200);
      };
      const seen = {};
      try {
        await go(page, BASE);
        seen.dropped = await dropRule();
        await openOverHome();
        await page.keyboard.press('Escape');
        await frames(page);
        seen.esc = await state();
        await openOverHome();
        await page.click('.assistant-panel [data-assistant="close"]', { timeout: 5000 });
        await frames(page);
        seen.click = await state();
        seen.shortcuts = [];
        for (const key of ['Control+c', 'Meta+c', 'Alt+c']) {
          await page.keyboard.press(key);
          await frames(page);
          seen.shortcuts.push(await state());
        }
        await page.keyboard.press('Shift');
        await frames(page);
        seen.key = await state();
        // A fresh home page, at the top: Shift+Tab, then a click and Option+Tab.
        await go(page, BASE);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
        seen.dropped += await dropRule();
        await frames(page);
        seen.top = await state();
        await page.keyboard.press('Shift+Tab');
        await frames(page);
        seen.shiftTab = await state();
        await page.click('.hero h1');
        await frames(page);
        seen.clicked = await state();
        await page.keyboard.down('Alt');
        await page.keyboard.press('Tab');
        await page.keyboard.up('Alt');
        await page.evaluate(() => document.querySelector('.assistant-launcher').focus());
        await frames(page);
        seen.optionTab = await state();
      } catch (error) {
        seen.error = error.message.split('\n')[0];
      }
      const showing = (after) => Boolean(after?.focused && after.aside === false && after.opacity === 1);
      check('without :focus-visible: closed with Esc over the services, the assistant button shows; opened and closed with clicks, it steps aside (also after Ctrl+C, Cmd+C and Alt+C); a key brings it back', Boolean(!seen.error && seen.dropped === 2 && showing(seen.esc) && seen.click?.focused && seen.click.aside === true && seen.click.opacity === 0 && seen.shortcuts.length === 3 && seen.shortcuts.every((after) => after.focused && after.aside === true && after.opacity === 0) && showing(seen.key)), JSON.stringify(seen));
      check('without :focus-visible: at the top of the home page Shift+Tab reaches the stepped-aside button and it shows; after a click on the page, so does Option+Tab (as Safari reaches buttons)', Boolean(!seen.error && seen.dropped === 2 && seen.top?.aside === true && showing(seen.shiftTab) && !seen.clicked?.focused && showing(seen.optionTab)), JSON.stringify(seen));
      check('no console errors (without :focus-visible)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // With scroll bars that take room (as on Windows), closing the panel in a
    // narrow window, where it covers the page, brings the page's scroll bar back,
    // and the button moves left with it. It is measured where it then stays (the
    // box it watches is its own), and is never seen over what it keeps clear.
    {
      const bars = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
      for (const viewport of [{ width: 480, height: 760 }, { width: 600, height: 800 }]) {
        const name = `${viewport.width}x${viewport.height}`;
        const { ctx, page, errors } = await open(bars, { device: { viewport }, motion: true });
        await page.addInitScript(watchFrames, KEEP_CLEAR);
        await page.addInitScript(() => {
          const Watcher = window.IntersectionObserver;
          window.IntersectionObserver = class extends Watcher {
            constructor(callback, options = {}) {
              super(callback, options);
              window.__rootMargin = options.rootMargin || '';
            }
          };
        });
        let result = {};
        try {
          await go(page, `${BASE}#help`);
          await page.click('.assistant-launcher', { timeout: 5000 });
          await page.waitForSelector('.assistant-panel', { timeout: 5000 });
          await page.evaluate(() => { location.hash = '#home'; });
          await page.waitForSelector('main .hero');
          await page.waitForTimeout(300);
          await page.evaluate(() => window.__overClear.splice(0));
          await page.click('.assistant-panel [data-assistant="close"]', { timeout: 5000 });
          await page.waitForTimeout(500);
          result = await page.evaluate(() => {
            const box = document.querySelector('.assistant-launcher').getBoundingClientRect();
            const view = document.documentElement;
            const want = [box.top - 8, view.clientWidth - box.right - 8, view.clientHeight - box.bottom - 8, box.left - 8].map((gap) => `${-Math.max(0, Math.floor(gap))}px`).join(' ');
            return { bar: window.innerWidth - view.clientWidth, watched: window.__rootMargin, want, over: window.__overClear.splice(0) };
          });
        } catch (error) {
          result.error = error.message.split('\n')[0];
        }
        check(`assistant closed in a narrow window with scroll bars (${name}): the button is measured where it stays, and is never seen over what it keeps clear`, Boolean(!result.error && result.bar > 0 && result.watched === result.want && result.over.length === 0), JSON.stringify(result));
        check(`no console errors (assistant closed with scroll bars, ${name})`, errors.length === 0, errors.join(' | '));
        await ctx.close();
      }
      await bars.close();
    }

    // On a phone the home page's first buttons, its drawing's labels and its row
    // of services are stacked close together. At every width from 320 to 680px,
    // in each gap of less than 300px between two of them the button stays aside
    // (near either end of the gap and in its middle), so that it comes back once,
    // after them; in the middle of a wider gap it is shown.
    {
      const { ctx, page, errors } = await open(browser, { device: { viewport: { width: 400, height: 640 }, isMobile: true, hasTouch: true } });
      const wrong = [];
      let tested = 0;
      for (const url of [BASE, DEMO]) {
        await go(page, url);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
        for (let width = 320; width <= 680; width += 8) {
          await page.setViewportSize({ width, height: 640 });
          await frames(page);
          const spots = await page.evaluate(async (keep) => {
            const wait = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0))));
            window.scrollTo(0, 0);
            await wait();
            const launcher = document.querySelector('.assistant-launcher');
            const box = launcher.getBoundingClientRect();
            // The parts in the button's column, from the top, with the ones that
            // overlap joined. Its own room is 8px: `room` 5 finds those surely in
            // it, 11 those that may be.
            const runs = (room) => {
              const found = [];
              [...document.querySelectorAll(keep)]
                .map((element) => element.getBoundingClientRect())
                .filter((rect) => (rect.width || rect.height) && rect.right > box.left - room && rect.left < box.right + room)
                .map((rect) => ({ top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY }))
                .sort((a, b) => a.top - b.top)
                .forEach((rect) => {
                  const last = found[found.length - 1];
                  if (last && rect.top <= last.bottom) last.bottom = Math.max(last.bottom, rect.bottom);
                  else found.push({ ...rect });
                });
              return found.slice(1).map((run, index) => ({ above: found[index].bottom, below: run.top }));
            };
            const most = document.documentElement.scrollHeight - window.innerHeight;
            const half = box.height / 2 + 8 + 3;
            // Aside in a gap of less than 300px between parts surely in its column
            // (another part in it would only make the gap smaller), near either end
            // and in the middle; shown in the middle of a wider gap between any
            // parts that may be in it.
            const places = [
              ...runs(5).filter(({ above, below }) => below - above < 297 && below - above > 2 * half + 2).flatMap(({ above, below }) => [above + half + 1, (above + below) / 2, below - half - 1].map((place) => ({ above, below, place, want: 'aside' }))),
              ...runs(11).filter(({ above, below }) => below - above > 303).map(({ above, below }) => ({ above, below, place: (above + below) / 2, want: 'shown' })),
            ];
            const found = [];
            for (const { above, below, place, want } of places) {
              const gap = below - above;
              {
                const y = Math.round(place - (box.top + box.height / 2));
                if (y < 0 || y > most) continue;
                window.scrollTo(0, y);
                await wait();
                found.push({ gap: Math.round(gap), into: Math.round(place - above), y: Math.round(window.scrollY), want, got: launcher.classList.contains('is-aside') ? 'aside' : 'shown' });
              }
            }
            return found;
          }, KEEP_CLEAR);
          tested += spots.length;
          spots.filter((spot) => spot.got !== spot.want).forEach((spot) => wrong.push(`${url.replace(BASE, '') || '/'} ${width}px wide, ${spot.y}px down, ${spot.into}px into a gap of ${spot.gap}px: ${spot.got}`));
        }
      }
      check('home page on a phone, at every width from 320 to 680px: in each gap of less than 300px between what the assistant button keeps clear it stays aside, and in the middle of a wider gap it is shown', tested > 100 && wrong.length === 0, `${tested} places; ${wrong.slice(0, 8).join(' | ')}`);
      check('no console errors (home page on a phone, at every width)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // A part moves under the button without a scroll, as when the page's layout
    // changes (a picture or a font loads above): the row of services moves down
    // under it (moved by a transform here, which the browser does not anchor the
    // scroll to), and the button steps aside; it moves back, and the button is back.
    {
      const { ctx, page, errors } = await open(browser, { device: SIZES['1280x800'] });
      await go(page, BASE);
      await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
      const seen = await page.evaluate(async () => {
        const wait = (count) => new Promise((resolve) => { const next = (left) => (left ? requestAnimationFrame(() => next(left - 1)) : setTimeout(resolve, 0)); next(count); });
        const launcher = document.querySelector('.assistant-launcher');
        const services = document.querySelector('.hero .schedule');
        // The services' lower edge 60px above the button.
        window.scrollTo(0, services.getBoundingClientRect().bottom + window.scrollY - (launcher.getBoundingClientRect().top - 60));
        await wait(3);
        const before = launcher.classList.contains('is-aside');
        services.style.transform = 'translateY(120px)';
        await wait(3);
        const moved = launcher.classList.contains('is-aside');
        services.style.transform = '';
        await wait(3);
        const back = launcher.classList.contains('is-aside');
        return { before, moved, back };
      });
      check('assistant button as the page\'s layout changes without a scroll: the services move under it and it steps aside; they move back and it is back', !seen.before && seen.moved && !seen.back, JSON.stringify(seen));
      check('no console errors (the page\'s layout changes under the assistant button)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // On a phone the browser's toolbar goes away as the visitor scrolls down: the
    // window grows (with a resize) and the button, fixed to its bottom, moves down
    // with it, while the page's clientHeight stays what it was with the toolbar
    // shown (Chrome on Android and Safari on the iPhone keep it so). The 3D tour's
    // viewer then comes up under the button, in 4px steps: wherever it is surely
    // within the button's room, the button is aside, and a tap there reaches the page.
    {
      const wrong = [];
      const seen = {};
      for (const [name, width, shown, hidden] of [['iPhone 13', 390, 664, 750], ['Pixel 7', 412, 783, 839]]) {
        const { ctx, page, errors } = await open(browser, { device: { ...MORE[name], viewport: { width, height: shown } } });
        await page.addInitScript(() => {
          const real = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');
          Object.defineProperty(Element.prototype, 'clientHeight', {
            configurable: true,
            get() {
              const value = real.get.call(this);
              return this === document.documentElement && window.__toolbarShown ? window.__toolbarShown : value;
            },
          });
        });
        try {
          await go(page, `${BASE}#how`);
          await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
          const top = await page.evaluate(() => document.querySelector('.tour-box .tour-stage').getBoundingClientRect().top + window.scrollY);
          await page.evaluate((y) => window.scrollTo(0, y), Math.round(top - shown - 60));
          await frames(page);
          // The toolbar goes: the window grows, and clientHeight stays.
          await page.evaluate((height) => { window.__toolbarShown = height; }, shown);
          await page.setViewportSize({ width, height: hidden });
          await frames(page);
          await page.waitForTimeout(100);
          const box = await page.evaluate(() => {
            const rect = document.querySelector('.assistant-launcher').getBoundingClientRect();
            return { top: rect.top, bottom: rect.bottom, client: document.documentElement.clientHeight, inner: window.innerHeight };
          });
          seen[name] = { ...box, tested: 0 };
          for (let edge = Math.ceil(box.bottom + 40); edge >= box.top - 20; edge -= 4) {
            await page.evaluate((y) => window.scrollTo(0, y), Math.round(top - edge));
            await frames(page);
            const at = await page.evaluate(() => {
              const launcher = document.querySelector('.assistant-launcher');
              const rect = launcher.getBoundingClientRect();
              const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
              return { stage: document.querySelector('.tour-box .tour-stage').getBoundingClientRect().top, aside: launcher.classList.contains('is-aside'), opacity: Number(getComputedStyle(launcher).opacity), reaches: hit?.closest('.assistant-launcher') ? 'the button' : 'the page' };
            });
            if (at.stage > box.bottom + 5) continue;
            seen[name].tested += 1;
            if (!at.aside || at.opacity !== 0 || at.reaches !== 'the page') wrong.push(`${name}, the viewer's top at ${Math.round(at.stage)}px (the button ${Math.round(box.top)}-${Math.round(box.bottom)}px): ${at.aside ? 'aside' : 'shown'}, a tap reaches ${at.reaches}`);
          }
        } catch (error) {
          seen[name] = { ...(seen[name] || {}), error: error.message.split('\n')[0] };
        }
        if (errors.length) wrong.push(`${name}: ${errors.join(' | ')}`);
        await ctx.close();
      }
      const played = Object.entries(seen).every(([, at]) => !at.error && at.client < at.inner && at.bottom > at.client && at.tested > 10);
      check('a phone whose toolbar has gone (the button below the page\'s clientHeight): wherever the 3D tour\'s viewer is within the button\'s room, the button is aside, and a tap there reaches the page; no console errors', played && wrong.length === 0, `${JSON.stringify(seen)} ${wrong.slice(0, 6).join(' | ')}`);
    }

    // A 3D tour opened in a dialog over a contractor's profile (the demo) lies
    // above the button, which is under the dialog's backdrop: there is nothing for
    // the button to keep clear, and it does not change as the dialog scrolls (it
    // does not blink behind the backdrop). Closed with Esc, the dialog gives the
    // focus back, and the button is shown. Also in a browser without :modal
    // (there, matches(':modal') throws).
    for (const [name, label, modal] of [['1280x800', '1280x800', true], ['1366x768', '1366x768', true], ['1280x800', '1280x800, without :modal', false]]) {
      const { ctx, page, errors } = await open(browser, { device: MORE[name] });
      if (!modal) {
        await page.addInitScript(() => {
          const matches = Element.prototype.matches;
          Element.prototype.matches = function (selector) {
            if (String(selector).includes(':modal')) throw new DOMException(`'${selector}' is not a valid selector.`, 'SyntaxError');
            return matches.call(this, selector);
          };
        });
      }
      let seen = {};
      try {
        await go(page, `${DEMO}#profile/harbour-pine`);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
        await page.click('[data-tour-open]', { timeout: 5000 });
        await page.waitForSelector('dialog[open] .tour-stage', { timeout: 5000 });
        await page.waitForTimeout(300);
        const aside = () => page.evaluate(() => document.querySelector('.assistant-launcher').classList.contains('is-aside'));
        seen.near = await page.evaluate(() => {
          const stage = document.querySelector('dialog[open] .tour-stage').getBoundingClientRect();
          const button = document.querySelector('.assistant-launcher').getBoundingClientRect();
          return stage.right > button.left - 8 && stage.bottom > button.top - 8;
        });
        await page.evaluate(() => {
          const launcher = document.querySelector('.assistant-launcher');
          window.__changes = [];
          new MutationObserver(() => window.__changes.push(launcher.classList.contains('is-aside') ? 'aside' : 'shown')).observe(launcher, { attributes: true, attributeFilter: ['class'] });
        });
        seen.opened = await aside();
        const head = await page.evaluate(() => { const rect = document.querySelector('dialog[open] .dialog-head').getBoundingClientRect(); return { x: rect.left + 40, y: rect.top + rect.height / 2 }; });
        await page.mouse.move(head.x, head.y);
        await page.mouse.wheel(0, 160);
        await page.waitForTimeout(400);
        seen.scrolled = await page.evaluate(() => document.querySelector('dialog[open]').scrollTop);
        seen.down = await aside();
        await page.mouse.wheel(0, -160);
        await page.waitForTimeout(400);
        seen.up = await aside();
        seen.changes = await page.evaluate(() => window.__changes);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        seen.closed = await page.evaluate(() => ({ open: Boolean(document.querySelector('dialog[open]')), focus: Boolean(document.activeElement?.matches('[data-tour-open]')), aside: document.querySelector('.assistant-launcher').classList.contains('is-aside') }));
      } catch (error) {
        seen.error = error.message.split('\n')[0];
      }
      check(`3D tour in a dialog over a profile, ${label}: the assistant button under its backdrop stays as it is as the dialog scrolls, and is shown when it closes`, Boolean(!seen.error && seen.near && seen.scrolled > 0 && seen.opened === false && seen.down === false && seen.up === false && seen.changes.length === 0 && !seen.closed.open && seen.closed.focus && !seen.closed.aside), JSON.stringify(seen));
      check(`no console errors (3D tour in a dialog, ${label})`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // Where a drawing's label lies within a pixel of the button's room (915x412,
    // about 462px down), measuring again with nothing changed (a resize) leaves
    // the button as it is: what it measures and what tells it to measure agree.
    // (The labels have an outline, which the page's observer counts in their box.)
    {
      const { ctx, page, errors } = await open(browser, { device: { viewport: { width: 915, height: 412 } } });
      await go(page, BASE);
      await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
      const flips = [];
      for (let y = 455; y <= 470; y += 1) {
        const changes = await page.evaluate((y) => new Promise((resolve) => {
          window.scrollTo(0, y);
          const wait = (count, done) => (count ? requestAnimationFrame(() => wait(count - 1, done)) : done());
          wait(4, () => {
            const launcher = document.querySelector('.assistant-launcher');
            const seen = [];
            const watch = new MutationObserver(() => seen.push(launcher.classList.contains('is-aside') ? 'aside' : 'shown'));
            watch.observe(launcher, { attributes: true, attributeFilter: ['class'] });
            window.dispatchEvent(new Event('resize'));
            wait(10, () => { watch.disconnect(); resolve(seen); });
          });
        }), y);
        if (changes.length) flips.push(`${y}px: ${changes.join(', then ')}`);
      }
      check('assistant button at the edge of its room (915x412): measured again with nothing changed, it stays as it is', flips.length === 0, flips.join(' | '));
      check('no console errors (the edge of the assistant button\'s room)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // Frame by frame, just before each is painted, with motion allowed (as most
    // visitors have it) and without: the button is never seen over a part it
    // keeps clear. Not as the home page opens, not for a moment while it measures,
    // not while fading; not when the page changes under it (Help, then the home
    // page); not while the page scrolls slowly, down and back up, past the home
    // page's first screen and a 3D tour, before it starts and while it runs.
    {
      const gl = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
      const recorded = (page) => page.evaluate(() => ({ over: window.__overClear.splice(0), frames: window.__frames, drawn: window.__drawn, fading: window.__fading }));
      for (const motion of [true, false]) {
        for (const name of ['iPhone SE', 'iPhone 13', 'iPad Mini landscape', '1024x768', '1280x800', '1366x768']) {
          const { ctx, page, errors } = await open(gl, { device: MORE[name], motion });
          await page.addInitScript(watchFrames, KEEP_CLEAR);
          const over = [];
          const drawn = [];
          for (const url of [BASE, DEMO]) {
            await go(page, url);
            await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(500);
            const seen = await recorded(page);
            drawn.push(seen.drawn);
            over.push(...seen.over.map((frame) => `${url.replace(BASE, '') || '/'} ${frame}`));
          }
          check(`frame by frame, home page as it opens, ${name}${motion ? ', with motion' : ''}: the assistant button is never seen over what it keeps clear`, Math.min(...drawn) > 10 && over.length === 0, `${drawn.join(' and ')} frames with the button; ${over.slice(0, 6).join(' | ')}`);
          check(`no console errors (frame by frame, home page as it opens, ${name}${motion ? ', with motion' : ''})`, errors.length === 0, errors.join(' | '));
          await ctx.close();
        }
      }
      for (const name of ['iPhone SE', '1280x800']) {
        const { ctx, page, errors } = await open(gl, { device: MORE[name], motion: true });
        await page.addInitScript(watchFrames, KEEP_CLEAR);
        const over = [];
        await go(page, `${BASE}#help`);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(300);
        await recorded(page);
        await page.evaluate(() => { location.hash = '#home'; });
        await page.waitForSelector('main .hero');
        await page.waitForTimeout(500);
        const atHome = await recorded(page);
        over.push(...atHome.over.map((frame) => `Help to home: ${frame}`));
        const heroEnd = await page.evaluate(() => Math.ceil(document.querySelector('.hero').getBoundingClientRect().bottom + window.scrollY + 100));
        const steps = (await slowScroll(page, 0, heroEnd)) + (await slowScroll(page, heroEnd, 0));
        const scrolled = await recorded(page);
        over.push(...scrolled.over.map((frame) => `home, slow scroll: ${frame}`));
        const counted = { frames: scrolled.frames - atHome.frames, steps, fading: scrolled.fading - atHome.fading };
        check(`frame by frame, ${name}, with motion: Help to the home page, and a slow scroll down and up its first screen; the assistant button is never seen over what it keeps clear, and fades back in`, over.length === 0 && counted.frames >= steps && counted.fading > 0, `${JSON.stringify(counted)} ${over.slice(0, 6).join(' | ')}`);
        check(`no console errors (frame by frame, Help to home and slow scroll, ${name})`, errors.length === 0, errors.join(' | '));
        await ctx.close();
      }
      for (const name of ['iPhone 13', '1280x800']) {
        const { ctx, page, errors } = await open(gl, { device: MORE[name], motion: true });
        await page.addInitScript(watchFrames, KEEP_CLEAR);
        const over = [];
        await go(page, `${BASE}#how`);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
        const span = () => page.evaluate(() => {
          const stage = document.querySelector('.tour-box .tour-stage').getBoundingClientRect();
          return { from: Math.max(0, Math.floor(stage.top + window.scrollY - window.innerHeight)), to: Math.ceil(stage.bottom + window.scrollY + 50) };
        });
        const short = [];
        const scroll = async (when) => {
          const start = (await recorded(page)).frames;
          const { from, to } = await span();
          const steps = (await slowScroll(page, from, to)) + (await slowScroll(page, to, from));
          const seen = await recorded(page);
          if (seen.frames - start < steps) short.push(`${when}: ${seen.frames - start} frames for ${steps} steps`);
          over.push(...seen.over.map((frame) => `${when}: ${frame}`));
        };
        await scroll('poster');
        const box = page.locator('.tour-box').first();
        await box.scrollIntoViewIfNeeded();
        await box.locator('[data-action="start-tour"]').click();
        const live = await page.waitForSelector('.tour-box.is-live', { timeout: 20000 }).then(() => true, () => false);
        await page.waitForTimeout(800);
        if (live) await scroll('running');
        check(`frame by frame, 3D tour, ${name}, with motion: a slow scroll down and up past it, before it starts and while it runs; the assistant button is never seen over it`, live && over.length === 0 && short.length === 0, `${live ? '' : 'the tour did not start; '}${[...short, ...over].slice(0, 6).join(' | ')}`);
        check(`no console errors (frame by frame, 3D tour, ${name})`, errors.length === 0, errors.join(' | '));
        await ctx.close();
      }
      await gl.close();
    }

    // Frame by frame, as visitors scroll: a swipe or the mouse wheel moves the
    // page many pixels a frame, more than the button's room. The button measures
    // as the page scrolls, so it steps aside in the very frame that brings a part
    // under it: it is never seen over what it keeps clear, at 16, 24 or 48px a
    // frame, with the wheel, or with Page Up, Page Down and Home.
    {
      const gl = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
      for (const name of ['1280x800', '1366x768', 'iPhone 13']) {
        const { ctx, page, errors } = await open(gl, { device: MORE[name], motion: true });
        await page.addInitScript(watchFrames, KEEP_CLEAR);
        const desk = !MORE[name].isMobile;
        const over = [];
        const short = [];
        const run = async (label, scroll) => {
          const start = await page.evaluate(() => { window.__overClear.splice(0); return window.__frames; });
          const steps = await scroll();
          const seen = await page.evaluate(() => ({ over: window.__overClear.splice(0), frames: window.__frames }));
          if (seen.frames - start < steps) short.push(`${label}: ${seen.frames - start} frames for ${steps} steps`);
          over.push(...seen.over.map((frame) => `${label}: ${frame}`));
        };
        const at = async (y) => { await page.evaluate((y) => window.scrollTo(0, y), y); await frames(page); await page.waitForTimeout(200); };
        const keys = async (key, times) => { for (let time = 0; time < times; time += 1) { await page.keyboard.press(key); await page.waitForTimeout(500); } return 0; };
        const wheel = async (deltaY, times) => { for (let time = 0; time < times; time += 1) { await page.mouse.wheel(0, deltaY); await page.waitForTimeout(60); } await page.waitForTimeout(400); return 0; };
        await go(page, BASE);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(300);
        const heroEnd = await page.evaluate(() => Math.ceil(document.querySelector('.hero').getBoundingClientRect().bottom + window.scrollY + 100));
        for (const step of [16, 24, 48]) {
          await run(`home, ${step}px a frame down`, () => swipe(page, 0, heroEnd, step));
          await run(`home, ${step}px a frame up`, () => swipe(page, heroEnd, 0, step));
        }
        if (desk) {
          await page.mouse.move(600, 300);
          await at(700);
          await run('home, the wheel up to the top', () => wheel(-100, 8));
          await at(700);
          await run('home, Home', () => keys('Home', 1));
          await at(900);
          await run('home, Page Up to the top', () => keys('PageUp', 3));
        }
        await go(page, `${BASE}#how`);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(300);
        const { from, to } = await page.evaluate(() => {
          const stage = document.querySelector('.tour-box .tour-stage').getBoundingClientRect();
          return { from: Math.max(0, Math.floor(stage.top + window.scrollY - window.innerHeight)), to: Math.ceil(stage.bottom + window.scrollY + 100) };
        });
        for (const step of [16, 24, 48]) {
          await run(`3D tour, ${step}px a frame down`, () => swipe(page, from, to, step));
          await run(`3D tour, ${step}px a frame up`, () => swipe(page, to, from, step));
        }
        if (desk) {
          await page.mouse.move(600, 300);
          await at(from);
          await run('3D tour, the wheel down and up', async () => { await wheel(100, 14); return wheel(-100, 14); });
          await at(from);
          await run('3D tour, Page Down and Page Up', async () => { await keys('PageDown', 4); return keys('PageUp', 4); });
        }
        check(`frame by frame, as a visitor scrolls, ${name}: swipes at 16, 24 and 48px a frame${desk ? ', the wheel, Page Up, Page Down and Home' : ''}, on the home page and past a 3D tour; the assistant button is never seen over what it keeps clear`, over.length === 0 && short.length === 0, [...short, ...over].slice(0, 6).join(' | '));
        check(`no console errors (frame by frame, as a visitor scrolls, ${name})`, errors.length === 0, errors.join(' | '));
        await ctx.close();
      }
      await gl.close();
    }

    // What the screen shows as a visitor scrolls. For a wheel, a swipe, the
    // scroll bar, the keys or the middle button's autoscroll the browser scrolls
    // the page by itself, and can draw a frame of it before the page has
    // answered: while the visitor scrolls, the button keeps more room on the side
    // the page comes from. Recorded as the browser draws them (a screencast, with
    // the page's scroll offset in each frame; the button painted magenta), the
    // parts coming at the button from either side, from 150px away or more: the
    // wheel, a swipe and the scroll bar at 20 and 40px a frame, a swipe and the
    // scroll bar also after the finger or the thumb has been held still for a
    // moment; 8 presses of an arrow key, and Page Up or Down; autoscroll with the
    // middle button held, and toggled (pressed and let go, then pressed again to
    // stop). No frame shows the button over the home page's services or the 3D
    // tour's viewer, and in each pass some frame shows it (the paint is seen).
    {
      const gl = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-blink-features=MiddleClickAutoscroll'], ignoreDefaultArgs: ['--hide-scrollbars'] });
      const wrong = [];
      const passes = [];
      for (const name of ['1280x800', 'iPhone 13']) {
        const { ctx, page, errors } = await open(gl, { device: { ...MORE[name], deviceScaleFactor: 1 }, motion: true });
        await page.addInitScript(paintLauncher);
        const desk = !MORE[name].isMobile;
        const cdp = await ctx.newCDPSession(page);
        const recording = await record(page);
        // The page at rest: the button's box, the parts in its column (in the
        // page's coordinates), and the scroll bar.
        const geometry = () => page.evaluate((keep) => {
          const box = document.querySelector('.assistant-launcher').getBoundingClientRect();
          const view = document.documentElement;
          const parts = [...document.querySelectorAll(keep)]
            .map((element) => ({ name: element.getAttribute('class'), rect: element.getBoundingClientRect() }))
            .filter(({ rect }) => (rect.width || rect.height) && rect.right > box.left && rect.left < box.right)
            .map(({ name, rect }) => ({ name, top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY }));
          return { box: { left: box.left, right: box.right, top: box.top, bottom: box.bottom }, parts, bar: (view.clientWidth + window.innerWidth) / 2, height: view.clientHeight, length: view.scrollHeight, most: view.scrollHeight - view.clientHeight };
        }, KEEP_CLEAR);
        // A visitor's scroll, down (`way` 1) or up (-1). The wheel, a swipe and the
        // scroll bar's thumb: 300px, `step` px a frame, the finger or the thumb held
        // still for `rest` ms first. The arrow keys: 8 presses; the page keys: one.
        // Autoscroll: the mouse `step` px from where the middle button was pressed,
        // for a second.
        const scroll = async (how, way, step, rest, geo) => {
          if (how === 'wheel') {
            await page.mouse.move(40, 300);
            for (let moved = 0; moved < 300; moved += step) { await page.mouse.wheel(0, way * step); await page.waitForTimeout(16); }
          } else if (how === 'swipe') {
            // The finger moves the other way from the scroll.
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 40, y: 500 }] });
            await page.waitForTimeout(rest);
            for (let moved = step; moved <= 300; moved += step) {
              await page.waitForTimeout(16);
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 40, y: 500 - way * moved }] });
            }
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          } else if (how === 'scroll bar') {
            // The thumb, held and dragged: a pixel of it moves the page by length / height.
            const y = await page.evaluate(() => window.scrollY);
            const thumb = ((y + geo.height / 2) / geo.length) * geo.height;
            await page.mouse.move(geo.bar, thumb);
            await page.mouse.down();
            await page.waitForTimeout(rest);
            for (let moved = step; moved <= 300; moved += step) { await page.mouse.move(geo.bar, thumb + (way * moved * geo.height) / geo.length); await page.waitForTimeout(16); }
            await page.mouse.up();
          } else if (how === 'arrow keys' || how === 'page keys') {
            await page.evaluate(() => document.activeElement?.blur());
            const key = how === 'arrow keys' ? (way > 0 ? 'ArrowDown' : 'ArrowUp') : (way > 0 ? 'PageDown' : 'PageUp');
            for (let time = 0; time < (how === 'arrow keys' ? 8 : 1); time += 1) { await page.keyboard.press(key); await page.waitForTimeout(16); }
          } else {
            await page.mouse.move(200, 400);
            await page.mouse.down({ button: 'middle' });
            if (how === 'autoscroll, toggled') await page.mouse.up({ button: 'middle' });
            for (let part = 1; part <= 10; part += 1) { await page.mouse.move(200, 400 + (way * step * part) / 10); await page.waitForTimeout(16); }
            await page.waitForTimeout(1000);
            if (how === 'autoscroll, toggled') await page.mouse.click(200, 400 + way * step, { button: 'middle' });
            else await page.mouse.up({ button: 'middle' });
          }
          await page.waitForTimeout(500);
        };
        // Each recorded frame in which a part lies under the button's box (at that
        // frame's offset) must not show the button.
        const run = async (where, how, way, step, rest, from, start, geo) => {
          await page.evaluate((y) => window.scrollTo(0, y), start);
          await frames(page);
          await page.waitForTimeout(300);
          recording.shots.splice(0);
          await scroll(how, way, step, rest, geo);
          const shots = recording.shots.splice(0);
          const pace = how.startsWith('autoscroll') ? `, the mouse ${step}px away` : step ? ` at ${step}px a frame` : '';
          const label = `${name}, ${where}, ${how} ${way > 0 ? 'down' : 'up'}${pace}${rest ? `, after ${rest}ms held still` : ''}, from ${from}px away`;
          let over = 0;
          let deepest = 0;
          let seen = 0;
          for (const shot of shots) {
            const under = geo.parts.map((part) => Math.min(part.bottom - shot.y, geo.box.bottom) - Math.max(part.top - shot.y, geo.box.top)).filter((depth) => depth > 1);
            const drawn = drawnIn(shot, geo.box);
            if (!under.length) seen += drawn ? 1 : 0;
            else if (drawn) {
              over += 1;
              deepest = Math.max(deepest, ...under);
            }
          }
          passes.push({ label, frames: shots.length, seen, moved: Math.max(0, ...shots.map((shot) => Math.abs(shot.y - start))) });
          if (over) wrong.push(`${label}: ${over} frame(s) with the button over a part, by up to ${Math.round(deepest)}px`);
        };
        // The passes toward a part from `from` px beyond the button's room: `edge` is where that part's near edge has to come.
        const toward = async (where, way, edge, geo) => {
          const at = (from) => Math.round(way > 0 ? edge - (geo.box.bottom + 8 + from) : edge - (geo.box.top - 8 - from));
          for (const how of desk ? ['wheel', 'scroll bar'] : ['swipe']) {
            for (const step of [20, 40]) {
              for (const from of [150, 157, 165]) await run(where, how, way, step, 0, from, at(from), geo);
              if (how !== 'wheel') await run(where, how, way, step, 250, 150, at(150), geo);
            }
          }
          if (!desk) return;
          for (const how of ['arrow keys', 'page keys']) {
            for (const from of [150, 165]) await run(where, how, way, 0, 0, from, at(from), geo);
          }
          for (const how of ['autoscroll, held', 'autoscroll, toggled']) {
            for (const step of [80, 200]) await run(where, how, way, step, 0, 200, at(200), geo);
          }
        };
        // The home page: its services come down onto the button as the visitor scrolls up.
        await go(page, BASE);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
        await page.waitForTimeout(300);
        let geo = await geometry();
        await toward('home', -1, Math.max(...geo.parts.map((part) => part.bottom)), geo);
        // The 3D tour: its viewer comes up from below as the visitor scrolls down, and down from above as they scroll up.
        await go(page, `${BASE}#how`);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
        await page.waitForTimeout(300);
        geo = await geometry();
        const stage = geo.parts.find((part) => /tour-stage/.test(part.name));
        await toward('3D tour', 1, stage.top, geo);
        await toward('3D tour', -1, stage.bottom, geo);
        await recording.stop();
        if (errors.length) wrong.push(`${name}: ${errors.join(' | ')}`);
        await ctx.close();
      }
      await gl.close();
      // Each pass scrolled the page (at least 150px, in at least 5 frames), and some frame of it shows the button.
      const short = passes.filter((pass) => pass.frames < 5 || pass.moved < 150 || !pass.seen);
      check('as a visitor scrolls (the frames the browser draws, with the wheel, a swipe, the scroll bar, the keys or autoscroll): the assistant button is never drawn over the home page\'s services or the 3D tour\'s viewer; no console errors', passes.length === 90 && !short.length && wrong.length === 0, `${passes.length} passes${short.length ? `; too short, or the button never seen: ${short.map((pass) => `${pass.label} (${pass.frames} frames, ${Math.round(pass.moved)}px, seen in ${pass.seen})`).join(', ')}` : ''}; ${wrong.slice(0, 8).join(' | ')}`);
    }

    // As the visitor's scroll slows down and speeds up again on its way to a part,
    // the button, once aside, stays aside: it does not come back while the page
    // is still moving toward that part, to go again a moment later. The notches
    // of a mouse wheel 250ms apart (one event each, which the browser plays out
    // over a few frames, fast, then slow), and a trackpad's uneven steps of 1 to
    // 14px a frame, at 1280x800; on an iPhone 13, a finger that moves 6px and 2px
    // a frame in turn. Toward the home page's services and the 3D tour's viewer.
    {
      const bench = await chromium.launch({ args: ['--enable-gpu-benchmarking'] });
      const wrong = [];
      const counted = { passes: 0, aside: 0 };
      // A seeded series of numbers from 0 to 1, the same in each run.
      const series = (seed) => {
        let state = seed >>> 0;
        return () => {
          state = (state * 1664525 + 1013904223) >>> 0;
          return state / 4294967296;
        };
      };
      for (const name of ['1280x800', 'iPhone 13']) {
        const { ctx, page, errors } = await open(bench, { device: MORE[name], motion: true });
        const cdp = await ctx.newCDPSession(page);
        // Frame by frame: the time, the page's offset, how far the part is from
        // the button's room (less than 0: in it), and whether the button is aside.
        const watch = (selector, way) => page.evaluate(([selector, way]) => {
          const launcher = document.querySelector('.assistant-launcher');
          const part = document.querySelector(selector);
          window.__frames = [];
          window.__watching = true;
          const tick = () => {
            const box = launcher.getBoundingClientRect();
            const rect = part.getBoundingClientRect();
            window.__frames.push({ time: performance.now(), y: window.scrollY, far: way > 0 ? rect.top - (box.bottom + 8) : box.top - 8 - rect.bottom, aside: launcher.classList.contains('is-aside') });
            if (window.__watching) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }, [selector, way]);
        // A pass: from `from` px beyond the room, the visitor's `move` toward the
        // part; then each time the button came back while the part was still
        // beyond the room and the page had moved in the last 100ms.
        const pass = async (label, selector, way, from, move) => {
          const start = await page.evaluate(([selector, way, from]) => {
            const box = document.querySelector('.assistant-launcher').getBoundingClientRect();
            const rect = document.querySelector(selector).getBoundingClientRect();
            return Math.round(window.scrollY + (way > 0 ? rect.top - (box.bottom + 8 + from) : rect.bottom - (box.top - 8 - from)));
          }, [selector, way, from]);
          await page.evaluate((y) => window.scrollTo(0, y), start);
          await frames(page);
          await page.waitForTimeout(250);
          await watch(selector, way);
          await move();
          await page.waitForTimeout(400);
          const log = await page.evaluate(() => {
            window.__watching = false;
            return window.__frames;
          });
          let moved = -Infinity;
          const back = [];
          log.forEach((frame, index) => {
            if (index && frame.y !== log[index - 1].y) moved = frame.time;
            if (index && log[index - 1].aside && !frame.aside && frame.far > 0 && frame.time - moved < 100) back.push(Math.round(frame.far));
          });
          counted.passes += 1;
          if (log.some((frame) => frame.aside)) counted.aside += 1;
          if (back.length) wrong.push(`${name}, ${label}, from ${from}px: back with the part ${back.join(', ')}px from the room`);
        };
        try {
          if (!MORE[name].isMobile) {
            const notch = (way) => page.evaluate((way) => new Promise((resolve) => chrome.gpuBenchmarking.smoothScrollByXY(0, way * 100, resolve, 400, 400, chrome.gpuBenchmarking.MOUSE_INPUT, 100000, false)), way);
            const notches = (way, from) => async () => {
              for (let count = Math.ceil((from + 60) / 100); count > 0; count -= 1) {
                const started = Date.now();
                await notch(way);
                await page.waitForTimeout(Math.max(0, 250 - (Date.now() - started)));
              }
            };
            const trackpad = (way, seed) => async () => {
              const next = series(seed);
              let step = 4;
              await page.mouse.move(60, 300);
              for (let moved = 0; moved < 360; moved += step) {
                step = Math.max(1, Math.min(14, step + Math.round((next() - 0.5) * 8)));
                await page.mouse.wheel(0, way * step);
                await page.waitForTimeout(16);
              }
            };
            for (const [where, path, selector, way] of [['home', '', '.hero .schedule', -1], ['3D tour', '#how', '.tour-box .tour-stage', 1]]) {
              await go(page, `${BASE}${path}`);
              await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
              await page.waitForTimeout(300);
              for (let from = 60; from <= 230; from += 10) await pass(`${where}, wheel notches`, selector, way, from, notches(way, from));
              for (let seed = 1; seed <= 6; seed += 1) await pass(`${where}, trackpad (series ${seed})`, selector, way, 300, trackpad(way, seed));
            }
          } else {
            const finger = (way) => async () => {
              let y = 600;
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y }] });
              for (let count = 0; count < 40; count += 1) {
                await page.waitForTimeout(16);
                y -= way * (count % 2 ? 2 : 6);
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 60, y }] });
              }
              await page.waitForTimeout(200);
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            };
            await go(page, `${BASE}#how`);
            await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
            await page.waitForTimeout(300);
            for (let from = 40; from <= 120; from += 16) {
              await pass('3D tour, a finger moving up', '.tour-box .tour-stage', 1, from, finger(1));
              await pass('3D tour, a finger moving down', '.tour-box .tour-stage', -1, from, finger(-1));
            }
          }
        } catch (error) {
          wrong.push(`${name}: ${error.message.split('\n')[0]}`);
        }
        if (errors.length) wrong.push(`${name}: ${errors.join(' | ')}`);
        await ctx.close();
      }
      await bench.close();
      // Each pass took the part into the button's room (so the button went aside).
      check('as the visitor\'s scroll slows down and speeds up again on its way to a part (mouse wheel notches, a trackpad, an uneven finger): the assistant button, once aside, does not come back while the page still moves toward it; no console errors', counted.passes === 60 && counted.aside === counted.passes && wrong.length === 0, `${JSON.stringify(counted)} ${wrong.slice(0, 8).join(' | ')}`);
    }

    // After a fast scroll that stops close to a part, but clear of the button's
    // room, the button is back in a moment, as the page is still. When it comes
    // back it fades in, in 0.15s. Once the visitor's scroll has ended (the wheel
    // still, the scroll bar let go), a script's jump (as Back and Forward make)
    // gets no lead: the button is shown with the services 40px beyond its room.
    // (A window with scroll bars.)
    {
      const bars = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
      const { ctx, page, errors } = await open(bars, { device: SIZES['1280x800'], motion: true });
      let seen = {};
      // From 300px further down, a jump by script to the services 40px beyond
      // the button's room; then, in each of the next 4 frames, whether it is aside.
      const jump = () => page.evaluate(async () => {
        const launcher = document.querySelector('.assistant-launcher');
        const services = document.querySelector('.hero .schedule');
        const to = Math.round(services.getBoundingClientRect().bottom + window.scrollY - (launcher.getBoundingClientRect().top - 8 - 40));
        window.scrollTo(0, to + 300);
        await new Promise((resolve) => setTimeout(resolve, 300));
        window.scrollTo(0, to);
        const aside = [];
        for (let count = 0; count < 4; count += 1) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          aside.push(launcher.classList.contains('is-aside'));
        }
        return { gap: Math.round(launcher.getBoundingClientRect().top - services.getBoundingClientRect().bottom), aside };
      });
      try {
        await go(page, BASE);
        await page.waitForSelector('.assistant-launcher', { state: 'attached', timeout: 5000 });
        await page.waitForTimeout(300);
        // The services' lower edge 30px above the button, reached with the wheel at 40px a frame, from 200px further down.
        const target = await page.evaluate(() => Math.round(document.querySelector('.hero .schedule').getBoundingClientRect().bottom + window.scrollY - (document.querySelector('.assistant-launcher').getBoundingClientRect().top - 30)));
        await page.evaluate((y) => window.scrollTo(0, y), target + 200);
        await frames(page);
        await page.waitForTimeout(300);
        await page.mouse.move(40, 300);
        for (let time = 0; time < 5; time += 1) { await page.mouse.wheel(0, -40); await page.waitForTimeout(16); }
        await page.waitForTimeout(250);
        seen.stopped = await page.evaluate(() => {
          const launcher = document.querySelector('.assistant-launcher');
          return { gap: Math.round(launcher.getBoundingClientRect().top - document.querySelector('.hero .schedule').getBoundingClientRect().bottom), aside: launcher.classList.contains('is-aside') };
        });
        await page.waitForTimeout(200);
        seen.stopped.opacity = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.assistant-launcher')).opacity));
        seen.afterWheel = await jump();
        // The scroll bar's thumb, dragged by 60px and let go.
        const geo = await page.evaluate(() => ({ y: window.scrollY, bar: (document.documentElement.clientWidth + window.innerWidth) / 2, height: document.documentElement.clientHeight, length: document.documentElement.scrollHeight }));
        const thumb = ((geo.y + geo.height / 2) / geo.length) * geo.height;
        await page.mouse.move(geo.bar, thumb);
        await page.mouse.down();
        for (let moved = 10; moved <= 60; moved += 10) { await page.mouse.move(geo.bar, thumb + moved); await page.waitForTimeout(16); }
        await page.mouse.up();
        seen.dragged = Math.round((await page.evaluate(() => window.scrollY)) - geo.y);
        await page.waitForTimeout(300);
        seen.afterDrag = await jump();
        // Aside at the top, then the page moved below the services at once: the opacity, frame by frame, from the moment it is back.
        seen.fade = await page.evaluate(async () => {
          const wait = (count) => new Promise((resolve) => { const next = (left) => (left ? requestAnimationFrame(() => next(left - 1)) : setTimeout(resolve, 0)); next(count); });
          const launcher = document.querySelector('.assistant-launcher');
          window.scrollTo(0, 0);
          await wait(3);
          await new Promise((resolve) => setTimeout(resolve, 300));
          const before = launcher.classList.contains('is-aside');
          window.scrollTo(0, document.querySelector('.hero .schedule').getBoundingClientRect().bottom + window.scrollY - launcher.getBoundingClientRect().top + 40);
          const start = performance.now();
          const samples = [];
          await new Promise((resolve) => {
            const sample = () => {
              samples.push([Math.round(performance.now() - start), Number(getComputedStyle(launcher).opacity)]);
              if (performance.now() - start < 600) requestAnimationFrame(sample);
              else resolve();
            };
            requestAnimationFrame(sample);
          });
          return { before, back: !launcher.classList.contains('is-aside'), fading: samples.some(([, opacity]) => opacity > 0 && opacity < 1), full: samples.find(([, opacity]) => opacity === 1)?.[0] ?? null };
        });
      } catch (error) {
        seen.error = error.message.split('\n')[0];
      }
      const noLead = (after) => Boolean(after && Math.abs(after.gap - 48) <= 1 && after.aside.every((aside) => !aside));
      check('after a fast wheel scroll that stops with the services clear of the assistant button\'s room (30px above it), the button is back within 0.25s, and shown 0.2s later', Boolean(!seen.error && seen.stopped.gap > 8 + 3 && seen.stopped.gap <= 30 + 3 && !seen.stopped.aside && seen.stopped.opacity === 1), JSON.stringify(seen));
      check('once the visitor\'s scroll has ended (the wheel still, the scroll bar let go), a script\'s jump gets no lead: with the services 40px beyond its room, the assistant button is shown', Boolean(!seen.error && noLead(seen.afterWheel) && seen.dragged > 50 && noLead(seen.afterDrag)), JSON.stringify(seen));
      check('the assistant button fades back in, in 0.15s (with a frame to spare)', Boolean(!seen.error && seen.fade.before && seen.fade.back && seen.fade.fading && seen.fade.full !== null && seen.fade.full <= 150 + 40), JSON.stringify(seen));
      check('no console errors (a fast scroll that stops near a part, a script\'s jump, and the fade)', errors.length === 0, errors.join(' | '));
      await ctx.close();
      await bars.close();
    }

    // The 3D tour on How it works, with the page at every height around it,
    // before the tour starts and while it runs: none of its buttons is ever under
    // the shown button, and wherever nothing it keeps clear is near, the button is
    // shown. Below the viewer, with only the tour's notes (plain text) under it,
    // and away from the tour, the button is back.
    {
      const gl = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
      for (const name of ['iPhone SE', 'iPhone 13', '1024x768', '1280x800', '1366x768']) {
        const { ctx, page, errors } = await open(gl, { device: MORE[name] });
        await go(page, `${BASE}#how`);
        await page.waitForSelector('.assistant-launcher', { state: 'attached' });
        const covered = { poster: new Set(), live: new Set() };
        const idle = [];
        const sweep = async (into, when) => {
          const { from, to } = await page.evaluate(() => {
            const box = document.querySelector('.tour-box').getBoundingClientRect();
            const top = box.top + window.scrollY;
            return { from: Math.max(0, Math.floor(top - window.innerHeight)), to: Math.ceil(top + box.height) };
          });
          for (let y = from; y <= to; y += 12) {
            await page.evaluate((y) => window.scrollTo(0, y), y);
            await frames(page);
            const measured = await page.evaluate(measureLauncher, { within: '.tour-box', keep: KEEP_CLEAR });
            measured.hits.filter((hit) => !hit.startsWith('text ')).forEach((hit) => into.add(hit));
            if (measured.nothingNear && !measured.shown) idle.push(`${when} ${y}px`);
          }
        };
        await sweep(covered.poster, 'poster');
        const box = page.locator('.tour-box').first();
        await box.scrollIntoViewIfNeeded();
        await box.locator('[data-action="start-tour"]').click();
        const live = await page.waitForSelector('.tour-box.is-live', { timeout: 20000 }).then(() => true, () => false);
        await page.waitForTimeout(1000);
        if (live) await sweep(covered.live, 'running');
        let notes = null;
        if (live) {
          await page.evaluate(() => {
            const stage = document.querySelector('.tour-box .tour-stage').getBoundingClientRect();
            const button = document.querySelector('.assistant-launcher').getBoundingClientRect();
            window.scrollBy(0, stage.bottom - (button.top - 200));
          });
          await frames(page);
          notes = await page.evaluate(() => {
            const list = document.querySelector('.tour-box .tour-notes').getBoundingClientRect();
            const button = document.querySelector('.assistant-launcher').getBoundingClientRect();
            return { under: list.top < button.bottom && list.bottom > button.top && list.left < button.right && list.right > button.left };
          });
          notes.shown = (await underLauncher(page)).shown;
        }
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await frames(page);
        const back = (await underLauncher(page)).shown;
        check(`3D tour, ${name}: at no height of the page is the assistant button on one of the tour's buttons`, live && !covered.poster.size && !covered.live.size, JSON.stringify({ started: live, poster: [...covered.poster], running: [...covered.live] }));
        check(`3D tour, ${name}: at every height where nothing it keeps clear is near, the assistant button is shown`, live && idle.length === 0, JSON.stringify({ started: live, aside: idle.slice(0, 8) }));
        check(`3D tour, ${name}: with only the tour's notes under it, the assistant button is shown`, Boolean(notes?.under && notes.shown), JSON.stringify({ started: live, notes }));
        check(`3D tour, ${name}: away from the tour the assistant button is back`, back, JSON.stringify({ back }));
        check(`no console errors (3D tour, ${name})`, errors.length === 0, errors.join(' | '));
        await ctx.close();
      }
      await gl.close();
    }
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
