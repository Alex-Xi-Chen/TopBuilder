// Report, Block and account deletion in the app (src/moderation.js): the
// messages staff receive through the Contact inbox, the list of people
// blocked on the phone, and the order in which an account is deleted. Nothing
// here needs the emulator; it runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  authorOf, BLOCKED_KEY, blockedAuthor, blockNotice, deleteAccount, deletionCheck, deletionRequest, keepBlocked, moderationCopy, readBlocked,
  RECENT_SIGN_IN, reportable, reportMessage, senderName, sessionAge, signedInRecently,
} from "../src/moderation.js";

const MINUTE = 60000;
const NOW = Date.parse("2026-12-21T12:00:00Z");

test("a report names the review, and leaves the reason to the person", () => {
  assert.equal(reportMessage("job-7_homeowner"), "Report a review\nReview: job-7_homeowner\nReason: ");
});

test("a block notice gives both accounts and the review", () => {
  assert.equal(
    blockNotice({ uid: "u-viewer", authorUid: "u-author", reviewId: "job-7_contractor" }),
    "Block notice (sent by the app)\nAccount ID: u-viewer\nBlocked account: u-author\nReview: job-7_contractor",
  );
});

test("a deletion request asks for everything the Privacy Policy promises to remove", () => {
  assert.equal(
    deletionRequest("u-leaving"),
    "Account deletion request (sent by the app)\nAccount ID: u-leaving\nPlease remove the reviews this account wrote, the reviews about it, its project records, any contractor profile, and its requests.",
  );
});

test("the app's own words for Report, Block and deleting an account", () => {
  assert.equal(moderationCopy.report, "Report");
  assert.equal(moderationCopy.title, "Report or block");
  assert.equal(moderationCopy.reportReview, "Report this review");
  assert.equal(moderationCopy.blockPerson, "Block this person");
  assert.equal(moderationCopy.blockTitle("Hana T."), "Block Hana T.?");
  assert.equal(moderationCopy.blockTitle(""), "Block this person?");
  assert.equal(moderationCopy.blockText, "You will no longer see their reviews on this device. If you are signed in, we also let TopBuilder know so we can look into it.");
  assert.equal(moderationCopy.hidden, "A review is hidden because you blocked its author.");
  assert.equal(moderationCopy.blockedPeople(2), "Blocked people (2)");
  assert.equal(moderationCopy.unblockAll, "Unblock all");
  assert.equal(moderationCopy.unblockTitle, "Unblock everyone?");
  assert.equal(moderationCopy.unblockText, "Their reviews will show again on this device.");
  // Said once it is done, for VoiceOver and TalkBack too (a toast).
  assert.equal(moderationCopy.blockedToast, "Blocked. Their reviews are hidden on this device.");
  assert.equal(moderationCopy.unblockedToast, "Everyone is unblocked.");
  assert.equal(moderationCopy.deleting, "Deleting…");
  assert.equal(
    moderationCopy.deleteNote,
    "Deletes your sign-in and profile now. Within 30 days, TopBuilder also removes the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and the requests you sent while logged in.",
  );
  assert.equal(moderationCopy.deleteTitle, "Delete account?");
  assert.equal(moderationCopy.deleteText, `${moderationCopy.deleteNote} This cannot be undone.`);
  assert.equal(`${moderationCopy.notDeleted} ${moderationCopy.notDeletedText}`, "Your account was not deleted. Check your connection and try again.");
  assert.equal(moderationCopy.signInAgain, "For your security, log out, log in again, then delete the account.");
});

test("a review's author is the account id it carries, or no one", () => {
  assert.equal(authorOf({ authorUid: "u-1" }), "u-1");
  for (const review of [{}, { authorUid: "" }, { authorUid: "  " }, { authorUid: 7 }, null, undefined]) assert.equal(authorOf(review), "");
});

test("only the reviews of people blocked are hidden", () => {
  const blocked = ["u-blocked"];
  assert.equal(blockedAuthor(blocked, { authorUid: "u-blocked" }), true);
  assert.equal(blockedAuthor(blocked, { authorUid: "u-other" }), false);
  assert.equal(blockedAuthor(blocked, {}), false);
  assert.equal(blockedAuthor([], { authorUid: "u-blocked" }), false);
});

test("Report is offered on every review but the viewer's own", () => {
  assert.equal(reportable({ authorUid: "u-author" }, "u-viewer"), true);
  assert.equal(reportable({ authorUid: "u-viewer" }, "u-viewer"), false);
  // Signed out, every review; and a review that names no author is not the viewer's.
  assert.equal(reportable({ authorUid: "u-author" }, null), true);
  assert.equal(reportable({}, null), true);
  assert.equal(reportable({}, "u-viewer"), true);
});

test("messages to staff carry the person's name, or App user, in at most 100 characters", () => {
  assert.equal(senderName("  Hana Test "), "Hana Test");
  assert.equal(senderName("x".repeat(150)), "x".repeat(100));
  assert.equal(senderName(""), "App user");
  assert.equal(senderName("   "), "App user");
  assert.equal(senderName(null), "App user");
  assert.equal(senderName(undefined), "App user");
  assert.equal(senderName({ first: "Hana" }), "App user");
});

// AsyncStorage, as far as the blocked list uses it. `read` (optional) is a
// promise for what is kept, so a test can say when the read comes back.
function fakeStorage(kept, { read, failWrites = false } = {}) {
  const items = new Map(kept === undefined ? [] : [[BLOCKED_KEY, kept]]);
  const writes = [];
  return {
    items,
    writes,
    async getItem(key) {
      if (read) return read;
      return items.has(key) ? items.get(key) : null;
    },
    async setItem(key, value) {
      if (failWrites) throw new Error("The phone is full");
      writes.push([key, value]);
      items.set(key, value);
    },
  };
}

test("the blocked list is kept on the phone, under its own key", () => {
  assert.equal(BLOCKED_KEY, "topbuilder:blocked");
});

test("readBlocked gives the account ids kept, each once, and nothing for anything else", async () => {
  assert.deepEqual(await readBlocked(fakeStorage(undefined)), []);
  assert.deepEqual(await readBlocked(fakeStorage(JSON.stringify(["a", "b", "a"]))), ["a", "b"]);
  // Kept by an older app, or damaged.
  assert.deepEqual(await readBlocked(fakeStorage(JSON.stringify(["a", 4, "", null, { uid: "c" }, "d"]))), ["a", "d"]);
  assert.deepEqual(await readBlocked(fakeStorage("{not json")), []);
  assert.deepEqual(await readBlocked(fakeStorage(JSON.stringify({ a: true }))), []);
  assert.deepEqual(await readBlocked(fakeStorage(JSON.stringify("a"))), []);
  const broken = { getItem: async () => { throw new Error("Storage is not available"); } };
  assert.deepEqual(await readBlocked(broken), []);
});

test("blocking adds the author once, and saves the list", async () => {
  const storage = fakeStorage(JSON.stringify(["u-old"]));
  const shown = [];
  const blocked = keepBlocked(storage, (list) => shown.push(list));
  await blocked.ready;
  assert.deepEqual(shown, [["u-old"]]);
  await blocked.block("u-new");
  await blocked.block("u-new");
  assert.deepEqual(shown, [["u-old"], ["u-old", "u-new"]]);
  assert.deepEqual(JSON.parse(storage.items.get(BLOCKED_KEY)), ["u-old", "u-new"]);
  assert.equal(storage.writes.length, 1);
});

test("an author who is not known is not blocked", async () => {
  const storage = fakeStorage(undefined);
  const shown = [];
  const blocked = keepBlocked(storage, (list) => shown.push(list));
  for (const uid of ["", "   ", null, undefined, 42, { uid: "a" }]) await blocked.block(uid);
  assert.deepEqual(shown, [[]]);
  assert.equal(storage.writes.length, 0);
});

test("unblocking everyone empties the list on the phone", async () => {
  const storage = fakeStorage(JSON.stringify(["a", "b"]));
  const shown = [];
  const blocked = keepBlocked(storage, (list) => shown.push(list));
  await blocked.unblockAll();
  assert.deepEqual(shown, [["a", "b"], []]);
  assert.deepEqual(JSON.parse(storage.items.get(BLOCKED_KEY)), []);
  // Nothing more to unblock: nothing more to save.
  await blocked.unblockAll();
  assert.equal(storage.writes.length, 1);
});

test("a change made before the list is read is made to the list read, not written over by it", async () => {
  let comeBack;
  const read = new Promise((resolve) => {
    comeBack = resolve;
  });
  const storage = fakeStorage(undefined, { read });
  const shown = [];
  const blocked = keepBlocked(storage, (list) => shown.push(list));
  const blocking = blocked.block("u-new");
  const clearing = blocked.unblockAll();
  const again = blocked.block("u-last");
  assert.deepEqual(shown, []);
  comeBack(JSON.stringify(["u-kept"]));
  await Promise.all([blocking, clearing, again]);
  assert.deepEqual(shown, [["u-kept"], ["u-kept", "u-new"], [], ["u-last"]]);
  assert.deepEqual(JSON.parse(storage.items.get(BLOCKED_KEY)), ["u-last"]);
});

test("a list that cannot be saved still holds while the app is open", async () => {
  const storage = fakeStorage(undefined, { failWrites: true });
  const shown = [];
  const blocked = keepBlocked(storage, (list) => shown.push(list));
  await blocked.block("u-a");
  await blocked.block("u-b");
  assert.deepEqual(shown.at(-1), ["u-a", "u-b"]);
});

// A signed-in Firebase user, as far as deletion uses it. `lastSignIn`: the
// account's latest sign-in anywhere, as Firebase reports it (user.metadata),
// which deletion does not go by.
const user = (lastSignIn = NOW) => ({
  uid: "u-leaving",
  email: "leaving@example.test",
  metadata: { lastSignInTime: new Date(lastSignIn).toUTCString() },
});

// The claims of an ID token the server issues at `issued` (by its clock), for a
// session that signed in `age` before: iat and auth_time, in seconds.
const token = (age, issued = NOW) => ({ iat: Math.floor(issued / 1000), auth_time: Math.floor((issued - age) / 1000), user_id: "u-leaving" });

test("a session's age is measured on the server's clock alone, from a token it has just issued", () => {
  assert.equal(sessionAge(token(3 * MINUTE)), 3 * MINUTE);
  assert.equal(sessionAge(token(0)), 0);
  // Without both times, or with times that are not numbers, it is not known.
  for (const claims of [{}, null, undefined, { iat: 1797800000 }, { auth_time: 1797800000 }, { iat: "1797800000", auth_time: "1797799000" }]) {
    assert.ok(Number.isNaN(sessionAge(claims)), JSON.stringify(claims));
  }
});

test("an account can be deleted within four minutes of the session's sign-in, leaving Firebase's fifth for the steps before", () => {
  assert.equal(RECENT_SIGN_IN, 4 * MINUTE);
  assert.equal(signedInRecently(3 * MINUTE), true);
  assert.equal(signedInRecently(4 * MINUTE), true);
  // Firebase would still take these, but not once the request and the profile have gone first.
  assert.equal(signedInRecently(4 * MINUTE + 30000), false);
  assert.equal(signedInRecently(6 * MINUTE), false);
  assert.equal(signedInRecently(40 * 86400000), false);
  // Without a time of sign-in, Firebase would refuse.
  assert.equal(signedInRecently(NaN), false);
});

// The steps of a deletion, which record the order they are taken in.
// `claims`: what each token issued for the session says, in turn (the last
// for any after), or a failure to throw.
function deletionSteps({ sent = true, failAt = null, error = { code: "auth/network-request-failed" }, claims = [token(MINUTE)] } = {}) {
  const taken = [];
  const step = (name, result) => async (...args) => {
    taken.push([name, ...args]);
    if (failAt === name) throw error;
    return result;
  };
  let issued = 0;
  return {
    taken,
    tokenClaims: async () => {
      const next = claims[Math.min(issued, claims.length - 1)];
      issued += 1;
      taken.push(["token"]);
      if (next instanceof Error || next?.code) throw next;
      return next;
    },
    send: step("send", sent),
    deleteProfile: step("profile"),
    deleteSignIn: step("sign-in"),
    forgetDrafts: step("drafts"),
  };
}

test("deleting an account reads the session's age, asks staff, then deletes the profile, the sign-in and the review drafts", async () => {
  const leaving = user();
  const steps = deletionSteps();
  assert.equal(await deleteAccount({ user: leaving, ...steps }), "deleted");
  assert.deepEqual(steps.taken, [
    ["token"],
    ["send", deletionRequest("u-leaving")],
    ["profile", leaving],
    ["sign-in", leaving],
    ["drafts", "u-leaving"],
  ]);
});

test("a session too old for Firebase, or of unknown age, deletes nothing and sends nothing", async () => {
  for (const claims of [token(4 * MINUTE + 30000), token(6 * MINUTE), token(40 * 86400000), { iat: 1797800000 }]) {
    const steps = deletionSteps({ claims: [claims] });
    assert.equal(await deleteAccount({ user: user(), ...steps }), "sign-in-again", JSON.stringify(claims));
    assert.deepEqual(steps.taken, [["token"]]);
  }
});

test("the phone's clock plays no part: fast or slow, the server's times decide", async (t) => {
  // Ten minutes fast, and the person has just signed in: it is deleted.
  t.mock.method(Date, "now", () => NOW + 10 * MINUTE);
  const fresh = deletionSteps({ claims: [token(MINUTE)] });
  assert.equal(await deleteAccount({ user: user(NOW - MINUTE), ...fresh }), "deleted");
  assert.equal(await deletionCheck(fresh.tokenClaims), "ready");

  // Ten minutes slow, and the session is six minutes old: nothing is sent.
  Date.now.mock.mockImplementation(() => NOW - 10 * MINUTE);
  const old = deletionSteps({ claims: [token(6 * MINUTE)] });
  assert.equal(await deleteAccount({ user: user(NOW - 6 * MINUTE), ...old }), "sign-in-again");
  assert.deepEqual(old.taken, [["token"]]);
});

test("a newer sign-in on another device does not make this session recent", async () => {
  // The website signed in a minute ago, which the account's last sign-in shows;
  // this session's own sign-in was half an hour ago.
  const steps = deletionSteps({ claims: [token(30 * MINUTE)] });
  assert.equal(await deleteAccount({ user: user(NOW - MINUTE), ...steps }), "sign-in-again");
  assert.deepEqual(steps.taken, [["token"]]);
});

test("the session's age is read from a token issued when the deletion starts", async () => {
  // Recent when the question was asked; the confirmation then stayed open.
  const steps = deletionSteps({ claims: [token(3 * MINUTE), token(5 * MINUTE, NOW + 2 * MINUTE)] });
  assert.equal(await deletionCheck(steps.tokenClaims), "ready");
  assert.equal(await deleteAccount({ user: user(), ...steps }), "sign-in-again");
  assert.deepEqual(steps.taken, [["token"], ["token"]]);
});

test("without a connection to read the session's age, nothing is sent and nothing deleted", async () => {
  const offline = { code: "auth/network-request-failed" };
  const steps = deletionSteps({ claims: [offline] });
  assert.equal(await deletionCheck(steps.tokenClaims), "not-sent");
  assert.equal(await deleteAccount({ user: user(), ...steps }), "not-sent");
  assert.deepEqual(steps.taken, [["token"], ["token"]]);
});

test("another failure to read the session's age stops the deletion with its error, before anything is sent", async () => {
  const expired = { code: "auth/user-token-expired" };
  const steps = deletionSteps({ claims: [expired] });
  await assert.rejects(deletionCheck(steps.tokenClaims), (thrown) => thrown === expired);
  await assert.rejects(deleteAccount({ user: user(), ...steps }), (thrown) => thrown === expired);
  assert.deepEqual(steps.taken, [["token"], ["token"]]);
});

test("a request that cannot be sent deletes nothing", async () => {
  const steps = deletionSteps({ sent: false });
  assert.equal(await deleteAccount({ user: user(), ...steps }), "not-sent");
  assert.deepEqual(steps.taken.map(([name]) => name), ["token", "send"]);
});

test("a request that takes long is waited for: stored late, the account is deleted, never reported as not sent", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let store;
  const steps = deletionSteps();
  const send = steps.send;
  steps.send = (message) => new Promise((resolve) => {
    store = () => send(message).then(resolve);
  });
  let result = null;
  const deletion = deleteAccount({ user: user(), ...steps }).then(
    (value) => {
      result = value;
    },
    (error) => {
      result = error;
    },
  );
  for (let turn = 0; turn < 1000 && !store && result === null; turn += 1) await Promise.resolve();
  assert.equal(typeof store, "function", `the request is sent (the deletion ended with ${result})`);
  // A minute goes by with no answer (a stalled connection): still waiting.
  t.mock.timers.tick(60000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(result, null);
  assert.deepEqual(steps.taken.map(([name]) => name), ["token"]);
  store();
  await deletion;
  assert.equal(result, "deleted");
  assert.deepEqual(steps.taken.map(([name]) => name), ["token", "send", "profile", "sign-in", "drafts"]);
});

test("Firebase still asking for a recent sign-in is said as such, and the drafts stay", async () => {
  const steps = deletionSteps({ failAt: "sign-in", error: { code: "auth/requires-recent-login" } });
  assert.equal(await deleteAccount({ user: user(), ...steps }), "sign-in-again");
  assert.deepEqual(steps.taken.map(([name]) => name), ["token", "send", "profile", "sign-in"]);
});

test("a step that fails otherwise stops the deletion with its error", async () => {
  const error = { code: "unavailable" };
  const steps = deletionSteps({ failAt: "profile", error });
  await assert.rejects(deleteAccount({ user: user(), ...steps }), (thrown) => thrown === error);
  assert.deepEqual(steps.taken.map(([name]) => name), ["token", "send", "profile"]);

  const signInError = { code: "auth/network-request-failed" };
  const later = deletionSteps({ failAt: "sign-in", error: signInError });
  await assert.rejects(deleteAccount({ user: user(), ...later }), (thrown) => thrown === signInError);
  assert.deepEqual(later.taken.map(([name]) => name), ["token", "send", "profile", "sign-in"]);
});
