// Two-way reviews, from Account → Reviews: every stage, writing and publishing a
// pair of reviews, a contractor's profile, Report, Block, a send and a reload
// without a connection, a switch of accounts while the reviews load, deleting
// an account, and How it works. A group of the browser check: see run.cjs.
"use strict";

const assert = require("node:assert/strict");
const { Timestamp } = require("firebase/firestore/lite");
const { colors } = require("../../src/colors.js");
const { BLOCKED_KEY, blockNotice, deletionRequest, moderationCopy, reportMessage } = require("../../src/moderation.js");
const { draftsKey, writeCopy } = require("../../src/review-writing.js");
const { LOAD_TIMEOUT } = require("../../src/reviews-data.js");
const { copy } = require("../../src/web/content.js");
const { reviewDocument } = require("../../src/web/reviews.js");
const { accountExists, all, BUSINESS, completedOf, deadlineOf, drafts, jobPlan, MINUTE, signedInAgo, stored, texts, titleOf } = require("./data.cjs");
const {
  accountOf, accountRow, appHolds, awayAndBack, bodyOf, card, close, day, dialog, filled, fillReview, forReviews, fromStorage, groupsShown, isAtTheTop, lines,
  looksLikeABar, onScreen, openAccount, openPart, openReviews, pageShows, readsSettled, reportButtons, sendReview, shown, signIn, signOut, toast, toAuth,
  toFirestore, toTop, until, withBadge, writeButton,
} = require("./page.cjs");

const live = copy.liveReviews;
const errors = copy.reviews.errors;
// The heading and the button on Profile (src/screens/profile.js).
const DELETE_ACCOUNT = "Delete account";
// The count of the reviews to write, on the Account tab.
const counted = (page, n) => page.getByRole("tab", { name: withBadge(copy.nav.account, n), exact: true });

// The fields of a stored review compared with those reviewDocument builds for
// the same send, but for createdAt and visibleFrom, the server's times.
function assertStoredAsBuilt(review, job, role, uid, draft, second) {
  const time = { server: () => "the server's time", at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
  const built = reviewDocument({ job, role, uid, draft, second }, time);
  assert.deepEqual(Object.keys(review).sort(), Object.keys(built).sort(), "the fields reviewDocument builds, no more");
  assert.equal("source" in review, false);
  assert.equal("uid" in review, false);
  for (const key of Object.keys(built)) {
    if (key !== "createdAt" && key !== "visibleFrom") assert.deepEqual(review[key], built[key], key);
  }
  assert.ok(Math.abs(review.createdAt.toMillis() - Date.now()) < MINUTE, "createdAt is the time of the send");
}

// What VoiceOver reads after the name of a text field (its accessibilityHint, which the
// web build does not pass on), and the colour of its border.
const fieldTells = (page, label) =>
  page.getByRole("textbox", { name: label, exact: true }).evaluate((field) => ({
    hint: __given(field).accessibilityHint,
    border: `#${getComputedStyle(field).borderColor.match(/\d+/g).map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`,
  }));

module.exports = {
  people: ["homeowner", "contractor", "second", "leaving"],
  jobs: jobPlan,
  steps: [
    ["homeowner sees every stage", async ({ page, people, shot }) => {
      await signIn(page, people.homeowner);
      // Two reviews to write: on the row that opens Reviews and on the Account tab, which
      // says so in words and draws the number.
      await accountRow(page, withBadge(copy.account.reviews, 2)).waitFor();
      await counted(page, 2).getByText("2", { exact: true }).waitFor();
      await openReviews(page);
      assert.deepEqual(await groupsShown(page), [
        [copy.reviews.waitingTitle, ["job-write", "job-hidden"]],
        [live.sentTitle, ["job-sent"]],
        [copy.reviews.publishedTitle, ["job-published"]],
        [live.closedTitle, ["job-closed"]],
        [live.upcomingTitle, ["job-upcoming"]],
      ]);
      // Each stage's line, with the dates this phone shows.
      const expected = [
        live.deadline(await day(page, deadlineOf("job-write"))),
        live.theyWroteHidden(BUSINESS, await day(page, deadlineOf("job-hidden"))),
        live.sent(BUSINESS, await day(page, deadlineOf("job-sent"))),
        live.onProfile,
        live.closed(await day(page, deadlineOf("job-closed"))),
        live.upcoming(await day(page, completedOf("job-upcoming"))),
      ];
      const listed = await lines(page);
      for (const line of expected) assert.ok(listed.includes(line), `shows "${line}"`);
      // The published pair: both reviews; the contractor's review of the homeowner can be reported, the homeowner's own cannot.
      const pair = card(page, "job-published");
      for (const text of [texts.pairHomeowner, texts.pairContractor]) await pair.getByText(text, { exact: true }).waitFor();
      assert.equal(await reportButtons(pair).count(), 1);
      await pair.getByRole("button", { name: moderationCopy.reportLabel(BUSINESS), exact: true }).waitFor();
      await shot("stages-write");
      for (const title of [live.sentTitle, copy.reviews.publishedTitle, live.closedTitle]) {
        await toTop(page.getByRole("heading", { name: title, exact: true }));
        await shot(`stages-${title.toLowerCase().replace(/\W+/g, "-")}`);
      }
    }],

    ["client rating shows published contractor reviews", async ({ page, shot }) => {
      // Only the published review counts (4 stars); the one still hidden (2 stars) does not.
      const rating = page.getByRole("heading", { name: copy.reviews.clientRating, exact: true });
      await toTop(rating);
      await page.getByRole("img", { name: copy.reviews.outOfFive("4.0"), exact: true }).waitFor();
      assert.ok(await pageShows(page, `${copy.reviews.clientRatingCount(1)} ${live.clientRatingNote}`));
      const scores = [4, 5, 3, 5];
      for (const [index, area] of copy.reviews.clientCategories.entries()) {
        const score = page.locator(`[aria-label="${area}: ${copy.reviews.outOfFive(scores[index].toFixed(1))}"]`);
        assert.equal(await score.count(), 1, area);
        const line = score.locator('[role="progressbar"]');
        assert.equal(await filled(line, 5), scores[index], area);
        await looksLikeABar(line);
        assert.equal(await line.evaluate((part) => __given(part).accessibilityValue), undefined, "its row says it in words");
      }
      await shot("client-rating");
    }],

    ["write: errors for empty form and for a phone number", async ({ page, uid, own, shot }) => {
      await writeButton(page, "job-write").click();
      await page.locator(shown("WriteReview")).getByRole("heading", { name: copy.reviews.write, exact: true }).waitFor();
      assert.deepEqual(await fieldTells(page, copy.reviews.text), { hint: copy.reviews.textHint, border: colors.field });
      await sendReview(page);
      for (const message of [errors.rating, errors.scores, errors.text, writeCopy.agreeError]) await page.getByText(message, { exact: true }).waitFor();
      // A field's error stands where its hint did, is read out in its place, and turns the
      // border red.
      assert.deepEqual(await fieldTells(page, copy.reviews.text), { hint: errors.text, border: colors.danger });
      assert.equal(await page.getByText(copy.reviews.textHint, { exact: true }).count(), 0, "the hint has given way");
      // Each under its field, and the form scrolled to the first.
      await until(() => onScreen(page.getByText(errors.rating, { exact: true })), { what: "the first error on the screen" });
      await page.waitForTimeout(300);
      await shot("write-empty");
      await fillReview(page, "homeowner", { ...drafts.homeowner, text: texts.phone });
      await sendReview(page);
      await page.getByText(errors.contact, { exact: true }).waitFor();
      for (const message of [errors.rating, errors.scores, writeCopy.agreeError]) assert.equal(await page.getByText(message, { exact: true }).count(), 0, message);
      await until(() => onScreen(page.getByText(errors.contact, { exact: true })), { what: "the error on the screen" });
      await page.waitForTimeout(300);
      await shot("write-phone");
      assert.equal(await stored("reviews", own("job-write_homeowner")), null, "nothing stored");
      // Kept on the phone while it is written.
      assert.equal((await fromStorage(page, draftsKey(uid.homeowner)))?.[own("job-write")]?.text, texts.phone);
    }],

    ["homeowner first review waits", async ({ page, uid, jobs, own, shot }) => {
      await page.getByRole("textbox", { name: copy.reviews.text, exact: true }).fill(texts.homeowner);
      await sendReview(page);
      await toast(page, live.sentToast);
      await page.getByRole("heading", { name: live.sentTitle, exact: true }).waitFor();
      const groups = Object.fromEntries(await groupsShown(page));
      assert.deepEqual(groups[live.sentTitle], ["job-write", "job-sent"]);
      assert.deepEqual(groups[copy.reviews.waitingTitle], ["job-hidden"]);
      await card(page, "job-write").getByText(live.sent(BUSINESS, await day(page, deadlineOf("job-write"))), { exact: true }).waitFor();
      await counted(page, 1).waitFor();
      await isAtTheTop(page, card(page, "job-write"));
      await shot("first-review-waits");
      // Stored as the website stores it: hidden until the end of the review period.
      const review = await stored("reviews", own("job-write_homeowner"));
      assertStoredAsBuilt(review, jobs[own("job-write")], "homeowner", uid.homeowner, drafts.homeowner, false);
      assert.equal("paired" in review, false);
      assert.equal(review.visibleFrom.toMillis(), deadlineOf("job-write"));
      assert.equal(review.text, texts.homeowner);
      // The draft is gone from the phone.
      assert.equal((await fromStorage(page, draftsKey(uid.homeowner)))?.[own("job-write")], undefined);
    }],

    ["contractor second review publishes the pair", async ({ page, people, uid, jobs, own, shot }) => {
      await signOut(page);
      await signIn(page, people.contractor);
      await openReviews(page);
      await page.getByRole("button", { name: live.yourProfile, exact: true }).waitFor();
      // The homeowner's review is in, and hidden from the contractor until theirs is sent.
      await card(page, "job-write").getByText(live.theyWroteHidden(people.homeowner.display, await day(page, deadlineOf("job-write"))), { exact: true }).waitFor();
      assert.equal(await pageShows(page, texts.homeowner), false);
      await toTop(card(page, "job-write"));
      await shot("contractor-before");
      await writeButton(page, "job-write").click();
      await fillReview(page, "contractor", drafts.contractor);
      await shot("contractor-form");
      await sendReview(page);
      await toast(page, copy.reviews.published);
      await page.getByRole("heading", { name: copy.reviews.publishedTitle, exact: true }).waitFor();
      const groups = Object.fromEntries(await groupsShown(page));
      assert.ok(groups[copy.reviews.publishedTitle].includes("job-write"));
      const pair = card(page, "job-write");
      for (const text of [copy.reviews.youWrote, copy.reviews.theyWrote(people.homeowner.display), texts.contractor, texts.homeowner]) {
        await pair.getByText(text, { exact: true }).waitFor();
      }
      await isAtTheTop(page, pair);
      await shot("pair-published");
      // Both visible now: the homeowner's published with the paired marker, the contractor's from its send.
      const first = await stored("reviews", own("job-write_homeowner"));
      const second = await stored("reviews", own("job-write_contractor"));
      assert.equal(first.paired, true);
      assert.ok(first.visibleFrom.toMillis() <= Date.now() + 5000 && first.visibleFrom.toMillis() < deadlineOf("job-write"), "published now");
      assertStoredAsBuilt(second, jobs[own("job-write")], "contractor", uid.contractor, drafts.contractor, true);
      assert.equal("paired" in second, false);
      assert.equal(second.visibleFrom.toMillis(), second.createdAt.toMillis(), "visible from the send");
    }],

    ["profile lists the published review", async ({ page, people, shot }) => {
      await page.getByRole("button", { name: live.yourProfile, exact: true }).click();
      await page.locator(shown("Contractor")).getByRole("heading", { name: BUSINESS, exact: true }).waitFor();
      await page.getByText(live.reviewCount(3), { exact: true }).waitFor({ timeout: 25000 });
      // Newest first: the review just published, the published pair's, and the one public since its period ended; not the one still hidden.
      const listed = await lines(page);
      const order = [texts.homeowner, texts.pairHomeowner, texts.secondOld].map((text) => listed.indexOf(text));
      assert.ok(order.every((index, n) => index >= 0 && (n === 0 || index > order[n - 1])), `listed newest first: ${order}`);
      for (const text of [texts.sent, texts.contractor, texts.pairContractor]) assert.ok(!listed.includes(text), `not listed: ${text}`);
      assert.ok(listed.some((line) => line.startsWith(people.homeowner.display) && line.includes(copy.services.kitchen)), "the author's display name and the service");
      await shot("profile-top");
      const heading = page.getByRole("heading", { name: live.reviewsTitle, exact: true });
      const button = page.getByTestId("fixed-button").getByRole("button", { name: live.request, exact: true });
      assert.equal((await button.boundingBox()).x, (await heading.boundingBox()).x, "the button at the foot begins where the page does");
      await toTop(heading);
      await shot("profile-reviews");
    }],

    ["report opens Contact prefilled", async ({ page, people, own, shot }) => {
      await signOut(page);
      await signIn(page, people.homeowner);
      await openReviews(page);
      // The pair is published for the homeowner too.
      const groups = Object.fromEntries(await groupsShown(page));
      assert.ok(groups[copy.reviews.publishedTitle].includes("job-write"));
      await card(page, "job-write").getByText(texts.contractor, { exact: true }).waitFor();
      const message = page.getByRole("textbox", { name: copy.contact.message, exact: true });
      // On a job's card, Report names the other side's review: here the
      // contractor's review of the homeowner, which only the two of them see.
      await card(page, "job-published").getByRole("button", { name: moderationCopy.reportLabel(BUSINESS), exact: true }).click();
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.reportReview, exact: true }).click();
      await message.waitFor();
      assert.equal(await message.inputValue(), reportMessage(own("job-published_contractor")));
      await close(page).click();
      // On the contractor's profile, Report only on the review the homeowner did not write.
      await card(page, "job-write").getByRole("link", { name: BUSINESS, exact: true }).click();
      await page.getByText(live.reviewCount(3), { exact: true }).waitFor({ timeout: 25000 });
      assert.equal(await reportButtons(page).count(), 1);
      await toTop(page.getByRole("heading", { name: live.reviewsTitle, exact: true }));
      await shot("profile-as-author");
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click();
      const choices = dialog(page, moderationCopy.title);
      await choices.waitFor();
      assert.deepEqual(await choices.getByRole("button").allInnerTexts(), [moderationCopy.reportReview, moderationCopy.blockPerson, "Cancel"]);
      await shot("report-or-block");
      await choices.getByRole("button", { name: moderationCopy.reportReview, exact: true }).click();
      await message.waitFor();
      assert.equal(await message.inputValue(), reportMessage(own("job-second-old_homeowner")));
      assert.equal(await page.getByRole("textbox", { name: copy.contact.name, exact: true }).inputValue(), people.homeowner.name);
      assert.equal(await page.getByRole("textbox", { name: copy.contact.email, exact: true }).inputValue(), people.homeowner.email);
      await shot("contact-prefilled");
    }],

    ["block hides and unblock restores", async ({ page, people, uid, own, shot }) => {
      await close(page).click();
      const count = page.getByText(live.reviewCount(3), { exact: true });
      await count.waitFor();
      const average = await page.getByRole("img", { name: / out of 5$/ }).first().getAttribute("aria-label");
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click();
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.blockPerson, exact: true }).click();
      const question = dialog(page, moderationCopy.blockTitle(people.second.display));
      await question.getByText(moderationCopy.blockText, { exact: true }).waitFor();
      await shot("block-question");
      await question.getByRole("button", { name: moderationCopy.block, exact: true }).click();
      await toast(page, moderationCopy.blockedToast);
      await page.getByText(moderationCopy.hidden, { exact: true }).waitFor();
      assert.equal(await pageShows(page, texts.secondOld), false, "the review is hidden");
      // The profile's figures still count it: they are the same for everyone.
      await count.waitFor();
      assert.equal(await page.getByRole("img", { name: / out of 5$/ }).first().getAttribute("aria-label"), average);
      await toTop(page.getByRole("heading", { name: live.reviewsTitle, exact: true }));
      await shot("blocked-on-profile");
      await toTop(page.locator(shown("Contractor")).getByRole("heading", { name: BUSINESS, exact: true }));
      await shot("blocked-profile-figures");
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), [uid.second]);
      // Staff are told who blocked whom.
      const notice = blockNotice({ uid: uid.homeowner, authorUid: uid.second, reviewId: own("job-second-old_homeowner") });
      await until(async () => (await all("contactMessages")).some((item) => item.message === notice), { what: "the block notice" });
      const sent = (await all("contactMessages")).find((item) => item.message === notice);
      assert.deepEqual({ ...sent, createdAt: typeof sent.createdAt?.toMillis }, { name: people.homeowner.name, email: people.homeowner.email, message: notice, source: "app", uid: uid.homeowner, createdAt: "function" });
      // On a job's card in Reviews: blocking the contractor from their
      // review of the homeowner hides it, and its Report, on each card that has
      // one of their reviews.
      await openReviews(page);
      const pair = card(page, "job-published");
      await pair.getByRole("button", { name: moderationCopy.reportLabel(BUSINESS), exact: true }).click();
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.blockPerson, exact: true }).click();
      await dialog(page, moderationCopy.blockTitle(BUSINESS)).getByRole("button", { name: moderationCopy.block, exact: true }).click();
      await toast(page, moderationCopy.blockedToast);
      await pair.getByText(moderationCopy.hidden, { exact: true }).waitFor();
      assert.equal(await reportButtons(pair).count(), 0);
      for (const text of [texts.pairContractor, texts.contractor]) assert.equal(await pageShows(page, text), false, `hidden: ${text}`);
      assert.equal(await page.getByText(moderationCopy.hidden, { exact: true }).count(), 2, "on the cards of job-published and job-write");
      await toTop(pair);
      await shot("blocked-on-card");
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), [uid.second, uid.contractor]);
      const cardNotice = blockNotice({ uid: uid.homeowner, authorUid: uid.contractor, reviewId: own("job-published_contractor") });
      await until(async () => (await all("contactMessages")).some((item) => item.message === cardNotice), { what: "the block notice from the card" });
      // Account → Blocked people → Unblock all.
      await openAccount(page);
      const blocked = page.getByRole("heading", { name: moderationCopy.blockedPeople(2), exact: true });
      await toTop(blocked);
      await shot("blocked-people");
      await page.getByRole("button", { name: moderationCopy.unblockAll, exact: true }).click();
      const unblock = dialog(page, moderationCopy.unblockTitle);
      await unblock.getByText(moderationCopy.unblockText, { exact: true }).waitFor();
      await unblock.getByRole("button", { name: moderationCopy.unblockAll, exact: true }).click();
      await toast(page, moderationCopy.unblockedToast);
      await blocked.waitFor({ state: "detached" });
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), []);
      // The reviews are back: on the cards, then on the profile.
      await openReviews(page);
      await card(page, "job-published").getByText(texts.pairContractor, { exact: true }).waitFor();
      await card(page, "job-write").getByText(texts.contractor, { exact: true }).waitFor();
      assert.equal(await pageShows(page, moderationCopy.hidden), false);
      await card(page, "job-write").getByRole("link", { name: BUSINESS, exact: true }).click();
      await page.getByText(texts.secondOld, { exact: true }).waitFor({ timeout: 25000 });
      assert.equal(await pageShows(page, moderationCopy.hidden), false);
      await toTop(page.getByText(texts.secondOld, { exact: true }));
      await shot("unblocked");
    }],

    ["offline send keeps the draft", async ({ page, net, uid, own, shot }) => {
      await openReviews(page);
      await writeButton(page, "job-hidden").click();
      await fillReview(page, "homeowner", drafts.offline);
      net.fail = toFirestore;
      try {
        const started = Date.now();
        await sendReview(page);
        await toast(page, copy.errors.sendFailed);
        const waited = Date.now() - started;
        assert.ok(waited < 5000, `failed at once (${waited} ms)`);
        // Still on the form, with what was written, ready to send again.
        await page.getByRole("button", { name: live.send, exact: true }).waitFor();
        assert.equal(await page.getByRole("textbox", { name: copy.reviews.text, exact: true }).inputValue(), texts.offline);
        await shot("offline-not-sent", { toast: true });
        const kept = (await fromStorage(page, draftsKey(uid.homeowner)))?.[own("job-hidden")];
        assert.equal(kept?.text, texts.offline);
        assert.ok(Number.isFinite(kept?.sentAt), "marked as sent");
        assert.equal(await stored("reviews", own("job-hidden_homeowner")), null, "nothing stored");
      } finally {
        net.fail = null;
      }
      // Reopened, the job's card says the review may not have arrived, and the draft is there.
      await page.reload();
      await openReviews(page);
      const notice = card(page, "job-hidden").getByText(writeCopy.unsent, { exact: true });
      await notice.waitFor();
      await toTop(card(page, "job-hidden"));
      await shot("offline-reopened");
      await writeButton(page, "job-hidden").click();
      const text = page.getByRole("textbox", { name: copy.reviews.text, exact: true });
      await text.waitFor();
      assert.equal(await text.inputValue(), texts.offline);
      const rating = page.getByRole("radiogroup", { name: copy.reviews.overall, exact: true }).getByRole("radio", { name: copy.reviews.stars(drafts.offline.rating), exact: true });
      assert.equal(await rating.getAttribute("aria-checked"), "true", "the rating chosen");
      await shot("offline-draft-kept");
      assert.equal(await stored("reviews", own("job-hidden_homeowner")), null);
      await page.getByRole("button", { name: copy.reviews.cancel, exact: true }).click();
    }],

    ["a reload without a connection keeps the list", async ({ page, net, shot }) => {
      await openReviews(page);
      const listed = await groupsShown(page);
      assert.ok(listed.length > 0, "the jobs are shown");
      net.fail = toFirestore;
      try {
        // Back in the foreground the jobs are loaded again, quietly: that load
        // fails.
        const failed = page.waitForEvent("console", { predicate: (message) => message.text().startsWith("Could not load reviews"), timeout: 15000 });
        await awayAndBack(page);
        await failed;
        await page.waitForTimeout(500);
        // The list stays, with nothing on screen saying it could not be loaded.
        assert.deepEqual(await groupsShown(page), listed);
        assert.equal(await pageShows(page, live.loadFailed), false);
        await counted(page, 1).waitFor();
        await shot("reload-failed-kept");
      } finally {
        net.fail = null;
      }
    }],

    ["switch accounts during a load", async ({ page, net, people, uid, own, shot }) => {
      const homeownerJobs = Object.keys(jobPlan).filter((id) => jobPlan[id].homeowner === "homeowner");
      const theirs = [[copy.reviews.waitingTitle, ["job-second-new"]], [copy.reviews.publishedTitle, ["job-second-old"]]];
      // The second homeowner's Reviews, with their own jobs and count, and nothing of the homeowner's.
      const onlySecond = async () => {
        assert.deepEqual(await groupsShown(page), theirs);
        await card(page, "job-second-old").getByText(live.didNotReview(BUSINESS), { exact: true }).waitFor();
        const homeowners = [...homeownerJobs.map(titleOf), people.homeowner.name, people.homeowner.display, texts.homeowner, texts.contractor, texts.sent, texts.pairHomeowner, texts.pairContractor];
        for (const text of homeowners) assert.equal(await appHolds(page, text), false, `not in the app any more: ${text}`);
        await counted(page, 1).waitFor();
        await openAccount(page);
        await page.getByRole("heading", { name: people.second.name, exact: true }).waitFor();
        await accountRow(page, withBadge(copy.account.reviews, 1)).waitFor();
        await openReviews(page);
      };
      // The homeowner signs in and their Reviews starts loading, the requests
      // of the load that `held` picks waiting on their way. Once `ready()`, the
      // homeowner signs out, and the second homeowner signs in and sees their
      // own jobs. Resolves to when the homeowner began to sign in, before their
      // load began. `name`: a screenshot of the load, if any.
      const switchWhileLoading = async (held, ready, name) => {
        await signOut(page);
        net.hold = (request, url) => forReviews(request, url) && accountOf(request) === uid.homeowner && held(request);
        const began = Date.now();
        try {
          await signIn(page, people.homeowner);
          await openPart(page, "Reviews");
          await page.getByText(live.reviewsLoading, { exact: true }).waitFor();
          await until(ready, { what: "the homeowner's requests, held" });
          // Without waiting for the toast: the requests must go on in time (below).
          if (name) await shot(name, { toast: true });
          await signOut(page);
        } finally {
          net.hold = null;
        }
        await signIn(page, people.second);
        await openReviews(page);
        assert.deepEqual(await groupsShown(page), theirs);
        return began;
      };

      // 1. The last requests of the homeowner's load are held: the reads of
      // each job's reviews, two a job, sent with the homeowner's sign-in. Let
      // go after the switch, they are answered as the homeowner's, and the load
      // comes back with the homeowner's jobs, for an account no longer signed
      // in: it is dropped. In time: a load that takes longer than LOAD_TIMEOUT
      // fails instead (see reviews-data.js).
      const reviewReads = 2 * homeownerJobs.length;
      const began = await switchWhileLoading((request) => bodyOf(request).includes("/documents/reviews/"), () => net.held.length === reviewReads, "switch-loading");
      const requests = net.held.map((handled) => handled.request());
      await net.letGo();
      const answers = await Promise.all(requests.map(async (request) => [bodyOf(request).match(/\/documents\/reviews\/([^"]+)"/)?.[1], (await request.response())?.status()]));
      const answered = Date.now() - began;
      assert.ok(answered < LOAD_TIMEOUT - 1000, `answered within the load's time limit (${answered} ms after the sign-in began)`);
      assert.equal(new Set(answers.map(([id]) => id)).size, reviewReads, "each of the homeowner's reviews read once");
      // All of them, but for the contractor's review of job-hidden, which the
      // rules still hide from the homeowner, and the load reads as hidden.
      assert.deepEqual(answers.filter(([, status]) => status !== 200).map(([id, status]) => `${id}: ${status}`), [`${own("job-hidden_contractor")}: 403`]);
      await readsSettled(net);
      await page.waitForTimeout(500);
      await onlySecond();
      await shot("switch-after-late-load");

      // 2. The first request of the homeowner's load is held. Let go after the
      // switch, it is answered, and the load goes on with the second
      // homeowner's sign-in, which the rules refuse: the load fails, for an
      // account no longer signed in, and that is dropped too.
      await switchWhileLoading(() => true, () => net.held.length > 0);
      net.answers = [];
      try {
        await net.letGo();
        await readsSettled(net);
        await page.waitForTimeout(500);
        const refused = net.answers.filter((response) => forReviews(response.request(), new URL(response.url())) && response.status() === 403 && accountOf(response.request()) === uid.second);
        assert.ok(refused.length > 0, "the homeowner's load went on as the second homeowner, and was refused");
      } finally {
        net.answers = null;
      }
      await onlySecond();
      assert.equal(await pageShows(page, live.loadFailed), false);
      await toTop(card(page, "job-second-old"));
      await shot("switch-after-late-failure");
    }],

    ["delete account sends the request first", async ({ page, net, people, uid, own, shot }) => {
      await signOut(page);
      await signIn(page, people.leaving);
      await openReviews(page);
      // A review being written, kept on the phone under the account.
      await writeButton(page, "job-leaving").click();
      await page.getByRole("textbox", { name: copy.reviews.text, exact: true }).fill(texts.draft);
      await close(page).click();
      const key = draftsKey(uid.leaving);
      await until(async () => (await fromStorage(page, key))?.[own("job-leaving")]?.text === texts.draft, { what: "the draft on the phone" });
      // Someone blocked on this phone: the list is the phone's, and stays.
      await card(page, "job-leaving").getByRole("link", { name: BUSINESS, exact: true }).click();
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click({ timeout: 25000 });
      await dialog(page, moderationCopy.title).getByRole("button", { name: moderationCopy.blockPerson, exact: true }).click();
      await dialog(page, moderationCopy.blockTitle(people.second.display)).getByRole("button", { name: moderationCopy.block, exact: true }).click();
      await toast(page, moderationCopy.blockedToast);
      const blockedBefore = await fromStorage(page, BLOCKED_KEY);
      assert.deepEqual(blockedBefore, [uid.second]);
      const deletionRequests = async () => (await all("contactMessages")).filter((item) => item.message === deletionRequest(uid.leaving));
      const deleteButton = page.getByRole("button", { name: DELETE_ACCOUNT, exact: true });

      // A session that began ten minutes ago, by the server's clock: nothing is sent or deleted.
      await signedInAgo(uid.leaving, 10 * MINUTE);
      await openPart(page, "Profile");
      await toTop(page.getByRole("heading", { name: DELETE_ACCOUNT, exact: true }));
      await deleteButton.click();
      await toast(page, moderationCopy.signInAgain);
      await shot("delete-stale-session", { toast: true });
      assert.equal(await page.getByRole("alertdialog").count(), 0, "not asked");
      await page.waitForTimeout(1000);
      assert.deepEqual(await deletionRequests(), []);
      assert.notEqual(await stored("users", uid.leaving), null, "profile kept");
      assert.equal(await accountExists(uid.leaving), true, "sign-in kept");
      assert.equal((await fromStorage(page, key))?.[own("job-leaving")]?.text, texts.draft, "draft kept");

      // Signed in again, now.
      await signOut(page);
      await signIn(page, people.leaving);
      assert.notEqual(await stored("users", uid.leaving), null);
      await openPart(page, "Profile");
      await toTop(page.getByRole("heading", { name: DELETE_ACCOUNT, exact: true }));
      const question = dialog(page, moderationCopy.deleteTitle);

      // Without a connection to Firestore the request cannot be stored: the
      // person is told so at once, nothing is deleted, and the request does
      // not reach staff later either (counted below): it waits in no queue.
      const notDeleted = dialog(page, moderationCopy.notDeleted);
      net.fail = toFirestore;
      try {
        await deleteButton.click();
        await question.getByText(moderationCopy.deleteText, { exact: true }).waitFor();
        const started = Date.now();
        await question.getByRole("button", { name: moderationCopy.delete, exact: true }).click();
        await notDeleted.getByText(moderationCopy.notDeletedText, { exact: true }).waitFor();
        const waited = Date.now() - started;
        assert.ok(waited < 5000, `told at once (${waited} ms)`);
      } finally {
        net.fail = null;
      }
      await shot("delete-offline");
      await notDeleted.getByRole("button", { name: "OK", exact: true }).click();
      assert.deepEqual(await deletionRequests(), []);
      assert.notEqual(await stored("users", uid.leaving), null, "profile kept");
      assert.equal(await accountExists(uid.leaving), true, "sign-in kept");
      assert.equal((await fromStorage(page, key))?.[own("job-leaving")]?.text, texts.draft, "draft kept");

      // With the connection back: the request is stored, then the profile goes, then the sign-in.
      await deleteButton.click();
      await question.getByText(moderationCopy.deleteText, { exact: true }).waitFor();
      await shot("delete-question");
      const state = async () => ({
        request: (await deletionRequests()).length > 0,
        profile: (await stored("users", uid.leaving)) !== null,
        signIn: await accountExists(uid.leaving),
      });
      // Each step of the deletion is held on its way while what the emulators have is read.
      const seen = [];
      const first = async (step, read, how = {}) => {
        if (!seen.some((item) => item.step === step)) seen.push({ step, ...how, ...(read ? await state() : {}) });
      };
      net.watch = async (request, url) => {
        if (toFirestore(request, url)) {
          const body = bodyOf(request);
          // The request goes as a write of Firestore lite, a request of its own
          // (documents:commit), not into the full SDK's queue of writes (its
          // Write channel), which sends what it holds again when it can.
          if (body.includes("/documents/contactMessages/")) await first("request", false, { sentAs: url.pathname.split("/").pop() });
          else if (body.includes(`/documents/users/${uid.leaving}`) && body.includes('"delete"')) await first("profile", true);
        } else if (toAuth(request, url) && url.pathname.endsWith("/accounts:delete")) {
          await first("sign-in", true);
        }
      };
      try {
        await page.evaluate(() => void globalThis.__app.said().splice(0));
        await question.getByRole("button", { name: moderationCopy.delete, exact: true }).click();
        await toast(page, moderationCopy.deleted);
        await page.getByRole("button", { name: copy.auth.login, exact: true }).waitFor();
        // And no more than that: that one is logged out is said of a sign-in that ended by itself.
        assert.deepEqual(await page.evaluate(() => globalThis.__app.said()), [moderationCopy.deleted]);
      } finally {
        net.watch = null;
      }
      assert.deepEqual(seen, [
        { step: "request", sentAs: "documents:commit" },
        { step: "profile", request: true, profile: true, signIn: true },
        { step: "sign-in", request: true, profile: false, signIn: true },
      ]);
      // This one alone: the one tried without a connection never arrived.
      const requests = await deletionRequests();
      assert.equal(requests.length, 1);
      assert.deepEqual({ ...requests[0], createdAt: typeof requests[0].createdAt?.toMillis }, {
        name: people.leaving.name, email: people.leaving.email, message: deletionRequest(uid.leaving), source: "app", uid: uid.leaving, createdAt: "function",
      });
      assert.equal(await stored("users", uid.leaving), null, "profile deleted");
      assert.equal(await accountExists(uid.leaving), false, "sign-in deleted");
      assert.equal(await page.evaluate((name) => localStorage.getItem(name), key), null, "the account's drafts are gone");
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), blockedBefore, "the blocked list stays");
      await page.getByRole("heading", { name: moderationCopy.blockedPeople(1), exact: true }).waitFor();
      await shot("deleted", { toast: true });
    }],

    ["How it works opens at reviews", async ({ page, people, shot }) => {
      await signIn(page, people.homeowner);
      await openReviews(page);
      await card(page, "job-write").getByRole("link", { name: BUSINESS, exact: true }).click();
      await page.getByRole("button", { name: copy.reviews.howLink, exact: true }).click({ timeout: 25000 });
      const steps = copy.how.steps;
      const index = steps.findIndex((step) => step.id === "reviews");
      const heading = (n) => page.getByRole("heading", { name: `${n + 1}. ${steps[n].title}`, exact: true });
      await heading(index).waitFor();
      // On the screen, and the page scrolled to it: the step before is above.
      await until(() => onScreen(heading(index)), { what: "the reviews step on the screen" });
      assert.equal(await onScreen(heading(index - 1)), false, "scrolled past the step before");
      await page.waitForTimeout(300);
      await shot("how-at-reviews");
    }],
  ],
};
