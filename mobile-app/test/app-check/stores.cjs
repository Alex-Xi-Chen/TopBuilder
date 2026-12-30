// What the app holds beside its screens (src/stores/, src/reviews-store.js and
// the forms' drafts in App.js), as a person sees it: lists that load again by
// themselves, a review on its way, a job whose time comes, nothing of one person
// left for the next, and the ticks: those of 1.2.0, and what the app keeps of
// them once it is closed. The stores' own rules are in test/stores.test.mjs and
// test/requests.test.mjs. A group of the browser check: see run.cjs.
"use strict";

const assert = require("node:assert/strict");
const { writeCopy } = require("../../src/review-writing.js");
const { checklists } = require("../../src/web/checklists.js");
const { copy } = require("../../src/web/content.js");
const { REVIEW_DAYS } = require("../../src/web/reviews.js");
const { completedOf, DAY, drafts, jobPlan, NOW, requestPlan, seed, seedRequests, stored, titleOf } = require("./data.cjs");
const {
  appHolds, appTab, awayAndBack, bodyOf, card, close, dialog, fillReview, forRequests, forReviews, fromStorage, groupsShown, lines, liteRead,
  openReviews, pageShows, pullDown, sendReview, shown, signIn, signOut, toast, toAuth, toFirestore, until, withBadge, writeButton,
} = require("./page.cjs");

const live = copy.liveReviews;
const request = (text, daysAgo) => ({ service: "home", postal: "", message: `Test request: ${text}`, status: "new", daysAgo });
const later = request("a new back door, sent from another phone.", 0);
const another = request("a wider gate for the garden.", 2);
const slow = "Test request: a new floor for the hall.";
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

// What the app writes down when one of the two lists could not be loaded.
const notLoaded = (page, list, options) =>
  page.waitForEvent("console", { predicate: (message) => message.text().startsWith(`Could not load ${list}`), ...options });
// `begin` makes a list load, in vain.
const loadsInVain = (page, list, begin) => Promise.all([notLoaded(page, list), begin()]);

// Until nothing brings the requests any more by itself: the one more that
// follows a failure two seconds later has failed too.
async function leftAtThat(page) {
  for (let more = 0; more < 4; more += 1) {
    if (!(await notLoaded(page, "requests", { timeout: 3000 }).catch(() => null))) return;
  }
  throw new Error("The requests are loaded again and again.");
}

// What was held never arrives.
async function lose(net) {
  net.hold = null;
  for (const handled of net.held.splice(0)) await handled.abort("connectionrefused");
}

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
    if (forRequests(sent, url)) loads.requests += 1;
    if (forReviews(sent, url) && bodyOf(sent).includes('"homeownerUid"')) loads.reviews += 1;
  });
  return loads;
}

// The phone's clock goes forward, until the app is loaded again.
const passTime = (page, ms) =>
  page.evaluate((more) => {
    const { now } = Date;
    Date.now = () => now() + more;
  }, ms);

// What the app would wait for `ms` it waits for half a second, until it is
// loaded again.
const hurry = (page, ms) =>
  page.evaluate((long) => {
    const { setTimeout: wait } = window;
    window.setTimeout = (run, time, ...rest) => wait(run, time === long ? 500 : time, ...rest);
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
      // The requests get no answer at all, which counts as a failure after ten
      // seconds. The reviews fail at once.
      net.fail = forReviews;
      net.hold = forRequests;
      try {
        const [asked, failed] = await Promise.all([
          page.waitForRequest((sent) => forRequests(sent, new URL(sent.url()))).then(() => Date.now()),
          notLoaded(page, "requests", { timeout: 20000 }).then(() => Date.now()),
          signIn(page, people.homeowner),
        ]);
        assert.ok(failed - asked > 9000, `given up after ${failed - asked} ms`);
        await page.getByText(copy.account.messagesFailed, { exact: true }).waitFor();
        // From now on they are refused as well.
        net.fail = liteRead;
        await lose(net);
        await leftAtThat(page);
        // The button tries, too early as well.
        await loadsInVain(page, "requests", () => page.getByRole("button", { name: "Try again", exact: true }).click());
        await leftAtThat(page);
        // The connection comes back with the person, a moment after them: what
        // that look asks for has failed by then, and one more follows.
        await loadsInVain(page, "requests", () => awayAndBack(page));
        await quietly(phone, forRequests, copy.account.messagesFailed, () => {
          net.fail = forReviews;
        });
        await requestsAre(page, planned);
        // Reviews tries as it comes into view, and says so. Once that has failed:
        await loadsInVain(page, "reviews", () => toReviews(page));
        await page.getByText(live.loadFailed, { exact: true }).waitFor();
        net.fail = null;
        await quietly(phone, forReviews, live.loadFailed, () => awayAndBack(page));
        await groupsAre(page, jobs);
      } finally {
        net.fail = null;
        net.hold = null;
        await net.letGo();
      }
    }],

    ["requests that were on their way as the app was left, and got lost, come by themselves", async ({ page, net, people }) => {
      await signOut(page);
      net.hold = forRequests;
      try {
        await signIn(page, people.homeowner);
        await until(() => net.held.length > 0, { what: "the requests to be asked for" });
        await awayAndBack(page);
      } finally {
        await lose(net);
      }
      await page.getByText(copy.account.messagesFailed, { exact: true }).waitFor();
      await requestsAre(page, planned);
    }],

    ["the requests come with the connection, however often they were looked at in vain before", async ({ page, net, people }) => {
      await signOut(page);
      net.fail = toFirestore;
      try {
        await signIn(page, people.homeowner);
        await leftAtThat(page);
        // Three looks, each as soon as the one more of the last has failed.
        for (let look = 0; look < 3; look += 1) {
          await loadsInVain(page, "requests", () => awayAndBack(page));
          await notLoaded(page, "requests");
        }
      } finally {
        net.fail = null;
      }
      const connected = Date.now();
      await awayAndBack(page);
      await requestsAre(page, planned);
      const waited = Date.now() - connected;
      assert.ok(waited < 3000, `the requests came ${waited} ms after the connection`);
    }],

    ["a page that is pulled down loads its list again, however new, and says so if it cannot", async ({ page, net }) => {
      await toReviews(page);
      await groupsAre(page, jobs);
      await toRequests(page);
      const loads = countLoads(page);
      try {
        // The reviews are loaded as well, for the count on their tab. Nothing is
        // said of them on a page that does not show them.
        net.fail = forReviews;
        await loadsInVain(page, "reviews", () => pullDown(page));
        await page.waitForTimeout(500);
        assert.equal(loads.requests, 1);
        assert.deepEqual(await page.getByRole("alert").allInnerTexts(), []);
        net.fail = toFirestore;
        await pullDown(page);
        await toast(page, copy.account.messagesFailed);
        await requestsAre(page, planned);
        await toReviews(page);
        await pullDown(page);
        await toast(page, live.loadFailed);
        await groupsAre(page, jobs);
      } finally {
        net.fail = null;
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
      // Reviews was the page shown as its time came. Now the requests are.
      await toRequests(page);
      await passTime(page, 31000);
      await quietly(phone, forRequests, later.message, () => lookAway(page));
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
      // First the time to review one job is over, then another job is done, then
      // a review is public. What shows one of them must not wait for the next.
      const over = Date.now() + 10000;
      const due = over + 4000;
      const { reviews, ...ending } = jobPlan["job-hidden"];
      const last = { ...ending, daysAgo: (NOW - over) / DAY + REVIEW_DAYS };
      const upcoming = { ...jobPlan["job-upcoming"], daysAgo: (NOW - due) / DAY };
      // The homeowner's review sent second, which is public from the server's time
      // on: still to come only for a phone whose clock is slow.
      const { homeowner, contractor } = jobPlan["job-published"].reviews;
      const second = { ...homeowner, paired: false, visibleAfter: (due + 4000 - completedOf("job-published")) / DAY };
      const pair = { ...jobPlan["job-published"], reviews: { homeowner: second, contractor: { ...contractor, paired: true } } };
      await seed(uid, { [own("job-hidden")]: last, [own("job-upcoming")]: upcoming, [own("job-published")]: pair });
      await page.reload();
      await openReviews(page);
      const published = [copy.reviews.publishedTitle, ["job-published"]];
      const waiting = (...ids) => [copy.reviews.waitingTitle, ids];
      const counted = (n) => page.getByRole("tab", { name: withBadge(copy.account.reviews, n), exact: true }).waitFor();
      await groupsAre(page, [waiting("job-write", "job-hidden"), published, [live.closedTitle, ["job-closed"]], jobs[1]]);
      await counted(2);
      const onProfile = card(page, "job-published").getByText(live.onProfile, { exact: true });
      assert.equal(await onProfile.count(), 0);
      const loads = countLoads(page);
      const closed = [live.closedTitle, ["job-hidden", "job-closed"]];
      await groupsAre(page, [waiting("job-write"), published, closed, jobs[1]]);
      await counted(1);
      await groupsAre(page, [waiting("job-upcoming", "job-write"), published, closed]);
      assert.equal(await onProfile.count(), 0);
      await counted(2);
      await onProfile.waitFor();
      assert.equal(loads.reviews, 0);
    }],

    ["the next person on the phone finds their own requests, and nobody else's", async ({ page, people, uid }) => {
      await seedRequests({ uid: uid.second, ...people.second }, [another]);
      await toRequests(page);
      await requestsAre(page, [later.message, ...planned]);
      await signOut(page);
      // Not only out of sight: whatever shows them reads the store.
      assert.deepEqual(await page.evaluate(() => globalThis.__app.requests()), { uid: null, status: "idle", items: [], loadedAt: 0 });
      await signIn(page, people.second);
      await requestsAre(page, [another.message]);
      for (const text of [later.message, ...planned]) assert.equal(await appHolds(page, text), false, text);
    }],

    ["a request that takes long to arrive is in the list once it has", async ({ page, net }) => {
      const form = page.locator(shown("RequestProject"));
      const press = (name) => form.getByRole("button", { name, exact: true }).click();
      await page.evaluate(() => globalThis.__app.open.request("bathroom"));
      await press(copy.match.next);
      await form.getByLabel(copy.match.description, { exact: true }).fill(slow);
      await press(copy.match.next);
      // After fifteen seconds the form says that it takes longer than usual.
      await hurry(page, 15000);
      net.hold = toFirestore;
      try {
        await press(copy.match.submit);
        await toast(page, copy.errors.sendSlow.replace("this page", "the app"));
        await close(page).click();
        await requestsAre(page, [another.message]);
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await requestsAre(page, [slow, another.message]);
      await page.reload();
    }],

    ["what one person typed in a form is not there for the next", async ({ page, people }) => {
      // Opens a form, and gives its fields.
      async function fieldsOf(opens, name) {
        await page.evaluate((form) => globalThis.__app.open[form](), opens);
        const fields = page.locator(shown(name)).getByRole("textbox");
        await fields.first().waitFor();
        return fields;
      }
      const contact = () => fieldsOf("contact", "Contact");
      const application = () => fieldsOf("forContractors", "ForContractors");
      const typed = (fields) => fields.evaluateAll((all) => all.map((field) => field.value));
      for (const form of [application, contact]) {
        const fields = await form();
        for (const field of await fields.all()) await field.fill("Typed before");
        assert.deepEqual(new Set(await typed(fields)), new Set(["Typed before"]));
      }
      await close(page).click();
      await signOut(page);
      await signIn(page, people.homeowner);
      assert.deepEqual(new Set(await typed(await application())), new Set([""]));
      assert.deepEqual(await typed(await contact()), [people.homeowner.name, people.homeowner.email, ""]);
      await close(page).click();
    }],

    ["a name still being saved is not the next person's", async ({ page, net, people, uid }) => {
      const account = page.locator(shown("Account"));
      await appTab(page, copy.nav.account).click();
      await appTab(page, copy.account.profile).click();
      await account.getByLabel(copy.account.name, { exact: true }).fill("Late Tester");
      net.hold = (sent, url) => toAuth(sent, url) && url.pathname.endsWith("accounts:update");
      try {
        await account.getByRole("button", { name: copy.account.saveProfile, exact: true }).click();
        await until(() => net.held.length > 0, { what: "the name to be sent" });
        await signOut(page);
        await signIn(page, people.second);
        await page.getByRole("alert").waitFor({ state: "detached" });
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await page.waitForTimeout(1500);
      assert.deepEqual(await page.getByRole("alert").allInnerTexts(), [], "nobody is told whose it is not");
      await account.getByRole("heading", { name: people.second.name, exact: true }).waitFor();
      assert.equal((await stored("users", uid.second)).name, people.second.name);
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

    ["the list chosen, and that its ticks were cleared, outlast the app being closed", async ({ page, shot }) => {
      const choose = (service) => page.getByRole("button", { name: copy.serviceShort[service], exact: true }).click();
      const isList = async (service, done) => {
        await page.getByRole("heading", { name: copy.services[service], exact: true }).waitFor();
        await until(() => pageShows(page, copy.checklists.progress(done, checklists[service].stages.flat().length)), { what: `${done} ticks` });
      };
      async function openAgain() {
        await page.reload();
        await openTab(page, copy.nav.checklists);
      }
      // One without ticks, which the app would not open at by itself.
      await choose("basement");
      await isList("basement", 0);
      await openAgain();
      await isList("basement", 0);

      await choose("kitchen");
      await isList("kitchen", 2);
      const clear = page.getByRole("button", { name: copy.checklists.reset, exact: true });
      const answer = (name) => dialog(page, copy.checklists.reset).getByRole("button", { name, exact: true }).click();
      await clear.click();
      await answer("Cancel");
      await isList("kitchen", 2);
      await clear.click();
      await shot("clear-ticks");
      await answer(copy.checklists.reset);
      await toast(page, copy.checklists.resetDone);
      await isList("kitchen", 0);
      await openAgain();
      await isList("kitchen", 0);
      assert.deepEqual(await fromStorage(page, "topbuilder:checks"), ["bathroom-0-1", "bathroom-0-0"], "the other list's stay");
    }],
  ],
};
