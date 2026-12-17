// Pure review logic: `node --test test/*.test.js`.

import test from "node:test";
import assert from "node:assert/strict";

import {
  REVIEW_DAYS, LIST_MARGIN_MS, toMillis, reviewDeadline, reviewId, otherSide,
  roleIn, jobStage, validateReview, summarize, listTime,
} from "../src/reviews.js";

const DAY = 86400000;
const now = Date.UTC(2026, 11, 17, 12);
const completed = now - 3 * DAY;
const job = { homeownerUid: "h1", contractorUid: "c1", completedAt: { toMillis: () => completed } };
const deadline = completed + REVIEW_DAYS * DAY;
const mine = { rating: 5 };
const none = { state: "none" };
const text = "x".repeat(20);

test("toMillis accepts timestamps, dates and finite numbers only", () => {
  assert.equal(toMillis({ toMillis: () => 7 }), 7);
  assert.equal(toMillis(new Date(9)), 9);
  assert.equal(toMillis(11), 11);
  for (const bad of ["2026-12-01", NaN, Infinity, null, undefined, {}, new Date("x")]) {
    assert.equal(toMillis(bad), null);
  }
});

test("reviewDeadline is completedAt plus 14 days, or null", () => {
  assert.equal(reviewDeadline(job), completed + 14 * DAY);
  assert.equal(reviewDeadline({ completedAt: "2026-12-01" }), null);
  assert.equal(reviewDeadline({}), null);
  assert.equal(reviewDeadline({ completedAt: NaN }), null);
});

test("jobStage without an own review", () => {
  const stage = (t, j = job) => jobStage({ job: j, own: null, other: none, now: t });
  assert.equal(stage(now), "write");
  assert.equal(stage(completed - 60000), "upcoming");
  assert.equal(stage(completed), "write");
  assert.equal(stage(deadline - 1), "write");
  assert.equal(stage(deadline), "closed");
  assert.equal(stage(now, { completedAt: "2026-12-01" }), "upcoming");
});

test("jobStage with an own review", () => {
  const stage = (other, t) => jobStage({ job, own: mine, other, now: t });
  assert.equal(stage({ state: "visible" }, now), "published");
  assert.equal(stage(none, now), "sent");
  assert.equal(stage({ state: "hidden" }, now), "sent");
  assert.equal(stage(none, deadline), "published");
  assert.equal(stage({ state: "hidden" }, deadline + DAY), "published");
});

test("validateReview", () => {
  const ok = { rating: 4, scores: [1, 2, 3, 4, 5], text };
  assert.deepEqual(validateReview(ok, "homeowner"), {});
  assert.deepEqual(validateReview({ ...ok, rating: 0 }, "homeowner"), { rating: true });
  assert.deepEqual(validateReview({ ...ok, scores: [4, 4, 4, 4] }, "homeowner"), { scores: true });
  assert.deepEqual(validateReview({ ...ok, scores: [4, 4, 0, 4, 4] }, "homeowner"), { scores: true });
  assert.deepEqual(validateReview({ ...ok, scores: [4, 4.5, 4, 4, 4] }, "homeowner"), { scores: true });
  assert.deepEqual(validateReview({ ...ok, scores: [1, 5, 3, 2] }, "contractor"), {});
  assert.deepEqual(validateReview({ ...ok, text: ` ${"x".repeat(19)} ` }, "homeowner"), { text: true });
  assert.deepEqual(validateReview({ ...ok, text: "x".repeat(2000) }, "homeowner"), {});
  assert.deepEqual(validateReview({ ...ok, text: "x".repeat(2001) }, "homeowner"), { text: true });
  assert.deepEqual(validateReview({}, "contractor"), { rating: true, scores: true, text: true });
});

test("summarize", () => {
  assert.equal(summarize([], 5), null);
  const reviews = [
    { rating: 4, scores: [4, 4, 4, 4, 4] },
    { rating: 5, scores: [5, 5, 5, 5, 3] },
  ];
  assert.deepEqual(summarize(reviews, 5), { count: 2, rating: 4.5, scores: [4.5, 4.5, 4.5, 4.5, 3.5] });
});

test("roles, ids and the list margin", () => {
  assert.equal(roleIn(job, "h1"), "homeowner");
  assert.equal(roleIn(job, "c1"), "contractor");
  assert.equal(roleIn(job, "zz"), null);
  assert.equal(reviewId("j1", "homeowner"), "j1_homeowner");
  assert.equal(otherSide("homeowner"), "contractor");
  assert.equal(otherSide("contractor"), "homeowner");
  assert.equal(listTime(now), now - LIST_MARGIN_MS);
});
