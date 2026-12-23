// End-to-end check of two-way reviews in the app, against the Firestore and
// Auth emulators with the repository's rules. It drives the web build made
// with the emulator switch (see src/firebase.js) in Chromium, at a phone's size
// (390×844): Account → Reviews in every stage, writing and publishing a pair of
// reviews, a contractor's profile, Report, Block, a send and a reload without
// a connection, a switch of accounts while the reviews load, deleting an
// account, and How it works. Run it from the repository root:
//
//   cd mobile-app && npm run export:test && cd ..
//   npm --prefix test/rules run check:app
//
// The second command starts the emulators (project demo-topbuilder) and runs
// this file. Nothing reaches the real project or the website: the page may
// reach only 127.0.0.1 (a request for anywhere else is stopped, and fails the
// step, or the first step when the app makes it as it starts), and the
// website's clock (siteTime in src/reviews-store.js) is answered here.
// Accounts are made in the Auth emulator; contractors, jobs and reviews are
// seeded with a Firestore lite instance that the emulator lets past the rules
// (the "owner" token), which also reads what the app stored.
//
// It needs Playwright with Chromium, as scripts/app-store-screenshots.mjs does.
//
// The steps run in order, each from where the one before left the app, on one
// phone (a browser context). Each prints PASS or FAIL; at the end the check
// prints "N/N checks passed", and exits with 1 if any step failed. Screenshots
// go to test/shots/ (not committed): look at them for cut-off text, overlaps
// and wrong states.
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");
const { initializeApp } = require("firebase/app");
const { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, setDoc, setLogLevel, Timestamp } = require("firebase/firestore/lite");
// The app's own text and rules: ES modules, which Node loads with require.
const { copy } = require("../src/web/content.js");
const { REVIEW_DAYS, reviewDocument } = require("../src/web/reviews.js");
const { BLOCKED_KEY, blockNotice, deletionRequest, moderationCopy, reportMessage } = require("../src/moderation.js");
const { draftsKey, writeCopy } = require("../src/review-writing.js");
const { LOAD_TIMEOUT } = require("../src/reviews-data.js");

const PROJECT = "demo-topbuilder";
// Where the test build looks for the emulators (src/firebase.js), as
// test/rules/firebase.json starts them.
const FIRESTORE = "127.0.0.1:8085";
const AUTH = "127.0.0.1:9099";
const ROOT = path.join(__dirname, "..", "dist-test");
const SHOTS = path.join(__dirname, "shots");
const PASSWORD = "check-password-1";
const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.now();
const live = copy.liveReviews;
const errors = copy.reviews.errors;

// ---------------------------------------------------------------- the data

const BUSINESS = "Test Contractor Co.";
const people = {
  homeowner: { email: "homeowner@example.test", name: "Test Homeowner", display: "Test H." },
  contractor: { email: "contractor@example.test", name: "Test Contractor" },
  second: { email: "second-homeowner@example.test", name: "Second Tester", display: "Second T." },
  leaving: { email: "leaving@example.test", name: "Leaving Tester", display: "Leaving T." },
};

// Finished jobs with the contractor, as staff register them, by id: the
// homeowner has one in each stage and a second one to write; the second
// homeowner one to write and one reviewed long ago; the account that is
// deleted one to write. `daysAgo` is when the job was completed (negative:
// still to come).
const jobPlan = {
  "job-write": { homeowner: "homeowner", title: "Kitchen cabinets (test)", service: "kitchen", daysAgo: 2 },
  "job-hidden": { homeowner: "homeowner", title: "Bathroom tiles (test)", service: "bathroom", daysAgo: 3 },
  "job-sent": { homeowner: "homeowner", title: "Basement walls (test)", service: "basement", daysAgo: 4 },
  "job-published": { homeowner: "homeowner", title: "Rear addition (test)", service: "addition", daysAgo: 25 },
  "job-closed": { homeowner: "homeowner", title: "Attic floor (test)", service: "home", daysAgo: 20 },
  "job-upcoming": { homeowner: "homeowner", title: "Front porch (test)", service: "home", daysAgo: -3 },
  "job-second-old": { homeowner: "second", title: "Garden shed (test)", service: "home", daysAgo: 30 },
  "job-second-new": { homeowner: "second", title: "Fence gate (test)", service: "home", daysAgo: 1 },
  "job-leaving": { homeowner: "leaving", title: "Deck stairs (test)", service: "home", daysAgo: 2 },
};
const titleOf = (jobId) => jobPlan[jobId].title;
const completedOf = (jobId) => NOW - jobPlan[jobId].daysAgo * DAY;
const deadlineOf = (jobId) => completedOf(jobId) + REVIEW_DAYS * DAY;

const texts = {
  // Seeded.
  hidden: "Test review: slow to answer about the tiles, but paid on the agreed date.",
  sent: "Test review: the basement walls were framed and finished as planned.",
  pairHomeowner: "Test review: the addition was built on schedule and the site kept tidy.",
  pairContractor: "Test review: clear about the scope and quick to decide on changes.",
  secondOld: "Test review: the shed went up in two days and the crew left no mess.",
  // Written in the app.
  phone: "Great crew, and you can see the kitchen: call me at 416-555-0199.",
  homeowner: "Test review: the cabinets were fitted well and the crew cleaned up each day.",
  contractor: "Test review: easy to reach, clear about what they wanted, and paid on time.",
  offline: "Test review: the tiles look good and the work took the time promised.",
  draft: "Half a draft that is never sent.",
};
const drafts = {
  homeowner: { rating: 5, scores: [5, 4, 5, 4, 5], text: texts.homeowner },
  contractor: { rating: 4, scores: [4, 5, 4, 5], text: texts.contractor },
  offline: { rating: 3, scores: [3, 4, 3, 4, 3], text: texts.offline },
};

// ------------------------------------------------------- the emulators

setLogLevel("silent"); // refusals are expected; the SDK would log each one

// Past the rules: seeds, and reads what the app stored.
const owner = getFirestore(initializeApp({ projectId: PROJECT, apiKey: "test" }, "check-owner"));
connectFirestoreEmulator(owner, "127.0.0.1", 8085, { mockUserToken: "owner" });

const at = (ms) => Timestamp.fromMillis(ms);
const stored = async (collectionName, id) => {
  const snapshot = await getDoc(doc(owner, collectionName, id));
  return snapshot.exists() ? snapshot.data() : null;
};
const contactMessages = async () => (await getDocs(collection(owner, "contactMessages"))).docs.map((item) => item.data());

async function authApi(endpoint, body, { asOwner = false } = {}) {
  const response = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/${endpoint}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(asOwner ? { authorization: "Bearer owner" } : {}) },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${endpoint}: ${response.status} ${JSON.stringify(result)}`);
  return result;
}

// An account with its email verified, as after the link in the email.
async function createAccount({ email, name }) {
  const { localId } = await authApi("accounts:signUp?key=test", { email, password: PASSWORD, displayName: name, returnSecureToken: true });
  await authApi(`projects/${PROJECT}/accounts:update`, { localId, emailVerified: true }, { asOwner: true });
  return localId;
}

async function accountExists(uid) {
  const { users } = await authApi(`projects/${PROJECT}/accounts:lookup`, { localId: [uid] }, { asOwner: true });
  return Array.isArray(users) && users.length > 0;
}

// Moves the account's last sign-in back by `ms`. The emulator takes the
// auth_time of the tokens it issues from it, so the session signed in then:
// the next token the app asks for says so.
async function signedInAgo(uid, ms) {
  await authApi(`projects/${PROJECT}/accounts:update`, { localId: uid, lastLoginAt: String(Date.now() - ms) }, { asOwner: true });
}

async function clearEmulators() {
  const urls = [
    `http://${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    `http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`,
  ];
  for (const url of urls) {
    const response = await fetch(url, { method: "DELETE" });
    if (!response.ok) throw new Error(`Could not clear ${url}: ${response.status}`);
  }
}

// The contractor, the jobs and the reviews already written, with the
// accounts' ids (`uid`, by person).
async function seed(uid) {
  const jobs = Object.fromEntries(
    Object.entries(jobPlan).map(([id, plan]) => [
      id,
      {
        homeownerUid: uid[plan.homeowner],
        contractorUid: uid.contractor,
        contractorName: BUSINESS,
        homeownerDisplay: people[plan.homeowner].display,
        title: plan.title,
        service: plan.service,
        completedAt: at(completedOf(id)),
      },
    ]),
  );
  // A review as the app and the website store it (reviewDocument), written
  // `daysAfter` days after the job was completed: hidden until the end of the
  // review period, unless `visibleAfter` says when it was published.
  const review = (jobId, role, { rating, scores, text, daysAfter, visibleAfter = null, paired = false }) => {
    const job = { ...jobs[jobId], id: jobId };
    const time = { server: () => at(completedOf(jobId) + daysAfter * DAY), at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
    const author = role === "homeowner" ? job.homeownerUid : job.contractorUid;
    const data = reviewDocument({ job, role, uid: author, draft: { rating, scores, text }, second: false }, time);
    if (visibleAfter !== null) data.visibleFrom = at(completedOf(jobId) + visibleAfter * DAY);
    if (paired) data.paired = true;
    return [`${jobId}_${role}`, data];
  };
  const reviews = [
    // The contractor's review of the homeowner, hidden from them until they send theirs: 2 stars, not in their client rating.
    review("job-hidden", "contractor", { rating: 2, scores: [2, 2, 2, 2], text: texts.hidden, daysAfter: 1 }),
    // The homeowner's, waiting for the contractor's.
    review("job-sent", "homeowner", { rating: 5, scores: [5, 5, 5, 5, 5], text: texts.sent, daysAfter: 1 }),
    // A pair published when the second came in.
    review("job-published", "homeowner", { rating: 4, scores: [4, 4, 5, 4, 4], text: texts.pairHomeowner, daysAfter: 2, visibleAfter: 3, paired: true }),
    review("job-published", "contractor", { rating: 4, scores: [4, 5, 3, 5], text: texts.pairContractor, daysAfter: 3, visibleAfter: 3 }),
    // The second homeowner's, never answered, public since the end of its review period.
    review("job-second-old", "homeowner", { rating: 5, scores: [5, 5, 4, 5, 5], text: texts.secondOld, daysAfter: 1 }),
  ];
  const contractor = { name: BUSINESS, services: ["kitchen", "bathroom", "basement"], area: "Test area", intro: "A contractor made up for the app's end-to-end check.", active: true };
  await Promise.all([
    setDoc(doc(owner, "contractors", uid.contractor), contractor),
    ...Object.entries(jobs).map(([id, job]) => setDoc(doc(owner, "jobs", id), job)),
    ...reviews.map(([id, data]) => setDoc(doc(owner, "reviews", id), data)),
  ]);
  return jobs;
}

// ------------------------------------------------------------ the page

const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".webp": "image/webp", ".ico": "image/x-icon" };

// The build, as a web server gives it: any path the files do not have is the app.
function serve() {
  const server = http.createServer((request, response) => {
    let file = path.join(ROOT, "index.html");
    try {
      const wanted = path.join(ROOT, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
      if (wanted.startsWith(ROOT + path.sep) && fs.statSync(wanted).isFile()) file = wanted;
    } catch {
      // Not a file of the build.
    }
    response.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// What the steps do to the page's connection. Every request goes through
// `route`: only 127.0.0.1 is reached, and the website's clock is answered
// here. `down`: Firestore cannot be reached. `hold(request, url)`: whether a
// request waits in `held` until let go (see liteRead and accountOf).
// `watch(request, url)` sees each request before it goes on. `answers`, while
// it is a list, gets each response that comes.
const net = { down: false, hold: null, held: [], watch: null, answers: null, stopped: [], reads: new Set() };
const LOCAL = new Set(["127.0.0.1", "localhost"]);
const SITE = new Set(["topbuilderhome.com", "www.topbuilderhome.com"]);
// The reviews' requests: Firestore lite's reads, each a request of its own.
const liteRead = (url) => url.port === "8085" && /:(batchGet|runQuery)$/.test(url.pathname);

async function route(handled) {
  const request = handled.request();
  const url = new URL(request.url());
  if (!LOCAL.has(url.hostname)) {
    if (SITE.has(url.hostname)) {
      return handled.fulfill({ status: 200, headers: { date: new Date().toUTCString(), "access-control-allow-origin": "*", "access-control-expose-headers": "date" }, body: "" });
    }
    net.stopped.push(url.href);
    return handled.abort("blockedbyclient");
  }
  if (url.port === "8085" && net.down) return handled.abort("connectionrefused");
  if (net.hold?.(request, url)) {
    net.held.push(handled);
    return undefined;
  }
  if (net.watch) await net.watch(request, url);
  return handled.continue().catch(() => {});
}

async function letGo() {
  for (const handled of net.held.splice(0)) await handled.continue().catch(() => {});
}

// A request's body as sent: Firestore's channel sends its messages form-encoded.
function bodyOf(request) {
  const raw = request.postData() || "";
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

// The account a request to the emulators was made for: the user_id of the ID
// token it carries (the Auth emulator's are not signed), or null. Lite puts
// the token of whoever is signed in on each request as it sends it.
function accountOf(request) {
  const token = (request.headers().authorization || "").replace(/^Bearer /, "");
  try {
    return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).user_id || null;
  } catch {
    return null;
  }
}

async function until(condition, { timeout = 15000, what = "the page" } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await condition()) return;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}.`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

// Until no lite read has been on its way for `calm` ms.
async function readsSettled(calm = 1000) {
  let since = Date.now();
  await until(() => {
    if (net.reads.size) since = Date.now();
    return Date.now() - since >= calm;
  }, { timeout: 40000, what: "the reviews' requests to end" });
}

let shotCount = 0;
// A screenshot, once the toast is gone (up to 7 s), unless it shows the toast.
async function shot(page, name, { toast: keep = false } = {}) {
  if (!keep) await page.getByRole("alert").first().waitFor({ state: "detached", timeout: 8000 }).catch(() => {});
  shotCount += 1;
  await page.screenshot({ path: path.join(SHOTS, `${String(shotCount).padStart(2, "0")}-${name}.png`) });
}

// Scrolls the screen so that `locator` is near its top, for a screenshot: a
// little lower, so that the top of a box around it shows too.
async function toTop(locator) {
  await locator.evaluate((element) => {
    element.scrollIntoView({ block: "start" });
    for (let box = element.parentElement; box; box = box.parentElement) {
      if (box.scrollHeight > box.clientHeight && getComputedStyle(box).overflowY !== "visible") {
        box.scrollTop -= 32;
        break;
      }
    }
  });
  await locator.page().waitForTimeout(250);
}

// Whether `locator` is on the screen, between the header and the tab bar.
async function onScreen(locator) {
  const box = await locator.boundingBox();
  return !!box && box.y >= 60 && box.y + box.height <= 844 - 60;
}

const lines = (page) => page.evaluate(() => document.body.innerText.split("\n").map((line) => line.trim()).filter(Boolean));

// Whether the page shows `text` anywhere, on the screen or scrolled out of it.
async function pageShows(page, text) {
  return (await page.evaluate(() => document.body.innerText)).includes(text);
}

// A date as the app shows it (formatDate in src/screens/shared.js), in the browser's time zone.
const day = (page, ms) => page.evaluate((time) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric" }).format(new Date(time)), ms);

const literally = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A tab, with or without its badge.
const appTab = (page, name) => page.getByRole("tab", { name: new RegExp(`^${literally(name)}(,|$)`) });
// A tab's name with its badge, as toWrite in src/review-parts.js says it (that
// file draws, so Node does not load it).
const withBadge = (name, n) => `${name}, ${n === 1 ? "1 review to write" : `${n} reviews to write`}`;
const back = (page) => page.getByRole("button", { name: "Back", exact: true });
const dialog = (page, title) => page.getByRole("alertdialog", { name: title, exact: true });
// A row that opens a screen (ListLink in src/ui.js): its name ends with its arrow's glyph.
const listLink = (page, title) => page.getByRole("link", { name: new RegExp(`^${literally(title)}\\W*$`) });
// Report under each review the viewer did not write, whoever wrote it.
const reportButtons = (scope) => scope.getByRole("button", { name: new RegExp(`^${literally(moderationCopy.reportLabel("NAME")).replace("NAME", ".+")}$`) });
// The heading and the button on Account → Profile (src/screens/account.js); the button's name starts with its icon's glyph.
const DELETE_ACCOUNT = "Delete account";
const writeButton = (page, jobId) => page.getByRole("button", { name: `${copy.reviews.write}: ${titleOf(jobId)}`, exact: true });

// A job's card on Account → Reviews: the box around its title.
const card = (page, jobId) => page.locator("div").filter({ has: page.getByRole("heading", { name: titleOf(jobId), exact: true }) }).last();

async function toast(page, text) {
  const shown = page.getByRole("alert").filter({ hasText: text });
  await shown.first().waitFor({ timeout: 10000 });
  assert.equal((await shown.first().innerText()).trim(), text);
}

// The first screen of the Account tab. A tab not shown opens at the screen it
// was left on; pressed while shown, it goes back to its first screen. (The web
// build does not say which tab is shown, so it is pressed twice.)
async function openAccount(page) {
  const tab = appTab(page, copy.nav.account);
  await tab.click();
  await tab.click();
  await back(page).waitFor({ state: "detached" });
}

async function signIn(page, person) {
  await openAccount(page);
  await page.getByRole("button", { name: copy.auth.login, exact: true }).click();
  await page.getByLabel(copy.auth.email, { exact: true }).fill(person.email);
  await page.getByLabel(copy.auth.password, { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: copy.auth.login, exact: true }).click();
  await appTab(page, copy.account.profile).waitFor();
  await page.getByRole("heading", { name: person.name, exact: true }).waitFor();
}

// Log out asks first: with window.confirm in the web build, which the page accepts (see main).
async function signOut(page) {
  await openAccount(page);
  await appTab(page, copy.account.profile).click();
  await page.getByRole("button", { name: copy.account.signOut, exact: true }).click();
  await page.getByRole("button", { name: copy.auth.login, exact: true }).waitFor();
}

const groupTitles = [copy.reviews.waitingTitle, live.sentTitle, copy.reviews.publishedTitle, live.closedTitle, live.upcomingTitle];

async function openReviews(page) {
  await openAccount(page);
  await appTab(page, copy.account.reviews).click();
  await until(async () => {
    const shown = await lines(page);
    return !shown.includes(live.reviewsLoading) && (shown.includes(copy.reviews.empty) || shown.includes(live.loadFailed) || shown.some((line) => groupTitles.includes(line)));
  }, { what: "Account → Reviews to load" });
}

// The groups on Account → Reviews, in the order shown, each with its jobs' ids.
async function groupsShown(page) {
  const titles = new Map(Object.keys(jobPlan).map((id) => [titleOf(id), id]));
  const groups = [];
  for (const line of await lines(page)) {
    if (groupTitles.includes(line)) groups.push([line, []]);
    else if (titles.has(line) && groups.length) groups[groups.length - 1][1].push(titles.get(line));
  }
  return groups;
}

async function fillReview(page, side, { rating, scores, text }) {
  const areas = side === "homeowner" ? copy.reviews.categories : copy.reviews.clientCategories;
  const star = (group, n) => page.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name: copy.reviews.stars(n), exact: true });
  await star(copy.reviews.overall, rating).click();
  for (const [index, area] of areas.entries()) await star(area, scores[index]).click();
  await page.getByRole("textbox", { name: side === "homeowner" ? copy.reviews.text : live.clientText, exact: true }).fill(text);
  const agree = page.getByRole("checkbox", { name: writeCopy.agree, exact: true });
  // The box itself: the middle of its label is the link to the Terms.
  if ((await agree.getAttribute("aria-checked")) !== "true") await agree.click({ position: { x: 12, y: 12 } });
}

const send = (page) => page.getByRole("button", { name: live.send, exact: true }).click();

const fromStorage = (page, key) => page.evaluate((name) => JSON.parse(localStorage.getItem(name) || "null"), key);

// The fields of a stored review compared with those reviewDocument builds for
// the same send, but for createdAt and visibleFrom, the server's times.
function assertStoredAsBuilt(review, job, role, uid, draft, second) {
  const time = { server: () => "the server's time", at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
  const built = reviewDocument({ job, role, uid, draft, second }, time);
  assert.deepEqual(Object.keys(review).sort(), Object.keys(built).sort(), "the fields reviewDocument builds, no more");
  assert.equal("source" in review, false);
  assert.equal("uid" in review, false);
  for (const key of Object.keys(built)) {
    if (key !== "createdAt" && key !== "visibleFrom") assert.deepEqual(review[key], built[key], key);
  }
  assert.ok(Math.abs(review.createdAt.toMillis() - Date.now()) < MINUTE, "createdAt is the time of the send");
}

// ------------------------------------------------------------ the steps

function steps(page, uid, jobs) {
  const job = (id) => ({ ...jobs[id], id });
  return [
    ["homeowner sees every stage", async () => {
      await signIn(page, people.homeowner);
      await openReviews(page);
      assert.deepEqual(await groupsShown(page), [
        [copy.reviews.waitingTitle, ["job-write", "job-hidden"]],
        [live.sentTitle, ["job-sent"]],
        [copy.reviews.publishedTitle, ["job-published"]],
        [live.closedTitle, ["job-closed"]],
        [live.upcomingTitle, ["job-upcoming"]],
      ]);
      // Each stage's line, with the dates this phone shows.
      const expected = [
        live.deadline(await day(page, deadlineOf("job-write"))),
        live.theyWroteHidden(BUSINESS, await day(page, deadlineOf("job-hidden"))),
        live.sent(BUSINESS, await day(page, deadlineOf("job-sent"))),
        live.onProfile,
        live.closed(await day(page, deadlineOf("job-closed"))),
        live.upcoming(await day(page, completedOf("job-upcoming"))),
      ];
      const shown = await lines(page);
      for (const line of expected) assert.ok(shown.includes(line), `shows "${line}"`);
      // The published pair: both reviews; the contractor's review of the homeowner can be reported, the homeowner's own cannot.
      const pair = card(page, "job-published");
      for (const text of [texts.pairHomeowner, texts.pairContractor]) await pair.getByText(text, { exact: true }).waitFor();
      assert.equal(await reportButtons(pair).count(), 1);
      await pair.getByRole("button", { name: moderationCopy.reportLabel(BUSINESS), exact: true }).waitFor();
      // Two reviews to write: on the Reviews tab and on the Account tab.
      await page.getByRole("tab", { name: withBadge(copy.account.reviews, 2), exact: true }).waitFor();
      await page.getByRole("tab", { name: withBadge(copy.nav.account, 2), exact: true }).waitFor();
      await shot(page, "stages-write");
      for (const title of [live.sentTitle, copy.reviews.publishedTitle, live.closedTitle]) {
        await toTop(page.getByRole("heading", { name: title, exact: true }));
        await shot(page, `stages-${title.toLowerCase().replace(/\W+/g, "-")}`);
      }
    }],

    ["client rating shows published contractor reviews", async () => {
      // Only the published review counts (4 stars); the one still hidden (2 stars) does not.
      const rating = page.getByRole("heading", { name: copy.reviews.clientRating, exact: true });
      await toTop(rating);
      await page.getByRole("img", { name: copy.reviews.outOfFive("4.0"), exact: true }).waitFor();
      assert.ok(await pageShows(page, `${copy.reviews.clientRatingCount(1)} ${live.clientRatingNote}`));
      const scores = [4, 5, 3, 5];
      for (const [index, area] of copy.reviews.clientCategories.entries()) {
        assert.equal(await page.locator(`[aria-label="${area}: ${copy.reviews.outOfFive(scores[index].toFixed(1))}"]`).count(), 1, area);
      }
      await shot(page, "client-rating");
    }],

    ["write: errors for empty form and for a phone number", async () => {
      await writeButton(page, "job-write").click();
      await page.getByRole("heading", { name: copy.reviews.write, exact: true }).waitFor();
      await send(page);
      for (const message of [errors.rating, errors.scores, errors.text, writeCopy.agreeError]) await page.getByText(message, { exact: true }).waitFor();
      // Each under its field, and the form scrolled to the first.
      await until(() => onScreen(page.getByText(errors.rating, { exact: true })), { what: "the first error on the screen" });
      await page.waitForTimeout(300);
      await shot(page, "write-empty");
      await fillReview(page, "homeowner", { ...drafts.homeowner, text: texts.phone });
      await send(page);
      await page.getByText(errors.contact, { exact: true }).waitFor();
      for (const message of [errors.rating, errors.scores, writeCopy.agreeError]) assert.equal(await page.getByText(message, { exact: true }).count(), 0, message);
      await until(() => onScreen(page.getByText(errors.contact, { exact: true })), { what: "the error on the screen" });
      await page.waitForTimeout(300);
      await shot(page, "write-phone");
      assert.equal(await stored("reviews", "job-write_homeowner"), null, "nothing stored");
      // Kept on the phone while it is written.
      assert.equal((await fromStorage(page, draftsKey(uid.homeowner)))?.["job-write"]?.text, texts.phone);
    }],

    ["homeowner first review waits", async () => {
      await page.getByRole("textbox", { name: copy.reviews.text, exact: true }).fill(texts.homeowner);
      await send(page);
      await toast(page, live.sentToast);
      await page.getByRole("heading", { name: live.sentTitle, exact: true }).waitFor();
      const groups = Object.fromEntries(await groupsShown(page));
      assert.deepEqual(groups[live.sentTitle], ["job-write", "job-sent"]);
      assert.deepEqual(groups[copy.reviews.waitingTitle], ["job-hidden"]);
      await card(page, "job-write").getByText(live.sent(BUSINESS, await day(page, deadlineOf("job-write"))), { exact: true }).waitFor();
      await page.getByRole("tab", { name: withBadge(copy.account.reviews, 1), exact: true }).waitFor();
      await page.waitForTimeout(500); // Account scrolls to the job's card
      await shot(page, "first-review-waits");
      // Stored as the website stores it: hidden until the end of the review period.
      const review = await stored("reviews", "job-write_homeowner");
      assertStoredAsBuilt(review, job("job-write"), "homeowner", uid.homeowner, drafts.homeowner, false);
      assert.equal("paired" in review, false);
      assert.equal(review.visibleFrom.toMillis(), deadlineOf("job-write"));
      assert.equal(review.text, texts.homeowner);
      // The draft is gone from the phone.
      assert.equal((await fromStorage(page, draftsKey(uid.homeowner)))?.["job-write"], undefined);
    }],

    ["contractor second review publishes the pair", async () => {
      await signOut(page);
      await signIn(page, people.contractor);
      await openReviews(page);
      await listLink(page, live.yourProfile).waitFor();
      // The homeowner's review is in, and hidden from the contractor until theirs is sent.
      await card(page, "job-write").getByText(live.theyWroteHidden(people.homeowner.display, await day(page, deadlineOf("job-write"))), { exact: true }).waitFor();
      assert.equal(await pageShows(page, texts.homeowner), false);
      await toTop(card(page, "job-write"));
      await shot(page, "contractor-before");
      await writeButton(page, "job-write").click();
      await fillReview(page, "contractor", drafts.contractor);
      await shot(page, "contractor-form");
      await send(page);
      await toast(page, copy.reviews.published);
      await page.getByRole("heading", { name: copy.reviews.publishedTitle, exact: true }).waitFor();
      const groups = Object.fromEntries(await groupsShown(page));
      assert.ok(groups[copy.reviews.publishedTitle].includes("job-write"));
      const pair = card(page, "job-write");
      for (const text of [copy.reviews.youWrote, copy.reviews.theyWrote(people.homeowner.display), texts.contractor, texts.homeowner]) {
        await pair.getByText(text, { exact: true }).waitFor();
      }
      await page.waitForTimeout(500);
      await shot(page, "pair-published");
      // Both visible now: the homeowner's published with the paired marker, the contractor's from its send.
      const first = await stored("reviews", "job-write_homeowner");
      const second = await stored("reviews", "job-write_contractor");
      assert.equal(first.paired, true);
      assert.ok(first.visibleFrom.toMillis() <= Date.now() + 5000 && first.visibleFrom.toMillis() < deadlineOf("job-write"), "published now");
      assertStoredAsBuilt(second, job("job-write"), "contractor", uid.contractor, drafts.contractor, true);
      assert.equal("paired" in second, false);
      assert.equal(second.visibleFrom.toMillis(), second.createdAt.toMillis(), "visible from the send");
    }],

    ["profile lists the published review", async () => {
      await listLink(page, live.yourProfile).click();
      await page.getByRole("heading", { name: BUSINESS, exact: true }).waitFor();
      await page.getByText(live.reviewCount(3), { exact: true }).waitFor({ timeout: 25000 });
      // Newest first: the review just published, the published pair's, and the one public since its period ended; not the one still hidden.
      const shown = await lines(page);
      const order = [texts.homeowner, texts.pairHomeowner, texts.secondOld].map((text) => shown.indexOf(text));
      assert.ok(order.every((index, n) => index >= 0 && (n === 0 || index > order[n - 1])), `listed newest first: ${order}`);
      for (const text of [texts.sent, texts.contractor, texts.pairContractor]) assert.ok(!shown.includes(text), `not listed: ${text}`);
      assert.ok(shown.some((line) => line.startsWith(people.homeowner.display) && line.includes(copy.services.kitchen)), "the author's display name and the service");
      await shot(page, "profile-top");
      await toTop(page.getByRole("heading", { name: live.reviewsTitle, exact: true }));
      await shot(page, "profile-reviews");
    }],

    ["report opens Contact prefilled", async () => {
      await signOut(page);
      await signIn(page, people.homeowner);
      await openReviews(page);
      // The pair is published for the homeowner too.
      const groups = Object.fromEntries(await groupsShown(page));
      assert.ok(groups[copy.reviews.publishedTitle].includes("job-write"));
      await card(page, "job-write").getByText(texts.contractor, { exact: true }).waitFor();
      const message = page.getByRole("textbox", { name: copy.contact.message, exact: true });
      // On a job's card, Report names the other side's review: here the
      // contractor's review of the homeowner, which only the two of them see.
      await card(page, "job-published").getByRole("button", { name: moderationCopy.reportLabel(BUSINESS), exact: true }).click();
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.reportReview, exact: true }).click();
      await message.waitFor();
      assert.equal(await message.inputValue(), reportMessage("job-published_contractor"));
      await back(page).click();
      // On the contractor's profile, Report only on the review the homeowner did not write.
      await card(page, "job-write").getByRole("link", { name: BUSINESS, exact: true }).click();
      await page.getByText(live.reviewCount(3), { exact: true }).waitFor({ timeout: 25000 });
      assert.equal(await reportButtons(page).count(), 1);
      await toTop(page.getByRole("heading", { name: live.reviewsTitle, exact: true }));
      await shot(page, "profile-as-author");
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click();
      const choices = dialog(page, moderationCopy.title);
      await choices.waitFor();
      assert.deepEqual(await choices.getByRole("button").allInnerTexts(), [moderationCopy.reportReview, moderationCopy.blockPerson, moderationCopy.cancel]);
      await shot(page, "report-or-block");
      await choices.getByRole("button", { name: moderationCopy.reportReview, exact: true }).click();
      await message.waitFor();
      assert.equal(await message.inputValue(), reportMessage("job-second-old_homeowner"));
      assert.equal(await page.getByRole("textbox", { name: copy.contact.name, exact: true }).inputValue(), people.homeowner.name);
      assert.equal(await page.getByRole("textbox", { name: copy.contact.email, exact: true }).inputValue(), people.homeowner.email);
      await shot(page, "contact-prefilled");
    }],

    ["block hides and unblock restores", async () => {
      await back(page).click();
      const count = page.getByText(live.reviewCount(3), { exact: true });
      await count.waitFor();
      const average = await page.getByRole("img", { name: / out of 5$/ }).first().getAttribute("aria-label");
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click();
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.blockPerson, exact: true }).click();
      const question = dialog(page, moderationCopy.blockTitle(people.second.display));
      await question.getByText(moderationCopy.blockText, { exact: true }).waitFor();
      await shot(page, "block-question");
      await question.getByRole("button", { name: moderationCopy.block, exact: true }).click();
      await toast(page, moderationCopy.blockedToast);
      await page.getByText(moderationCopy.hidden, { exact: true }).waitFor();
      assert.equal(await pageShows(page, texts.secondOld), false, "the review is hidden");
      // The profile's figures still count it: they are the same for everyone.
      await count.waitFor();
      assert.equal(await page.getByRole("img", { name: / out of 5$/ }).first().getAttribute("aria-label"), average);
      await toTop(page.getByRole("heading", { name: live.reviewsTitle, exact: true }));
      await shot(page, "blocked-on-profile");
      await toTop(page.getByRole("heading", { name: BUSINESS, exact: true }));
      await shot(page, "blocked-profile-figures");
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), [uid.second]);
      // Staff are told who blocked whom.
      const notice = blockNotice({ uid: uid.homeowner, authorUid: uid.second, reviewId: "job-second-old_homeowner" });
      await until(async () => (await contactMessages()).some((item) => item.message === notice), { what: "the block notice" });
      const sent = (await contactMessages()).find((item) => item.message === notice);
      assert.deepEqual({ ...sent, createdAt: typeof sent.createdAt?.toMillis }, { name: people.homeowner.name, email: people.homeowner.email, message: notice, source: "app", uid: uid.homeowner, createdAt: "function" });
      // On a job's card in Account → Reviews: blocking the contractor from their
      // review of the homeowner hides it, and its Report, on each card that has
      // one of their reviews.
      await openReviews(page);
      const pair = card(page, "job-published");
      await pair.getByRole("button", { name: moderationCopy.reportLabel(BUSINESS), exact: true }).click();
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.blockPerson, exact: true }).click();
      await dialog(page, moderationCopy.blockTitle(BUSINESS)).getByRole("button", { name: moderationCopy.block, exact: true }).click();
      await toast(page, moderationCopy.blockedToast);
      await pair.getByText(moderationCopy.hidden, { exact: true }).waitFor();
      assert.equal(await reportButtons(pair).count(), 0);
      for (const text of [texts.pairContractor, texts.contractor]) assert.equal(await pageShows(page, text), false, `hidden: ${text}`);
      assert.equal(await page.getByText(moderationCopy.hidden, { exact: true }).count(), 2, "on the cards of job-published and job-write");
      await toTop(pair);
      await shot(page, "blocked-on-card");
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), [uid.second, uid.contractor]);
      const cardNotice = blockNotice({ uid: uid.homeowner, authorUid: uid.contractor, reviewId: "job-published_contractor" });
      await until(async () => (await contactMessages()).some((item) => item.message === cardNotice), { what: "the block notice from the card" });
      // Profile → Blocked people → Unblock all.
      await openAccount(page);
      await appTab(page, copy.account.profile).click();
      const blocked = page.getByRole("heading", { name: moderationCopy.blockedPeople(2), exact: true });
      await toTop(blocked);
      await shot(page, "blocked-people");
      await page.getByRole("button", { name: moderationCopy.unblockAll, exact: true }).click();
      const unblock = dialog(page, moderationCopy.unblockTitle);
      await unblock.getByText(moderationCopy.unblockText, { exact: true }).waitFor();
      await unblock.getByRole("button", { name: moderationCopy.unblockAll, exact: true }).click();
      await toast(page, moderationCopy.unblockedToast);
      await blocked.waitFor({ state: "detached" });
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), []);
      // The reviews are back: on the cards, then on the profile.
      await openReviews(page);
      await card(page, "job-published").getByText(texts.pairContractor, { exact: true }).waitFor();
      await card(page, "job-write").getByText(texts.contractor, { exact: true }).waitFor();
      assert.equal(await pageShows(page, moderationCopy.hidden), false);
      await card(page, "job-write").getByRole("link", { name: BUSINESS, exact: true }).click();
      await page.getByText(texts.secondOld, { exact: true }).waitFor({ timeout: 25000 });
      assert.equal(await pageShows(page, moderationCopy.hidden), false);
      await toTop(page.getByText(texts.secondOld, { exact: true }));
      await shot(page, "unblocked");
    }],

    ["offline send keeps the draft", async () => {
      await openReviews(page);
      await writeButton(page, "job-hidden").click();
      await fillReview(page, "homeowner", drafts.offline);
      net.down = true;
      try {
        const started = Date.now();
        await send(page);
        await toast(page, copy.errors.sendFailed);
        const waited = Date.now() - started;
        assert.ok(waited < 5000, `failed at once (${waited} ms)`);
        // Still on the form, with what was written, ready to send again.
        await page.getByRole("button", { name: live.send, exact: true }).waitFor();
        assert.equal(await page.getByRole("textbox", { name: copy.reviews.text, exact: true }).inputValue(), texts.offline);
        await shot(page, "offline-not-sent", { toast: true });
        const kept = (await fromStorage(page, draftsKey(uid.homeowner)))?.["job-hidden"];
        assert.equal(kept?.text, texts.offline);
        assert.ok(Number.isFinite(kept?.sentAt), "marked as sent");
        assert.equal(await stored("reviews", "job-hidden_homeowner"), null, "nothing stored");
      } finally {
        net.down = false;
      }
      // Reopened, the job's card says the review may not have arrived, and the draft is there.
      await page.reload();
      await openReviews(page);
      const notice = card(page, "job-hidden").getByText(writeCopy.unsent, { exact: true });
      await notice.waitFor();
      await toTop(card(page, "job-hidden"));
      await shot(page, "offline-reopened");
      await writeButton(page, "job-hidden").click();
      const text = page.getByRole("textbox", { name: copy.reviews.text, exact: true });
      await text.waitFor();
      assert.equal(await text.inputValue(), texts.offline);
      const rating = page.getByRole("radiogroup", { name: copy.reviews.overall, exact: true }).getByRole("radio", { name: copy.reviews.stars(drafts.offline.rating), exact: true });
      assert.equal(await rating.getAttribute("aria-checked"), "true", "the rating chosen");
      await shot(page, "offline-draft-kept");
      assert.equal(await stored("reviews", "job-hidden_homeowner"), null);
      await page.getByRole("button", { name: copy.reviews.cancel, exact: true }).click();
    }],

    ["a reload without a connection keeps the list", async () => {
      await openReviews(page);
      const listed = await groupsShown(page);
      assert.ok(listed.length > 0, "the jobs are shown");
      net.down = true;
      try {
        // Back in the foreground (the web build's AppState follows the page's
        // visibility), the jobs are loaded again, quietly: that load fails.
        const failed = page.waitForEvent("console", { predicate: (message) => message.text().startsWith("Could not load reviews"), timeout: 15000 });
        await page.evaluate(() => {
          for (const state of ["hidden", "visible"]) {
            Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
            document.dispatchEvent(new Event("visibilitychange"));
          }
        });
        await failed;
        await page.waitForTimeout(500);
        // The list stays, with nothing on screen saying it could not be loaded.
        assert.deepEqual(await groupsShown(page), listed);
        assert.equal(await pageShows(page, live.loadFailed), false);
        await page.getByRole("tab", { name: withBadge(copy.account.reviews, 1), exact: true }).waitFor();
        await shot(page, "reload-failed-kept");
      } finally {
        net.down = false;
        await page.evaluate(() => delete document.visibilityState);
      }
    }],

    ["switch accounts during a load", async () => {
      const homeownerJobs = Object.keys(jobPlan).filter((id) => jobPlan[id].homeowner === "homeowner");
      const own = [[copy.reviews.waitingTitle, ["job-second-new"]], [copy.reviews.publishedTitle, ["job-second-old"]]];
      // The second homeowner's Reviews, with their own jobs and count, and nothing of the homeowner's.
      const onlySecond = async () => {
        assert.deepEqual(await groupsShown(page), own);
        await card(page, "job-second-old").getByText(live.didNotReview(BUSINESS), { exact: true }).waitFor();
        const homeowners = [...homeownerJobs.map(titleOf), people.homeowner.name, people.homeowner.display, texts.homeowner, texts.contractor, texts.sent, texts.pairHomeowner, texts.pairContractor];
        for (const text of homeowners) assert.equal(await pageShows(page, text), false, `not shown: ${text}`);
        await page.getByRole("heading", { name: people.second.name, exact: true }).waitFor();
        await page.getByRole("tab", { name: withBadge(copy.account.reviews, 1), exact: true }).waitFor();
        await page.getByRole("tab", { name: withBadge(copy.nav.account, 1), exact: true }).waitFor();
      };
      // The homeowner signs in and their Reviews starts loading, the requests
      // of the load that `held` picks waiting on their way. Once `ready()`, the
      // homeowner signs out, and the second homeowner signs in and sees their
      // own jobs. Resolves to when the homeowner began to sign in, before their
      // load began. `name`: a screenshot of the load, if any.
      const switchWhileLoading = async (held, ready, name) => {
        await signOut(page);
        net.hold = (request, url) => liteRead(url) && accountOf(request) === uid.homeowner && held(request);
        const began = Date.now();
        try {
          await signIn(page, people.homeowner);
          await appTab(page, copy.account.reviews).click();
          await page.getByText(live.reviewsLoading, { exact: true }).waitFor();
          await until(ready, { what: "the homeowner's requests, held" });
          // Without waiting for the toast: the requests must go on in time (below).
          if (name) await shot(page, name, { toast: true });
          await signOut(page);
        } finally {
          net.hold = null;
        }
        await signIn(page, people.second);
        await openReviews(page);
        assert.deepEqual(await groupsShown(page), own);
        return began;
      };

      // 1. The last requests of the homeowner's load are held: the reads of
      // each job's reviews, two a job, sent with the homeowner's sign-in. Let
      // go after the switch, they are answered as the homeowner's, and the load
      // comes back with the homeowner's jobs, for an account no longer signed
      // in: it is dropped. In time: a load that takes longer than LOAD_TIMEOUT
      // fails instead (see reviews-data.js).
      const reviewReads = 2 * homeownerJobs.length;
      const began = await switchWhileLoading((request) => bodyOf(request).includes("/documents/reviews/"), () => net.held.length === reviewReads, "switch-loading");
      const requests = net.held.map((handled) => handled.request());
      await letGo();
      const answers = await Promise.all(requests.map(async (request) => [bodyOf(request).match(/\/documents\/reviews\/([^"]+)"/)?.[1], (await request.response())?.status()]));
      const answered = Date.now() - began;
      assert.ok(answered < LOAD_TIMEOUT - 1000, `answered within the load's time limit (${answered} ms after the sign-in began)`);
      assert.equal(new Set(answers.map(([id]) => id)).size, reviewReads, "each of the homeowner's reviews read once");
      // All of them, but for the contractor's review of job-hidden, which the
      // rules still hide from the homeowner, and the load reads as hidden.
      assert.deepEqual(answers.filter(([, status]) => status !== 200).map(([id, status]) => `${id}: ${status}`), ["job-hidden_contractor: 403"]);
      await readsSettled();
      await page.waitForTimeout(500);
      await onlySecond();
      await shot(page, "switch-after-late-load");

      // 2. The first request of the homeowner's load is held. Let go after the
      // switch, it is answered, and the load goes on with the second
      // homeowner's sign-in, which the rules refuse: the load fails, for an
      // account no longer signed in, and that is dropped too.
      await switchWhileLoading(() => true, () => net.held.length > 0);
      net.answers = [];
      try {
        await letGo();
        await readsSettled();
        await page.waitForTimeout(500);
        const refused = net.answers.filter((response) => liteRead(new URL(response.url())) && response.status() === 403 && accountOf(response.request()) === uid.second);
        assert.ok(refused.length > 0, "the homeowner's load went on as the second homeowner, and was refused");
      } finally {
        net.answers = null;
      }
      await onlySecond();
      assert.equal(await pageShows(page, live.loadFailed), false);
      await toTop(card(page, "job-second-old"));
      await shot(page, "switch-after-late-failure");
    }],

    ["delete account sends the request first", async () => {
      await signOut(page);
      await signIn(page, people.leaving);
      await openReviews(page);
      // A review being written, kept on the phone under the account.
      await writeButton(page, "job-leaving").click();
      await page.getByRole("textbox", { name: copy.reviews.text, exact: true }).fill(texts.draft);
      await back(page).click();
      const key = draftsKey(uid.leaving);
      await until(async () => (await fromStorage(page, key))?.["job-leaving"]?.text === texts.draft, { what: "the draft on the phone" });
      // Someone blocked on this phone: the list is the phone's, and stays.
      await card(page, "job-leaving").getByRole("link", { name: BUSINESS, exact: true }).click();
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click({ timeout: 25000 });
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.blockPerson, exact: true }).click();
      await dialog(page, moderationCopy.blockTitle(people.second.display)).getByRole("button", { name: moderationCopy.block, exact: true }).click();
      await toast(page, moderationCopy.blockedToast);
      const blockedBefore = await fromStorage(page, BLOCKED_KEY);
      assert.deepEqual(blockedBefore, [uid.second]);
      const deletionRequests = async () => (await contactMessages()).filter((item) => item.message === deletionRequest(uid.leaving));
      const deleteButton = page.getByRole("button", { name: new RegExp(`${DELETE_ACCOUNT}$`) });

      // A session that began ten minutes ago, by the server's clock: nothing is sent or deleted.
      await signedInAgo(uid.leaving, 10 * MINUTE);
      await openAccount(page);
      await appTab(page, copy.account.profile).click();
      await toTop(page.getByRole("heading", { name: DELETE_ACCOUNT, exact: true }));
      await deleteButton.click();
      await toast(page, moderationCopy.signInAgain);
      await shot(page, "delete-stale-session", { toast: true });
      assert.equal(await page.getByRole("alertdialog").count(), 0, "not asked");
      await page.waitForTimeout(1000);
      assert.deepEqual(await deletionRequests(), []);
      assert.notEqual(await stored("users", uid.leaving), null, "profile kept");
      assert.equal(await accountExists(uid.leaving), true, "sign-in kept");
      assert.equal((await fromStorage(page, key))?.["job-leaving"]?.text, texts.draft, "draft kept");

      // Signed in again, now.
      await signOut(page);
      await signIn(page, people.leaving);
      assert.notEqual(await stored("users", uid.leaving), null);
      await appTab(page, copy.account.profile).click();
      await toTop(page.getByRole("heading", { name: DELETE_ACCOUNT, exact: true }));
      const question = dialog(page, moderationCopy.deleteTitle);

      // Without a connection to Firestore the request cannot be stored: the
      // person is told so at once, nothing is deleted, and the request does
      // not reach staff later either (counted below): it waits in no queue.
      const notDeleted = dialog(page, moderationCopy.notDeleted);
      net.down = true;
      try {
        await deleteButton.click();
        await question.getByText(moderationCopy.deleteText, { exact: true }).waitFor();
        const started = Date.now();
        await question.getByRole("button", { name: moderationCopy.delete, exact: true }).click();
        await notDeleted.getByText(moderationCopy.notDeletedText, { exact: true }).waitFor();
        const waited = Date.now() - started;
        assert.ok(waited < 5000, `told at once (${waited} ms)`);
      } finally {
        net.down = false;
      }
      await shot(page, "delete-offline");
      await notDeleted.getByRole("button", { name: "OK", exact: true }).click();
      assert.deepEqual(await deletionRequests(), []);
      assert.notEqual(await stored("users", uid.leaving), null, "profile kept");
      assert.equal(await accountExists(uid.leaving), true, "sign-in kept");
      assert.equal((await fromStorage(page, key))?.["job-leaving"]?.text, texts.draft, "draft kept");

      // With the connection back: the request is stored, then the profile goes, then the sign-in.
      await deleteButton.click();
      await question.getByText(moderationCopy.deleteText, { exact: true }).waitFor();
      await shot(page, "delete-question");
      const state = async () => ({
        request: (await deletionRequests()).length > 0,
        profile: (await stored("users", uid.leaving)) !== null,
        signIn: await accountExists(uid.leaving),
      });
      // Each step of the deletion is held on its way while what the emulators have is read.
      const seen = [];
      const first = async (step, read, how = {}) => {
        if (!seen.some((item) => item.step === step)) seen.push({ step, ...how, ...(read ? await state() : {}) });
      };
      net.watch = async (request, url) => {
        if (url.port === "8085") {
          const body = bodyOf(request);
          // The request goes as a write of Firestore lite, a request of its own
          // (documents:commit), not into the full SDK's queue of writes (its
          // Write channel), which sends what it holds again when it can.
          if (body.includes("/documents/contactMessages/")) await first("request", false, { sentAs: url.pathname.split("/").pop() });
          else if (body.includes(`/documents/users/${uid.leaving}`) && body.includes('"delete"')) await first("profile", true);
        } else if (url.port === "9099" && url.pathname.endsWith("/accounts:delete")) {
          await first("sign-in", true);
        }
      };
      try {
        await question.getByRole("button", { name: moderationCopy.delete, exact: true }).click();
        await toast(page, moderationCopy.deleted);
        await page.getByRole("button", { name: copy.auth.login, exact: true }).waitFor();
      } finally {
        net.watch = null;
      }
      assert.deepEqual(seen, [
        { step: "request", sentAs: "documents:commit" },
        { step: "profile", request: true, profile: true, signIn: true },
        { step: "sign-in", request: true, profile: false, signIn: true },
      ]);
      // This one alone: the one tried without a connection never arrived.
      const requests = await deletionRequests();
      assert.equal(requests.length, 1);
      assert.deepEqual({ ...requests[0], createdAt: typeof requests[0].createdAt?.toMillis }, {
        name: people.leaving.name, email: people.leaving.email, message: deletionRequest(uid.leaving), source: "app", uid: uid.leaving, createdAt: "function",
      });
      assert.equal(await stored("users", uid.leaving), null, "profile deleted");
      assert.equal(await accountExists(uid.leaving), false, "sign-in deleted");
      assert.equal(await page.evaluate((name) => localStorage.getItem(name), key), null, "the account's drafts are gone");
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), blockedBefore, "the blocked list stays");
      await page.getByRole("heading", { name: moderationCopy.blockedPeople(1), exact: true }).waitFor();
      await shot(page, "deleted", { toast: true });
    }],

    ["How it works opens at reviews", async () => {
      await signIn(page, people.homeowner);
      await openReviews(page);
      await card(page, "job-write").getByRole("link", { name: BUSINESS, exact: true }).click();
      const link = page.getByRole("link", { name: copy.reviews.howLink, exact: true });
      await link.click({ timeout: 25000 });
      const steps = copy.how.steps;
      const index = steps.findIndex((step) => step.id === "reviews");
      const heading = page.getByRole("heading", { name: `${index + 1}. ${steps[index].title}`, exact: true });
      await heading.waitFor();
      // On the screen, and the page scrolled to it.
      await until(() => onScreen(heading), { what: "the reviews step on the screen" });
      assert.equal(await onScreen(page.getByRole("heading", { name: copy.how.title, exact: true })), false, "scrolled past the page's title");
      await page.waitForTimeout(300);
      await shot(page, "how-at-reviews");
    }],
  ];
}

// ------------------------------------------------------------- the run

async function main() {
  if (process.env.FIRESTORE_EMULATOR_HOST !== FIRESTORE || process.env.FIREBASE_AUTH_EMULATOR_HOST !== AUTH) {
    throw new Error(`Run this under the emulators (${FIRESTORE} and ${AUTH}): npm --prefix test/rules run check:app`);
  }
  // A build without the emulator switch would use the real project.
  const bundles = path.join(ROOT, "_expo", "static", "js", "web");
  const built = fs.existsSync(bundles) && fs.readdirSync(bundles).some((name) => fs.readFileSync(path.join(bundles, name), "utf8").includes('"127.0.0.1"'));
  if (!built) throw new Error(`No test build in ${ROOT}: run \`npm run export:test\` in mobile-app first.`);
  fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });

  await clearEmulators();
  const uid = {};
  for (const [key, person] of Object.entries(people)) uid[key] = await createAccount(person);
  const jobs = await seed(uid);

  const server = await serve();
  const browser = await chromium.launch();
  const results = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: "America/Toronto" });
    await context.route("**/*", route);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("dialog", (question) => question.accept()); // "Log out?"
    page.on("request", (request) => liteRead(new URL(request.url())) && net.reads.add(request));
    page.on("requestfinished", (request) => net.reads.delete(request));
    page.on("requestfailed", (request) => net.reads.delete(request));
    page.on("response", (response) => net.answers?.push(response));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await appTab(page, copy.nav.account).waitFor({ timeout: 30000 });

    for (const [index, [name, run]] of steps(page, uid, jobs).entries()) {
      // The first step answers for the app's start too: its errors, and any request it made elsewhere.
      const before = index === 0 ? { errors: 0, stopped: 0 } : { errors: pageErrors.length, stopped: net.stopped.length };
      try {
        await run();
        assert.deepEqual(pageErrors.slice(before.errors), [], "errors on the page");
        assert.deepEqual(net.stopped.slice(before.stopped), [], "requests for another host");
        results.push(true);
        console.log(`PASS  ${name}`);
      } catch (error) {
        results.push(false);
        console.log(`FAIL  ${name}\n      ${String(error?.stack || error).split("\n").slice(0, 8).join("\n      ")}`);
        await shot(page, `failed-${name.replace(/\W+/g, "-")}`).catch(() => {});
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  return passed === results.length;
}

main().then(
  (ok) => process.exit(ok ? 0 : 1),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
