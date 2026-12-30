// What the app holds beside its screens (src/stores/ and src/reviews-store.js),
// as a person sees it: lists that load again by themselves, a review on its way,
// a job whose time comes, nobody finding another's requests, and the ticks as
// 1.2.0 left them. The stores' own rules are in test/stores.test.mjs and
// test/requests.test.mjs. A group of the browser check: see run.cjs.
"use strict";

const assert = require("node:assert/strict");
const { writeCopy } = require("../../src/review-writing.js");
const { checklists } = require("../../src/web/checklists.js");
const { copy } = require("../../src/web/content.js");
const { completedOf, DAY, drafts, jobPlan, NOW, requestPlan, seed, seedRequests, stored, titleOf } = require("./data.cjs");
const {
  appHolds, appTab, awayAndBack, bodyOf, card, close, fillReview, groupsShown, lines, liteRead, openReviews, pageShows, sendReview, signIn,
  signOut, toast, toFirestore, until, withBadge, writeButton,
} = require("./page.cjs");

const live = copy.liveReviews;
const request = (text, daysAgo) => ({ service: "home", postal: "", message: `Test request: ${text}`, status: "new", daysAgo });
const later = request("a new back door, sent from another phone.", 0);
const another = request("a wider gate for the garden.", 2);
// What Your requests shows of them, by their first lines, newest first.
const planned = requestPlan.planning.map(({ message }) => message.split("\n")[0]).reverse();
const requestsShown = async (page) => (await lines(page)).filter((line) => line.startsWith("Test request: "));

const requestsAre = (page, wanted) => until(async () => (await requestsShown(page)).join() === wanted.join(), { what: `the requests: ${wanted.join(" ")}` });
const groupsAre = (page, wanted) => until(async () => JSON.stringify(await groupsShown(page)) === JSON.stringify(wanted), { what: `the jobs: ${JSON.stringify(wanted)}` });
const jobs = [[copy.reviews.waitingTitle, ["job-write"]], [live.upcomingTitle, ["job-upcoming"]]];

const openTab = (page, name) => appTab(page, name).click();
const toRequests = (page) => openTab(page, copy.account.messages);
const toReviews = (page) => openTab(page, copy.account.reviews);
// To another tab, and back to what Account showed.
async function lookAway(page) {
  await openTab(page, "Home");
  await openTab(page, copy.nav.account);
}

// The requests come over the channel of Firestore's full client, the reviews
// over lite.
const overChannel = (sent, url) => toFirestore(sent, url) && !liteRead(sent, url);

// `begin` makes a list load again, which is held for a moment: meanwhile the
// page goes on saying `text`. Then it may come.
async function quietly({ page, net }, kind, text, begin) {
  net.hold = kind;
  try {
    await begin();
    await until(() => net.held.length > 0, { what: "the list to load again" });
    await page.waitForTimeout(300);
    assert.ok(await pageShows(page, text), `it goes on saying "${text}"`);
  } finally {
    net.hold = null;
    await net.letGo();
  }
}

// Counts how often the page asks for each of the two lists from now on.
function countLoads(page) {
  const loads = { requests: 0, reviews: 0 };
  page.on("request", (sent) => {
    const url = new URL(sent.url());
    if (!toFirestore(sent, url)) return;
    const body = bodyOf(sent);
    if (body.includes('"addTarget"') && body.includes('"inquiries"')) loads.requests += 1;
    if (liteRead(sent, url) && body.includes('"homeownerUid"')) loads.reviews += 1;
  });
  return loads;
}

// The phone's clock goes forward, until the app is loaded again.
const passTime = (page, ms) =>
  page.evaluate((more) => {
    const { now } = Date;
    Date.now = () => now() + more;
  }, ms);

module.exports = {
  people: ["homeowner", "contractor", "second"],
  jobs: { "job-write": jobPlan["job-write"], "job-upcoming": jobPlan["job-upcoming"] },
  steps: [
    ["lists that could not be loaded come by themselves once they are looked at again", async ({ page, net, people, uid, shot }) => {
      await seedRequests({ uid: uid.homeowner, ...people.homeowner }, requestPlan.planning);
      net.fail = toFirestore;
      try {
        await signIn(page, people.homeowner);
        await toReviews(page);
        await page.getByText(live.loadFailed, { exact: true }).waitFor();
        await toRequests(page);
        await page.getByText(copy.account.messagesFailed, { exact: true }).waitFor();
        await shot("not-loaded");
      } finally {
        net.fail = null;
      }
      // Nobody presses "Try again".
      await lookAway(page);
      await requestsAre(page, planned);
      await toReviews(page);
      await groupsAre(page, jobs);
    }],

    ["lists that could not be loaded come by themselves once the app is back on the screen", async (phone) => {
      const { page, net, people } = phone;
      await signOut(page);
      // The requests get no answer at all, for which Firestore's client waits ten
      // seconds. The reviews fail at once.
      net.fail = liteRead;
      net.hold = toFirestore;
      try {
        await signIn(page, people.homeowner);
        await page.getByText(copy.account.messagesFailed, { exact: true }).waitFor({ timeout: 20000 });
        // The connection is back, and somebody looks a moment later. (Until
        // Firestore's client has heard from the server again it takes itself for
        // offline, and a load fails at once.)
        net.hold = null;
        await net.letGo();
        await page.waitForTimeout(2000);
        await quietly(phone, overChannel, copy.account.messagesFailed, () => awayAndBack(page));
        await requestsAre(page, planned);
        // Reviews tries as it comes into view, and says so. Once that has failed:
        const failed = page.waitForEvent("console", { predicate: (message) => message.text().startsWith("Could not load reviews") });
        await toReviews(page);
        await failed;
        await page.getByText(live.loadFailed, { exact: true }).waitFor();
        net.fail = null;
        await quietly(phone, liteRead, live.loadFailed, () => awayAndBack(page));
        await groupsAre(page, jobs);
      } finally {
        net.fail = null;
        net.hold = null;
        await net.letGo();
      }
    }],

    ["a list older than half a minute loads again when it is looked at, a younger one does not", async (phone) => {
      const { page, people, uid, own } = phone;
      await signOut(page);
      await signIn(page, people.homeowner);
      await toReviews(page);
      await groupsAre(page, jobs);
      await toRequests(page);
      await requestsAre(page, planned);
      const loads = countLoads(page);
      await seedRequests({ uid: uid.homeowner, ...people.homeowner }, [later]);
      await seed(uid, { [own("job-closed")]: jobPlan["job-closed"] });
      await lookAway(page);
      await toReviews(page);
      await lookAway(page);
      await page.waitForTimeout(1000);
      assert.deepEqual(loads, { requests: 0, reviews: 0 }, "loaded a moment ago");

      await passTime(page, 31000);
      await quietly(phone, toFirestore, titleOf("job-write"), () => lookAway(page));
      await groupsAre(page, [jobs[0], [live.closedTitle, ["job-closed"]], jobs[1]]);
      await toRequests(page);
      await requestsAre(page, [later.message, ...planned]);
      await lookAway(page);
      await toReviews(page);
      await page.waitForTimeout(1000);
      assert.deepEqual(loads, { requests: 1, reviews: 1 }, "loaded once more");
      await page.reload();
    }],

    ["a review on its way is not called unsent, and is once it has failed", async ({ page, net, own, shot }) => {
      await openReviews(page);
      const unsent = card(page, "job-write").getByText(writeCopy.unsent, { exact: true });
      await writeButton(page, "job-write").click();
      await fillReview(page, "homeowner", drafts.homeowner);
      net.hold = (sent, url) => toFirestore(sent, url) && url.pathname.endsWith(":commit");
      try {
        await sendReview(page);
        await until(() => net.held.length > 0, { what: "the review to be sent" });
        await close(page).click();
        await writeButton(page, "job-write").waitFor();
        await page.waitForTimeout(500);
        assert.equal(await unsent.count(), 0, "it is on its way");
        for (const handled of net.held.splice(0)) await handled.abort("connectionrefused");
        await toast(page, copy.errors.sendFailed);
        await unsent.waitFor();
        await shot("not-sent");
      } finally {
        net.hold = null;
      }
      assert.equal(await stored("reviews", own("job-write_homeowner")), null);
    }],

    ["a job moves to its next group when its time comes, and a review onto the profile, without a load", async ({ page, uid, own }) => {
      const due = Date.now() + 10000;
      const upcoming = { ...jobPlan["job-upcoming"], daysAgo: (NOW - due) / DAY };
      // The homeowner's review sent second, which is public from the server's time
      // on: still to come only for a phone whose clock is slow.
      const { homeowner, contractor } = jobPlan["job-published"].reviews;
      const second = { ...homeowner, paired: false, visibleAfter: (due + 2000 - completedOf("job-published")) / DAY };
      const pair = { ...jobPlan["job-published"], reviews: { homeowner: second, contractor: { ...contractor, paired: true } } };
      await seed(uid, { [own("job-upcoming")]: upcoming, [own("job-published")]: pair });
      await page.reload();
      await openReviews(page);
      const others = [[copy.reviews.publishedTitle, ["job-published"]], [live.closedTitle, ["job-closed"]]];
      await groupsAre(page, [jobs[0], ...others, jobs[1]]);
      const onProfile = card(page, "job-published").getByText(live.onProfile, { exact: true });
      assert.equal(await onProfile.count(), 0);
      const loads = countLoads(page);
      await groupsAre(page, [[copy.reviews.waitingTitle, ["job-upcoming", "job-write"]], ...others]);
      await page.getByRole("tab", { name: withBadge(copy.account.reviews, 2), exact: true }).waitFor();
      await onProfile.waitFor();
      assert.equal(loads.reviews, 0);
    }],

    ["the next person on the phone finds their own requests, and nobody else's", async ({ page, people, uid }) => {
      await seedRequests({ uid: uid.second, ...people.second }, [another]);
      await toRequests(page);
      await requestsAre(page, [later.message, ...planned]);
      await signOut(page);
      await signIn(page, people.second);
      await requestsAre(page, [another.message]);
      for (const text of [later.message, ...planned]) assert.equal(await appHolds(page, text), false, text);
    }],

    ["the ticks that 1.2.0 saved are there, and the next one is added to them", async ({ page, shot }) => {
      const ticked = ["kitchen-0-0", "kitchen-1-2", "bathroom-0-1"];
      const saved = () => page.evaluate(() => ["topbuilder:checks", "topbuilder:checklist"].map((key) => localStorage.getItem(key)));
      // The app as it opens on what is on the phone: the list it shows, and how much of it is done.
      async function openOn(list, service, done) {
        await page.evaluate(([checks, chosen]) => {
          localStorage.clear();
          localStorage.setItem("topbuilder:checks", checks);
          if (chosen) localStorage.setItem("topbuilder:checklist", chosen);
        }, [JSON.stringify(ticked), list && JSON.stringify(list)]);
        const before = await saved();
        await page.reload();
        await openTab(page, copy.nav.checklists);
        await page.getByRole("heading", { name: copy.services[service], exact: true }).waitFor();
        assert.ok(await pageShows(page, copy.checklists.progress(done, checklists[service].stages.flat().length)));
        assert.deepEqual(await saved(), before, "nothing is written by looking");
      }
      // With no list chosen, the one with the most ticks.
      await openOn("", "kitchen", 2);
      await openOn("bathroom", "bathroom", 1);
      const [first, second] = checklists.bathroom.stages[0].map((text) => page.getByRole("checkbox").filter({ hasText: text }));
      assert.deepEqual([await first.getAttribute("aria-checked"), await second.getAttribute("aria-checked")], ["false", "true"]);
      await first.click();
      await until(async () => (await first.getAttribute("aria-checked")) === "true", { what: "the tick" });
      await shot("ticks-of-1-2-0");
      assert.deepEqual((await saved()).map((text) => JSON.parse(text)), [[...ticked, "bathroom-0-0"], "bathroom"]);
    }],
  ],
};
