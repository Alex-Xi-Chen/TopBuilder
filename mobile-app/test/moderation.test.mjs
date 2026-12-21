// Report, Block and account deletion in the app (src/moderation.js): the
// messages staff receive through the Contact inbox, the list of people
// blocked on the phone, and the order in which an account is deleted. Nothing
// here needs the emulator; it runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  authorOf, BLOCKED_KEY, blockedAuthor, blockNotice, deleteAccount, deletionRequest, keepBlocked, moderationCopy, readBlocked,
  RECENT_SIGN_IN, reportable, reportMessage, senderName, signedInRecently,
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
  assert.equal(moderationCopy.blockText, "You will no longer see their reviews on this phone. If you are signed in, we also let TopBuilder know so we can look into it.");
  assert.equal(moderationCopy.hidden, "A review is hidden because you blocked its author.");
  assert.equal(moderationCopy.blockedPeople(2), "Blocked people (2)");
  assert.equal(moderationCopy.unblockAll, "Unblock all");
  assert.equal(moderationCopy.unblockTitle, "Unblock everyone?");
  assert.equal(moderationCopy.unblockText, "Their reviews will show again on this phone.");
  assert.equal(
    moderationCopy.deleteNote,
    "Deletes your sign-in and profile now. Within 30 days, TopBuilder also removes the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and your requests.",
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

// A signed-in Firebase user, as far as deletion uses it.
const user = (lastSignIn) => ({
  uid: "u-leaving",
  email: "leaving@example.test",
  metadata: { lastSignInTime: lastSignIn === undefined ? undefined : new Date(lastSignIn).toUTCString() },
});

test("an account can be deleted within five minutes of signing in, by this phone's clock", () => {
  assert.equal(RECENT_SIGN_IN, 5 * MINUTE);
  assert.equal(signedInRecently(user(NOW - 4 * MINUTE), NOW), true);
  assert.equal(signedInRecently(user(NOW - 5 * MINUTE), NOW), true);
  assert.equal(signedInRecently(user(NOW - 6 * MINUTE), NOW), false);
  assert.equal(signedInRecently(user(NOW - 3 * 86400000), NOW), false);
  // A clock behind the server's puts the sign-in ahead of it: Firebase decides.
  assert.equal(signedInRecently(user(NOW + 2 * MINUTE), NOW), true);
  // Without a time of sign-in, Firebase would refuse.
  assert.equal(signedInRecently(user(undefined), NOW), false);
  assert.equal(signedInRecently({ uid: "u", metadata: { lastSignInTime: "not a date" } }, NOW), false);
  assert.equal(signedInRecently({ uid: "u" }, NOW), false);
  assert.equal(signedInRecently(null, NOW), false);
});

// The steps of a deletion, which record the order they are taken in.
function deletionSteps({ sent = true, failAt = null, error = { code: "auth/network-request-failed" } } = {}) {
  const taken = [];
  const step = (name, result) => async (...args) => {
    taken.push([name, ...args]);
    if (failAt === name) throw error;
    return result;
  };
  return {
    taken,
    send: step("send", sent),
    deleteProfile: step("profile"),
    deleteSignIn: step("sign-in"),
    forgetDrafts: step("drafts"),
  };
}

test("deleting an account asks staff first, then deletes the profile, the sign-in and the review drafts", async () => {
  const leaving = user(NOW - 2 * MINUTE);
  const steps = deletionSteps();
  assert.equal(await deleteAccount({ user: leaving, now: () => NOW, ...steps }), "deleted");
  assert.deepEqual(steps.taken, [
    ["send", deletionRequest("u-leaving")],
    ["profile", leaving],
    ["sign-in", leaving],
    ["drafts", "u-leaving"],
  ]);
});

test("a sign-in more than five minutes old deletes nothing and sends nothing", async () => {
  for (const lastSignIn of [NOW - 6 * MINUTE, NOW - 40 * 86400000, undefined]) {
    const steps = deletionSteps();
    assert.equal(await deleteAccount({ user: user(lastSignIn), now: () => NOW, ...steps }), "sign-in-again");
    assert.deepEqual(steps.taken, []);
  }
});

test("the clock is read when the deletion starts", async () => {
  const leaving = user(NOW - 4 * MINUTE);
  let clock = NOW;
  const steps = deletionSteps();
  const now = () => clock;
  clock = NOW + 2 * MINUTE; // the confirmation stayed open for two minutes
  assert.equal(await deleteAccount({ user: leaving, now, ...steps }), "sign-in-again");
  assert.deepEqual(steps.taken, []);
});

test("a request that cannot be sent deletes nothing", async () => {
  const steps = deletionSteps({ sent: false });
  assert.equal(await deleteAccount({ user: user(NOW - MINUTE), now: () => NOW, ...steps }), "not-sent");
  assert.deepEqual(steps.taken.map(([name]) => name), ["send"]);
});

test("Firebase still asking for a recent sign-in is said as such, and the drafts stay", async () => {
  const steps = deletionSteps({ failAt: "sign-in", error: { code: "auth/requires-recent-login" } });
  assert.equal(await deleteAccount({ user: user(NOW - MINUTE), now: () => NOW, ...steps }), "sign-in-again");
  assert.deepEqual(steps.taken.map(([name]) => name), ["send", "profile", "sign-in"]);
});

test("a step that fails otherwise stops the deletion with its error", async () => {
  const error = { code: "unavailable" };
  const steps = deletionSteps({ failAt: "profile", error });
  await assert.rejects(deleteAccount({ user: user(NOW - MINUTE), now: () => NOW, ...steps }), (thrown) => thrown === error);
  assert.deepEqual(steps.taken.map(([name]) => name), ["send", "profile"]);

  const signInError = { code: "auth/network-request-failed" };
  const later = deletionSteps({ failAt: "sign-in", error: signInError });
  await assert.rejects(deleteAccount({ user: user(NOW - MINUTE), now: () => NOW, ...later }), (thrown) => thrown === signInError);
  assert.deepEqual(later.taken.map(([name]) => name), ["send", "profile", "sign-in"]);
});
