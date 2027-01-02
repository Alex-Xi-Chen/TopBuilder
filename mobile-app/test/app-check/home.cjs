// Home, the person's own renovation: what stands there for whom, and in which order;
// where a press leads; how it opens, and what it says while a list is on its way or did
// not come. Which words it has for what is in test/home-view.test.mjs, and when the logo
// goes in test/opening.test.mjs. A group of the browser check: see run.cjs. What iOS draws
// and does itself, such as the large title and the pull, is looked at on simulators: see
// ../simulator/flows/home.yaml.
"use strict";

const assert = require("node:assert/strict");
const { texts } = require("../../src/app-copy.js");
const { colors } = require("../../src/colors.js");
const { LONGEST } = require("../../src/opening.js");
const { checklists } = require("../../src/web/checklists.js");
const { copy } = require("../../src/web/content.js");
const { guides } = require("../../src/web/guides.js");
const { REVIEW_DAYS } = require("../../src/web/reviews.js");
const { BUSINESS, DAY, deadlineOf, drafts, jobPlan, NOW, requestPlan, seed, seedRequests, titleOf } = require("./data.cjs");
const {
  appTab, back, bodyOf, brokenWords, close, countLoads, day, filled, fillReview, forRequests, forReviews, fromStorage, hurry, iconSizes, isAt, isPulled, leftAtThat, lines, liteRead,
  inWindows, loadsInVain, lose, offset, passTime, pullDown, quietly, readsSettled, rest, rgb, says, scrollTo, scrollView, sendReview, shown, signIn, signOut, standsAt,
  tellScroll, toast, toAuth, toFirestore, until, withTextSize,
} = require("./page.cjs");

const { home } = texts;
const live = copy.liveReviews;

const onHome = (page) => page.locator(shown("Home"));
const button = (page, name) => onHome(page).getByRole("button", { name });
const link = (page, name) => onHome(page).getByRole("link", { name, exact: true });
const goHome = (page) => appTab(page, "Home").click();
const house = (page) => onHome(page).locator("svg");
const toTop = (page) => onHome(page).evaluate((screen) => void (screen.scrollTop = 0));
const toEnd = (page) => onHome(page).evaluate((screen) => void (screen.scrollTop = screen.scrollHeight));
// The orange block, whatever it says now. Where nothing is begun a line follows its first two
// words, which are all that the button says that stands beneath the requests in its place.
const block = (page) => button(page, new RegExp(`^(${copy.home.primary}, |${home.continue})`));
const another = (page) => onHome(page).getByRole("button", { name: copy.home.primary, exact: true });
const tryAgain = (page) => button(page, live.retry);

// What Home, which shows reviews to write and requests now, says once the app has been
// opened again: `whole`, or `loading` until the requests have come. Both without a request
// that was begun: nothing of it is kept on the phone, and the button is there in place of the
// block. And what it says of the reviews (`reviews`), of the requests (`sentOnes`), and from
// the checklist on (`rest`).
async function afterOpening(page) {
  const all = await lines(page);
  const first = (await block(page).count()) ? (await block(page).innerText()).split("\n")[0] : "Your requests";
  const [end, second, third] = [first, "Your requests", home.checklist].map((line) => all.indexOf(line));
  const [reviews, sentOnes, rest] = [all.slice(0, end), all.slice(second, third).filter((line) => line !== anotherOne), all.slice(third)];
  return {
    reviews, sentOnes, rest,
    whole: [...reviews, ...sentOnes, anotherOne, ...rest],
    loading: [...reviews, "Your requests", "See all", copy.account.messagesLoading, anotherOne, ...rest],
  };
}

// Home's parts by their lines.
const titles = (ids) => ids.map((id) => guides.find((guide) => guide.id === id).title);
const match = [copy.home.primary, home.match]; // the block
const anotherOne = copy.home.primary; // the button
const noList = [home.checklist, home.start, home.startNote];
const general = [copy.nav.guides, home.seeAll, ...titles(["contractor-estimates", "whole-home-budget", "permit-timeline"])];
const tour = ["Try a 3D tour", "Six example rooms"];
const items = checklists.kitchen.stages.flat();
// Of a request for a bathroom, with no list in use.
const bathroom = [
  home.checklist, "Bathroom checklist", "Not started", `Next: ${checklists.bathroom.stages.flat()[0]}`,
  copy.nav.guides, home.seeAll, ...titles(["bathroom-waterproofing", "tile-selection", "bathroom-ventilation"]),
];
const kitchen = (done) => [
  home.checklist, "Kitchen checklist", `${done} of 18 done`, `Next: ${items[done]}`,
  copy.nav.guides, home.seeAll, ...titles(["kitchen-layout", "kitchen-island-size", "kitchen-storage"]),
];
const begun = (step) => ["Continue your request", `Bathroom remodel · step ${step} of 3`];
const sent = async (page, { daysAgo }) => `Sent ${await day(page, NOW - daysAgo * DAY)}`;
// Two of the three requests, the newest first.
const [replied, latest] = requestPlan.planning;
const older = { service: "basement", postal: "", message: "Test request: a dry floor.", status: "quoted", daysAgo: 40 };
const requests = async (page) => [
  "Your requests", "See all", "Bathroom remodel", await sent(page, latest), "Kitchen remodel", "Replied", await sent(page, replied),
];
// The rows of To do: jobs of the homeowner, whose deadline is `jobPlan`'s.
const toDo = async (page, ids, n = 0) => {
  const rows = ids.map(async (id) => [`Review ${BUSINESS}`, `${titleOf(id)} · until ${await day(page, deadlineOf(id))}`]);
  return ["To do", ...(n ? [`See all ${n}`] : []), ...(await Promise.all(rows)).flat()];
};
const waiting = ["job-hidden", "job-write"];
// The row of a job that a step adds, by how many days ago it was finished.
const jobOf = async (page, daysAgo) => [`Review ${BUSINESS}`, `Job of ${daysAgo} days ago (test) · until ${await day(page, NOW + (REVIEW_DAYS - daysAgo) * DAY)}`];

// A review that is sent, for net.hold and net.watch.
const reviewGoesOut = (request, url) => toFirestore(request, url) && url.pathname.endsWith(":commit");
// For how many of the kitchen's 18 items the bar in its row is filled.
const kitchenBar = (page) => filled(onHome(page).getByRole("progressbar", { includeHidden: true }), 18);

// How many of the loads that are held are for the requests, and how many for the reviews. One
// of the reviews begins with several questions, and asks for the contractor's record once.
const held = (net, kind) => net.held.filter((handled) => kind(handled.request(), new URL(handled.request().url()))).length;
const forRecord = (request, url) => forReviews(request, url) && bodyOf(request).includes("/documents/contractors/");
const asked = (net) => [forRequests, forRecord].map((kind) => held(net, kind));

// To another tab, and back.
async function lookAway(page) {
  await appTab(page, copy.nav.guides).click();
  await goHome(page);
}

// Somebody writes on the page that is open over Home (`work`), and closes it. Home has
// nothing new to say meanwhile, and is not drawn again: its scroll view would get new
// `props`.
async function homeIsLeftAlone(page, work) {
  const drawn = await scrollView(page.getByTestId("screen-Home"));
  const before = await drawn.evaluateHandle(({ props }) => props);
  await work();
  const same = await drawn.evaluate(({ props }, last) => props === last, before);
  await close(page).click();
  assert.ok(same, "Home was drawn again");
}

// How many messages there have been so far.
const saidSoFar = (page) => page.evaluate(() => globalThis.__app.messages().id);

// Until the page that was pulled down shows no more that it is loading.
const goesBackUp = (page) => until(async () => !(await isPulled(page)), { what: "the page to go back up" });
async function pull(page) {
  await pullDown(page);
  await goesBackUp(page);
}

// Runs in the page before the app does, and only while a step has asked for it with WATCH:
// keeps what Home says from its first moment on, each time that it changes, its lines in
// one, and whether icons are missing: one whose font is not there yet is a text without a
// sign. This machine may need longer than a phone does, so the logo may stay for longer too.
const WATCH = "check:watch";
function watchHome([key, longest]) {
  if (!sessionStorage.getItem(key)) return;
  const { setTimeout: wait } = window;
  window.setTimeout = (run, time, ...rest) => wait(run, time === longest ? 15000 : time, ...rest);
  globalThis.__drawn = [];
  new MutationObserver(() => {
    const said = document.querySelector('[data-testid="screen-Home"]')?.innerText.replace(/[\u{E000}-\u{F8FF}]/gu, "").split("\n");
    if (!said?.join("")) return;
    const text = said.map((line) => line.trim()).filter(Boolean).join() + (document.querySelector('[dir="auto"]:empty') ? " (without its icons)" : "");
    if (text !== globalThis.__drawn.at(-1)) globalThis.__drawn.push(text);
  }).observe(document, { subtree: true, childList: true, characterData: true });
}

module.exports = {
  people: ["homeowner", "contractor", "second"],
  jobs: {
    ...Object.fromEntries(["job-write", "job-hidden", "job-sent", "job-closed", "job-upcoming"].map((id) => [id, jobPlan[id]])),
    // Whoever types a name can type a long one, and leave out a title.
    "job-long": {
      homeowner: "second", service: "addition", daysAgo: 1, contractorName: "Test Contractor Renovations and Restorations of Scarborough Incorporated",
      title: "Second storey over the garage with a bathroom and a laundry room (test)",
    },
    "job-untitled": { homeowner: "second", service: "home", daysAgo: 2, contractorName: "", title: "" },
  },
  steps: [
    ["someone new: sentence, drawing, block, three guides, tour card, at most two screens long", async ({ page, shot }) => {
      await says(page, home.lead, match, noList, general, tour);
      const { y, height } = await house(page).boundingBox();
      assert.ok(y + height <= (await onHome(page).getByText(home.lead).boundingBox()).y, "the drawing stands over the sentence");
      assert.ok(await house(page).evaluate((drawing) => drawing.closest('[aria-hidden="true"]') !== null), "a drawing is nothing to be read out");
      await shot("new");
      await toEnd(page);
      await shot("new-below");
      // Beneath the bar with its large title, which the web build does not have, an iPhone
      // 17 shows 633 points of the page, and an iPhone SE 502 (measured on simulators).
      try {
        await page.setViewportSize({ width: 402, height: 874 });
        const long = await onHome(page).evaluate((screen) => screen.scrollHeight);
        assert.ok(long <= 2 * 633, `${long} points long`);
        await page.setViewportSize({ width: 375, height: 667 });
        await toTop(page);
        const [top, first] = [await onHome(page).boundingBox(), await block(page).boundingBox()];
        assert.ok(first.y + first.height - top.y <= 502, `the block ends ${first.y + first.height - top.y} points down`);
        await shot("new-on-a-small-phone");
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
    }],

    ["with text twice as large: no drawing, the rows' marks grow too, no word is broken", async ({ page, shot }) => {
      const chevrons = (size) => Array(4).fill(size); // of the checklist and the three guides
      try {
        await withTextSize(page, 2, async () => {
          await until(async () => (await house(page).count()) === 0, { timeout: 3000, what: "the drawing to make room for the words" });
          await says(page, home.lead, match, noList, general, tour);
          assert.deepEqual(await iconSizes(onHome(page)), chevrons(28.8));
          for (const width of [390, 320]) {
            await page.setViewportSize({ width, height: 844 });
            await shot(`large-text-${width}`);
          }
        });
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
      assert.equal(await house(page).count(), 1);
      assert.deepEqual(await iconSizes(onHome(page)), chevrons(18));
    }],

    ["a page begins where iOS begins its large title, also when the window changes while it is open", async ({ page }) => {
      const rooms = page.locator(shown("Tour")).getByRole("button", { name: "Kitchen", exact: true }).locator("xpath=..");
      try {
        for (const [width, margin] of [[320, 16], [375, 16], [413, 16], [414, 20], [440, 20], [820, 20]]) {
          await page.setViewportSize({ width, height: 844 });
          await standsAt(block(page), [margin, margin], "the block");
          // A page to read in is no wider than 760, and stands in the middle.
          const beside = Math.max(0, (width - 760) / 2);
          await page.evaluate(() => globalThis.__app.open.tour());
          await standsAt(rooms, [beside + margin, beside + margin], "the tour's rooms");
          await back(page).click();
        }
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
    }],

    // Only iOS does this, so the page is told of it: that it begins at -138, beneath the bar with
    // its large title, and then where it has come to rest (see Screen in src/ui.js). What the app
    // itself has moved rests in the same way: if it followed that too it would never end.
    ["a page that an iPad leaves half a point below its top is put there, any other stays", async ({ page }) => {
      await page.reload();
      await says(page, home.lead, match, noList, general, tour);
      await tellScroll(onHome(page), "onScroll", -138);
      const comesToRest = async (y, place, what, byAFinger = true) => {
        await scrollTo(onHome(page), 40);
        if (byAFinger) for (const event of ["onScrollBeginDrag", "onScrollEndDrag"]) await tellScroll(onHome(page), event, y);
        await tellScroll(onHome(page), "onMomentumScrollEnd", y);
        await rest(page);
        assert.equal(await offset(onHome(page)), place, `${what} at ${y}`);
      };
      await comesToRest(-137.5, 40, "an iPhone's page");
      await page.evaluate(() => Object.defineProperty(Object.prototype, "isPad", { configurable: true, value: true }));
      try {
        await comesToRest(-137.5, 0, "an iPad's page");
        await comesToRest(-137.5, 40, "one that the app has moved", false);
        for (const y of [-137, -198, 0]) await comesToRest(y, 40, "an iPad's page");
      } finally {
        await page.evaluate(() => delete Object.prototype.isPad);
      }
    }],

    ["signed out Home can be pulled down: nothing is loaded, and nothing said", async ({ page }) => {
      const loads = countLoads(page);
      const before = await saidSoFar(page);
      await pull(page);
      await page.waitForTimeout(500);
      assert.deepEqual(loads, { requests: 0, reviews: 0 });
      assert.equal(await saidSoFar(page), before);
      await says(page, home.lead, match, noList, general, tour);
    }],

    ["without a list in use the request that was begun says which list and guides, and nothing is kept of it", async ({ page, shot }) => {
      const form = page.locator(shown("RequestProject"));
      const typed = async (postal) => {
        await block(page).click();
        await form.getByRole("radio", { name: new RegExp(`^${copy.services.bathroom}`) }).click();
        await form.getByLabel(copy.match.postal, { exact: true }).fill(postal);
        await close(page).click();
      };
      await typed("M4C");
      await says(page, begun(1), bathroom, tour);
      await shot("list-of-the-request");
      const row = button(page, bathroom.slice(1, 4).join(", "));
      assert.equal(await row.getByRole("progressbar", { includeHidden: true }).count(), 0, "no bar where nothing is ticked");
      await row.click();
      assert.equal((await isAt(page, "HomeTab", ["Home", "Checklist"])).params.service, "bathroom");
      await back(page).click();
      assert.deepEqual([await fromStorage(page, "topbuilder:checklist"), await fromStorage(page, "topbuilder:checks")], [null, null], "only a tick chooses a list");
      // With the request it goes again.
      await typed("");
      await says(page, home.lead, match, noList, general, tour);
    }],

    ["the list in use, its next item and the way to it", async ({ page, shot }) => {
      await button(page, `${home.start}, ${home.startNote}`).click();
      await isAt(page, "ChecklistsTab", ["Checklists"]);
      await page.locator(shown("Checklists")).getByRole("button", { name: "Kitchen, Not started", exact: true }).click();
      await page.locator(shown("Checklist")).getByRole("checkbox").first().click();
      await goHome(page);
      await says(page, match, kitchen(1), tour);
      assert.equal(await house(page).count(), 0, "the drawing and the sentence are for whoever has nothing yet");
      const first = await kitchenBar(page);
      await shot("list");

      await button(page, `Kitchen checklist, 1 of 18 done, Next: ${items[1]}`).click();
      const { params } = await isAt(page, "HomeTab", ["Home", "Checklist"]);
      assert.equal(params.service, "kitchen");
      await page.locator(shown("Checklist")).getByRole("checkbox").nth(1).click();
      await back(page).click();
      await says(page, match, kitchen(2), tour);
      assert.deepEqual([first, await kitchenBar(page)], [1, 2], "how far the bar is filled");
      // It is the phone's, and there from the first moment when the app is opened again.
      await page.reload();
      await says(page, match, kitchen(2), tour);
    }],

    ["a request that was begun goes on from Home, which is not drawn anew at every key", async ({ page, shot }) => {
      const form = page.locator(shown("RequestProject"));
      const field = (name) => form.getByLabel(name, { exact: true });
      const next = () => form.getByRole("button", { name: copy.match.next, exact: true }).click();
      // The form is opened, `work` is done in it, and it is closed: what the block says then.
      async function after(work, words) {
        await block(page).click();
        await isAt(page, "HomeTab", ["Home"], ["RequestProject"]);
        await work();
        await close(page).click();
        await says(page, words, kitchen(2), tour);
      }
      // To choose a type is no beginning yet. To type something is, but not spaces alone.
      await after(() => form.getByRole("radio", { name: new RegExp(`^${copy.services.bathroom}`) }).click(), match);
      await after(() => field(copy.match.postal).fill("M4C"), begun(1));
      await after(() => field(copy.match.postal).fill("   "), match);
      // And the second step is, with nothing typed so far.
      await after(next, begun(2));
      await shot("request-begun");

      await button(page, begun(2).join(", ")).click();
      await homeIsLeftAlone(page, () => field(copy.match.description).pressSequentially("New tiles."));
      await after(next, begun(3));
    }],

    ["signed in with a request begun: to-dos, block, requests, checklist, in that order", async ({ page, people, uid, shot }) => {
      await seedRequests({ uid: uid.homeowner, ...people.homeowner }, [older, latest, replied]);
      await signIn(page, people.homeowner);
      await goHome(page);
      await says(page, await toDo(page, waiting), begun(3), await requests(page), kitchen(2), tour);
      assert.equal(await house(page).count(), 0);
      // That somebody has answered is good news, and stands on the line of the title.
      const replies = await onHome(page).getByText("Replied", { exact: true }).evaluate((word) => ["color", "fontSize", "fontWeight", "lineHeight"].map((key) => getComputedStyle(word)[key]));
      assert.deepEqual(replies, [rgb(colors.ok), "15px", "600", "22px"]);
      await shot("signed-in");
      await toEnd(page);
      await shot("signed-in-below");
      // Every heading as far from its rows, with a link beside it or not.
      const gaps = await onHome(page).getByRole("heading").evaluateAll((all) =>
        all.map((heading) => heading.parentElement.nextElementSibling.getBoundingClientRect().top - heading.getBoundingClientRect().bottom));
      assert.equal(gaps.length, 4);
      assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1, `the gaps under the headings: ${gaps}`);
    }],

    ["more reviews to write than three: the next ones, and the way to all of them", async ({ page, uid, own }) => {
      const more = Object.fromEntries([1, 6, 7].map((daysAgo) => [own(`job-${daysAgo}`), { homeowner: "homeowner", title: `Job of ${daysAgo} days ago (test)`, service: "home", daysAgo }]));
      await seed(uid, more);
      await pull(page);
      const next = [home.toDo, "See all 5", ...(await jobOf(page, 7)), ...(await jobOf(page, 6)), ...(await toDo(page, ["job-hidden"])).slice(1)];
      await says(page, next, begun(3), await requests(page), kitchen(2), tour);
      await link(page, "See all 5, To do").click();
      await isAt(page, "HomeTab", ["Home", "Reviews"]);
      await back(page).click();
      await button(page, (await jobOf(page, 6)).join(", ")).click();
      const { params } = await isAt(page, "HomeTab", ["Home"], ["WriteReview"]);
      assert.equal(params.jobId, own("job-6"));
      await close(page).click();
    }],

    ["a review is written over Home, which is not drawn anew at every star and key either", async ({ page }) => {
      await button(page, (await jobOf(page, 6)).join(", ")).click();
      await homeIsLeftAlone(page, async () => {
        await fillReview(page, "homeowner", drafts.homeowner);
        await page.getByRole("textbox", { name: copy.reviews.text, exact: true }).pressSequentially(" Thank you.");
      });
    }],

    ["a review on its way, one that may not have arrived, and one that did", async ({ page, net, own, shot }) => {
      const first = (await day(page, NOW + (REVIEW_DAYS - 7) * DAY));
      const detail = (text) => button(page, `Review ${BUSINESS}, ${text}`);
      await button(page, (await jobOf(page, 7)).join(", ")).click();
      assert.equal((await isAt(page, "HomeTab", ["Home"], ["WriteReview"])).params.jobId, own("job-7"));
      await fillReview(page, "homeowner", drafts.homeowner);
      net.hold = reviewGoesOut;
      try {
        await sendReview(page);
        await until(() => net.held.length > 0, { what: "the review to be sent" });
        await close(page).click();
        await detail(live.sending).waitFor();
        await shot("review-on-its-way");
      } finally {
        await lose(net);
      }
      const unsure = `It may not have reached us. Check it and send it again by ${first}.`;
      await detail(unsure).waitFor();
      await shot("review-may-not-have-arrived");
      await detail(unsure).click();
      await homeIsLeftAlone(page, () => page.getByRole("textbox", { name: copy.reviews.text, exact: true }).pressSequentially(" Thank you."));
      await detail(unsure).click();
      await sendReview(page);
      await toast(page, live.sentToast);
      await goHome(page);
      await until(async () => (await lines(page)).includes("See all 4"), { what: "one review less to write" });
      assert.equal(await detail(unsure).count(), 0);
    }],

    ["a review that can no longer be written leaves Home by itself", async ({ page, uid, own }) => {
      const over = Date.now() + 8000;
      await seed(uid, { [own("job-over")]: { homeowner: "homeowner", title: "Out of time (test)", service: "home", daysAgo: (NOW - over) / DAY + REVIEW_DAYS } });
      await pull(page);
      const row = button(page, /Out of time \(test\)/);
      await row.waitFor();
      const loads = countLoads(page);
      await row.waitFor({ state: "detached" });
      assert.ok(Date.now() >= over, "not before its time");
      assert.deepEqual(loads, { requests: 0, reviews: 0 });
    }],

    ["a request row opens Your requests, See all opens the list", async ({ page }) => {
      const row = button(page, `Kitchen remodel, Replied, ${await sent(page, replied)}`);
      await row.scrollIntoViewIfNeeded();
      const place = await onHome(page).evaluate((screen) => screen.scrollTop);
      await row.click();
      const { params } = await isAt(page, "HomeTab", ["Home", "Requests"]);
      const { id } = await page.evaluate(() => globalThis.__app.requests().items.find(({ service }) => service === "kitchen"));
      assert.equal(params.requestId, id);
      await page.locator(shown("Requests")).getByText("Test request: a dry floor.").waitFor();
      await back(page).click();
      await isAt(page, "HomeTab", ["Home"]);
      assert.equal(await onHome(page).evaluate((screen) => screen.scrollTop), place, "Home is where it was left");
      await link(page, "See all, Your requests").click();
      assert.equal((await isAt(page, "HomeTab", ["Home", "Requests"])).params?.requestId, undefined);
      await back(page).click();
      await link(page, "See all, Guides").click();
      await isAt(page, "GuidesTab", ["Guides"]);
      await goHome(page);
    }],

    ["pulled down Home loads both lists, and says once if one of them did not come", async ({ page, net }) => {
      await readsSettled(net);
      const before = await lines(page);
      net.hold = liteRead;
      try {
        await pullDown(page);
        await until(async () => asked(net).join() === "1,1" && isPulled(page), { what: "both lists to be asked for" });
        net.hold = forReviews;
        await net.letGo();
        await page.waitForTimeout(500);
        assert.ok(await isPulled(page), "one of them is still on its way");
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await goesBackUp(page);
      // One of the two, the other one, and both.
      for (const [kind, name] of [[forReviews, "the reviews"], [forRequests, "the requests"], [liteRead, "both"]]) {
        const said = await saidSoFar(page);
        net.fail = kind;
        try {
          await pull(page);
          await toast(page, home.notRefreshed);
          await page.waitForTimeout(500);
          assert.equal(await saidSoFar(page), said + 1, `one message for ${name}`);
          assert.deepEqual(await lines(page), before, `what is there stays without ${name}`);
          await leftAtThat(page);
        } finally {
          net.fail = null;
        }
      }
    }],

    ["looked at again after half a minute, Home loads the requests and not the reviews, without a word", async (phone) => {
      const { page } = phone;
      const loads = countLoads(page);
      await pull(page);
      await lookAway(page);
      await page.waitForTimeout(500);
      assert.deepEqual(loads, { requests: 1, reviews: 1 }, "loaded a moment ago");
      const before = await lines(page);
      await passTime(page, 31000);
      await quietly(phone, liteRead, "Kitchen remodel", () => lookAway(page));
      await until(() => loads.requests === 2, { what: "the requests" });
      await page.waitForTimeout(500);
      assert.deepEqual(loads, { requests: 2, reviews: 1 });
      assert.deepEqual(await lines(page), before);
    }],

    ["a review was sent, but the list did not come after it: Home asks for the others alone, and says what is missing", async ({ page, net, own, shot }) => {
      await button(page, (await jobOf(page, 6)).join(", ")).click();
      assert.equal((await isAt(page, "HomeTab", ["Home"], ["WriteReview"])).params.jobId, own("job-6"));
      await fillReview(page, "homeowner", drafts.homeowner);
      const others = [...(await toDo(page, waiting)), ...(await jobOf(page, 1))];
      const below = [...begun(3), ...(await requests(page)), ...kitchen(2), ...tour];
      net.watch = (request, url) => {
        if (reviewGoesOut(request, url)) net.fail = forReviews;
      };
      try {
        await sendReview(page);
        await toast(page, live.sentToast);
        await goHome(page);
        await says(page, others, "Your reviews could not be loaded.", "Try again", below);
        await shot("review-sent-not-loaded", { toast: true });
      } finally {
        net.watch = null;
        net.fail = null;
      }
      await tryAgain(page).click();
      await says(page, others, below);
    }],

    ["a request was sent, but the list did not come after it: the earlier ones stay, and Try again brings it", async ({ page, net, people, shot }) => {
      const form = page.locator(shown("RequestProject"));
      const field = (name) => form.getByLabel(name, { exact: true });
      const reviews = [...(await toDo(page, waiting)), ...(await jobOf(page, 1))];
      await button(page, begun(3).join(", ")).click();
      await field(copy.match.name).fill(people.homeowner.name);
      await field(copy.match.email).fill(people.homeowner.email);
      net.fail = forRequests;
      let today;
      try {
        await form.getByRole("button", { name: copy.match.submit, exact: true }).click();
        await form.getByText(copy.match.doneTitle, { exact: true }).waitFor();
        today = `Sent ${await day(page, Date.now())}`;
        await close(page).click();
        await says(page, reviews, await requests(page), "Your requests could not be loaded.", "Try again", anotherOne, kitchen(2), tour);
        await shot("request-sent-not-loaded");
        await leftAtThat(page);
      } finally {
        net.fail = null;
      }
      await tryAgain(page).click();
      const rows = ["Bathroom remodel", today, "Bathroom remodel", await sent(page, latest)];
      await says(page, reviews, "Your requests", "See all", rows, anotherOne, kitchen(2), tour);
    }],

    ["once a request was sent, it comes before the offer", async ({ page, net, shot }) => {
      const { whole, loading, reviews, sentOnes, rest } = await afterOpening(page);
      assert.deepEqual([reviews[0], sentOnes[0], rest[0]], [home.toDo, "Your requests", home.checklist], "the homeowner has all of it");
      // While the first load is held back nothing stands above the place of the requests that
      // would go there once they come, and what stands above it stays where it is.
      const place = async () => (await onHome(page).getByRole("heading", { name: "Your requests", exact: true }).boundingBox()).y;
      net.hold = forRequests;
      let before;
      try {
        await page.reload();
        await says(page, loading);
        before = await place();
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await says(page, whole);
      assert.equal(await place(), before);
      await another(page).scrollIntoViewIfNeeded();
      await shot("offer-beneath-the-requests");
      assert.equal(await block(page).count(), 0, "there is one way to the form");
      const look = await another(page).evaluate((element) => [getComputedStyle(element).backgroundColor, element.getBoundingClientRect().width]);
      assert.deepEqual(look, [rgb(colors.brand), 390 - 2 * 16], "the app's main button, as wide as the page");

      // It opens the form. With a request begun in there the block stands on top again, and
      // there is no button.
      const form = page.locator(shown("RequestProject"));
      const typed = async (from, postal) => {
        await from(page).click();
        await isAt(page, "HomeTab", ["Home"], ["RequestProject"]);
        await form.getByLabel(copy.match.postal, { exact: true }).fill(postal);
        await close(page).click();
      };
      await typed(another, "M4C");
      await says(page, reviews, home.continue, copy.match.stepOf(1, 3), sentOnes, rest);
      assert.equal(await another(page).count(), 0);
      await typed(block, "");
      await says(page, whole);
    }],

    ["Home opens as it is going to stay", async ({ page, net }) => {
      const { whole } = await afterOpening(page);
      await page.addInitScript(watchHome, [WATCH, LONGEST]);
      await page.evaluate((key) => sessionStorage.setItem(key, "yes"), WATCH);
      // All that stands on Home is asked for at once, and the requests come last.
      net.watch = (request, url) => forRequests(request, url) && new Promise((goOn) => setTimeout(goOn, 500));
      try {
        await page.reload();
        await says(page, whole);
        assert.deepEqual(await page.evaluate(() => globalThis.__drawn), [whole.join()], "what Home said from its first moment on");
      } finally {
        net.watch = null;
        await page.evaluate((key) => sessionStorage.removeItem(key), WATCH);
      }
    }],

    ["the start loses no time: the lists are asked for while the fonts are still on their way", async ({ page, net }) => {
      const { whole } = await afterOpening(page);
      const aFont = (request, url) => url.pathname.endsWith(".ttf");
      net.hold = (request, url) => aFont(request, url) || liteRead(request, url);
      try {
        await page.reload({ waitUntil: "commit" });
        await until(() => held(net, aFont) > 0 && !asked(net).includes(0), { timeout: 10000, what: "both lists to be asked for" });
        assert.equal(await onHome(page).count(), 0, "without its fonts the app is not open yet");
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await onHome(page).waitFor();
      await says(page, whole);
    }],

    ["a slow start says so", async ({ page, net, shot }) => {
      const { whole, loading } = await afterOpening(page);
      // The sign-in takes its time: the app opens after a second all the same.
      net.hold = toAuth;
      try {
        await page.reload();
        await onHome(page).waitFor({ timeout: 10000 });
        const waited = await page.evaluate(() => {
          // Those that the app waits for (fontFiles in src/theme.js, iconFont in src/ui.js).
          const fonts = performance.getEntriesByType("resource").filter(({ name }) => /(Archivo-|Ionicons)/.test(name));
          return performance.now() - Math.max(...fonts.map(({ responseEnd }) => responseEnd));
        });
        assert.ok(waited > LONGEST - 100, `Home came ${waited} ms after the fonts`);
        await says(page, copy.account.loading, match, kitchen(2), tour);
        assert.equal(await house(page).count(), 0);
        await shot("account-loading");
        // Then the requests do.
        net.hold = forRequests;
        await net.letGo();
        await says(page, loading);
        await shot("requests-loading");
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await says(page, whole);
    }],

    ["what could not be loaded stays named while Home tries again by itself, and Try again brings it", async ({ page, net, shot }) => {
      const { reviews, sentOnes, rest, whole } = await afterOpening(page);
      const cases = [
        [forRequests, [1, 0], "requests", (line) => [...reviews, "Your requests", "See all", line, "Try again", anotherOne, ...rest]],
        [forReviews, [0, 1], "reviews", (line) => [line, "Try again", ...sentOnes, anotherOne, ...rest]],
        [liteRead, [1, 1], "requests and reviews", (line) => [line, "Try again", anotherOne, ...rest]],
      ];
      for (const [kind, loads, name, withLine] of cases) {
        const words = withLine(`Your ${name} could not be loaded.`);
        // The requests are tried once more by themselves.
        const failed = () => (loads[0] ? leftAtThat(page) : null);
        try {
          net.fail = kind;
          await page.reload();
          await says(page, words);
          await failed();
          await shot(`not-loaded-${name.replaceAll(" ", "-")}`);
          // Nobody presses anything: Home tries again as it comes into view, what is missing
          // and nothing else, once however often it is looked at meanwhile, and goes on saying
          // what it says.
          net.fail = null;
          net.hold = liteRead;
          await lookAway(page);
          await until(() => asked(net).join() === loads.join(), { what: "another try" });
          await lookAway(page);
          await page.waitForTimeout(300);
          assert.deepEqual([asked(net), await lines(page)], [loads, words]);
          net.fail = kind;
          await lose(net);
          await failed();
          // Pressed in vain the button says so, in one message.
          const said = await saidSoFar(page);
          await tryAgain(page).click();
          await toast(page, home.notRefreshed);
          await failed();
          assert.deepEqual([await saidSoFar(page), await lines(page)], [said + 1, words]);
          // Then it brings what is missing. One press is enough.
          net.fail = null;
          net.hold = liteRead;
          await tryAgain(page).click();
          await until(() => asked(net).join() === loads.join(), { what: "the lists to be asked for" });
          await until(() => tryAgain(page).isDisabled(), { what: "the button to show that it works" });
          // To look at Home again meanwhile begins no other try.
          await lookAway(page);
          await page.waitForTimeout(300);
          assert.deepEqual([asked(net), await lines(page)], [loads, words]);
        } finally {
          net.fail = null;
          net.hold = null;
          await net.letGo();
        }
        await says(page, whole);
      }
    }],

    ["requests that take longer than ten seconds are there once they come", async ({ page, net, people }) => {
      const whole = await lines(page);
      await signOut(page);
      await goHome(page);
      await hurry(page, 10000);
      net.hold = forRequests;
      try {
        await signIn(page, people.homeowner);
        await goHome(page);
        await onHome(page).getByText("Your requests could not be loaded.").waitFor();
        await until(() => net.held.length === 2, { what: "the one more" });
        // The answer to the first question, while the second is on its way.
        await net.letGo(1);
        await says(page, whole);
      } finally {
        net.hold = null;
        await net.letGo();
      }
    }],

    ["reviews that take longer than twenty seconds are there once they come", async ({ page, net, people }) => {
      const whole = await lines(page);
      await signOut(page);
      await goHome(page);
      await hurry(page, 20000);
      net.hold = forReviews;
      try {
        await loadsInVain(page, "reviews", () => signIn(page, people.homeowner));
        // Home tries again as it comes into view, and that is given up as well.
        await loadsInVain(page, "reviews", () => goHome(page));
        await onHome(page).getByText("Your reviews could not be loaded.").waitFor();
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await says(page, whole);
    }],

    ["the next person finds their own Home; long names fit a narrow phone", async ({ page, people, uid, shot }) => {
      const wide = { service: "addition", postal: "", message: "Test request: a second storey.", status: "quoted", daysAgo: 3 };
      const untyped = { service: "", postal: "", message: "Test request: anything.", status: "", daysAgo: 5 };
      await seedRequests({ uid: uid.second, ...people.second }, [wide, untyped]);
      await signOut(page);
      await goHome(page);
      await says(page, match, kitchen(2), tour);
      await signIn(page, people.second);
      await goHome(page);
      const until14 = async (daysAgo) => day(page, NOW + (REVIEW_DAYS - daysAgo) * DAY);
      const long = module.exports.jobs["job-long"];
      const reviews = [home.toDo, "Review the contractor", `Until ${await until14(2)}`, `Review ${long.contractorName}`, `${long.title} · until ${await until14(1)}`];
      const theirs = ["Your requests", "See all", copy.services.addition, "Quote received", await sent(page, wide), "Match request", await sent(page, untyped)];
      await says(page, reviews, theirs, anotherOne, kitchen(2), tour);
      try {
        await page.setViewportSize({ width: 320, height: 568 });
        await shot("long-names");
        await onHome(page).evaluate((screen) => void (screen.scrollTop = 400));
        await shot("long-names-below");
        await page.setViewportSize({ width: 1180, height: 820 });
        await toTop(page);
        await shot("on-a-tablet");
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await withTextSize(page, 2, () =>
        inWindows(page, [390, 320], async (width) => {
          await onHome(page).getByText("Quote received", { exact: true }).scrollIntoViewIfNeeded();
          await shot(`long-names-large-${width}`);
          assert.deepEqual(await brokenWords(onHome(page)), [], `in a window of ${width}`);
        }));
    }],

    ["a contractor reviews the clients", async ({ page, people, own, shot }) => {
      await signOut(page);
      await signIn(page, people.contractor);
      await goHome(page);
      await until(async () => (await lines(page))[0] === home.toDo, { what: "the clients to review" });
      const [, , first] = await lines(page);
      assert.match(first, /^Review (Test H\.|Second T\.)$/);
      // None sent, so none spoken of, and the offer stands on top as for somebody new.
      await until(async () => (await lines(page)).join().includes([...match, ...kitchen(2)].join()), { what: "the block above the checklist" });
      assert.equal((await lines(page)).includes("Your requests"), false);
      await shot("contractor");
      await signOut(page);
    }],
  ],
};
