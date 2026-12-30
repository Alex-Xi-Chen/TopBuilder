// Writing a review in the app (src/review-writing.js): the drafts kept on the
// phone, the checks before a review is sent, waiting for a send, and a send's
// result reported after the screen stopped waiting. Nothing here needs the
// emulator; it runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import {
  agreeActions, DRAFT_GRACE, draftErrors, draftsKey, markStored, readDraft, reportSend, reviewStored, reviewsToWrite, sendFailedText,
  spentDraftJobs, TEXT_MAX, unsentJobs, waitForSend, watchLateSend, writeCopy,
} from "../src/review-writing.js";
import { copy } from "../src/web/content.js";

const DAY = 86400000;
const HOUR = 3600000;
const NOW = Date.parse("2026-12-21T12:00:00Z");
// A job of Account → Reviews (see loadReviews), completed at `completed`, with the user's review if `own`.
const item = (id, completed = NOW - 2 * DAY, own = null) => ({ job: { id, completedAt: completed }, role: "homeowner", own, other: { state: "none" }, checkedAt: 0 });

const blank = (scores) => ({ rating: 0, scores: Array(scores).fill(0), text: "", agreed: false, sentAt: null });
const goodText = "Clear plan, tidy site, and finished on the day they promised.";
const complete = (role, patch = {}) => ({
  rating: 4,
  scores: role === "homeowner" ? [5, 4, 4, 3, 5] : [4, 4, 5, 4],
  text: goodText,
  agreed: true,
  sentAt: null,
  ...patch,
});

// A send as reviewsData.sendReview returns it, settled by the test.
function fakeSend() {
  let settle;
  const promise = new Promise((resolve, reject) => {
    settle = { resolve, reject };
  });
  return { send: { promise, waiting: 0, late: false }, ...settle };
}

test("drafts are kept per account", () => {
  assert.equal(draftsKey("u1"), "topbuilder:review-drafts:u1");
  assert.notEqual(draftsKey("u1"), draftsKey("u2"));
});

test("readDraft gives a new draft with one score per area of the role", () => {
  assert.deepEqual(readDraft(undefined, "homeowner"), blank(5));
  assert.deepEqual(readDraft(null, "contractor"), blank(4));
  assert.deepEqual(readDraft({}, "homeowner"), blank(5));
});

test("readDraft keeps what was saved", () => {
  const saved = { rating: 4, scores: [5, 4, 3, 2, 1], text: "Half a sentence", agreed: true, sentAt: 1766275200000 };
  assert.deepEqual(readDraft(saved, "homeowner"), saved);
  // Saved bit by bit, as the screen saves each change.
  assert.deepEqual(readDraft({ rating: 2 }, "contractor"), { ...blank(4), rating: 2 });
  assert.deepEqual(readDraft({ scores: [0, 3] }, "contractor"), { ...blank(4), scores: [0, 3, 0, 0] });
});

test("readDraft leaves out what was saved in another shape", () => {
  const odd = { rating: 9, scores: "5,5,5,5,5", text: 42, agreed: "yes", sentAt: "now" };
  assert.deepEqual(readDraft(odd, "homeowner"), blank(5));
  assert.deepEqual(readDraft({ rating: 3.5, scores: [6, -1, 2.5, "4", 4, 5] }, "homeowner"), { ...blank(5), scores: [0, 0, 0, 0, 4] });
  assert.deepEqual(readDraft({ scores: [1, 2, 3, 4, 5] }, "contractor").scores, [1, 2, 3, 4]);
  assert.deepEqual(readDraft("a string", "homeowner"), blank(5));
  assert.deepEqual(readDraft([1, 2], "contractor"), blank(4));
  assert.equal(readDraft({ text: "x".repeat(TEXT_MAX + 10) }, "homeowner").text.length, TEXT_MAX);
  assert.equal(readDraft({ sentAt: Number.NaN }, "homeowner").sentAt, null);
});

test("draftErrors gives the website's messages, in the order of the form, and the Terms last", () => {
  const errors = draftErrors(blank(5), "homeowner");
  assert.deepEqual(Object.keys(errors), ["rating", "scores", "text", "agreed"]);
  assert.equal(errors.rating, copy.reviews.errors.rating);
  assert.equal(errors.scores, copy.reviews.errors.scores);
  assert.equal(errors.text, copy.reviews.errors.text);
  assert.equal(errors.agreed, "Agree to the Terms to send your review.");
  assert.equal(errors.agreed, writeCopy.agreeError);
});

test("draftErrors asks contractors to rate the four areas of a client", () => {
  const errors = draftErrors({ ...complete("contractor"), scores: [4, 0, 5, 4] }, "contractor");
  assert.deepEqual(errors, { scores: copy.liveReviews.clientScoresError });
  // Five scores are one too many for a client.
  assert.deepEqual(draftErrors({ ...complete("contractor"), scores: [4, 4, 4, 4, 4] }, "contractor"), { scores: copy.liveReviews.clientScoresError });
});

test("draftErrors passes a complete draft", () => {
  assert.deepEqual(draftErrors(complete("homeowner"), "homeowner"), {});
  assert.deepEqual(draftErrors(complete("contractor"), "contractor"), {});
});

test("draftErrors wants at least 20 characters besides spaces", () => {
  assert.deepEqual(draftErrors(complete("homeowner", { text: "Good job, thank you" }), "homeowner"), { text: copy.reviews.errors.text });
  assert.deepEqual(draftErrors(complete("homeowner", { text: `   ${"a".repeat(19)}   ` }), "homeowner"), { text: copy.reviews.errors.text });
  assert.deepEqual(draftErrors(complete("homeowner", { text: "a".repeat(20) }), "homeowner"), {});
});

test("draftErrors refuses contact details, links and abusive words with the text check's messages", () => {
  const withText = (text) => draftErrors(complete("homeowner", { text }), "homeowner");
  assert.deepEqual(withText("Great crew. Call me at 416-555-0199 for details."), { text: copy.reviews.errors.contact });
  assert.deepEqual(withText("Great crew, see the photos at example.ca for yourself."), { text: copy.reviews.errors.link });
  assert.deepEqual(withText("The site manager was a complete ASSHOLE to us."), { text: copy.reviews.errors.language });
  // Too short is said first: the text check looks at a text of the right length.
  assert.deepEqual(withText("416-555-0199"), { text: copy.reviews.errors.text });
  // Ordinary text that looks a little like contact details is accepted.
  assert.deepEqual(withText("Finished in 3 weeks, within the $12,000 budget, with 3/4 inch boards."), {});
});

test("draftErrors wants the Terms agreed to", () => {
  assert.deepEqual(draftErrors(complete("homeowner", { agreed: false }), "homeowner"), { agreed: writeCopy.agreeError });
});

test("the write screen's own text", () => {
  assert.equal(`${writeCopy.agreeBefore}${copy.auth.terms}${writeCopy.agreeAfter}`, "I agree to the Terms, including the rules for reviews.");
  assert.equal(writeCopy.agree, "I agree to the Terms, including the rules for reviews.");
  assert.equal(writeCopy.unsent, "Your review may not have reached us. Check it and send it again.");
  assert.equal(writeCopy.slow, "This is taking longer than usual. Keep the app open: we will tell you when your review is through, or if you need to send it again.");
  assert.equal(writeCopy.count(0), "0/2000");
  assert.equal(writeCopy.count(57), "57/2000");
  assert.equal(writeCopy.countLabel(57), "57 of 2000 characters");
});

test("the line on where a homeowner's review appears does without a name staff left out", () => {
  // A display name is a first name and an initial, often with its full stop ("Alex C."): not doubled.
  assert.equal(writeCopy.publicNote("Maple & Oak", "Alex C."), "Your review will appear on Maple & Oak's profile as Alex C.");
  assert.equal(writeCopy.publicNote("Test Builders", "Jane D"), "Your review will appear on Test Builders's profile as Jane D.");
  assert.equal(writeCopy.publicNote("  Test Builders ", " Jane D "), "Your review will appear on Test Builders's profile as Jane D.");
  assert.equal(writeCopy.publicNote("", "Jane D"), "Your review will appear on the contractor's profile as Jane D.");
  assert.equal(writeCopy.publicNote(42, "Jane D"), "Your review will appear on the contractor's profile as Jane D.");
  assert.equal(writeCopy.publicNote("Test Builders", undefined), "Your review will appear on Test Builders's profile.");
  assert.equal(writeCopy.publicNote(" ", { first: "Jane" }), "Your review will appear on the contractor's profile.");
});

test("sendFailedText says whether trying again can help", () => {
  assert.equal(sendFailedText({ code: "permission-denied" }), copy.liveReviews.refused);
  assert.equal(sendFailedText({ code: "invalid-argument" }), copy.liveReviews.refused);
  assert.equal(sendFailedText({ code: "unavailable" }), copy.errors.sendFailed);
  assert.equal(sendFailedText(new Error("offline")), copy.errors.sendFailed);
  assert.equal(sendFailedText(undefined), copy.errors.sendFailed);
});

test("spentDraftJobs finds the drafts whose review a load shows as stored", () => {
  const saved = { a: { text: "x" }, b: { text: "y" }, c: { text: "z" } };
  const items = [item("a", NOW - DAY, { rating: 5 }), item("b"), item("c"), item("d", NOW - DAY, { rating: 4 })];
  for (const status of ["idle", "loading", "ready", "error"]) assert.deepEqual(spentDraftJobs(saved, { status, items }, NOW), ["a"], status);
  assert.deepEqual(spentDraftJobs({}, { status: "ready", items }, NOW), []);
  // A job id is any text staff typed: "constructor" is not a draft just because objects have one.
  assert.deepEqual(spentDraftJobs({}, { status: "ready", items: [item("constructor", NOW - DAY, { rating: 5 })] }, NOW), []);
});

test("spentDraftJobs drops the drafts of jobs a load no longer lists, or shows closed for a day", () => {
  const items = [
    item("open"),
    item("closed-hours", NOW - 14 * DAY - 2 * HOUR),
    item("closed-days", NOW - 17 * DAY),
    item("upcoming", NOW + DAY),
  ];
  const saved = Object.fromEntries(["open", "closed-hours", "closed-days", "upcoming", "gone"].map((id) => [id, { text: id }]));
  assert.deepEqual(spentDraftJobs(saved, { status: "ready", items }, NOW).sort(), ["closed-days", "gone"]);
  // Only by a load that came back: before (idle, loading) or after one fails, the list is an older one, or none yet.
  for (const status of ["idle", "loading", "error"]) {
    assert.deepEqual(spentDraftJobs(saved, { status, items }, NOW), [], status);
    assert.deepEqual(spentDraftJobs(saved, { status, items: [] }, NOW), [], status);
  }
  // A form can be sent past the deadline by this device's clock, and the server
  // decides (see WriteReviewScreen): its draft is kept for DRAFT_GRACE more.
  assert.equal(DRAFT_GRACE, DAY);
  const closesNow = NOW - 14 * DAY; // completed then, its review period ends now
  assert.deepEqual(spentDraftJobs({ x: {} }, { status: "ready", items: [item("x", closesNow - DRAFT_GRACE + 1)] }, NOW), []);
  assert.deepEqual(spentDraftJobs({ x: {} }, { status: "ready", items: [item("x", closesNow - DRAFT_GRACE)] }, NOW), ["x"]);
  // A job listed without a completion time (staff took it back, say) has no
  // review period yet, let alone one that is over: its draft is kept.
  assert.deepEqual(spentDraftJobs({ x: {} }, { status: "ready", items: [item("x", null)] }, NOW), []);
});

test("a review a send stored counts as written until a load shows it, also after a reload fails", () => {
  const ready = { status: "ready", uid: "u1", isContractor: false, items: [item("a"), item("b", NOW - 3 * DAY)], loadedAt: NOW, stored: [] };
  assert.equal(reviewStored(ready, "a"), false);
  assert.equal(reviewsToWrite(ready, NOW), 2);
  const sent = markStored(ready, "a");
  assert.deepEqual(sent.stored, ["a"]);
  assert.equal(sent.items, ready.items);
  assert.equal(reviewStored(sent, "a"), true);
  assert.equal(reviewStored(sent, "b"), false);
  assert.equal(reviewsToWrite(sent, NOW), 1);
  assert.equal(markStored(sent, "a"), sent);
  // The store keeps its jobs, and this, while a reload is on its way and after it fails.
  for (const status of ["loading", "error"]) {
    assert.equal(reviewStored({ ...sent, status }, "a"), true);
    assert.equal(reviewsToWrite({ ...sent, status }, NOW), 1);
  }
  // A load that comes back shows the review itself.
  const loaded = { ...ready, items: [item("a", NOW - 2 * DAY, { rating: 4 }), item("b", NOW - 3 * DAY)] };
  assert.equal(reviewStored(loaded, "a"), true);
  assert.equal(reviewsToWrite(loaded, NOW), 1);
  // A job no longer listed is not stored by this account.
  assert.equal(reviewStored(loaded, "gone"), false);
});

// Handlers for reportSend that write down what they are told.
function reporter(stillHere = () => true) {
  const events = [];
  return {
    events,
    handlers: {
      stillHere,
      stored: (published, late) => events.push(["stored", published, late]),
      failed: (error) => events.push(["failed", error]),
      slow: () => events.push(["slow"]),
    },
  };
}

test("a review was sent and may not have arrived: its draft says when, and it is not on its way", () => {
  const items = ["sent", "on its way", "written", "refused", "constructor", "nothing yet"].map((id) => item(id));
  const drafts = {
    sent: { rating: 5, sentAt: NOW },
    "on its way": { rating: 4, sentAt: NOW },
    written: { rating: 3 },
    refused: { rating: 2, sentAt: null },
    "no longer listed": { rating: 1, sentAt: NOW },
  };
  assert.deepEqual(unsentJobs(items, drafts, ["on its way"]), ["sent"]);
  assert.deepEqual(unsentJobs(items, drafts, []), ["sent", "on its way"]);
  assert.deepEqual([unsentJobs(items, {}, []), unsentJobs([], drafts, [])], [[], []]);
});

test("reportSend reports a send that ends in time", async () => {
  const one = fakeSend();
  const first = reporter();
  const done = reportSend(one.send, first.handlers, 1000);
  one.resolve(true);
  assert.equal(await done, true);
  assert.deepEqual(first.events, [["stored", true, false]]);

  const two = fakeSend();
  const second = reporter();
  const refused = Object.assign(new Error("refused"), { code: "permission-denied" });
  const failing = reportSend(two.send, second.handlers, 1000);
  two.reject(refused);
  assert.equal(await failing, false);
  assert.deepEqual(second.events, [["failed", refused]]);
});

test("reportSend reports a send that ends after the screen stopped waiting as one that ends in time", async () => {
  const one = fakeSend();
  const first = reporter();
  assert.equal(await reportSend(one.send, first.handlers, 20), false);
  assert.deepEqual(first.events, [["slow"]]);
  one.resolve(false);
  await delay(0);
  assert.deepEqual(first.events, [["slow"], ["stored", false, true]]);

  const two = fakeSend();
  const second = reporter();
  const refused = Object.assign(new Error("refused"), { code: "permission-denied" });
  assert.equal(await reportSend(two.send, second.handlers, 20), false);
  two.reject(refused);
  await delay(0);
  assert.deepEqual(second.events, [["slow"], ["failed", refused]]);
});

test("reportSend tells only the account that sent", async () => {
  let signedIn = "u1";
  const one = fakeSend();
  const first = reporter(() => signedIn === "u1");
  const done = reportSend(one.send, first.handlers, 1000);
  signedIn = "u2";
  one.resolve(true);
  assert.equal(await done, true);

  signedIn = "u1";
  const two = fakeSend();
  const late = reportSend(two.send, first.handlers, 20);
  assert.equal(await late, false);
  signedIn = "u2";
  two.resolve(true);
  await delay(0);
  assert.deepEqual(first.events, [["slow"]]);
});

test("the Terms check box's actions for VoiceOver and TalkBack", () => {
  const terms = { name: "terms", label: "Open the Terms" };
  // iOS lists every action by name in VoiceOver's Actions, and its double tap
  // calls onAccessibilityTap, never an "activate" action.
  assert.deepEqual(agreeActions("ios"), [terms]);
  // TalkBack's double tap is the "activate" action, handled by onAccessibilityAction.
  assert.deepEqual(agreeActions("android"), [{ name: "activate" }, terms]);
  assert.deepEqual(agreeActions("web"), [terms]);
  assert.equal(terms.label, writeCopy.openTerms);
});

test("waitForSend gives the review stored in time, and counts itself as waiting meanwhile", async () => {
  const { send, resolve } = fakeSend();
  const waiting = waitForSend(send, 1000);
  assert.equal(send.waiting, 1);
  resolve(true);
  assert.deepEqual(await waiting, { stored: true, published: true });
  assert.equal(send.waiting, 0);

  const second = fakeSend();
  const sent = waitForSend(second.send, 1000);
  second.resolve(false);
  assert.deepEqual(await sent, { stored: true, published: false });
});

test("waitForSend stops waiting after the limit; the send goes on", async () => {
  const { send, resolve } = fakeSend();
  const started = Date.now();
  assert.deepEqual(await waitForSend(send, 50), { stored: false });
  assert.ok(Date.now() - started >= 45);
  assert.equal(send.waiting, 0);
  resolve(true);
  assert.equal(await send.promise, true);
});

test("waitForSend fails with the send's error", async () => {
  const { send, reject } = fakeSend();
  const waiting = waitForSend(send, 1000);
  const error = Object.assign(new Error("refused"), { code: "permission-denied" });
  reject(error);
  await assert.rejects(waiting, (thrown) => thrown === error);
  assert.equal(send.waiting, 0);
});

test("a late send's result is reported once it comes", async () => {
  const stored = [];
  const failed = [];
  const one = fakeSend();
  watchLateSend(one.send, { stillHere: () => true, stored: (published) => stored.push(published), failed: (error) => failed.push(error) });
  // Watched once, however often the screen stops waiting for it.
  watchLateSend(one.send, { stillHere: () => true, stored: (published) => stored.push(published), failed: (error) => failed.push(error) });
  assert.equal(one.send.late, true);
  one.resolve(true);
  await delay(0);
  assert.deepEqual(stored, [true]);

  const two = fakeSend();
  watchLateSend(two.send, { stillHere: () => true, stored: (published) => stored.push(published), failed: (error) => failed.push(error) });
  const error = Object.assign(new Error("offline"), { code: "unavailable" });
  two.reject(error);
  await delay(0);
  assert.deepEqual(failed, [error]);
  assert.deepEqual(stored, [true]);
});

test("a late send's result is left to a screen waiting for it again", async () => {
  const reported = [];
  const { send, resolve } = fakeSend();
  watchLateSend(send, { stillHere: () => true, stored: () => reported.push("stored"), failed: () => reported.push("failed") });
  // Send pressed again: the screen waits for the same send, and reports it itself.
  const again = waitForSend(send, 1000);
  resolve(false);
  assert.deepEqual(await again, { stored: true, published: false });
  await delay(0);
  assert.deepEqual(reported, []);

  const other = fakeSend();
  watchLateSend(other.send, { stillHere: () => true, stored: () => reported.push("stored"), failed: () => reported.push("failed") });
  const waiting = waitForSend(other.send, 1000);
  other.reject(new Error("offline"));
  await assert.rejects(waiting);
  await delay(0);
  assert.deepEqual(reported, []);
});

test("a late send's result is not reported to another account", async () => {
  const reported = [];
  let signedIn = "u1";
  const one = fakeSend();
  watchLateSend(one.send, { stillHere: () => signedIn === "u1", stored: () => reported.push("stored"), failed: () => reported.push("failed") });
  const two = fakeSend();
  watchLateSend(two.send, { stillHere: () => signedIn === "u1", stored: () => reported.push("stored"), failed: () => reported.push("failed") });
  signedIn = "u2";
  one.resolve(true);
  two.reject(new Error("offline"));
  await delay(0);
  assert.deepEqual(reported, []);
});
