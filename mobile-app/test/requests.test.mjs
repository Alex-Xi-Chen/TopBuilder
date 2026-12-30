// The store of the requests a person has sent (src/stores/requests.js): when
// they load and load again, what stands on the screen meanwhile, and whose
// answer counts. Loading, the clock and the message are handed in, as
// src/stores/index.js does it for the app. Runs with the other app tests:
// npm run test:app.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { createRequests } from "../src/stores/requests.js";
import { copy } from "../src/web/content.js";

const kitchen = { id: "r1", service: "kitchen" };
const bathroom = { id: "r2", service: "bathroom" };
// What loadInquiries (src/services.js) throws without a connection, in the words
// of Firestore lite.
const offline = Object.assign(new Error("HTTP error has no status"), { code: "unknown" });

// What the store leaves for later, whose time comes when the test says so.
let later = [];
mock.method(globalThis, "setTimeout", (run, ms) => later.push({ run, ms }));
const twoSecondsLater = () => later.splice(0).forEach(({ run, ms }) => ms <= 2000 && run());
// What it writes for whoever looks for the reason.
const warned = mock.method(console, "warn", () => {}).mock;

// The store over loads that the test answers itself: `loads` are those asked
// for, in order, with whom they are for. `clock.time` is what the phone's clock
// says, and `told` the messages.
function sent() {
  later = [];
  const loads = [];
  const told = [];
  const clock = { time: 1000000 };
  const requests = createRequests({
    load: (uid) => new Promise((resolve, reject) => loads.push({ uid, answer: resolve, fail: reject })),
    now: () => clock.time,
    tell: (text) => told.push(text),
  });
  return { ...requests, now: requests.store.get, loads, told, clock };
}
// Lets the store take in what a load has brought.
const settled = () => new Promise(setImmediate);
async function answered(load, items) {
  load.answer(items);
  await settled();
}
async function failed(load, error = offline) {
  load.fail(error);
  await settled();
}
// The load is given up, as loadInquiries does after ten seconds: what it throws then
// has the answer that may come still, as `late`. This is that answer, for the test to
// bring as it does a load's.
async function givenUp(load) {
  const still = {};
  const late = new Promise((resolve, reject) => Object.assign(still, { answer: resolve, fail: reject }));
  await failed(load, Object.assign(new Error("app/timeout"), { code: "app/timeout", late }));
  return still;
}
const notLoaded = { uid: "anna", status: "failed", items: [], loadedAt: 0 };
// Anna is signed in and her list is there.
async function withList() {
  const phone = sent();
  phone.signedIn("anna");
  await answered(phone.loads[0], [kitchen]);
  return phone;
}

test("nobody signed in: idle, and nothing is loaded", async () => {
  const { now, loads, told, signedIn, seen, again, arrived, pull } = sent();
  const nobody = { uid: null, status: "idle", items: [], loadedAt: 0 };
  assert.deepEqual(now(), nobody);
  signedIn(null);
  seen();
  again();
  arrived();
  assert.equal(await pull(), true, "there was nothing that could fail");
  assert.deepEqual([now(), loads, told], [nobody, [], []]);
});

test("loads at sign-in", async () => {
  const { now, loads, signedIn, clock } = sent();
  signedIn("anna");
  assert.deepEqual(now(), { uid: "anna", status: "loading", items: [], loadedAt: 0 });
  assert.deepEqual(loads.map(({ uid }) => uid), ["anna"]);
  clock.time += 700;
  const items = [kitchen];
  await answered(loads[0], items);
  assert.deepEqual(now(), { uid: "anna", status: "ready", items, loadedAt: clock.time });
});

test("seen loads again after 30 seconds, not before", async () => {
  const { now, loads, seen, clock } = await withList();
  const list = now();
  clock.time += 29999;
  seen();
  assert.equal(loads.length, 1);
  clock.time += 2;
  seen();
  assert.equal(loads.length, 2);
  assert.equal(now(), list, "the list stays meanwhile");
  seen();
  assert.equal(loads.length, 2, "one is on its way already");
  await answered(loads[1], [bathroom, kitchen]);
  assert.deepEqual(now(), { uid: "anna", status: "ready", items: [bathroom, kitchen], loadedAt: clock.time });
  clock.time += 29999;
  seen();
  assert.equal(loads.length, 2, "and the half minute begins anew");
});

test("seen after a failure tries again, and says failed until it has come", async () => {
  const { now, loads, told, signedIn, seen } = sent();
  signedIn("anna");
  await failed(loads[0]);
  assert.deepEqual(now(), notLoaded);
  assert.deepEqual(warned.calls.at(-1).arguments, ["Could not load requests", "unknown"]);
  // At once: a failure is not half a minute old first.
  seen();
  assert.equal(loads.length, 2);
  assert.deepEqual(now(), notLoaded);
  await failed(loads[1]);
  assert.deepEqual(now(), notLoaded);
  seen();
  await answered(loads[2], [kitchen]);
  assert.deepEqual([now().status, now().items], ["ready", [kitchen]]);
  assert.deepEqual(told, [], "the screen says it, no message");
});

// The connection often comes back a moment after the person: what their look
// began has failed by then.
test("a load that failed is followed by one more two seconds later, whoever asked for it, and by no third", async () => {
  const { now, loads, told, signedIn, seen, again, arrived, pull } = sent();
  for (const ask of [() => signedIn("anna"), seen, again, arrived, pull]) {
    ask();
    await failed(loads.at(-1));
    assert.deepEqual([now(), later.length], [notLoaded, 1]);
    const begun = loads.length;
    const [{ ms }] = later;
    assert.equal(ms, 2000);
    twoSecondsLater();
    assert.equal(loads.length, begun + 1);
    assert.deepEqual(now(), notLoaded, "quietly: it goes on saying failed");
    await failed(loads.at(-1));
    assert.deepEqual([now(), later], [notLoaded, []], "the rest is for the next look");
  }
  assert.deepEqual(told, [copy.account.messagesFailed], "the pull, once");
  seen();
  await failed(loads.at(-1));
  twoSecondsLater();
  await answered(loads.at(-1), [kitchen]);
  assert.deepEqual([now().status, now().items, later], ["ready", [kitchen], []]);
});

test("a look while a load is on its way counts for that one", async () => {
  const { now, loads, signedIn, seen } = sent();
  // The app is left, and is back on the screen before that load has failed.
  signedIn("anna");
  seen();
  assert.equal(loads.length, 1, "one is on its way already");
  await failed(loads[0]);
  twoSecondsLater();
  assert.equal(loads.length, 2);
  // Again, while the one more is on its way.
  seen();
  assert.equal(loads.length, 2);
  await failed(loads[1]);
  assert.deepEqual([now(), later.length], [notLoaded, 1]);
  twoSecondsLater();
  await answered(loads[2], [kitchen]);
  assert.deepEqual([now().status, now().items, later], ["ready", [kitchen], []]);
});

test("the one more does not begin once something newer has, or for another account", async () => {
  const meanwhile = {
    "a look": ({ seen }) => seen(),
    "Try again": ({ again }) => again(),
    "a log-out": ({ signedIn }) => signedIn(null),
    "the next person": ({ signedIn }) => signedIn("ben"),
    "the same one again": ({ signedIn }) => signedIn("anna"),
  };
  for (const [what, happens] of Object.entries(meanwhile)) {
    const phone = sent();
    phone.signedIn("anna");
    await failed(phone.loads[0]);
    happens(phone);
    const begun = phone.loads.length;
    twoSecondsLater();
    assert.equal(phone.loads.length, begun, what);
  }
});

test("a pull that fails keeps the list and says so once", async () => {
  const { now, loads, told, pull } = await withList();
  const list = now();
  const pulled = pull();
  assert.equal(loads.length, 2, "also when the list is new");
  assert.equal(now(), list, "the list stays meanwhile");
  await failed(loads[1]);
  assert.equal(await pulled, false);
  assert.equal(now(), list);
  assert.deepEqual(told, [copy.account.messagesFailed]);
  // For a screen that says it in words of its own.
  const quietly = pull({ tell: false });
  await failed(loads[2]);
  assert.equal(await quietly, false);
  assert.equal(told.length, 1);
  const better = pull();
  await answered(loads[3], [bathroom]);
  assert.equal(await better, true);
  assert.deepEqual([now().items, told.length], [[bathroom], 1]);
});

test("a pull on a list that never came says failed until it has come, and says so", async () => {
  const { now, loads, told, signedIn, pull } = sent();
  signedIn("anna");
  // Drawn down before the first answer: the list is loaded once more.
  const early = pull();
  assert.deepEqual([now().status, loads.length], ["loading", 2]);
  await failed(loads[1]);
  await failed(loads[0]);
  assert.equal(await early, false);
  assert.deepEqual([now().status, told.length], ["failed", 1]);
  const next = pull();
  assert.equal(now().status, "failed");
  await answered(loads[2], [kitchen]);
  assert.equal(await next, true);
  assert.deepEqual([now().status, told.length], ["ready", 1]);
});

test("a quiet failure keeps the list and says nothing", async () => {
  const { now, loads, told, seen, clock } = await withList();
  const list = now();
  clock.time += 30001;
  seen();
  await failed(loads[1]);
  assert.equal(now(), list);
  twoSecondsLater();
  await failed(loads[2]);
  assert.equal(now(), list);
  assert.deepEqual(told, []);
  seen();
  assert.equal(loads.length, 4, "the list is as old as it was: the next look tries again");
});

test("Try again, and a request that has arrived, show that it loads", async () => {
  const { now, loads, told, signedIn, again, arrived } = sent();
  signedIn("anna");
  await failed(loads[0]);
  again();
  assert.equal(now().status, "loading");
  await failed(loads[1]);
  assert.equal(now().status, "failed");
  again();
  await answered(loads[2], [kitchen]);
  arrived();
  assert.deepEqual([now().status, now().items], ["loading", [kitchen]], "what was there is not forgotten");
  await failed(loads[3]);
  assert.deepEqual([now().status, now().items], ["failed", [kitchen]]);
  arrived();
  await answered(loads[4], [bathroom, kitchen]);
  assert.deepEqual([now().status, now().items], ["ready", [bathroom, kitchen]]);
  assert.deepEqual(told, []);
});

test("the newest load wins", async () => {
  const { now, loads, told, pull, arrived } = await withList();
  const pulled = pull();
  arrived();
  await answered(loads[2], [bathroom, kitchen]);
  const newest = now();
  await answered(loads[1], [kitchen]);
  assert.equal(now(), newest, "an older answer that comes later");
  assert.equal(await pulled, true);

  const second = pull();
  const third = pull();
  await failed(loads[3]);
  assert.equal(now(), newest);
  assert.deepEqual([await second, told], [true, []], "nobody is told of a failure that the next load makes up for");
  await answered(loads[4], [bathroom]);
  assert.equal(await third, true);
  assert.deepEqual(now().items, [bathroom]);
});

// On a very slow connection no answer comes in time, whoever asks and however often.
test("an answer that comes after its load was given up still counts", async () => {
  const { now, loads, told, signedIn, clock } = sent();
  signedIn("anna");
  const late = await givenUp(loads[0]);
  assert.deepEqual(now(), notLoaded, "until it is there, nothing is");
  clock.time += 1000;
  await answered(late, [kitchen]);
  assert.deepEqual(now(), { uid: "anna", status: "ready", items: [kitchen], loadedAt: clock.time });
  twoSecondsLater();
  assert.deepEqual([loads.length, told], [1, []], "there is no need for one more");
});

test("it counts while the one more is on its way too, and that one's after it", async () => {
  const { now, loads, signedIn, seen, pull } = sent();
  signedIn("anna");
  const first = await givenUp(loads[0]);
  twoSecondsLater();
  await answered(first, [kitchen]);
  assert.deepEqual([now().status, now().items], ["ready", [kitchen]]);
  const second = await givenUp(loads[1]);
  assert.deepEqual([now().status, now().items], ["ready", [kitchen]], "the list that is there stays");
  await answered(second, [bathroom, kitchen]);
  assert.deepEqual(now().items, [bathroom, kitchen]);
  // One that never comes changes nothing.
  const pulled = pull();
  const third = await givenUp(loads[2]);
  assert.equal(await pulled, false, "the pull has failed, whatever comes later");
  const list = now();
  await failed(third);
  assert.equal(now(), list);
  seen();
  assert.equal(loads.length, 3, "the list is new");
});

test("an answer that a newer one has overtaken is dropped, however late it comes", async () => {
  const { now, loads, signedIn, again } = sent();
  signedIn("anna");
  const late = await givenUp(loads[0]);
  again();
  assert.equal(now().status, "loading");
  await answered(loads[1], [bathroom, kitchen]);
  const list = now();
  await answered(late, [kitchen]);
  assert.equal(now(), list);
});

test("an answer from before a request had arrived is dropped: that request is not in it", async () => {
  const { now, loads, signedIn, arrived } = sent();
  signedIn("anna");
  const late = await givenUp(loads[0]);
  arrived();
  await answered(late, []);
  assert.deepEqual([now().status, now().items], ["loading", []]);
  await answered(loads[1], [kitchen]);
  assert.deepEqual([now().status, now().items], ["ready", [kitchen]]);
});

test("an answer that comes late for an account no longer signed in is dropped", async () => {
  const meanwhile = {
    "nobody": [null, { uid: null, status: "idle", items: [], loadedAt: 0 }],
    "somebody else": ["ben", { uid: "ben", status: "loading", items: [], loadedAt: 0 }],
    "the same one again": ["anna", { uid: "anna", status: "loading", items: [], loadedAt: 0 }],
  };
  for (const [who, [uid, wanted]] of Object.entries(meanwhile)) {
    const { now, loads, signedIn } = sent();
    signedIn("anna");
    const late = await givenUp(loads[0]);
    signedIn(null);
    signedIn(uid);
    await answered(late, [kitchen]);
    assert.deepEqual(now(), wanted, who);
  }
});

test("an older answer shows until a newer one has come", async () => {
  const { now, loads, signedIn, pull, seen } = sent();
  signedIn("anna");
  const pulled = pull();
  await answered(loads[0], [kitchen]);
  assert.deepEqual([now().status, now().items], ["ready", [kitchen]]);
  seen();
  assert.equal(loads.length, 2, "the newer one is still on its way");
  await answered(loads[1], [bathroom, kitchen]);
  assert.deepEqual([await pulled, now().items], [true, [bathroom, kitchen]]);
});

test("an answer for another account is dropped", async () => {
  const { now, loads, told, signedIn, pull, seen } = await withList();
  const pulled = pull();
  signedIn("ben");
  const empty = { uid: "ben", status: "loading", items: [], loadedAt: 0 };
  assert.deepEqual(now(), empty, "Anna's list is gone at once");
  await answered(loads[1], [bathroom, kitchen]);
  assert.deepEqual(now(), empty);
  assert.equal(await pulled, true);
  await answered(loads[2], []);
  assert.deepEqual([now().uid, now().status, now().items], ["ben", "ready", []]);

  // Nobody by the time it comes, whatever it is.
  const nobody = { uid: null, status: "idle", items: [], loadedAt: 0 };
  const last = pull();
  signedIn(null);
  await failed(loads[3]);
  assert.deepEqual([now(), await last, told], [nobody, true, []]);

  // The same account again, before the answer of the time before has come.
  signedIn("anna");
  signedIn(null);
  signedIn("anna");
  await answered(loads[4], [bathroom]);
  assert.deepEqual([now().status, now().items], ["loading", []]);
  seen();
  assert.equal(loads.length, 6, "its own load is still on its way");
  await answered(loads[5], [kitchen]);
  assert.deepEqual([now().status, now().items], ["ready", [kitchen]]);
});
