// The store of the finished jobs and their reviews (src/stores/reviews.js): when
// they load and load again, what stands on the screen meanwhile, and whose answer
// counts. Loading, the clock and the message are handed in, as src/reviews-store.js
// does it for the app; what a load brings is tested in reviews-data.test.mjs. Runs
// with the other app tests: npm run test:app.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { createReviews } from "../src/stores/reviews.js";
import { copy } from "../src/web/content.js";

const kitchen = { job: { id: "j1" }, role: "homeowner", own: null, other: { state: "none" } };
const bathroom = { ...kitchen, job: { id: "j2" } };
// What loadReviews (src/reviews-data.js) throws without a connection, in the words of
// Firestore lite.
const offline = Object.assign(new Error("HTTP error has no status"), { code: "unknown" });

// What the store writes for whoever looks for the reason.
const warned = mock.method(console, "warn", () => {}).mock;

// The store over loads that the test answers itself: `loads` are those asked for, in
// order, with whom they are for. `clock.time` is what the phone's clock says, and
// `told` the messages.
function finished() {
  const loads = [];
  const told = [];
  const clock = { time: 1000000 };
  const reviews = createReviews({
    load: (uid) => new Promise((resolve, reject) => loads.push({ uid, answer: resolve, fail: reject })),
    now: () => clock.time,
    tell: (text) => told.push(text),
  });
  return { ...reviews, now: reviews.store.get, loads, told, clock };
}
// Lets the store take in what a load has brought.
const settled = () => new Promise(setImmediate);
async function answered(load, items, isContractor = false) {
  load.answer({ isContractor, items });
  await settled();
}
async function failed(load, error = offline) {
  load.fail(error);
  await settled();
}
// The load is given up, as `bounded` in reviews-data.js does after twenty seconds: what it
// throws then has the answer that may come still, as `late`. This is that answer, for the
// test to bring as it does a load's.
async function givenUp(load) {
  const still = {};
  const late = new Promise((resolve, reject) => Object.assign(still, { answer: resolve, fail: reject }));
  await failed(load, Object.assign(new Error("No answer in 20000 ms."), { code: "deadline-exceeded", late }));
  return still;
}
const empty = { uid: "anna", status: "loading", isContractor: false, items: [], loadedAt: 0, stored: [] };
const nobody = { ...empty, uid: null, status: "idle" };
// Anna is signed in and her list is there.
async function withList() {
  const phone = finished();
  phone.signedIn("anna");
  await answered(phone.loads[0], [kitchen]);
  return phone;
}
const shows = ({ status, items }) => [status, items];

test("nobody signed in: idle, and nothing is loaded", async () => {
  const { now, loads, told, signedIn, reload } = finished();
  assert.deepEqual(now(), nobody);
  signedIn(null);
  assert.equal(await reload(), true, "there was nothing that could fail");
  assert.equal(await reload({ quiet: true, asked: true }), true);
  assert.deepEqual([now(), loads, told], [nobody, [], []]);
});

test("loads at sign-in", async () => {
  const { now, loads, signedIn, clock } = finished();
  signedIn("anna");
  assert.deepEqual(now(), empty);
  assert.deepEqual(loads.map(({ uid }) => uid), ["anna"]);
  clock.time += 700;
  const items = [kitchen];
  await answered(loads[0], items, true);
  assert.deepEqual(now(), { ...empty, status: "ready", isContractor: true, items, loadedAt: clock.time });
});

test("a quiet load keeps what stands there, the list or the failure, until its answer has come", async () => {
  const { now, loads, told, signedIn, reload, clock } = finished();
  signedIn("anna");
  await failed(loads[0]);
  const failure = { ...empty, status: "error" };
  assert.deepEqual(now(), failure);
  assert.deepEqual(warned.calls.at(-1).arguments, ["Could not load reviews", "unknown"]);
  const first = reload({ quiet: true });
  assert.deepEqual(now(), failure);
  await failed(loads[1]);
  assert.deepEqual([await first, now()], [false, failure]);
  const second = reload({ quiet: true });
  await answered(loads[2], [kitchen]);
  assert.equal(await second, true);
  const list = now();
  assert.deepEqual(shows(list), ["ready", [kitchen]]);

  clock.time += 60000;
  const third = reload({ quiet: true });
  assert.equal(now(), list, "the list stays meanwhile");
  await failed(loads[3]);
  assert.equal(await third, false);
  assert.equal(now(), list, "as old as it was");
  assert.deepEqual(told, [], "nobody asked");
  reload({ quiet: true });
  await answered(loads[4], [bathroom, kitchen]);
  assert.deepEqual(now(), { ...empty, status: "ready", items: [bathroom, kitchen], loadedAt: clock.time });
});

test("one that was asked for says that it failed, where nothing on the screen does", async () => {
  const { now, loads, told, signedIn, reload } = finished();
  signedIn("anna");
  // Pulled down before the first answer: the screen says that it loads, and then that it failed.
  const early = reload({ quiet: true, asked: true });
  await failed(loads[1]);
  assert.deepEqual([await early, now().status, told], [false, "error", []]);
  for (const [load, kept] of [[2, "error"], [4, "ready"]]) {
    const pulled = reload({ quiet: true, asked: true });
    await failed(loads[load]);
    assert.deepEqual([await pulled, now().status], [false, kept]);
    assert.deepEqual(told.splice(0), [copy.liveReviews.loadFailed]);
    reload();
    await answered(loads[load + 1], [kitchen]);
  }
});

test("Try again shows that it loads, and keeps the list for the count", async () => {
  const { now, loads, told, reload } = await withList();
  reload();
  assert.deepEqual(shows(now()), ["loading", [kitchen]]);
  await failed(loads[1]);
  assert.deepEqual(shows(now()), ["error", [kitchen]]);
  const again = reload();
  await answered(loads[2], [bathroom]);
  assert.deepEqual([await again, ...shows(now()), told], [true, "ready", [bathroom], []]);
});

test("a review that was stored counts as written until a load shows it", async () => {
  const { now, loads, reload, stored } = await withList();
  // One that was asked for before cannot have it, whenever its answer comes.
  const before = reload({ quiet: true });
  stored("j1");
  assert.equal(loads.length, 3, "the list is loaded again");
  const marked = { ...empty, items: [kitchen], loadedAt: 1000000, stored: ["j1"] };
  assert.deepEqual(now(), marked);
  await answered(loads[1], [kitchen]);
  assert.deepEqual([now(), await before], [marked, true]);
  await failed(loads[2]);
  assert.deepEqual(now(), { ...marked, status: "error" });
  reload();
  const written = { ...kitchen, own: {} };
  await answered(loads[3], [written]);
  assert.deepEqual([now().items, now().stored], [[written], []]);
});

test("the newest load wins", async () => {
  const { now, loads, told, reload } = await withList();
  const pulled = reload({ quiet: true, asked: true });
  reload();
  await answered(loads[2], [bathroom, kitchen]);
  const newest = now();
  await answered(loads[1], [kitchen]);
  assert.equal(now(), newest, "an older answer that comes later");
  assert.equal(await pulled, true);

  const second = reload({ quiet: true, asked: true });
  const third = reload({ quiet: true, asked: true });
  const { length } = warned.calls;
  await failed(loads[3]);
  assert.equal(now(), newest);
  assert.deepEqual([await second, told, warned.calls.length], [true, [], length], "nobody is told of a failure that the next load makes up for");
  await answered(loads[4], [bathroom]);
  assert.equal(await third, true);
  assert.deepEqual(now().items, [bathroom]);
});

// On a very slow connection no answer comes in time, whoever asks and however often.
test("an answer that comes after its load was given up still counts", async () => {
  const { now, loads, told, signedIn, clock } = finished();
  signedIn("anna");
  const late = await givenUp(loads[0]);
  assert.deepEqual(now(), { ...empty, status: "error" }, "until it is there, nothing is");
  clock.time += 1000;
  await answered(late, [kitchen], true);
  assert.deepEqual(now(), { ...empty, status: "ready", isContractor: true, items: [kitchen], loadedAt: clock.time });
  assert.deepEqual(told, []);
});

test("it counts while the next load is on its way too, and that one's after it", async () => {
  const { now, loads, told, signedIn, reload } = finished();
  signedIn("anna");
  const first = await givenUp(loads[0]);
  reload();
  await answered(first, [kitchen]);
  assert.deepEqual(shows(now()), ["ready", [kitchen]]);
  const second = await givenUp(loads[1]);
  assert.deepEqual(shows(now()), ["ready", [kitchen]], "the list that is there stays");
  await answered(second, [bathroom, kitchen]);
  assert.deepEqual(now().items, [bathroom, kitchen]);
  // One that never comes changes nothing.
  const pulled = reload({ quiet: true, asked: true });
  const third = await givenUp(loads[2]);
  assert.deepEqual([await pulled, told], [false, [copy.liveReviews.loadFailed]], "the pull has failed, whatever comes later");
  const list = now();
  await failed(third);
  assert.equal(now(), list);
});

test("an answer that a newer one has overtaken is dropped, however late it comes", async () => {
  const { now, loads, signedIn, reload } = finished();
  signedIn("anna");
  const late = await givenUp(loads[0]);
  reload();
  assert.equal(now().status, "loading");
  await answered(loads[1], [bathroom, kitchen]);
  const list = now();
  await answered(late, [kitchen]);
  assert.equal(now(), list);
});

test("an answer from before a review was stored is dropped: that review is not in it", async () => {
  const { now, loads, reload, stored } = await withList();
  reload({ quiet: true });
  const late = await givenUp(loads[1]);
  stored("j1");
  await answered(late, [kitchen]);
  assert.deepEqual([...shows(now()), now().stored], ["loading", [kitchen], ["j1"]]);
  const written = { ...kitchen, own: {} };
  await answered(loads[2], [written]);
  assert.deepEqual([...shows(now()), now().stored], ["ready", [written], []]);
});

test("an answer that comes late for an account no longer signed in is dropped", async () => {
  const meanwhile = {
    "nobody": [null, nobody],
    "somebody else": ["ben", { ...empty, uid: "ben" }],
    "the same one again": ["anna", empty],
  };
  for (const [who, [uid, wanted]] of Object.entries(meanwhile)) {
    const { now, loads, signedIn } = finished();
    signedIn("anna");
    const late = await givenUp(loads[0]);
    signedIn(null);
    signedIn(uid);
    await answered(late, [kitchen]);
    assert.deepEqual(now(), wanted, who);
  }
});

test("an older answer shows until a newer one has come", async () => {
  const { now, loads, signedIn, reload } = finished();
  signedIn("anna");
  const again = reload({ quiet: true });
  await answered(loads[0], [kitchen]);
  assert.deepEqual(shows(now()), ["ready", [kitchen]]);
  await answered(loads[1], [bathroom, kitchen]);
  assert.deepEqual([await again, now().items], [true, [bathroom, kitchen]]);
});

test("an answer for another account is dropped", async () => {
  const { now, loads, told, signedIn, reload, stored } = await withList();
  stored("j1");
  const pulled = reload({ quiet: true, asked: true });
  signedIn("ben");
  const ben = { ...empty, uid: "ben" };
  assert.deepEqual(now(), ben, "Anna's list is gone at once");
  await answered(loads[1], [bathroom, kitchen], true);
  await answered(loads[2], [bathroom, kitchen], true);
  assert.deepEqual([now(), await pulled], [ben, true]);
  await answered(loads[3], []);
  assert.deepEqual([now().uid, ...shows(now())], ["ben", "ready", []]);

  // Nobody by the time it comes, whatever it is.
  const last = reload({ quiet: true, asked: true });
  signedIn(null);
  await failed(loads[4]);
  assert.deepEqual([now(), await last, told], [nobody, true, []]);

  // The same account again, before the answer of the time before has come.
  signedIn("anna");
  signedIn(null);
  signedIn("anna");
  await answered(loads[5], [bathroom]);
  assert.deepEqual(now(), empty);
  await answered(loads[6], [kitchen]);
  assert.deepEqual(shows(now()), ["ready", [kitchen]]);
});
