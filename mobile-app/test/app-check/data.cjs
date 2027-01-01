// Who and what the app's checks (this folder's in a browser, ../simulator/ on
// iPhone simulators) put into the Firestore and Auth emulators, and how they
// read what the app has stored there. Everything is made up and named
// as test data. It needs the emulators as test/rules/firebase.json starts them
// (project demo-topbuilder); nothing here can reach the real project.
//
// Contractors, jobs and reviews are written with a Firestore lite instance that
// the emulator lets past the rules (the "owner" token), which also reads what
// the app stored.
"use strict";

const { initializeApp } = require("firebase/app");
const { addDoc, collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, query, setDoc, setLogLevel, Timestamp, where } = require("firebase/firestore/lite");
// The app's own names, texts and rules: ES modules, which Node loads with require.
const { copy } = require("../../src/web/content.js");
const { MATCH_ID } = require("../../src/web/data.js");
const { REVIEW_DAYS, reviewDocument, reviewId } = require("../../src/web/reviews.js");

const PROJECT = "demo-topbuilder";
// Where the test build looks for the emulators (src/firebase.js).
const FIRESTORE = "127.0.0.1:8085";
const AUTH = "127.0.0.1:9099";
const PASSWORD = "check-password-1";
const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.now();

// ------------------------------------------------------------ who and what

const BUSINESS = "Test Contractor Co.";
const people = {
  homeowner: { email: "homeowner@example.test", name: "Test Homeowner", display: "Test H." },
  contractor: { email: "contractor@example.test", name: "Test Contractor" },
  second: { email: "second-homeowner@example.test", name: "Second Tester", display: "Second T." },
  leaving: { email: "leaving@example.test", name: "Leaving Tester", display: "Leaving T." },
  // Two requests (see requestPlan) and no jobs, so that nothing on this
  // person's screens names a contractor or shows a review: the only one signed
  // in where a simulator's pictures are kept, which anybody can see.
  planning: { email: "planning@example.test", name: "Planning Tester" },
};

const texts = {
  // In the plan below.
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

// Finished jobs with the contractor, as staff register them, by id: the
// homeowner has one in each stage and a second one to write; the second
// homeowner one to write and one reviewed long ago; the account that is
// deleted one to write. `daysAgo` is when the job was completed (negative:
// still to come). `reviews` are those already written, by side: `daysAfter` is
// when, counted in days from the completion. A review is hidden until the end
// of the review period, unless `visibleAfter` says when it was published.
// `contractorName` is what staff typed for the contractor, if it is not BUSINESS.
const jobPlan = {
  "job-write": { homeowner: "homeowner", title: "Kitchen cabinets (test)", service: "kitchen", daysAgo: 2 },
  "job-hidden": {
    homeowner: "homeowner",
    title: "Bathroom tiles (test)",
    service: "bathroom",
    daysAgo: 3,
    // Hidden from the homeowner until they send theirs: 2 stars, not in their client rating.
    reviews: { contractor: { rating: 2, scores: [2, 2, 2, 2], text: texts.hidden, daysAfter: 1 } },
  },
  "job-sent": {
    homeowner: "homeowner",
    title: "Basement walls (test)",
    service: "basement",
    daysAgo: 4,
    // Waiting for the contractor's.
    reviews: { homeowner: { rating: 5, scores: [5, 5, 5, 5, 5], text: texts.sent, daysAfter: 1 } },
  },
  "job-published": {
    homeowner: "homeowner",
    title: "Rear addition (test)",
    service: "addition",
    daysAgo: 25,
    // A pair published when the second came in.
    reviews: {
      homeowner: { rating: 4, scores: [4, 4, 5, 4, 4], text: texts.pairHomeowner, daysAfter: 2, visibleAfter: 3, paired: true },
      contractor: { rating: 4, scores: [4, 5, 3, 5], text: texts.pairContractor, daysAfter: 3, visibleAfter: 3 },
    },
  },
  "job-closed": { homeowner: "homeowner", title: "Attic floor (test)", service: "home", daysAgo: 20 },
  "job-upcoming": { homeowner: "homeowner", title: "Front porch (test)", service: "home", daysAgo: -3 },
  "job-second-old": {
    homeowner: "second",
    title: "Garden shed (test)",
    service: "home",
    daysAgo: 30,
    // Never answered, public since the end of its review period.
    reviews: { homeowner: { rating: 5, scores: [5, 5, 4, 5, 5], text: texts.secondOld, daysAfter: 1 } },
  },
  "job-second-new": { homeowner: "second", title: "Fence gate (test)", service: "home", daysAgo: 1 },
  "job-leaving": { homeowner: "leaving", title: "Deck stairs (test)", service: "home", daysAgo: 2 },
};

// Requests to be matched, by the person who sent them, in the fields the app
// stores (src/screens/match.js); seedRequests adds the rest of them. `daysAgo`
// is when it was sent. Its status is "new" until staff change it, to "replied"
// or "quoted".
const requestPlan = {
  planning: [
    {
      service: "kitchen",
      postal: "M4C",
      message: "Test request: new cabinets and a longer counter, with the sink where it is now.\n\nTimeline: In 1 to 3 months\nBudget: $25,000 to $75,000",
      status: "replied",
      daysAgo: 6,
    },
    {
      service: "bathroom",
      postal: "",
      message: "Test request: a walk-in shower in place of the tub, and new floor tiles.\n\nTimeline: As soon as possible",
      status: "new",
      daysAgo: 1,
    },
  ],
};

const titleOf = (jobId) => jobPlan[jobId].title;
const completedOf = (jobId) => NOW - jobPlan[jobId].daysAgo * DAY;
const deadlineOf = (jobId) => completedOf(jobId) + REVIEW_DAYS * DAY;

// ----------------------------------------------------------- the emulators

setLogLevel("silent"); // refusals are expected; the SDK would log each one

// Past the rules: seeds, and reads what the app stored.
const owner = getFirestore(initializeApp({ projectId: PROJECT, apiKey: "test" }, "check-owner"));
connectFirestoreEmulator(owner, "127.0.0.1", 8085, { mockUserToken: "owner" });

const at = (ms) => Timestamp.fromMillis(ms);

async function stored(collectionName, id) {
  const snapshot = await getDoc(doc(owner, collectionName, id));
  return snapshot.exists() ? snapshot.data() : null;
}

// Changes fields of a document, as the website or staff do.
const changeDocument = (collectionName, id, fields) => setDoc(doc(owner, collectionName, id), fields, { merge: true });

// One person's documents. Without `email` everyone's, those of a group running
// beside this one too: good for proving that something is nowhere.
async function all(collectionName, email = "") {
  const documents = collection(owner, collectionName);
  const snapshot = await getDocs(email ? query(documents, where("email", "==", email)) : documents);
  return snapshot.docs.map((item) => item.data());
}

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

// Changes an account from outside the app, as the website, a link in an email or staff do:
// `emailVerified`, `displayName`, `photoUrl`, or `disableUser`, which ends its sign-ins the
// next time that one of them asks for a token.
const changeAccount = (uid, change) => authApi(`projects/${PROJECT}/accounts:update`, { localId: uid, ...change }, { asOwner: true });

// Makes the person's account, with its email verified, as after the link in
// the email. Resolves to its id.
async function createPerson({ email, name }) {
  const { localId } = await authApi("accounts:signUp?key=test", { email, password: PASSWORD, displayName: name, returnSecureToken: true });
  await changeAccount(localId, { emailVerified: true });
  return localId;
}

async function accountExists(uid) {
  const { users } = await authApi(`projects/${PROJECT}/accounts:lookup`, { localId: [uid] }, { asOwner: true });
  return Array.isArray(users) && users.length > 0;
}

// Moves the account's last sign-in back by `ms`. The emulator takes the
// auth_time of the tokens it issues from it, so the session signed in then:
// the next token the app asks for says so.
const signedInAgo = (uid, ms) => changeAccount(uid, { lastLoginAt: String(Date.now() - ms) });

// Everything in both emulators goes, also what a group that is running needs.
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

// A review of `jobPlan` as the app and the website store it (reviewDocument).
function reviewFor(job, side, { rating, scores, text, daysAfter, visibleAfter = null, paired = false }) {
  const after = (days) => at(job.completedAt.toMillis() + days * DAY);
  const time = { server: () => after(daysAfter), at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
  const uid = side === "homeowner" ? job.homeownerUid : job.contractorUid;
  const review = reviewDocument({ job, role: side, uid, draft: { rating, scores, text }, second: false }, time);
  if (visibleAfter !== null) review.visibleFrom = after(visibleAfter);
  if (paired) review.paired = true;
  return review;
}

// Stores the contractor, if there is an account for one, and the jobs of `plan`
// with their reviews (see jobPlan). `uids`: the accounts' ids, by the people's
// names above. Resolves to the jobs by id, as the app reads them.
async function seed(uids, plan = {}) {
  const jobs = {};
  const writes = [];
  const write = (collectionName, id, data) => writes.push(setDoc(doc(owner, collectionName, id), data));
  if (uids.contractor) {
    write("contractors", uids.contractor, { name: BUSINESS, services: ["kitchen", "bathroom", "basement"], area: "Test area", intro: "A contractor made up for the app's end-to-end check.", active: true });
  }
  for (const [id, { homeowner, title, service, daysAgo, contractorName = BUSINESS, reviews = {} }] of Object.entries(plan)) {
    const job = {
      homeownerUid: uids[homeowner],
      contractorUid: uids.contractor,
      contractorName,
      homeownerDisplay: people[homeowner].display,
      title,
      service,
      completedAt: at(NOW - daysAgo * DAY),
    };
    write("jobs", id, job);
    jobs[id] = { ...job, id };
    for (const [side, review] of Object.entries(reviews)) write("reviews", reviewId(id, side), reviewFor(jobs[id], side, review));
  }
  await Promise.all(writes);
  return jobs;
}

// Stores a person's requests (see requestPlan) as if the app had sent them for
// that account. One without `daysAgo` has no date: staff have taken it away.
async function seedRequests({ uid, name, email }, requests) {
  const write = ({ daysAgo, ...request }) => {
    const sent = daysAgo === undefined ? {} : { createdAt: at(NOW - daysAgo * DAY) };
    return addDoc(collection(owner, "inquiries"), { contractorId: MATCH_ID, contractorName: copy.match.contractorName, name, email, phone: "", ...request, source: "app", ...sent, uid });
  };
  await Promise.all(requests.map(write));
}

module.exports = {
  accountExists, all, at, AUTH, BUSINESS, changeAccount, changeDocument, clearEmulators, completedOf, createPerson, DAY, deadlineOf, drafts,
  FIRESTORE, jobPlan, MINUTE, NOW, PASSWORD, people, PROJECT, requestPlan, seed, seedRequests, signedInAgo, stored, texts, titleOf,
};
