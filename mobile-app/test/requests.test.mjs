// The store of the requests a person has sent (src/stores/requests.js): when
// they load and load again, what stands on the screen meanwhile, and whose
// answer counts. Loading, the clock and the message are handed in, as
// src/stores/index.js does it for the app. Runs with the other app tests:
// npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequests } from "../src/stores/requests.js";
import { copy } from "../src/web/content.js";

const kitchen = { id: "r1", service: "kitchen" };
const bathroom = { id: "r2", service: "bathroom" };
// What loadInquiries (src/services.js) throws without a connection: Firestore
// gave up and answered from the phone's own, empty copy.
const offline = Object.assign(new Error("app/offline"), { code: "app/offline" });

// The store over loads that the test answers itself: `loads` are those asked
// for, in order, with whom they are for. `clock.time` is what the phone's clock
// says, and `told` the messages.
function sent() {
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
  seen();
  assert.equal(loads.length, 1, "the first one is still on its way");
  await failed(loads[0]);
  const none = { uid: "anna", status: "failed", items: [], loadedAt: 0 };
  assert.deepEqual(now(), none);
  // At once: a failure is not half a minute old first.
  seen();
  assert.equal(loads.length, 2);
  assert.deepEqual(now(), none);
  await failed(loads[1]);
  assert.deepEqual(now(), none);
  seen();
  await answered(loads[2], [kitchen]);
  assert.deepEqual([now().status, now().items], ["ready", [kitchen]]);
  assert.deepEqual(told, [], "the screen says it, no message");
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
  assert.deepEqual(told, []);
  seen();
  assert.equal(loads.length, 3, "the list is as old as it was: the next look tries again");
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
