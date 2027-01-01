// The app's review data (src/reviews-data.js) against the Firestore emulator,
// with the repository's rules. Run it from the repository root:
//
//   npm run test:app
//
// which starts the emulator (test/rules, project demo-topbuilder) and sets
// FIRESTORE_EMULATOR_HOST. Nothing here reaches the real project. Each user
// reads and writes through a lite instance signed in as them (the app's one
// instance carries whoever is signed in); an owner instance, which the
// emulator lets past the rules, seeds contractors, jobs and reviews, and reads
// what was stored.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { initializeApp } from "firebase/app";
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, setDoc, setLogLevel, Timestamp } from "firebase/firestore/lite";
import { reviewsToWrite } from "../src/review-writing.js";
import { clientRatingOf, createReviewsData, liveStage, SEND_TIMEOUT, sendErrorKind, wellFormed } from "../src/reviews-data.js";
import { REVIEW_DAYS, reviewDocument } from "../src/web/reviews.js";

setLogLevel("silent"); // refusals and failed requests are expected here; the SDK would log each one

const PROJECT = "demo-topbuilder";
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "").split(":");
if (!host || !port) throw new Error("FIRESTORE_EMULATOR_HOST is not set: run this with `npm run test:app`.");

const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;

let apps = 0;
function firestoreFor(mockUserToken, emulatorPort = Number(port)) {
  const app = initializeApp({ projectId: PROJECT, apiKey: "test" }, `reviews-data-${(apps += 1)}`);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, emulatorPort, mockUserToken ? { mockUserToken } : {});
  return db;
}
const owner = firestoreFor("owner");
const guest = firestoreFor(null);
const signedIn = new Map();
const dbFor = (uid) => {
  if (!signedIn.has(uid)) signedIn.set(uid, firestoreFor({ sub: uid }));
  return signedIn.get(uid);
};

beforeEach(async () => {
  const response = await fetch(`http://${host}:${port}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  assert.ok(response.ok, `could not clear the emulator (${response.status})`);
});

const at = (ms) => Timestamp.fromMillis(ms);
const daysAgo = (days) => at(Date.now() - days * DAY);

// A job as staff register it, finished two days ago unless told otherwise.
const job = (fields = {}) => ({
  homeownerUid: "h1", contractorUid: "c1", contractorName: "Test Contractor Co.", homeownerDisplay: "Test H.",
  title: "Basement finish", service: "basement", completedAt: daysAgo(2), ...fields,
});
const activeContractor = { name: "Test Contractor Co.", services: ["basement"], area: "Vaughan", intro: "Basements.", active: true };

const drafts = {
  // Spaces around the text, which the stored review leaves out.
  homeowner: { rating: 5, scores: [5, 4, 5, 4, 5], text: "  Clear plan, tidy site and finished on the day they promised.  " },
  contractor: { rating: 4, scores: [4, 5, 4, 4], text: "Clear scope, quick answers, and paid on the agreed date." },
};

// A review as the app and the website store it (reviewDocument), sent at
// `createdAt`: hidden until the end of the review period, unless `visibleFrom`
// says when it became visible (sent second, or published since).
function storedReview(jobId, data, side, { createdAt, visibleFrom = null, paired = false }) {
  const homeowner = side === "homeowner";
  const time = { server: () => createdAt, at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
  const uid = homeowner ? data.homeownerUid : data.contractorUid;
  const review = reviewDocument({ job: { ...data, id: jobId }, role: side, uid, draft: drafts[side], second: false }, time);
  if (visibleFrom) review.visibleFrom = visibleFrom;
  if (paired) review.paired = true;
  return review;
}

async function seed({ contractors = {}, jobs = {}, reviews = {} }) {
  const write = (path, entries) => entries.map(([id, data]) => setDoc(doc(owner, path, id), data));
  await Promise.all([
    ...write("contractors", Object.entries(contractors)),
    ...write("jobs", Object.entries(jobs)),
    ...write("reviews", Object.entries(reviews)),
  ]);
}

const stored = async (id) => {
  const snapshot = await getDoc(doc(owner, "reviews", id));
  return snapshot.exists() ? snapshot.data() : null;
};
const byJob = (items) => Object.fromEntries(items.map((item) => [item.job.id, item]));
const missing = { status: "missing", contractor: null, reviews: [], reviewsError: false };

test("a first review is stored hidden, exactly as the website builds it", async () => {
  // Finished at a time with microseconds, which visibleFrom has to keep.
  const completedAt = new Timestamp(Math.floor((Date.now() - 2 * DAY) / 1000), 123456000);
  await seed({ jobs: { j1: job({ completedAt }) } });
  const data = createReviewsData({ db: dbFor("h1") });
  const loaded = await data.loadReviews("h1");
  assert.equal(loaded.isContractor, false);
  assert.equal(loaded.items.length, 1);
  const [item] = loaded.items;
  assert.equal(item.role, "homeowner");
  assert.equal(item.own, null);
  assert.deepEqual(item.other, { state: "none" });
  assert.equal(liveStage(item, Date.now()), "write");

  const send = data.sendReview("h1", item, drafts.homeowner);
  assert.equal(await send.promise, false);

  const review = await stored("j1_homeowner");
  const time = { server: () => "the server's time", at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
  const expected = reviewDocument({ job: item.job, role: "homeowner", uid: "h1", draft: drafts.homeowner, second: false }, time);
  assert.deepEqual(Object.keys(review).sort(), Object.keys(expected).sort());
  assert.equal("source" in review, false);
  assert.equal("uid" in review, false);
  assert.equal("paired" in review, false);
  for (const key of Object.keys(expected)) {
    if (key !== "createdAt") assert.deepEqual(review[key], expected[key], key);
  }
  assert.equal(review.text, drafts.homeowner.text.trim());
  assert.ok(Math.abs(review.createdAt.toMillis() - Date.now()) < MINUTE, "createdAt is the server's time of the write");
  // Hidden until exactly 14 days after completion, to the nanosecond.
  assert.equal(review.visibleFrom.seconds, completedAt.seconds + REVIEW_DAYS * 86400);
  assert.equal(review.visibleFrom.nanoseconds, completedAt.nanoseconds);

  const [after] = (await data.loadReviews("h1")).items;
  assert.equal(liveStage(after, Date.now()), "sent");
  assert.equal(after.own.text, drafts.homeowner.text.trim());
});

test("the second review publishes the pair", async () => {
  await seed({ contractors: { c1: activeContractor }, jobs: { j1: job() } });
  const homeowner = createReviewsData({ db: dbFor("h1") });
  const contractor = createReviewsData({ db: dbFor("c1") });
  const [first] = (await homeowner.loadReviews("h1")).items;
  assert.equal(await homeowner.sendReview("h1", first, drafts.homeowner).promise, false);

  const loaded = await contractor.loadReviews("c1");
  assert.equal(loaded.isContractor, true);
  const second = byJob(loaded.items).j1;
  assert.equal(second.role, "contractor");
  assert.deepEqual(second.other, { state: "hidden" });
  assert.equal(liveStage(second, Date.now()), "write");
  assert.equal(await contractor.sendReview("c1", second, drafts.contractor).promise, true);

  const published = await stored("j1_homeowner");
  assert.equal(published.paired, true);
  assert.ok(published.visibleFrom.toMillis() <= Date.now(), "the first review is visible now");
  const theirs = await stored("j1_contractor");
  assert.equal("paired" in theirs, false);
  assert.equal(theirs.visibleFrom.toMillis(), theirs.createdAt.toMillis(), "a second review is visible from when it was written");

  const [item] = (await homeowner.loadReviews("h1")).items;
  assert.equal(item.other.state, "visible");
  assert.equal(item.other.review.text, drafts.contractor.text);
  assert.equal(liveStage(item, Date.now()), "published");
  const [mine] = (await contractor.loadReviews("c1")).items;
  assert.equal(mine.other.state, "visible");
  assert.equal(liveStage(mine, Date.now()), "published");
});

test("a half-published pair is repaired on load", async () => {
  const hourAgo = at(Date.now() - 60 * MINUTE);
  const first = job();
  const second = job();
  await seed({
    jobs: { j1: first, j2: second },
    reviews: {
      // Both in, the homeowner's (first) still hidden: its publishing update never got through.
      j1_homeowner: storedReview("j1", first, "homeowner", { createdAt: daysAgo(1) }),
      j1_contractor: storedReview("j1", first, "contractor", { createdAt: hourAgo, visibleFrom: hourAgo }),
      // The other way round: the contractor's (first) review, about the homeowner, still hidden.
      j2_contractor: storedReview("j2", second, "contractor", { createdAt: daysAgo(1) }),
      j2_homeowner: storedReview("j2", second, "homeowner", { createdAt: hourAgo, visibleFrom: hourAgo, paired: true }),
    },
  });
  const { items } = await createReviewsData({ db: dbFor("h1") }).loadReviews("h1");
  const { j1, j2 } = byJob(items);

  const mine = await stored("j1_homeowner");
  assert.equal(mine.paired, true);
  assert.ok(mine.visibleFrom.toMillis() <= Date.now(), "the homeowner's review is visible now");
  assert.equal(j1.own.paired, true, "the item is the pair read again");
  assert.equal(liveStage(j1, Date.now()), "published");

  const theirs = await stored("j2_contractor");
  assert.ok(theirs.visibleFrom.toMillis() <= Date.now(), "the contractor's review is visible now");
  assert.equal("paired" in theirs, false);
  assert.equal(j2.other.state, "visible");
  assert.equal(liveStage(j2, Date.now()), "published");
});

test("the other side's review reads as hidden or none", async () => {
  const hidden = job();
  const released = job({ completedAt: daysAgo(20) });
  await seed({
    jobs: { hidden, none: job(), released },
    reviews: {
      // The contractor's first review: hidden from the homeowner until the deadline.
      hidden_contractor: storedReview("hidden", hidden, "contractor", { createdAt: daysAgo(1) }),
      // Released at its deadline, six days ago, with no review from the homeowner.
      released_contractor: storedReview("released", released, "contractor", { createdAt: daysAgo(19) }),
    },
  });
  const items = byJob((await createReviewsData({ db: dbFor("h1") }).loadReviews("h1")).items);
  assert.deepEqual(items.hidden.other, { state: "hidden" });
  assert.equal(liveStage(items.hidden, Date.now()), "write");
  assert.deepEqual(items.none.other, { state: "none" });
  assert.equal(items.released.other.state, "visible");
  assert.equal(items.released.other.review.text, drafts.contractor.text);
  assert.equal(liveStage(items.released, Date.now()), "closed");
});

test("stages follow the job's dates", async () => {
  const sent = job({ completedAt: daysAgo(2.5) });
  await seed({
    jobs: {
      soon: job({ completedAt: at(Date.now() + 3 * DAY) }),
      open: job({ completedAt: daysAgo(2) }),
      sent,
      old: job({ completedAt: daysAgo(20) }),
    },
    reviews: { sent_homeowner: storedReview("sent", sent, "homeowner", { createdAt: daysAgo(1) }) },
  });
  const before = Date.now();
  const { items } = await createReviewsData({ db: dbFor("h1") }).loadReviews("h1");
  const now = Date.now();
  // Newest completion first, as the website lists them.
  assert.deepEqual(items.map((item) => item.job.id), ["soon", "open", "sent", "old"]);
  assert.deepEqual(items.map((item) => liveStage(item, now)), ["upcoming", "write", "sent", "closed"]);
  assert.equal(reviewsToWrite({ items, stored: [] }, now), 1);
  for (const item of items) {
    assert.ok(item.checkedAt >= before && item.checkedAt <= now, "checkedAt is when the item was read");
    assert.equal(item.job.title, "Basement finish");
  }
});

test("an active contractor gets both sides; an inactive one only their homeowner jobs", async () => {
  await seed({
    contractors: { c1: activeContractor, c2: { ...activeContractor, name: "Paused Co.", active: false } },
    jobs: {
      forC1: job({ contractorUid: "c1" }),
      byC1: job({ homeownerUid: "c1", contractorUid: "c3", contractorName: "Other Co.", homeownerDisplay: "Casey L." }),
      forC2: job({ contractorUid: "c2", contractorName: "Paused Co." }),
      byC2: job({ homeownerUid: "c2", contractorUid: "c1", homeownerDisplay: "Drew P." }),
    },
  });
  const roles = (items) => Object.fromEntries(items.map((item) => [item.job.id, item.role]));
  const active = await createReviewsData({ db: dbFor("c1") }).loadReviews("c1");
  assert.equal(active.isContractor, true);
  assert.deepEqual(roles(active.items), { byC1: "homeowner", byC2: "contractor", forC1: "contractor" });
  const inactive = await createReviewsData({ db: dbFor("c2") }).loadReviews("c2");
  assert.equal(inactive.isContractor, false);
  assert.deepEqual(roles(inactive.items), { byC2: "homeowner" });
  const homeowner = await createReviewsData({ db: dbFor("h1") }).loadReviews("h1");
  assert.equal(homeowner.isContractor, false);
  assert.deepEqual(roles(homeowner.items), { forC1: "homeowner", forC2: "homeowner" });
});

test("jobs without a timestamp completedAt are skipped", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const unset = job();
  delete unset.completedAt;
  await seed({
    jobs: {
      good: job(),
      unset,
      empty: job({ completedAt: null }),
      text: job({ completedAt: "2026-12-18" }),
      number: job({ completedAt: Date.now() - 2 * DAY }),
      map: job({ completedAt: { seconds: Math.floor(Date.now() / 1000) - 2 * 86400, nanoseconds: 0 } }),
    },
  });
  const { items } = await createReviewsData({ db: dbFor("h1") }).loadReviews("h1");
  assert.deepEqual(items.map((item) => item.job.id), ["good"]);
  const skipped = warn.mock.calls
    .filter((call) => call.arguments[0] === "Skipped a job without a completion date")
    .map((call) => call.arguments[1]);
  assert.deepEqual(skipped.sort(), ["empty", "map", "number", "text", "unset"]);
});

test("a job whose own review the rules refuse to this account is skipped; the others load", async (t) => {
  // Staff changed a job's homeownerUid or contractorUid after the account
  // first entered there had written its review. The rules refuse that review
  // to the account now entered: a homeowner's while it is hidden, a
  // contractor's always. Nor could it write one there, so the job is left out.
  const warn = t.mock.method(console, "warn", () => {});
  const moved = job({ completedAt: daysAgo(3) });
  const movedPro = job({ homeownerUid: "h3", completedAt: daysAgo(4) });
  await seed({
    contractors: { c1: activeContractor },
    jobs: { good: job(), moved, movedPro },
    reviews: {
      moved_homeowner: storedReview("moved", { ...moved, homeownerUid: "a1" }, "homeowner", { createdAt: daysAgo(1) }),
      movedPro_contractor: storedReview("movedPro", { ...movedPro, contractorUid: "c9" }, "contractor", { createdAt: daysAgo(1), visibleFrom: daysAgo(1) }),
    },
  });
  const homeowner = await createReviewsData({ db: dbFor("h1") }).loadReviews("h1");
  assert.deepEqual(homeowner.items.map((item) => item.job.id), ["good"]);
  assert.equal(liveStage(homeowner.items[0], Date.now()), "write");
  const contractor = await createReviewsData({ db: dbFor("c1") }).loadReviews("c1");
  assert.deepEqual(contractor.items.map((item) => [item.job.id, item.role]), [["good", "contractor"], ["moved", "contractor"]]);
  assert.deepEqual(byJob(contractor.items).moved.other, { state: "hidden" });
  const skipped = warn.mock.calls
    .filter((call) => call.arguments[0] === "Skipped a job whose review this account cannot read")
    .map((call) => call.arguments[1]);
  assert.deepEqual(skipped.sort(), ["moved", "movedPro"]);
});

test("sending twice at once writes once", async () => {
  await seed({ jobs: { j1: job() } });
  const data = createReviewsData({ db: dbFor("h1") });
  const [item] = (await data.loadReviews("h1")).items;
  const send = data.sendReview("h1", item, drafts.homeowner);
  assert.deepEqual({ waiting: send.waiting, late: send.late }, { waiting: 0, late: false });
  assert.equal(data.isSending("h1", item), true);
  const again = data.sendReview("h1", item, { ...drafts.homeowner, text: "A second press of Send, with other words in it." });
  assert.equal(again, send);
  assert.equal(await send.promise, false);
  assert.equal(data.isSending("h1", item), false);
  const all = await getDocs(collection(owner, "reviews"));
  assert.deepEqual(all.docs.map((snapshot) => snapshot.id), ["j1_homeowner"]);
  assert.equal(all.docs[0].data().text, drafts.homeowner.text.trim());
});

test("a review that lands while one is being sent is read again, and this one goes second", async () => {
  const fields = job();
  await seed({ jobs: { j1: fields } });
  const data = createReviewsData({ db: dbFor("h1") });
  const [item] = (await data.loadReviews("h1")).items;
  assert.deepEqual(item.other, { state: "none" });
  // The contractor's review is stored after the homeowner's send has read that
  // there is none, just before its write reaches the server.
  const realFetch = globalThis.fetch;
  let landed = false;
  globalThis.fetch = async (url, init) => {
    if (!landed && String(url).includes(":commit")) {
      landed = true;
      await setDoc(doc(owner, "reviews", "j1_contractor"), storedReview("j1", fields, "contractor", { createdAt: at(Date.now() - 1000) }));
    }
    return realFetch(url, init);
  };
  let published;
  try {
    published = await data.sendReview("h1", item, drafts.homeowner).promise;
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(landed, true);
  assert.equal(published, true);
  const mine = await stored("j1_homeowner");
  assert.equal(mine.paired, true);
  assert.equal(mine.visibleFrom.toMillis(), mine.createdAt.toMillis(), "sent as the second review");
  assert.ok((await stored("j1_contractor")).visibleFrom.toMillis() <= Date.now(), "and the first one published");
});

test("a review already stored counts as sent, and as published when it is public", async () => {
  const hourAgo = at(Date.now() - 60 * MINUTE);
  const first = job();
  const second = job();
  await seed({ jobs: { j1: first, j2: second } });
  const data = createReviewsData({ db: dbFor("h1") });
  // Loaded before the reviews below were stored (by sends the screen stopped
  // waiting for, say): the screen still offers to write them.
  const items = byJob((await data.loadReviews("h1")).items);
  await seed({
    reviews: {
      j1_homeowner: storedReview("j1", first, "homeowner", { createdAt: hourAgo }),
      j2_contractor: storedReview("j2", second, "contractor", { createdAt: daysAgo(1) }),
      j2_homeowner: storedReview("j2", second, "homeowner", { createdAt: hourAgo, visibleFrom: hourAgo, paired: true }),
    },
  });
  const before = await stored("j1_homeowner");
  assert.equal(await data.sendReview("h1", items.j1, { ...drafts.homeowner, rating: 1 }).promise, false);
  assert.equal(await data.sendReview("h1", items.j2, drafts.homeowner).promise, true);
  assert.deepEqual(await stored("j1_homeowner"), before, "a stored review is never changed");
});

// Lite sends each request once, with fetch. While `run` goes on, `network`
// stands in for the connection: it passes a request on (`send`), or fails it as
// a phone does when the connection drops, before or after the server has it. What the
// request asks for it gets as well, as it is sent.
async function throughNetwork(network, run) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => network(String(url), () => realFetch(url, init), init?.body);
  try {
    return await run();
  } finally {
    globalThis.fetch = realFetch;
  }
}
const dropped = () => {
  throw new TypeError("Network request failed");
};
// The first write reaches the server, and its answer is lost on the way back.
// The connection then stays down for `downFor` milliseconds (Infinity: for
// good), and every request in that time is lost too.
function answerLost({ downFor = 0 } = {}) {
  let lost = false;
  let downUntil = 0;
  return async (url, send) => {
    if (lost) {
      if (Date.now() < downUntil) dropped();
      return send();
    }
    if (!url.includes(":commit")) return send();
    lost = true;
    await send();
    downUntil = Date.now() + downFor;
    dropped();
  };
}
// `network`, noting in `log` each request that comes back, in order: its kind
// ("commit", "batchGet" for a document read) and "ok", the server's HTTP
// status, or "dropped".
function logged(network, log) {
  return async (url, send) => {
    const kind = url.split(":").pop().split("?")[0];
    try {
      const response = await network(url, send);
      log.push(`${kind} ${response.ok ? "ok" : response.status}`);
      return response;
    } catch (error) {
      log.push(`${kind} dropped`);
      throw error;
    }
  };
}
// What happened after the write whose answer was lost.
const afterLostAnswer = (log) => log.slice(log.indexOf("commit dropped") + 1);
const rejection = (promise) => promise.then(() => assert.fail("the send should fail"), (reason) => reason);

test("a review stored without an answer counts as sent once it is read back", async () => {
  await seed({ contractors: { c1: activeContractor }, jobs: { j1: job() } });
  const homeowner = createReviewsData({ db: dbFor("h1") });
  const contractor = createReviewsData({ db: dbFor("c1") });
  const [first] = (await homeowner.loadReviews("h1")).items;
  assert.equal(await throughNetwork(answerLost(), () => homeowner.sendReview("h1", first, drafts.homeowner).promise), false);
  assert.equal(homeowner.isSending("h1", first), false);
  const mine = await stored("j1_homeowner");
  assert.equal(mine.text, drafts.homeowner.text.trim());
  assert.equal("paired" in mine, false);

  // Sent second, it publishes the first, as a send whose answer came does.
  const [second] = (await contractor.loadReviews("c1")).items;
  assert.deepEqual(second.other, { state: "hidden" });
  assert.equal(await throughNetwork(answerLost(), () => contractor.sendReview("c1", second, drafts.contractor).promise), true);
  const published = await stored("j1_homeowner");
  assert.equal(published.paired, true);
  assert.ok(published.visibleFrom.toMillis() <= Date.now(), "the first review is visible now");
  const all = await getDocs(collection(owner, "reviews"));
  assert.deepEqual(all.docs.map((snapshot) => snapshot.id).sort(), ["j1_contractor", "j1_homeowner"]);
});

test("a review stored without an answer is read back until the connection is back", async () => {
  await seed({ jobs: { j1: job() } });
  // Read back at once, then every 100 ms; the connection is down for 450 ms after the lost answer.
  const data = createReviewsData({ db: dbFor("h1"), readBackWaits: Array(20).fill(100) });
  const [item] = (await data.loadReviews("h1")).items;
  const log = [];
  const published = await throughNetwork(logged(answerLost({ downFor: 450 }), log), async () => {
    const send = data.sendReview("h1", item, drafts.homeowner);
    await delay(200);
    // Still finding out: Send pressed again (after "This is taking longer than usual") waits for the same send.
    assert.equal(data.isSending("h1", item), true);
    assert.equal(data.sendReview("h1", item, { ...drafts.homeowner, text: "Pressed again, with other words in it this time." }), send);
    return send.promise;
  });
  assert.equal(published, false);
  assert.equal(data.isSending("h1", item), false);
  const readings = afterLostAnswer(log);
  assert.ok(readings.filter((entry) => entry === "batchGet dropped").length >= 2, `read back while the connection was down: ${readings}`);
  assert.equal(readings.at(-1), "batchGet ok", "and once more when it was back");
  assert.equal((await stored("j1_homeowner")).text, drafts.homeowner.text.trim());
});

test("a review that never reached the server is not sent", async () => {
  await seed({ jobs: { j1: job() } });
  const data = createReviewsData({ db: dbFor("h1") });
  const [item] = (await data.loadReviews("h1")).items;
  // The connection drops as the write is sent; the reading back still gets through.
  let writes = 0;
  const network = (url, send) => {
    if (!url.includes(":commit")) return send();
    writes += 1;
    return dropped();
  };
  const log = [];
  const error = await throughNetwork(logged(network, log), () => rejection(data.sendReview("h1", item, drafts.homeowner).promise));
  assert.equal(writes, 1);
  // A reading that gets through and finds nothing settles it: no more readings, no waiting.
  assert.deepEqual(afterLostAnswer(log), ["batchGet ok"]);
  assert.equal(sendErrorKind(error), "failed");
  assert.equal(data.isSending("h1", item), false);
  assert.equal(await stored("j1_homeowner"), null);
});

test("a send whose review cannot be read back in time fails; the next load shows what is stored", async () => {
  await seed({ jobs: { j1: job() } });
  const data = createReviewsData({ db: dbFor("h1"), readBackWaits: [50, 50, 50] });
  const [item] = (await data.loadReviews("h1")).items;
  // Stored, but the connection stays down: nothing can tell this device so
  // while the send waits. The draft stays on the phone; a load once the
  // connection is back shows the review.
  const log = [];
  const error = await throughNetwork(logged(answerLost({ downFor: Infinity }), log), () => rejection(data.sendReview("h1", item, drafts.homeowner).promise));
  assert.equal(sendErrorKind(error), "failed");
  assert.deepEqual(afterLostAnswer(log), Array(4).fill("batchGet dropped"), "read back at once, then after each wait");
  assert.equal(data.isSending("h1", item), false);
  const [after] = (await data.loadReviews("h1")).items;
  assert.equal(liveStage(after, Date.now()), "sent");
  assert.equal(after.own.text, drafts.homeowner.text.trim());
});

test("a reading back that does not answer counts as failed", async () => {
  await seed({ jobs: { j1: job(), j2: job() } });
  const data = createReviewsData({ db: dbFor("h1"), readBackWaits: [50, 50], readBackLimit: 200 });
  const items = byJob((await data.loadReviews("h1")).items);
  // The write's answer is lost; then the connection stalls for the first
  // `stalls` readings back: each waits for good, as lite sets no time limit.
  const stalling = (stalls) => {
    let lost = false;
    return async (url, send) => {
      if (!lost && url.includes(":commit")) {
        lost = true;
        await send();
        dropped();
      }
      if (lost && url.includes(":batchGet") && stalls > 0) {
        stalls -= 1;
        return new Promise(() => {});
      }
      return send();
    };
  };
  assert.equal(await throughNetwork(stalling(1), () => data.sendReview("h1", items.j1, drafts.homeowner).promise), false);
  assert.ok(await stored("j1_homeowner"));
  // Every reading stalls: once they are spent, the send fails with the write's own error.
  const error = await throughNetwork(stalling(Infinity), () => rejection(data.sendReview("h1", items.j2, drafts.homeowner).promise));
  assert.equal(error.code, "unknown", "lite's code for a request the connection dropped");
  assert.equal(sendErrorKind(error), "failed");
  assert.equal(data.isSending("h1", items.j2), false);
});

test("a reading back that the rules refuse ends the send at once", async () => {
  // Someone else is signed in by then, or no one (the app has one lite
  // instance): the reading is refused, and waiting would not help.
  await seed({ jobs: { j1: job() } });
  const data = createReviewsData({ db: dbFor("h1"), readBackWaits: [2000] });
  const [item] = (await data.loadReviews("h1")).items;
  const refusal = () => new Response(JSON.stringify([{ error: { code: 403, message: "Missing or insufficient permissions.", status: "PERMISSION_DENIED" } }]), {
    status: 403,
    headers: { "content-type": "application/json" },
  });
  // The write's answer is lost; every request after it is refused.
  let lost = false;
  const refusing = async (url, send) => {
    if (lost) return refusal();
    if (!url.includes(":commit")) return send();
    lost = true;
    await send();
    dropped();
  };
  const log = [];
  const started = Date.now();
  const error = await throughNetwork(logged(refusing, log), () => rejection(data.sendReview("h1", item, drafts.homeowner).promise));
  assert.ok(Date.now() - started < 1500, "no waiting");
  assert.deepEqual(afterLostAnswer(log), ["batchGet 403"]);
  assert.equal(error.code, "unknown", "the write's own error");
  assert.equal(sendErrorKind(error), "failed");
});

test("a refused send reads the review back when the connection is back, too", async () => {
  const fields = job();
  await seed({ jobs: { j1: fields } });
  const data = createReviewsData({ db: dbFor("h1"), readBackWaits: Array(20).fill(100) });
  const [item] = (await data.loadReviews("h1")).items;
  // Stored after the load (by a send the screen stopped waiting for, say), so
  // both writes are refused; then the connection drops for 300 ms, just as
  // the review is read back.
  await seed({ reviews: { j1_homeowner: storedReview("j1", fields, "homeowner", { createdAt: at(Date.now() - MINUTE) }) } });
  const before = await stored("j1_homeowner");
  let writes = 0;
  let downUntil = 0;
  const network = async (url, send) => {
    if (Date.now() < downUntil) dropped();
    const response = await send();
    if (url.includes(":commit") && (writes += 1) === 2) downUntil = Date.now() + 300;
    return response;
  };
  const log = [];
  assert.equal(await throughNetwork(logged(network, log), () => data.sendReview("h1", item, drafts.homeowner).promise), false);
  assert.deepEqual(log.slice(0, 4), ["batchGet ok", "commit 403", "batchGet ok", "commit 403"]);
  const readings = log.slice(4);
  assert.ok(readings.includes("batchGet dropped"), `read back while the connection was down: ${readings}`);
  assert.equal(readings.at(-1), "batchGet ok");
  assert.deepEqual(await stored("j1_homeowner"), before, "a stored review is never changed");
});

test("a send the job's data cannot make is refused, not failed", async () => {
  // Staff left out a field the review copies: lite refuses the write before it
  // sends anything, every time, so the person is not told to try again.
  const unserviced = job();
  delete unserviced.service;
  await seed({ jobs: { j1: unserviced } });
  const data = createReviewsData({ db: dbFor("h1") });
  const [item] = (await data.loadReviews("h1")).items;
  const error = await rejection(data.sendReview("h1", item, drafts.homeowner).promise);
  assert.equal(error.code, "invalid-argument");
  assert.equal(sendErrorKind(error), "refused");
  assert.equal(data.isSending("h1", item), false);
  assert.equal(await stored("j1_homeowner"), null);
});

test("a repair refused because the pair was published meanwhile shows it published", async (t) => {
  t.mock.method(console, "warn", () => {});
  const hourAgo = at(Date.now() - 60 * MINUTE);
  const fields = job();
  const theirs = (visibleFrom) => storedReview("j1", fields, "contractor", { createdAt: daysAgo(1), visibleFrom });
  await seed({
    jobs: { j1: fields },
    reviews: {
      // The contractor's (first) review still hidden, the homeowner's (second) in.
      j1_contractor: theirs(null),
      j1_homeowner: storedReview("j1", fields, "homeowner", { createdAt: hourAgo, visibleFrom: hourAgo, paired: true }),
    },
  });
  // Another load (on the contractor's phone, say) publishes it just before this
  // load's update arrives, which the rules then refuse: it is published already.
  let raced = false;
  const network = async (url, send) => {
    if (!raced && url.includes(":commit")) {
      raced = true;
      await setDoc(doc(owner, "reviews", "j1_contractor"), theirs(at(Date.now() - 1000)));
    }
    return send();
  };
  const { items } = await throughNetwork(network, () => createReviewsData({ db: dbFor("h1") }).loadReviews("h1"));
  assert.equal(raced, true);
  const [item] = items;
  assert.equal(item.other.state, "visible");
  assert.equal(liveStage(item, Date.now()), "published");
});

// Each request is a way to the server and back, which can take long, and the list comes
// after the last: what need not wait for an answer is asked for beside it.
test("the jobs are asked for with the contractor's document, and only a contractor's own after it", async () => {
  const other = { contractorUid: "c3", contractorName: "Other Co." };
  await seed({
    contractors: { c1: activeContractor, c2: { ...activeContractor, active: false } },
    jobs: { j1: job(), byC1: job({ homeownerUid: "c1", ...other }), byC2: job({ homeownerUid: "c2", ...other }) },
  });
  // What a request reads: a document by its path, jobs by the field they are found by.
  const reads = (url, body) => {
    const { documents, structuredQuery } = JSON.parse(body);
    return url.includes(":runQuery") ? structuredQuery.where.fieldFilter.field.fieldPath : documents.map((path) => path.split("/documents/")[1]).join();
  };
  const reviewsOf = (...jobs) => jobs.flatMap((id) => [`reviews/${id}_contractor`, `reviews/${id}_homeowner`]);
  for (const [uid, wanted] of Object.entries({
    h1: [["contractors/h1", "homeownerUid"], reviewsOf("j1")],
    c1: [["contractors/c1", "homeownerUid"], ["contractorUid"], reviewsOf("byC1", "j1")],
    c2: [["contractors/c2", "homeownerUid"], reviewsOf("byC2")],
  })) {
    // All that is asked for before an answer comes, then the answers, and so on.
    const rounds = [];
    const asked = [];
    const answer = async () => {
      await delay(100);
      rounds.push(asked.map(({ what }) => what).sort());
      asked.splice(0).forEach(({ go }) => go());
    };
    await throughNetwork(async (url, send, body) => {
      if (!asked.length) answer();
      await new Promise((go) => asked.push({ what: reads(url, body), go }));
      return send();
    }, () => createReviewsData({ db: dbFor(uid) }).loadReviews(uid));
    assert.deepEqual(rounds, wanted, uid);
  }
});

test("a load that stalls fails once it has taken too long", async () => {
  // A connection that stalls: the server takes each request and never answers.
  const sockets = new Set();
  const server = net.createServer((socket) => sockets.add(socket));
  await new Promise((resolve) => server.listen(0, host, resolve));
  try {
    const stalled = createReviewsData({ db: firestoreFor({ sub: "h1" }, server.address().port), loadTimeout: 300 });
    const outcome = (load) => Promise.race([
      load.then(() => "loaded", (error) => error.code),
      delay(5000, "still waiting", { ref: false }),
    ]);
    const started = Date.now();
    assert.deepEqual(await Promise.all([outcome(stalled.loadReviews("h1")), outcome(stalled.loadProfile("c1"))]), ["deadline-exceeded", "deadline-exceeded"]);
    assert.ok(Date.now() - started < 3000, "it fails when its time is up");
    assert.ok(sockets.size > 0, "the requests reached the server that stalls");
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
});

// On a very slow connection every load is given up, and each has an answer all the same.
test("what was given up still brings its answer, with the error", async () => {
  await seed({ jobs: { j1: job() } });
  const data = createReviewsData({ db: dbFor("h1"), loadTimeout: 100 });
  let letGo;
  const open = new Promise((resolve) => (letGo = resolve));
  await throughNetwork((url, send) => open.then(send), async () => {
    const error = await rejection(data.loadReviews("h1"));
    assert.equal(error.code, "deadline-exceeded");
    letGo();
    const { isContractor, items } = await error.late;
    assert.deepEqual([isContractor, items.map(({ job: { id }, role }) => [id, role])], [false, [["j1", "homeowner"]]]);
  });
});

test("a send after the review period is refused", async () => {
  await seed({ jobs: { old: job({ completedAt: daysAgo(20) }) } });
  const data = createReviewsData({ db: dbFor("h1") });
  const [item] = (await data.loadReviews("h1")).items;
  assert.equal(liveStage(item, Date.now()), "closed");
  const error = await data.sendReview("h1", item, drafts.homeowner).promise.then(
    () => assert.fail("the send should be refused"),
    (reason) => reason,
  );
  assert.equal(error.code, "permission-denied");
  assert.equal(sendErrorKind(error), "refused");
  assert.equal(data.isSending("h1", item), false);
  assert.equal(await stored("old_homeowner"), null);
});

test("reads and sends that cannot reach the server fail", async () => {
  await seed({ contractors: { c1: activeContractor }, jobs: { j1: job() } });
  const [item] = (await createReviewsData({ db: dbFor("h1") }).loadReviews("h1")).items;
  // Nothing listens on port 1: as a phone without a connection, every request fails.
  const offline = createReviewsData({ db: firestoreFor({ sub: "h1" }, 1), siteTime: async () => Date.now() });
  await assert.rejects(offline.loadReviews("h1"));
  await assert.rejects(offline.loadProfile("c1"));
  // A send fails at its first request, before any write: there is nothing to read back, and no waiting.
  const log = [];
  const started = Date.now();
  const error = await throughNetwork(logged((url, send) => send(), log), () => rejection(offline.sendReview("h1", item, drafts.homeowner).promise));
  assert.deepEqual(log, ["batchGet dropped"]);
  assert.ok(Date.now() - started < 1000);
  assert.equal(sendErrorKind(error), "failed");
  assert.equal(await stored("j1_homeowner"), null);
});

test("loadProfile lists paired and released homeowner reviews, newest first", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const paired = job({ completedAt: daysAgo(4) });
  const justPaired = job({ completedAt: daysAgo(3), homeownerUid: "h5", homeownerDisplay: "Eli M." });
  const released = job({ completedAt: daysAgo(20), homeownerUid: "h2", homeownerDisplay: "Blake R." });
  const hidden = job({ homeownerUid: "h3", homeownerDisplay: "Cam T." });
  const malformed = job({ completedAt: daysAgo(25), homeownerUid: "h4", homeownerDisplay: "Dana W." });
  await seed({
    contractors: {
      c1: { name: "  Test Contractor Co. ", services: ["basement", 7, "kitchen", null, "pool"], area: " Vaughan ", intro: " Basements.\nKitchens too. ", active: true },
      c2: { name: "Second Test Co.", services: "basement", active: true },
    },
    jobs: { paired, justPaired, released, hidden, malformed },
    reviews: {
      // A pair published two days ago: both queries find the homeowner's side.
      paired_homeowner: storedReview("paired", paired, "homeowner", { createdAt: daysAgo(3), visibleFrom: daysAgo(2), paired: true }),
      paired_contractor: storedReview("paired", paired, "contractor", { createdAt: daysAgo(2), visibleFrom: daysAgo(2) }),
      // A pair published seconds ago, later than the time query's cutoff: only the paired query finds it.
      justPaired_homeowner: storedReview("justPaired", justPaired, "homeowner", { createdAt: daysAgo(1), visibleFrom: at(Date.now() - 10000), paired: true }),
      // One-sided, released at its deadline six days ago: only the time query finds it.
      released_homeowner: storedReview("released", released, "homeowner", { createdAt: daysAgo(18) }),
      // Still hidden: neither query finds it.
      hidden_homeowner: storedReview("hidden", hidden, "homeowner", { createdAt: daysAgo(1) }),
      // Released, but with a rating the rules never accept (changed by hand): left out.
      malformed_homeowner: { ...storedReview("malformed", malformed, "homeowner", { createdAt: daysAgo(24) }), rating: 9 },
    },
  });
  const data = createReviewsData({ db: guest });
  const profile = await data.loadProfile("c1");
  assert.equal(profile.status, "ready");
  assert.equal(profile.reviewsError, false);
  // Text trimmed; services keep only strings (the screen drops keys it does not know).
  assert.deepEqual(profile.contractor, { name: "Test Contractor Co.", services: ["basement", "kitchen", "pool"], area: "Vaughan", intro: "Basements.\nKitchens too." });
  // Each once, though the time query and the paired query both find the older pair.
  assert.deepEqual(profile.reviews.map((review) => review.id), ["justPaired_homeowner", "paired_homeowner", "released_homeowner"]);
  for (const review of profile.reviews) {
    assert.equal(review.side, "homeowner");
    assert.equal(review.aboutUid, "c1");
    assert.equal(wellFormed(review, "homeowner"), true);
  }
  assert.ok(warn.mock.calls.some((call) => call.arguments[0] === "Skipped a malformed review" && call.arguments[1] === "malformed_homeowner"));

  // The same for a signed-in reader, and `services` that is not a list reads as none.
  const signedInProfile = await createReviewsData({ db: dbFor("h1") }).loadProfile("c1");
  assert.deepEqual(signedInProfile.reviews.map((review) => review.id), ["justPaired_homeowner", "paired_homeowner", "released_homeowner"]);
  const second = await data.loadProfile("c2");
  assert.deepEqual(second, { status: "ready", contractor: { name: "Second Test Co.", services: [], area: "", intro: "" }, reviews: [], reviewsError: false });
});

test("a profile review keeps its document id, whatever staff add to it by hand", async () => {
  // Report and Block name a review by its id (reviews/{jobId}_{side}); a field
  // named id, typed in the console, must not take its place.
  const fields = job({ completedAt: daysAgo(4) });
  const published = storedReview("j1", fields, "homeowner", { createdAt: daysAgo(3), visibleFrom: daysAgo(2), paired: true });
  await seed({
    contractors: { c1: activeContractor },
    jobs: { j1: fields },
    reviews: { j1_homeowner: { ...published, id: "typed-by-staff" } },
  });
  const profile = await createReviewsData({ db: guest }).loadProfile("c1");
  assert.equal(profile.status, "ready");
  assert.deepEqual(profile.reviews.map((review) => review.id), ["j1_homeowner"]);
});

test("loadProfile treats a contractor without a name as missing", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  await seed({
    contractors: {
      blank: { ...activeContractor, name: "   " },
      unnamed: { services: ["basement"], area: "Vaughan", intro: "", active: true },
      numbered: { ...activeContractor, name: 42 },
      paused: { ...activeContractor, active: false },
      truthy: { ...activeContractor, active: "yes" },
    },
  });
  const siteTime = t.mock.fn(async () => Date.now());
  const data = createReviewsData({ db: guest, siteTime });
  for (const uid of ["blank", "unnamed", "numbered", "paused", "truthy", "nobody"]) {
    assert.deepEqual(await data.loadProfile(uid), missing, uid);
  }
  const unnamedWarnings = warn.mock.calls.filter((call) => call.arguments[0] === "Skipped a contractor without a name").map((call) => call.arguments[1]);
  assert.deepEqual(unnamedWarnings.sort(), ["blank", "numbered", "unnamed"]);
  // An inactive contractor may read their own record; it is still not a profile.
  assert.deepEqual(await createReviewsData({ db: dbFor("paused") }).loadProfile("paused"), missing);

  // A mangled link names no contractor: no request at all.
  const realFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = (...args) => {
    requests += 1;
    return realFetch(...args);
  };
  try {
    for (const uid of ["a/b", "", ".", "..", "__name__", undefined, 42]) {
      assert.deepEqual(await data.loadProfile(uid), missing, String(uid));
    }
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(requests, 0);
  assert.equal(siteTime.mock.callCount(), 0);
});

test("loadProfile retries with the site's clock when the device clock is fast", async (t) => {
  t.mock.method(console, "warn", () => {});
  const released = job({ completedAt: daysAgo(20) });
  await seed({
    contractors: { c1: activeContractor },
    jobs: { released },
    reviews: { released_homeowner: storedReview("released", released, "homeowner", { createdAt: daysAgo(18) }) },
  });
  let skew = 5 * MINUTE;
  const now = () => Date.now() + skew;
  const siteTime = t.mock.fn(async () => Date.now());
  const data = createReviewsData({ db: guest, now, siteTime });

  // The cutoff, a minute before the device's time, is ahead of the server's: refused, then corrected once.
  const profile = await data.loadProfile("c1");
  assert.equal(profile.status, "ready");
  assert.equal(profile.reviewsError, false);
  assert.deepEqual(profile.reviews.map((review) => review.id), ["released_homeowner"]);
  assert.equal(siteTime.mock.callCount(), 1);

  // While the correction is in use, each load measures it again first, so it is not refused.
  const again = await data.loadProfile("c1");
  assert.equal(again.reviewsError, false);
  assert.deepEqual(again.reviews.map((review) => review.id), ["released_homeowner"]);
  assert.equal(siteTime.mock.callCount(), 2);

  // Once the device's clock is set right, the correction goes and the requests stop.
  skew = 0;
  assert.equal((await data.loadProfile("c1")).reviewsError, false);
  assert.equal(siteTime.mock.callCount(), 3);
  assert.equal((await data.loadProfile("c1")).reviewsError, false);
  assert.equal(siteTime.mock.callCount(), 3);

  // Without the site's clock the retry is refused as well: the contractor, without the list.
  const unknown = await createReviewsData({ db: guest, now: () => Date.now() + 5 * MINUTE, siteTime: async () => null }).loadProfile("c1");
  assert.deepEqual(unknown, { status: "ready", contractor: unknown.contractor, reviews: [], reviewsError: true });
  assert.equal(unknown.contractor.name, "Test Contractor Co.");

  // A clock that is slow is never refused: it lists what had been released by its time.
  const slow = await createReviewsData({ db: guest, now: () => Date.now() - 5 * MINUTE, siteTime }).loadProfile("c1");
  assert.equal(slow.reviewsError, false);
  assert.deepEqual(slow.reviews.map((review) => review.id), ["released_homeowner"]);
  assert.equal(siteTime.mock.callCount(), 3);

  // After a refusal the correction is the error as measured, however small,
  // as on the website: here the site's clock reads only 20 seconds behind this
  // device's, which runs 70 seconds ahead of the server's.
  const ahead = () => Date.now() + 70000;
  const close = await createReviewsData({ db: guest, now: ahead, siteTime: async () => ahead() - 20000 }).loadProfile("c1");
  assert.equal(close.reviewsError, false);
  assert.deepEqual(close.reviews.map((review) => review.id), ["released_homeowner"]);
});

test("clientRatingOf and reviewsToWrite summarize items", () => {
  const now = Date.now();
  const contractorReview = (rating, scores) => ({ side: "contractor", rating, scores, text: "Clear scope and paid on the agreed date." });
  const ownReview = { side: "homeowner", rating: 5, scores: [5, 5, 5, 5, 5], text: "Tidy work, finished on the day promised." };
  const item = (role, other, { own = null, completed = now - 2 * DAY } = {}) => ({
    job: { id: `job-${completed}`, completedAt: Timestamp.fromMillis(completed) },
    role, own, other, checkedAt: now,
  });
  const items = [
    item("homeowner", { state: "visible", review: contractorReview(4, [4, 4, 5, 3]) }, { own: ownReview }),
    item("homeowner", { state: "visible", review: contractorReview(2, [2, 3, 2, 1]) }, { own: ownReview }),
    // Three scores instead of four: shown without stars, and not counted.
    item("homeowner", { state: "visible", review: contractorReview(5, [5, 5, 5]) }),
    item("homeowner", { state: "hidden" }),
    // A review of this user as a contractor says nothing about them as a client.
    item("contractor", { state: "visible", review: { ...ownReview, rating: 1, scores: [1, 1, 1, 1, 1] } }),
    item("homeowner", { state: "none" }, { completed: now + DAY }),
    item("homeowner", { state: "none" }, { completed: now - 20 * DAY }),
  ];
  assert.deepEqual(clientRatingOf(items), { count: 2, rating: 3, scores: [3, 3.5, 3.5, 2] });
  assert.equal(clientRatingOf(items.slice(2)), null);
  assert.equal(clientRatingOf([]), null);
  assert.deepEqual(items.map((entry) => liveStage(entry, now)), ["published", "published", "write", "write", "write", "upcoming", "closed"]);
  assert.equal(reviewsToWrite({ items, stored: [] }, now), 3);
  assert.equal(reviewsToWrite({ items: [], stored: [] }, now), 0);
});

test("liveStage, wellFormed and sendErrorKind follow the website", () => {
  const now = Date.now();
  const own = { side: "homeowner", rating: 5, scores: [5, 5, 5, 5, 5], text: "Tidy work, finished on the day promised." };
  const pastDeadline = { job: { id: "j", completedAt: Timestamp.fromMillis(now - 15 * DAY) }, role: "homeowner", own, checkedAt: now };
  // Past the deadline by this device's clock, but the server still hides the other review: waiting.
  assert.equal(liveStage({ ...pastDeadline, other: { state: "hidden" } }, now), "sent");
  assert.equal(liveStage({ ...pastDeadline, other: { state: "none" } }, now), "published");

  assert.equal(wellFormed(own, "homeowner"), true);
  assert.equal(wellFormed({ ...own, text: "" }, "homeowner"), true, "only the stars and scores count");
  assert.equal(wellFormed({ ...own, rating: 6 }, "homeowner"), false);
  assert.equal(wellFormed({ ...own, rating: "5" }, "homeowner"), false);
  assert.equal(wellFormed(own, "contractor"), false, "a contractor gives four scores");
  assert.equal(wellFormed({ ...own, scores: "55555" }, "homeowner"), false);
  assert.equal(wellFormed(null, "homeowner"), false);

  assert.equal(sendErrorKind({ code: "permission-denied" }), "refused");
  assert.equal(sendErrorKind({ code: "invalid-argument" }), "refused");
  assert.equal(sendErrorKind({ code: "unavailable" }), "failed");
  assert.equal(sendErrorKind({ code: "unknown" }), "failed", "lite's code for a request the connection dropped");
  assert.equal(sendErrorKind(new Error("Network request failed")), "failed");
  assert.equal(sendErrorKind(undefined), "failed");
  assert.equal(SEND_TIMEOUT, 15000);
});
