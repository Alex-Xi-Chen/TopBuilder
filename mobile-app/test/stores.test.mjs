// The app's state beside its screens (src/stores/): the account, the checklists
// and the short messages. (The requests have a file of their own.) What touches
// the phone or Firebase is handed in, here as src/stores/index.js does it for
// the app; the last test hands in Firebase's own sign-in library, which talks to
// a stand-in on this machine. Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, deleteUser, inMemoryPersistence, initializeAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { checkId } from "../src/format.js";
import { createAccount } from "../src/stores/account.js";
import { createChecklists, listInUse, nextItem, progress } from "../src/stores/checklists.js";
import { createMessages } from "../src/stores/messages.js";
import { createStore } from "../src/stores/store.js";
import { checklists as lists } from "../src/web/checklists.js";

// Lets everything that waits for an answer go on.
const settled = () => new Promise(setImmediate);

// A promise that the test itself keeps.
function answer() {
  const it = {};
  it.promise = new Promise((resolve, reject) => Object.assign(it, { resolve, reject }));
  return it;
}

// ---------------------------------------------------------------- the store

test("a store tells its listeners of a change, and only of a change", () => {
  const store = createStore({ n: 1 });
  let told = 0;
  const stop = store.subscribe(() => (told += 1));
  const before = store.get();
  assert.equal(store.get(), before, "the same object until something changes");
  store.set((now) => now);
  assert.equal(told, 0);
  store.set((now) => ({ ...now, n: now.n + 1 }));
  assert.deepEqual([store.get(), told], [{ n: 2 }, 1]);
  assert.deepEqual(before, { n: 1 }, "what was read stays as it was");
  store.set({ n: 3 });
  assert.deepEqual([store.get(), told], [{ n: 3 }, 2]);
  stop();
  store.set({ n: 4 });
  assert.equal(told, 2);
});

test("a listener that stops while the others are told keeps none of them from it", () => {
  const store = createStore(0);
  const told = [];
  const stopFirst = store.subscribe(() => {
    told.push("first");
    stopFirst();
  });
  store.subscribe(() => told.push("second"));
  store.set(1);
  store.set(2);
  assert.deepEqual(told, ["first", "second", "second"]);
});

// ------------------------------------------------------------ the checklists

const CHECKS = "topbuilder:checks";
const LIST = "topbuilder:checklist";
const kept = '["kitchen-0-0","kitchen-1-2","bathroom-0-1"]';

// The checklists over what a phone holds: `held` is AsyncStorage as 1.2.0 left
// it, by key, and `writes` what is written into it from then on. It answers once
// `open()` has been called, with what was there when it was asked. What cannot be
// read counts as nothing, as in src/storage.js.
function onPhone(held) {
  const writes = [];
  const wait = answer();
  const read = async (key, fallback) => {
    const raw = held[key];
    await wait.promise;
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const write = async (key, value) => {
    held[key] = JSON.stringify(value);
    writes.push([key, value]);
  };
  const checklists = createChecklists({ read, write });
  return { ...checklists, now: checklists.store.get, open: wait.resolve, writes };
}
async function loaded(held) {
  const phone = onPhone(held);
  phone.open();
  await phone.load();
  return phone;
}

test("what 1.2.0 saved is read as it was", async () => {
  const { now, writes, load, open, toggle } = onPhone({ [CHECKS]: kept, [LIST]: '"bathroom"' });
  assert.deepEqual(now(), { ready: false, saved: "", checks: new Set() });
  const reading = load();
  assert.equal(now().ready, false, "until it has been read");
  open();
  await reading;
  assert.deepEqual(now(), { ready: true, saved: "bathroom", checks: new Set(["kitchen-0-0", "kitchen-1-2", "bathroom-0-1"]) });
  assert.equal(listInUse(now()), "bathroom");
  assert.deepEqual(writes, [], "reading writes nothing");
  // The app is put up anew after an error it could not draw: nothing is read
  // over what has been ticked since.
  const again = load();
  toggle("home", "home-0-0");
  await again;
  assert.deepEqual([now().checks.size, now().saved], [4, "home"]);
});

test("without a saved choice the list with the most ticks is in use", async () => {
  const chosen = async (held) => {
    const { now, writes } = await loaded(held);
    assert.deepEqual(writes, []);
    return [now().saved, listInUse(now())];
  };
  assert.deepEqual(await chosen({ [CHECKS]: kept, [LIST]: '""' }), ["", "kitchen"]);
  assert.deepEqual(await chosen({ [CHECKS]: kept }), ["", "kitchen"]);
  assert.deepEqual(await chosen({ [CHECKS]: kept, [LIST]: '"garage"' }), ["", "kitchen"], "a list there no longer is");
  assert.deepEqual(await chosen({ [CHECKS]: '["bathroom-0-1","kitchen-0-0"]' }), ["", "kitchen"], "of two alike the first in the lists' order");
  assert.deepEqual(await chosen({}), ["", ""], "no ticks at all");
});

test("what is broken on the phone counts as nothing", async () => {
  for (const broken of ["not JSON", "{}", "null", "7", '"kitchen-0-0"']) {
    const { now, toggle, writes } = await loaded({ [CHECKS]: broken, [LIST]: broken });
    assert.deepEqual(now(), { ready: true, saved: "", checks: new Set() }, broken);
    assert.deepEqual(writes, [], broken);
    toggle("home", "home-0-0");
    assert.deepEqual(writes, [[CHECKS, ["home-0-0"]], [LIST, "home"]], "the next tick is kept as ever");
  }
  const { now } = await loaded({ [CHECKS]: '["kitchen-0-0",7,null,{}]' });
  assert.deepEqual([now().checks, listInUse(now())], [new Set(["kitchen-0-0"]), "kitchen"]);
});

test("ticks made before the saved ones are read are added to them", async () => {
  const { now, toggle, load, open, writes } = onPhone({ [CHECKS]: kept, [LIST]: '"bathroom"' });
  const reading = load();
  toggle("home", "home-0-0");
  assert.deepEqual(now(), { ready: false, saved: "home", checks: new Set(["home-0-0"]) }, "shown at once");
  await settled();
  assert.deepEqual(writes, [], "and not written over what is not read yet");
  open();
  await reading;
  const all = ["kitchen-0-0", "kitchen-1-2", "bathroom-0-1", "home-0-0"];
  assert.deepEqual(now(), { ready: true, saved: "home", checks: new Set(all) });
  assert.deepEqual(writes, [[CHECKS, all], [LIST, "home"]], "written once");
});

test("what is taken back before the saved ones are read stays taken back", async () => {
  const { now, toggle, clear, load, open, writes } = onPhone({ [CHECKS]: kept, [LIST]: '"bathroom"' });
  const reading = load();
  toggle("bathroom", "bathroom-0-1");
  toggle("bathroom", "bathroom-0-1");
  toggle("kitchen", "kitchen-2-0");
  clear("kitchen");
  open();
  await reading;
  assert.deepEqual(now(), { ready: true, saved: "kitchen", checks: new Set() });
  assert.deepEqual(writes, [[CHECKS, []], [LIST, "kitchen"]]);
});

test("a tick chooses the list in use, looking and clearing do not", async () => {
  const { now, toggle, clear, writes } = await loaded({ [CHECKS]: kept, [LIST]: '"bathroom"' });
  const before = now();
  progress(before.checks, "kitchen");
  nextItem(before.checks, "kitchen");
  assert.equal(now(), before);
  toggle("kitchen", "kitchen-0-1");
  assert.equal(listInUse(now()), "kitchen");
  assert.deepEqual(before.checks, new Set(JSON.parse(kept)), "a set that was handed out never changes");
  toggle("home", "home-3-0");
  toggle("home", "home-3-0");
  assert.deepEqual([listInUse(now()), now().checks.has("home-3-0")], ["home", false], "taking a tick back is work on that list too");
  clear("kitchen");
  assert.deepEqual(now(), { ready: true, saved: "home", checks: new Set(["bathroom-0-1"]) });
  clear("home");
  assert.equal(listInUse(now()), "home");
  assert.deepEqual(writes.filter(([key]) => key === LIST).map(([, list]) => list), ["kitchen", "home", "home"]);
  assert.deepEqual(writes.findLast(([key]) => key === CHECKS), [CHECKS, ["bathroom-0-1"]]);
});

test("progress and the next item", () => {
  const [first, second] = lists.kitchen.stages[0];
  assert.deepEqual(progress(new Set(), "kitchen"), { done: 0, total: 18 });
  assert.equal(nextItem(new Set(), "kitchen"), first);
  const one = new Set(["kitchen-0-0", "bathroom-0-1"]);
  assert.deepEqual(progress(one, "kitchen"), { done: 1, total: 18 });
  assert.equal(nextItem(one, "kitchen"), second);
  const ids = lists.kitchen.stages.flatMap((items, stage) => items.map((_, index) => checkId("kitchen", stage, index)));
  const all = new Set(ids);
  assert.deepEqual(progress(all, "kitchen"), { done: 18, total: 18 });
  assert.equal(nextItem(all, "kitchen"), null);
  // The first one open counts, wherever later ones are ticked.
  assert.equal(nextItem(new Set(ids.filter((id) => id !== "kitchen-1-0")), "kitchen"), lists.kitchen.stages[1][0]);
});

test("each stage of a list counts its own items, and together they are the list's", () => {
  for (const [service, { stages }] of Object.entries(lists)) {
    // Two of the first stage, one of the third, and one of another list's third.
    const checks = new Set([...["0-0", "0-2", "2-1"].map((place) => `${service}-${place}`), service === "home" ? "kitchen-2-0" : "home-2-0"]);
    const counted = stages.map((_, stage) => progress(checks, service, stage));
    assert.deepEqual(counted, stages.map((items, stage) => ({ done: [2, 0, 1, 0][stage], total: items.length })), service);
    assert.deepEqual(progress(checks, service), { done: 3, total: counted.reduce((sum, { total }) => sum + total, 0) }, service);
  }
});

// --------------------------------------------------------------- the account

const anna = { uid: "anna", email: "anna@example.test" };
const ben = { uid: "ben", email: "ben@example.test" };

// The account over a sign-in library of the test's own: `is(user)` tells who is
// signed in by now. `reads` are the profiles asked for, each answered by the
// test, and `said` what the listener was told, each with who was signed in then.
function signIns() {
  const watching = new Set();
  const reads = [];
  const said = [];
  const account = createAccount({
    watch: (listener) => {
      watching.add(listener);
      return () => watching.delete(listener);
    },
    loadProfile: (user) => {
      const read = { uid: user.uid, ...answer() };
      reads.push(read);
      return read.promise;
    },
  });
  account.onChange((what) => said.push([what, account.store.get().uid]));
  const is = (user) => watching.forEach((listener) => listener(user));
  return { account, is, now: account.store.get, reads, said, stop: account.start(), watching };
}

test("who is signed in at the start, and what the profile says", async () => {
  const { is, now, reads, said, stop, watching } = signIns();
  assert.deepEqual(now(), { ready: false, user: null, uid: null, version: 0, profile: null });
  is(anna);
  assert.deepEqual(now(), { ready: true, user: anna, uid: "anna", version: 0, profile: null });
  assert.equal(now().user, anna, "the library's own object");
  assert.deepEqual(said, [["signedIn", "anna"]]);
  reads[0].resolve({ name: "Anna" });
  await settled();
  assert.deepEqual(now().profile, { name: "Anna" });
  stop();
  assert.equal(watching.size, 0);

  const nobody = signIns();
  nobody.is(null);
  assert.deepEqual(nobody.now(), { ready: true, user: null, uid: null, version: 0, profile: null });
  assert.deepEqual([nobody.said, nobody.reads], [[], []], "nobody has come or gone");
});

test("a log-out the person asked for is left, any other end is ended", async () => {
  const { account, is, said } = signIns();
  is(anna);
  assert.equal(await account.leave(async () => (is(null), "done")), "done");
  is(anna);
  is(null);
  is(anna);
  // Asked for, but it could not be done. What ends the sign-in later is something else.
  await assert.rejects(account.leave(async () => Promise.reject(new Error("no connection"))), /no connection/);
  assert.equal(account.store.get().uid, "anna", "nobody has left");
  is(null);
  is(anna);
  await assert.rejects(account.leave(() => { throw new Error("at once"); }), /at once/);
  is(null);
  assert.deepEqual(said, [
    ["signedIn", "anna"], ["left", null],
    ["signedIn", "anna"], ["ended", null],
    ["signedIn", "anna"], ["ended", null],
    ["signedIn", "anna"], ["ended", null],
  ]);
});

test("after an end by itself the same account is signedIn, another is switched", async () => {
  const { account, is, said } = signIns();
  const words = () => said.splice(0).map(([what]) => what);
  is(anna);
  is(null);
  is(anna);
  assert.deepEqual(words(), ["signedIn", "ended", "signedIn"]);
  is(null);
  is(ben);
  assert.deepEqual(words(), ["ended", "switched"]);
  is(null);
  is(ben);
  assert.deepEqual(words(), ["ended", "signedIn"], "Anna's end is over");
  // After a log-out nothing is left of the one before.
  await account.leave(async () => is(null));
  is(anna);
  assert.deepEqual(words(), ["left", "signedIn"]);
});

test("one account straight after another is switched", async () => {
  const { account, is, now, reads, said } = signIns();
  const told = [];
  const stopTelling = account.onChange((what) => {
    told.push(what);
    stopTelling();
  });
  is(anna);
  reads[0].resolve({ name: "Anna" });
  await settled();
  is(ben);
  assert.deepEqual(said, [["signedIn", "anna"], ["switched", "ben"]]);
  assert.deepEqual([now().uid, now().user, now().profile], ["ben", ben, null], "Anna's name is gone at once");
  assert.deepEqual(told, ["signedIn"], "who has stopped listening is told no more");
});

test("told of the same account again, nothing has changed", async () => {
  const { account, is, now, reads, said, stop } = signIns();
  is(anna);
  reads[0].resolve({ name: "Anna" });
  await settled();
  // The app is put up anew after an error it could not draw: it watches again.
  stop();
  account.start();
  is(anna);
  await settled();
  assert.deepEqual(now(), { ready: true, user: anna, uid: "anna", version: 0, profile: { name: "Anna" } });
  assert.deepEqual([said, reads.length], [[["signedIn", "anna"]], 1]);
});

test("told of the same account again, a profile that could not be read is read again", async () => {
  const { is, now, reads, said } = signIns();
  is(anna);
  reads[0].resolve(null);
  await settled();
  assert.equal(now().profile, null);
  is(anna);
  reads[1].resolve({ name: "Anna" });
  await settled();
  assert.deepEqual([now().profile, said], [{ name: "Anna" }, [["signedIn", "anna"]]]);
});

test("a profile that comes for an account no longer signed in is dropped", async () => {
  const { account, is, now, reads } = signIns();
  is(anna);
  is(ben);
  reads[0].resolve({ uid: "anna", name: "Anna" });
  await settled();
  assert.equal(now().profile, null, "read late");
  account.setProfile({ uid: "anna", name: "Anna" });
  assert.equal(now().profile, null, "handed in late");
  reads[1].resolve({ uid: "ben", name: "Ben" });
  await settled();
  account.setProfile({ uid: "anna", name: "Anna" });
  assert.deepEqual(now().profile, { uid: "ben", name: "Ben" });
  is(null);
  account.setProfile({ uid: "ben", name: "Ben" });
  account.setProfile({ name: "Nobody" });
  assert.equal(now().profile, null, "nobody is signed in");
  // Back again before the first answer has come: it says what was true then.
  is(ben);
  is(null);
  is(ben);
  reads[2].resolve({ uid: "ben", name: "Ben, before" });
  await settled();
  assert.equal(now().profile, null);
  reads[3].resolve({ uid: "ben", name: "Ben" });
  await settled();
  assert.equal(now().profile.name, "Ben");
});

test("a name that is set while the profile is being read stays", async () => {
  const { account, is, now, reads } = signIns();
  is(anna);
  account.setProfile({ uid: "anna", name: "Anna B." });
  assert.deepEqual(now().profile, { uid: "anna", name: "Anna B." });
  // What a new account's record says until then: the start of its email address.
  reads[0].resolve({ uid: "anna", name: "anna", provider: "Email and password" });
  await settled();
  assert.deepEqual(now().profile, { uid: "anna", name: "Anna B.", provider: "Email and password" });
  account.setProfile({ uid: "anna", name: "Anna C." });
  assert.deepEqual(now().profile, { uid: "anna", name: "Anna C.", provider: "Email and password" }, "what is not said stays");
  // Without a connection the record cannot be read, and nothing is known of it.
  is(ben);
  reads[1].resolve(null);
  await settled();
  assert.equal(now().profile, null);
});

test("refresh tells of a change in the same user object", () => {
  const { account, is, now } = signIns();
  const user = { uid: "anna", emailVerified: false };
  is(user);
  const before = now();
  let told = 0;
  account.store.subscribe(() => (told += 1));
  user.emailVerified = true; // as the library does it
  assert.equal(now(), before, "of which the store knows nothing");
  account.refresh();
  assert.deepEqual([now().version, told], [before.version + 1, 1]);
  assert.equal(now().user, user);
});

test("who waits for a deletion goes on once it is over, and every other one with it", async () => {
  const { account } = signIns();
  const gone = [];
  const wait = (name) => account.deletion().then(() => gone.push(name));
  assert.equal(account.deletion(), null, "there is none");
  // Two are under way, and either can be over before the other.
  for (const order of [[0, 1], [1, 0]]) {
    const over = [account.deleting()];
    wait("came first");
    over.push(account.deleting());
    wait("came second");
    over[order[0]]();
    await settled();
    wait("came last");
    await settled();
    assert.deepEqual(gone.splice(0), order[0] ? [] : ["came first"], `${order}: one is still under way`);
    over[order[1]]();
    await settled();
    assert.deepEqual([gone.splice(0).sort(), account.deletion()], [[...(order[0] ? ["came first"] : []), "came last", "came second"], null]);
  }
});

test("who has waited for a deletion knows whether the account is still there, if that is known", async () => {
  const { account } = signIns();
  for (const ends of [[true], [false], [true, true], [true, false], [false, true]]) {
    const over = ends.map(() => account.deleting());
    const stays = account.deletion();
    over.forEach((tell, n) => tell(ends[n]));
    assert.equal(await stays, ends.every(Boolean), String(ends));
  }
});

// -------------------------------------------------------------- the messages

test("a second message replaces the first and stays its own time", (t) => {
  // The times running, which here are over when the test says so.
  const times = new Set();
  t.mock.method(globalThis, "setTimeout", (run, ms) => {
    const time = { run, ms };
    times.add(time);
    return time;
  });
  t.mock.method(globalThis, "clearTimeout", (time) => times.delete(time));
  // Lets the only one be over, and gives its length.
  const over = () => {
    const [time, ...others] = times;
    assert.deepEqual(others, [], "that of an older message has stopped");
    times.clear();
    time.run();
    return time.ms;
  };
  const announced = [];
  const { store, say } = createMessages({ announce: (text) => announced.push(text) });
  assert.deepEqual(store.get(), { text: "", id: 0 });
  const first = "You are logged out.";
  say(first);
  assert.deepEqual(store.get(), { text: first, id: 1 });
  const second = "Clear ticks: done.";
  say(second);
  assert.deepEqual(store.get(), { text: second, id: 2 });
  assert.equal(over(), 2200 + 18 * 35, "18 characters");
  assert.deepEqual(store.get(), { text: "", id: 2 });
  // The same words again are a new message, and no message stays longer than 7 seconds.
  say(second);
  assert.deepEqual(store.get(), { text: second, id: 3 });
  const long = "x".repeat(400);
  say(long);
  assert.equal(over(), 7000);
  assert.deepEqual([store.get().text, times.size], ["", 0]);
  assert.deepEqual(announced, [first, second, second, long], "each is said once");
});

test("what is still being done is said until it is over, unless something else is said", async (t) => {
  const timed = t.mock.method(globalThis, "setTimeout", () => {});
  const { store, say } = createMessages({ announce: () => {} });
  for (const ends of ["resolve", "reject"]) {
    const work = answer();
    say("Deleting…", work.promise);
    await settled();
    assert.deepEqual([store.get().text, timed.mock.callCount()], ["Deleting…", 0], "no time is set for it");
    work[ends]();
    await settled();
    assert.equal(store.get().text, "", ends);
  }
  const work = answer();
  say("Deleting…", work.promise);
  say("No connection.");
  work.resolve();
  await settled();
  assert.deepEqual([store.get().text, timed.mock.callCount()], ["No connection.", 1]);
});

// ----------------------------------------------------- the library's own order

// What `leave` rests on: Firebase tells that nobody is signed in any more while
// signOut() and deleteUser() are still running, not after they have ended. And
// that it ends a sign-in by itself, telling the same, when the server refuses a
// new token to a disabled account.
test("Firebase tells of a log-out and of a deletion while they run", async (t) => {
  let disabled = false;
  const answers = {
    "accounts:signInWithPassword": () => ({ localId: "anna", idToken: "token", refreshToken: "refresh", expiresIn: "3600" }),
    "accounts:lookup": () => ({ users: [{ localId: "anna", email: anna.email }] }),
    "accounts:delete": () => ({}),
    token: () => disabled && { error: { code: 400, message: "USER_DISABLED" } },
  };
  const server = http.createServer((request, response) => {
    const asked = new URL(request.url, "http://localhost").pathname.split("/").at(-1);
    const body = (request.method === "POST" && answers[asked]?.()) || {};
    response.writeHead(body.error ? body.error.code : 200, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const auth = initializeAuth(initializeApp({ projectId: "demo-topbuilder", apiKey: "test" }, "stores"), { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, `http://127.0.0.1:${server.address().port}`, { disableWarnings: true });

  const account = createAccount({ watch: (listener) => onAuthStateChanged(auth, listener), loadProfile: async () => null });
  const said = [];
  account.onChange((what) => said.push(what));
  t.after(account.start());
  const signIn = async () => {
    await signInWithEmailAndPassword(auth, anna.email, "a password");
    await settled();
    assert.equal(account.store.get().uid, "anna");
  };
  await signIn();
  await account.leave(() => signOut(auth));
  await signIn();
  await account.leave(() => deleteUser(auth.currentUser));
  await signIn();
  disabled = true;
  await assert.rejects(auth.currentUser.getIdToken(true), { code: "auth/user-disabled" });
  await settled();
  assert.deepEqual(said, ["signedIn", "left", "signedIn", "left", "signedIn", "ended"]);
});
