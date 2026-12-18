// Rules for two-way reviews: contractors and jobs are written by staff only;
// reviews are written once by the two parties of a job and stay hidden until
// both are in or the 14-day window has passed.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  addDoc, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, query, serverTimestamp, setDoc, setLogLevel,
  Timestamp, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { listTime as pageListTime, publishFields, reviewDocument } from "../../src/reviews.js";

setLogLevel("error"); // refusals are expected here; the SDK would log each one
const env = await initializeTestEnvironment({
  projectId: "demo-topbuilder",
  firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8") },
});
after(() => env.cleanup());

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const REVIEW_MS = 14 * DAY;
const now = Date.now();

const h1 = env.authenticatedContext("h1").firestore();
const c1 = env.authenticatedContext("c1").firestore();
const c2 = env.authenticatedContext("c2").firestore();
const stranger = env.authenticatedContext("stranger").firestore();
const guest = env.unauthenticatedContext().firestore();
// The emulator judges a client's reads with request.time fixed when that
// client's listen stream opened, so reading a review published during the
// run takes a new client.
const fresh = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

const job = (completedAt, extra = {}) => ({
  homeownerUid: "h1", contractorUid: "c1", contractorName: "Northline Build Co.", homeownerDisplay: "Alex C.",
  title: "Basement finish", service: "basement", completedAt, ...extra,
});
const daysAgo = (days) => Timestamp.fromMillis(now - days * DAY);
const jobs = {
  j1: job(daysAgo(3)),
  j2: job(daysAgo(3), { title: "Kitchen refresh", service: "kitchen" }),
  j3: job(daysAgo(3)),
  old: job(daysAgo(20)),
  future: job(daysAgo(-2)),
  closingSoon: job(Timestamp.fromMillis(now - REVIEW_MS + 10 * MINUTE)),
  justClosed: job(Timestamp.fromMillis(now - REVIEW_MS - 10 * MINUTE)),
  past: job(daysAgo(20)),
  hid: job(daysAgo(2)),
  stored: job(daysAgo(3)),
  twin: job(daysAgo(3)),
  guarded: job(daysAgo(1)),
  // Sent by the page's own document builder (src/reviews.js). m1 was finished
  // at a time with microseconds, which visibleFrom must keep.
  m1: job(new Timestamp(Math.floor((now - 3 * DAY) / 1000), 123456000)),
  m2: job(daysAgo(4), { service: "kitchen" }),
  // The public marker, pinned to the time of the write (see the end of this file).
  pin: job(daysAgo(2)),
  pin2: job(daysAgo(2)),
};

const otherSide = (side) => (side === "homeowner" ? "contractor" : "homeowner");
const deadline = (jobId) => Timestamp.fromMillis(jobs[jobId].completedAt.toMillis() + REVIEW_MS);

// A valid review, every field built from the job, as a first review.
function review(jobId, side, overrides = {}) {
  const j = jobs[jobId];
  const home = side === "homeowner";
  return {
    jobId, side,
    authorUid: home ? j.homeownerUid : j.contractorUid,
    aboutUid: home ? j.contractorUid : j.homeownerUid,
    rating: 5,
    scores: home ? [5, 4, 5, 4, 5] : [5, 4, 5, 4],
    text: "Clear plan, tidy site and finished on the day they promised.",
    service: j.service,
    authorDisplay: home ? j.homeownerDisplay : j.contractorName,
    completedAt: j.completedAt,
    createdAt: serverTimestamp(),
    visibleFrom: deadline(jobId),
    ...overrides,
  };
}
const reviewDoc = (db, jobId, side) => doc(db, `reviews/${jobId}_${side}`);
const create = (db, jobId, side, overrides) => setDoc(reviewDoc(db, jobId, side), review(jobId, side, overrides));
// The only update there is: publishing a hidden review once both are in.
const publish = (db, jobId, side) => updateDoc(reviewDoc(db, jobId, side), { visibleFrom: serverTimestamp() });

// The probe the final review found: one batch that writes one's own review and
// "publishes" the other's with a guessed field. If a right guess committed and
// a wrong one did not, each refusal would rule out a value.
function probe(db, jobId, side, guess) {
  const batch = writeBatch(db);
  batch.set(reviewDoc(db, jobId, side), review(jobId, side, { visibleFrom: serverTimestamp() }));
  batch.update(reviewDoc(db, jobId, otherSide(side)), { ...guess, visibleFrom: serverTimestamp() });
  return batch.commit();
}

before(() => env.withSecurityRulesDisabled(async (context) => {
  const db = context.firestore();
  await setDoc(doc(db, "contractors/c1"), { name: "Northline Build Co.", services: ["basement"], area: "Vaughan", intro: "Basements and kitchens.", active: true });
  await setDoc(doc(db, "contractors/c2"), { name: "Paused Reno", services: ["kitchen"], area: "Toronto", intro: "", active: false });
  for (const [id, data] of Object.entries(jobs)) await setDoc(doc(db, `jobs/${id}`), data);
  const seeded = (jobId, side, createdAt) => setDoc(reviewDoc(db, jobId, side), review(jobId, side, { createdAt }));
  await seeded("past", "homeowner", daysAgo(18)); // visible since 6 days ago
  await seeded("past", "contractor", daysAgo(17));
  await seeded("hid", "homeowner", daysAgo(1)); // hidden for 12 more days
  // Both stored, the homeowner's still hidden: its update was never sent.
  await seeded("stored", "homeowner", daysAgo(2));
  const hourAgo = Timestamp.fromMillis(now - 60 * MINUTE);
  await setDoc(reviewDoc(db, "stored", "contractor"), review("stored", "contractor", { createdAt: hourAgo, visibleFrom: hourAgo }));
  // Both first reviews committed at the same moment: each waits for the deadline.
  await seeded("twin", "homeowner", daysAgo(1));
  await seeded("twin", "contractor", daysAgo(1));
}));

// ---- contractors: staff write them; anyone reads an active one ----
test("contractors: anyone gets c1", async () => {
  await assertSucceeds(getDoc(doc(guest, "contractors/c1")));
  await assertSucceeds(getDoc(doc(stranger, "contractors/c1")));
});
test("contractors: anyone gets a missing id (not exists)", async () => {
  const snap = await assertSucceeds(getDoc(doc(guest, "contractors/nobody")));
  assert.equal(snap.exists(), false);
});
for (const [who, db] of [["a guest", guest], ["stranger", stranger], ["c1", c1]]) {
  test(`contractors: ${who} cannot get inactive c2`, () => assertFails(getDoc(doc(db, "contractors/c2"))));
}
test("contractors: c2 gets their own inactive profile", () => assertSucceeds(getDoc(doc(c2, "contractors/c2"))));
test("contractors: nobody lists contractors", async () => {
  await assertFails(getDocs(collection(guest, "contractors")));
  await assertFails(getDocs(query(collection(guest, "contractors"), where("active", "==", true))));
  await assertFails(getDocs(query(collection(c1, "contractors"), where("active", "==", true))));
});
test("contractors: nobody writes, not even the contractor", async () => {
  await assertFails(updateDoc(doc(c1, "contractors/c1"), { intro: "Best in town." }));
  await assertFails(updateDoc(doc(c2, "contractors/c2"), { active: true }));
  await assertFails(setDoc(doc(stranger, "contractors/stranger"), { name: "Me", services: [], area: "", intro: "", active: true }));
  await assertFails(deleteDoc(doc(c1, "contractors/c1")));
});

// ---- jobs: staff write them; the two parties read them ----
test("jobs: h1 gets j1 and lists it by homeownerUid", async () => {
  await assertSucceeds(getDoc(doc(h1, "jobs/j1")));
  const snap = await assertSucceeds(getDocs(query(collection(h1, "jobs"), where("homeownerUid", "==", "h1"))));
  assert.ok(snap.docs.some((d) => d.id === "j1"));
});
test("jobs: c1 gets j1 and lists it by contractorUid", async () => {
  await assertSucceeds(getDoc(doc(c1, "jobs/j1")));
  const snap = await assertSucceeds(getDocs(query(collection(c1, "jobs"), where("contractorUid", "==", "c1"))));
  assert.ok(snap.docs.some((d) => d.id === "j1"));
});
test("jobs: a stranger cannot get or list j1", async () => {
  await assertFails(getDoc(doc(stranger, "jobs/j1")));
  await assertFails(getDocs(query(collection(stranger, "jobs"), where("homeownerUid", "==", "h1"))));
  await assertFails(getDocs(collection(stranger, "jobs")));
});
test("jobs: a guest cannot get or list j1", async () => {
  await assertFails(getDoc(doc(guest, "jobs/j1")));
  await assertFails(getDocs(query(collection(guest, "jobs"), where("contractorUid", "==", "c1"))));
});
test("jobs: nobody writes, not even the parties", async () => {
  await assertFails(updateDoc(doc(h1, "jobs/j1"), { completedAt: daysAgo(1) }));
  await assertFails(updateDoc(doc(c1, "jobs/j1"), { title: "Whole house" }));
  await assertFails(setDoc(doc(h1, "jobs/mine"), job(daysAgo(1))));
  await assertFails(deleteDoc(doc(c1, "jobs/j1")));
});

// ---- create: every field checked against the job (j1 has no reviews yet) ----
test("create: c1 cannot write the homeowner side", () => assertFails(create(c1, "j1", "homeowner", { authorUid: "c1", aboutUid: "h1" })));
test("create: h1 cannot write the contractor side", () => assertFails(create(h1, "j1", "contractor", { authorUid: "h1", aboutUid: "c1" })));
test("create: nobody writes as the other party", () => assertFails(create(c1, "j1", "homeowner")));
test("create: a stranger cannot review the job", async () => {
  await assertFails(create(stranger, "j1", "homeowner", { authorUid: "stranger" }));
  await assertFails(create(stranger, "j1", "contractor", { authorUid: "stranger" }));
});
test("create: a guest cannot create", () => assertFails(create(guest, "j1", "homeowner")));
test("create: the doc id must be {jobId}_{side}", async () => {
  await assertFails(setDoc(doc(h1, "reviews/j1_contractor"), review("j1", "homeowner")));
  await assertFails(setDoc(doc(h1, "reviews/j1-homeowner"), review("j1", "homeowner")));
  await assertFails(addDoc(collection(h1, "reviews"), review("j1", "homeowner")));
});
test("create: aboutUid must be the other party", async () => {
  await assertFails(create(h1, "j1", "homeowner", { aboutUid: "stranger" }));
  await assertFails(create(h1, "j1", "homeowner", { aboutUid: "h1" }));
  await assertFails(create(c1, "j1", "contractor", { aboutUid: "stranger" }));
});
test("create: 4 scores on the homeowner side are refused", () => assertFails(create(h1, "j1", "homeowner", { scores: [5, 4, 5, 4] })));
test("create: 5 scores on the contractor side are refused", () => assertFails(create(c1, "j1", "contractor", { scores: [5, 4, 5, 4, 5] })));
for (const bad of [0, 6, 4.5]) {
  test(`create: a score of ${bad} is refused`, () => assertFails(create(h1, "j1", "homeowner", { scores: [5, 4, bad, 4, 5] })));
  test(`create: a rating of ${bad} is refused`, () => assertFails(create(h1, "j1", "homeowner", { rating: bad })));
}
test("create: text of 19 characters is refused", () => assertFails(create(h1, "j1", "homeowner", { text: "x".repeat(19) })));
test("create: text of 2,001 characters is refused", () => assertFails(create(h1, "j1", "homeowner", { text: "x".repeat(2001) })));
test("create: text under 20 characters after trimming is refused", () => assertFails(create(h1, "j1", "homeowner", { text: `   ${"x".repeat(19)}   ` })));
for (const field of ["service", "authorDisplay"]) {
  test(`create: ${field} differing from the job is refused`, () => assertFails(create(h1, "j1", "homeowner", { [field]: "Something else" })));
}
test("create: authorDisplay on the contractor side must be the job's contractorName", () => assertFails(create(c1, "j1", "contractor", { authorDisplay: "Alex C." })));
test("create: completedAt differing from the job is refused", () => assertFails(create(h1, "j1", "homeowner", { completedAt: daysAgo(4) })));
test("create: createdAt not server time is refused", () => assertFails(create(h1, "j1", "homeowner", { createdAt: Timestamp.now() })));
test("create: an extra field is refused", () => assertFails(create(h1, "j1", "homeowner", { verified: true })));
test("create: the job's title is refused (reviews are public; the title stays in the job)", () => assertFails(create(h1, "j1", "homeowner", { title: "Basement finish" })));
test("create: a missing field is refused", () => {
  const { service, ...rest } = review("j1", "homeowner");
  return assertFails(setDoc(reviewDoc(h1, "j1", "homeowner"), rest));
});
test("create: a job that does not exist is refused", () => assertFails(setDoc(doc(h1, "reviews/nojob_homeowner"), { ...review("j1", "homeowner"), jobId: "nojob" })));
test("create: jobs/old is refused (window closed)", () => assertFails(create(h1, "old", "homeowner")));
test("create: jobs/future is refused (not finished)", () => assertFails(create(h1, "future", "homeowner")));
test("create: a job completed 14 days and 10 minutes ago is refused", () => assertFails(create(h1, "justClosed", "homeowner")));
test("create: a job completed 10 minutes short of 14 days ago is still open", () => assertSucceeds(create(h1, "closingSoon", "homeowner")));
test("create: h1 creates reviews/j1_homeowner (text of 20 characters)", () => assertSucceeds(create(h1, "j1", "homeowner", { text: "x".repeat(20) })));
test("create: a second review on the same id is refused", () => assertFails(create(h1, "j1", "homeowner")));
test("create: c1 creates reviews/j2_contractor (4 scores, text of 2,000 characters)", () => assertSucceeds(create(c1, "j2", "contractor", { text: "x".repeat(2000) })));

// ---- visibility: hidden until both are in or the window has passed ----
test("visibility: the first review with server time as visibleFrom is refused", async () => {
  await assertFails(create(h1, "j3", "homeowner", { visibleFrom: serverTimestamp() }));
  await assertFails(create(c1, "j3", "contractor", { visibleFrom: serverTimestamp() }));
});
test("visibility: the first review with any other visibleFrom is refused", () => assertFails(create(h1, "j3", "homeowner", { visibleFrom: Timestamp.fromMillis(deadline("j3").toMillis() - DAY) })));
test("visibility: once the other exists, a create with completedAt + 14 days is refused", () => assertFails(create(c1, "j1", "contractor")));
// j1_homeowner is stored and hidden, with rating 5 and scores 5,4,5,4,5; c1 has not written j1_contractor yet.
test("visibility: a batch that writes one's own review and probes the other's hidden rating is refused, with the stored value too", async () => {
  await assertFails(probe(c1, "j1", "contractor", { rating: 5 }));
  for (const rating of [1, 2, 3, 4]) await assertFails(probe(c1, "j1", "contractor", { rating }));
});
test("visibility: a batch that probes the other's hidden scores is refused, with the stored scores too", async () => {
  await assertFails(probe(c1, "j1", "contractor", { scores: [5, 4, 5, 4, 5] }));
  await assertFails(probe(c1, "j1", "contractor", { scores: [1, 1, 1, 1, 1] }));
});
test("visibility: one's own review and the other's visibleFrom in one batch is refused", () => assertFails(probe(c1, "j1", "contractor", {})));
test("visibility: publishing the other's hidden review before one's own exists is refused", () => assertFails(publish(c1, "j1", "homeowner")));
test("visibility: the author cannot publish their own hidden review while the other does not exist", async () => {
  await assertFails(publish(h1, "j1", "homeowner"));
  await assertFails(publish(h1, "hid", "homeowner"));
});
test("visibility: a guest cannot update", () => assertFails(publish(guest, "j1", "homeowner")));
test("visibility: c1 sends j1_contractor second, on its own, visible from the time of writing", () => assertSucceeds(create(c1, "j1", "contractor", { visibleFrom: serverTimestamp() })));
test("visibility: the second review is visible at once; the first stays hidden until it is published", async () => {
  await assertSucceeds(getDoc(reviewDoc(fresh("h1"), "j1", "contractor")));
  await assertFails(getDoc(reviewDoc(fresh("c1"), "j1", "homeowner")));
  await assertFails(getDoc(reviewDoc(fresh(), "j1", "homeowner")));
});
test("visibility: a stranger cannot publish the first review", () => assertFails(publish(stranger, "j1", "homeowner")));
for (const [field, value] of [["rating", 1], ["text", "Changed after reading the other review."], ["aboutUid", "c2"]]) {
  test(`visibility: publishing cannot change the other's ${field}`, () => assertFails(updateDoc(reviewDoc(c1, "j1", "homeowner"), { visibleFrom: serverTimestamp(), [field]: value })));
}
test("visibility: publishing must set visibleFrom to server time", () => assertFails(updateDoc(reviewDoc(c1, "j1", "homeowner"), { visibleFrom: Timestamp.now() })));
test("visibility: c1 then publishes j1_homeowner", () => assertSucceeds(publish(c1, "j1", "homeowner")));
test("visibility: after the two writes both j1 reviews are visible", async () => {
  const home = await assertSucceeds(getDoc(reviewDoc(fresh("c1"), "j1", "homeowner")));
  const contractor = await assertSucceeds(getDoc(reviewDoc(fresh("h1"), "j1", "contractor")));
  await assertSucceeds(getDoc(reviewDoc(fresh(), "j1", "homeowner")));
  assert.ok(contractor.data().visibleFrom.isEqual(contractor.data().createdAt));
  assert.ok(home.data().visibleFrom.toMillis() >= contractor.data().visibleFrom.toMillis());
  assert.ok(home.data().visibleFrom.toMillis() <= Date.now() + MINUTE);
});
test("visibility: publishing a review that is already visible is refused", async () => {
  await assertFails(publish(c1, "j1", "homeowner"));
  await assertFails(publish(h1, "j1", "homeowner"));
  await assertFails(publish(h1, "j1", "contractor"));
  await assertFails(publish(c1, "j1", "contractor"));
});
test("visibility: h1 sends j2_homeowner second, then publishes j2_contractor", async () => {
  await assertSucceeds(create(h1, "j2", "homeowner", { visibleFrom: serverTimestamp() }));
  await assertSucceeds(publish(h1, "j2", "contractor"));
  await assertSucceeds(getDoc(reviewDoc(fresh("c1"), "j2", "homeowner")));
  await assertSucceeds(getDoc(reviewDoc(fresh("h1"), "j2", "contractor")));
});
// stored: both reviews stored, the homeowner's still hidden (the publish step never arrived).
test("visibility: with both reviews stored, a stranger cannot publish the hidden one", () => assertFails(publish(stranger, "stored", "homeowner")));
test("visibility: with both reviews stored, the author publishes their own hidden review", async () => {
  await assertSucceeds(publish(h1, "stored", "homeowner"));
  await assertSucceeds(getDoc(reviewDoc(fresh("c1"), "stored", "homeowner")));
});
// twin: both first reviews were stored at the same moment, so both wait for the deadline.
test("visibility: two hidden first reviews: either party publishes both (the other's as its subject, their own as its author)", async () => {
  await assertSucceeds(publish(h1, "twin", "contractor"));
  await assertSucceeds(publish(h1, "twin", "homeowner"));
  await assertSucceeds(getDoc(reviewDoc(fresh("c1"), "twin", "homeowner")));
  await assertSucceeds(getDoc(reviewDoc(fresh("h1"), "twin", "contractor")));
  await assertFails(publish(c1, "twin", "homeowner"));
});
for (const [who, db, path] of [
  ["the author", h1, "j1_homeowner"], ["the other party", c1, "j1_homeowner"], ["the author", c1, "j1_contractor"],
  ["the author of a hidden review", h1, "hid_homeowner"], ["a guest", guest, "past_homeowner"],
]) {
  test(`visibility: ${who} cannot delete reviews/${path}`, () => assertFails(deleteDoc(doc(db, `reviews/${path}`))));
}

// ---- what the page sends: documents built by src/reviews.js ----
// The page reads the job, builds its review with reviewDocument(), and sends
// the first with the deadline as visibleFrom and the second with server time,
// then publishes the first with one update.
const time = { server: serverTimestamp, at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
const drafts = {
  homeowner: { rating: 4, scores: [4, 5, 4, 3, 4], text: "  Kept to the quote, and the site was tidy every evening.  " },
  contractor: { rating: 5, scores: [5, 4, 5, 5], text: "  Clear about the scope, and paid on the day we finished.  " },
};
async function sendBuilt(db, uid, jobId, role, second) {
  const snap = await getDoc(doc(db, `jobs/${jobId}`));
  const built = reviewDocument({ job: { ...snap.data(), id: snap.id }, role, uid, draft: drafts[role], second }, time);
  return setDoc(reviewDoc(db, jobId, role), built);
}
test("page documents: a first review built as a second one is refused", () => assertFails(sendBuilt(h1, "h1", "m1", "homeowner", true)));
test("page documents: the homeowner's first review is accepted (hidden until completedAt + 14 days, to the microsecond)", () => assertSucceeds(sendBuilt(h1, "h1", "m1", "homeowner", false)));
test("page documents: a second review built as a first one is refused", () => assertFails(sendBuilt(c1, "c1", "m1", "contractor", false)));
test("page documents: the contractor's second review is accepted, then publishes the homeowner's", async () => {
  await assertSucceeds(sendBuilt(c1, "c1", "m1", "contractor", true));
  await assertSucceeds(updateDoc(reviewDoc(c1, "m1", "homeowner"), publishFields("homeowner", serverTimestamp())));
});
test("page documents: the contractor's first review is accepted", () => assertSucceeds(sendBuilt(c1, "c1", "m2", "contractor", false)));
test("page documents: the homeowner's second review is accepted, then publishes the contractor's", async () => {
  await assertSucceeds(sendBuilt(h1, "h1", "m2", "homeowner", true));
  await assertSucceeds(publish(h1, "m2", "contractor"));
});
test("page documents: what is stored holds the trimmed text and no title, and all four are visible", async () => {
  for (const [db, id] of [[fresh(), "m1_homeowner"], [fresh("h1"), "m1_contractor"], [fresh(), "m2_homeowner"], [fresh("h1"), "m2_contractor"]]) {
    const data = (await assertSucceeds(getDoc(doc(db, `reviews/${id}`)))).data();
    assert.equal(data.text, drafts[data.side].text.trim());
    assert.equal("title" in data, false);
  }
});

// ---- reads by id ----
test("reads: the author gets their hidden review", () => assertSucceeds(getDoc(reviewDoc(h1, "hid", "homeowner"))));
test("reads: the other party gets a hidden review → refused", () => assertFails(getDoc(reviewDoc(c1, "hid", "homeowner"))));
test("reads: the other party gets a missing review → not exists", async () => {
  const snap = await assertSucceeds(getDoc(reviewDoc(h1, "hid", "contractor")));
  assert.equal(snap.exists(), false);
});
test("reads: the other party gets a visible review", () => assertSucceeds(getDoc(reviewDoc(c1, "past", "homeowner"))));
test("reads: a guest gets a visible homeowner review", () => assertSucceeds(getDoc(reviewDoc(guest, "past", "homeowner"))));
test("reads: a guest cannot get a hidden homeowner review", () => assertFails(getDoc(reviewDoc(guest, "hid", "homeowner"))));
test("reads: a guest never gets a contractor review", () => assertFails(getDoc(reviewDoc(guest, "past", "contractor"))));
test("reads: the homeowner gets a visible contractor review about them", () => assertSucceeds(getDoc(reviewDoc(h1, "past", "contractor"))));
test("reads: a stranger cannot get a contractor review", () => assertFails(getDoc(reviewDoc(stranger, "past", "contractor"))));

// ---- list: the public profile queries ----
// Use a point before this test run for a deterministic historical list.
const listTime = () => Timestamp.fromMillis(now - MINUTE);
const reviewsWhere = (db, ...filters) => getDocs(query(collection(db, "reviews"), ...filters));
test("list: the historical time query still returns only eligible homeowner reviews", async () => {
  const snap = await assertSucceeds(reviewsWhere(guest, where("aboutUid", "==", "c1"), where("side", "==", "homeowner"), where("visibleFrom", "<=", listTime())));
  assert.deepEqual(snap.docs.map((d) => d.id), ["past_homeowner"]);
});
const marked = where("paired", "==", true);
const publicSide = where("side", "==", "homeowner");
const subject = where("aboutUid", "==", "c1");
test("profile: neither party can mark a first review as paired", async () => {
  await assertFails(create(h1, "guarded", "homeowner", { paired: true }));
  await assertFails(create(c1, "guarded", "contractor", { paired: true }));
  await assertSucceeds(create(h1, "guarded", "homeowner"));
  await assertFails(updateDoc(reviewDoc(h1, "guarded", "homeowner"), { paired: true }));
  await assertFails(updateDoc(reviewDoc(c1, "guarded", "homeowner"), publishFields("homeowner", serverTimestamp())));
});
test("profile: cannot batch a private submission with the public marker", async () => {
  const batch = writeBatch(c1);
  batch.set(reviewDoc(c1, "guarded", "contractor"), review("guarded", "contractor", { visibleFrom: serverTimestamp() }));
  batch.update(reviewDoc(c1, "guarded", "homeowner"), publishFields("homeowner", serverTimestamp()));
  await assertFails(batch.commit());
});
test("profile: the marker is unavailable on private reviews and cannot override the timestamp or rating", async () => {
  await assertFails(create(c1, "guarded", "contractor", { visibleFrom: serverTimestamp(), paired: true }));
  await assertSucceeds(create(c1, "guarded", "contractor", { visibleFrom: serverTimestamp() }));
  const ref = reviewDoc(c1, "guarded", "homeowner");
  const fields = publishFields("homeowner", serverTimestamp());
  await assertFails(updateDoc(ref, { ...fields, paired: "true" }));
  await assertFails(updateDoc(ref, { ...fields, visibleFrom: daysAgo(2) }));
  await assertFails(updateDoc(ref, { ...fields, rating: 1 }));
  await assertFails(updateDoc(reviewDoc(stranger, "guarded", "homeowner"), fields));
});
test("profile: public listener can read only paired homeowner reviews, in either order", async () => {
  const snap = await assertSucceeds(reviewsWhere(guest, subject, publicSide, marked));
  assert.deepEqual(snap.docs.map((d) => d.id).sort(), ["m1_homeowner", "m2_homeowner"]);
  await assertFails(reviewsWhere(guest, subject, marked));
  await assertFails(reviewsWhere(guest, where("side", "==", "contractor"), marked));
  await assertFails(reviewsWhere(guest, subject, publicSide, where("paired", "==", false)));
});
test("list: the same without the time filter is refused", () => assertFails(reviewsWhere(guest, where("aboutUid", "==", "c1"), where("side", "==", "homeowner"))));
test("list: the same without the side filter is refused", () => assertFails(reviewsWhere(guest, where("aboutUid", "==", "c1"), where("visibleFrom", "<=", listTime()))));
test("list: side contractor is refused, even for the homeowner it is about", () => assertFails(reviewsWhere(h1, where("aboutUid", "==", "h1"), where("side", "==", "contractor"), where("visibleFrom", "<=", listTime()))));
test("list: a client time 1 hour ahead is refused", () => assertFails(reviewsWhere(guest, where("aboutUid", "==", "c1"), where("side", "==", "homeowner"), where("visibleFrom", "<=", Timestamp.fromMillis(Date.now() + 60 * MINUTE)))));

// ---- the paired marker is only ever written with visibleFrom at the time of the write ----
// The list rule lets anyone list a paired homeowner review whatever its
// visibleFrom, so these pin the only ways the marker can be stored.
test("paired: a second homeowner review with the marker and any visibleFrom but the time of writing is refused", async () => {
  await assertSucceeds(create(c1, "pin", "contractor"));
  const second = (visibleFrom) => create(h1, "pin", "homeowner", { visibleFrom, paired: true });
  await assertFails(second(deadline("pin")));
  await assertFails(second(Timestamp.fromMillis(Date.now() - MINUTE)));
  await assertFails(second(Timestamp.fromMillis(Date.now() + DAY)));
  await assertSucceeds(second(serverTimestamp()));
});
test("paired: publishing with the marker and any visibleFrom but the time of writing is refused", async () => {
  await assertSucceeds(create(h1, "pin2", "homeowner"));
  await assertSucceeds(create(c1, "pin2", "contractor", { visibleFrom: serverTimestamp() }));
  const ref = reviewDoc(c1, "pin2", "homeowner");
  await assertFails(updateDoc(ref, { paired: true }));
  await assertFails(updateDoc(ref, { paired: true, visibleFrom: deadline("pin2") }));
  await assertFails(updateDoc(ref, { paired: true, visibleFrom: Timestamp.fromMillis(Date.now() + DAY) }));
  await assertFails(updateDoc(ref, { paired: true, visibleFrom: Timestamp.fromMillis(Date.now() - MINUTE) }));
  await assertSucceeds(updateDoc(ref, publishFields("homeowner", serverTimestamp())));
});

// ---- the open profile's checks: the count queries the page sends, as a guest ----
// Both shapes of src/main.js (reviewsChanged): the time query up to a cutoff,
// and the range since the last check; and the listener's paired query.
const timeCount = (db, through, after) => getCountFromServer(query(collection(db, "reviews"), subject, publicSide,
  where("visibleFrom", "<=", Timestamp.fromMillis(through)),
  ...(after === undefined ? [] : [where("visibleFrom", ">", Timestamp.fromMillis(after))])));
test("count: the time query up to a past cutoff is allowed for a guest, and counts what the list returns", async () => {
  const counted = await assertSucceeds(timeCount(fresh(), now - MINUTE));
  const listed = await getDocs(query(collection(fresh(), "reviews"), subject, publicSide, where("visibleFrom", "<=", Timestamp.fromMillis(now - MINUTE))));
  assert.equal(counted.data().count, 1);
  assert.equal(listed.size, 1);
});
test("count: the range since the last check is allowed with a past cutoff", async () => {
  assert.equal((await assertSucceeds(timeCount(fresh(), now - MINUTE, now - 30 * DAY))).data().count, 1);
  assert.equal((await assertSucceeds(timeCount(fresh(), now - MINUTE, now - 2 * DAY))).data().count, 0);
});
test("count: either shape with a cutoff in the future is refused, even 3 seconds ahead", async () => {
  await assertFails(timeCount(fresh(), Date.now() + 60 * MINUTE));
  await assertFails(timeCount(fresh(), Date.now() + 60 * MINUTE, now - 30 * DAY));
  await assertFails(timeCount(fresh(), Date.now() + 3000));
  await assertFails(timeCount(fresh(), Date.now() + 3000, now - 30 * DAY));
});
test("count: a minute behind a device clock 30 seconds fast (the page's listTime) is allowed, in both shapes", async () => {
  await assertSucceeds(timeCount(fresh(), pageListTime(Date.now() + 30000)));
  await assertSucceeds(timeCount(fresh(), pageListTime(Date.now() + 30000), now - 30 * DAY));
});
test("count: the paired query is allowed for a guest and counts what the listener reads", async () => {
  const counted = await assertSucceeds(getCountFromServer(query(collection(fresh(), "reviews"), subject, publicSide, marked)));
  const listed = await getDocs(query(collection(fresh(), "reviews"), subject, publicSide, marked));
  assert.deepEqual(listed.docs.map((d) => d.id).sort(), ["m1_homeowner", "m2_homeowner", "pin2_homeowner", "pin_homeowner"]);
  assert.equal(counted.data().count, 4);
  await assertFails(getCountFromServer(query(collection(fresh(), "reviews"), subject, marked)));
  await assertFails(getCountFromServer(query(collection(fresh(), "reviews"), subject, publicSide)));
});
