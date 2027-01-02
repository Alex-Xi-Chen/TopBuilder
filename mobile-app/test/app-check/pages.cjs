// What there is to read: Help, How it works, For contractors, About, How we review
// contractors, the legal pages and a contractor's profile; and the 3D tour. A group of the
// browser check: see run.cjs. Nobody is signed in. What Help's search finds is in
// test/help-answers.test.mjs. The tour's model is drawn here too, in a frame; how it is turned
// with a finger on a phone, and left with one, is looked at on simulators: see
// ../simulator/flows/pages.yaml and ../simulator/swipe/SwipeTests.swift.
"use strict";

const assert = require("node:assert/strict");
const { colors } = require("../../src/colors.js");
const { helpItems } = require("../../src/help-answers.js");
const { copy } = require("../../src/web/content.js");
const { serviceKeys } = require("../../src/web/data.js");
const { all, at, BUSINESS, changeDocument, DAY, jobPlan, NOW, seed, texts } = require("./data.cjs");
const {
  appTab, awayAndBack, back, bar, bodyOf, brokenWords, close, forReviews, grounds, icons, inWindows, isAt, isAtTheTop, isPulled, left, lines, lose, mayBreak, measure, offset, on, onScreen, openPart,
  pullDown, quietly, readsSettled, rest, rgb, says, scrollTo, searchField, sides, standsAlone, standsAt, toast, toFirestore, typeChosen, until, withTextSize,
} = require("./page.cjs");

const live = copy.liveReviews;
const button = (page, screen, name) => on(page, screen).getByRole("button", { name, exact: true });
const heading = (page, screen, name) => on(page, screen).getByRole("heading", { name, exact: true });
// Opens a page as the app's own parts do.
const open = (page, name, ...args) => page.evaluate(([does, what]) => void globalThis.__app.open[does](...what), [name, args]);
const toEnd = (screen) => scrollTo(screen, 1e6);

// The bar and the page beneath it (see grounds in page.cjs).
const pale = [colors.sheet, colors.sheet];
const white = [colors.paper, colors.paper];

// What the pages say, line by line: the website's texts, in its order, and what the app
// itself adds.
const stuck = ["Still stuck?", "Tell us what you need and we will reply by email.", "Contact us"];
const questions = (keys, opened) => keys.flatMap((key) => (opened.includes(key) ? helpItems[key] : [helpItems[key][0]]));
const help = ({ opened = [], found = Object.keys(helpItems) } = {}) => [
  ...copy.help.groups.flatMap(([title, keys]) => {
    const those = keys.filter((key) => found.includes(key));
    return those.length ? [title, ...questions(those, opened)] : [];
  }),
  ...stuck,
];
const numbered = (steps) => steps.map(([title, text], index) => [`${index + 1}. ${title}`, text]);
const steps = copy.how.steps.map((step, index) => ({ ...step, heading: `${index + 1}. ${step.title}`, points: copy.how.livePoints[step.id] || step.points || [] }));
const tourCard = ["Try a 3D tour", "Six example rooms"];
// Of what the website says is open or not the app says only what is not open yet.
const notYet = "Contractor profiles: Not open yet. Opens as contractors join";
const how = [
  ...steps.flatMap(({ id, heading: title, body, points, actions }) => [
    title, ...body, ...points, ...(id === "compare" ? [notYet] : []),
    ...(id === "plan" ? ["Ask the assistant"] : []), ...actions.map(([name]) => name), ...(id === "compare" ? tourCard : []),
  ]),
  "Ready to start?", copy.how.closingLead, "Get matched", "Do you run a renovation company? Apply to join.",
];
const joining = [
  copy.pros.title, copy.pros.lead, ...copy.pros.benefits.flat(), "How joining works",
  "1. Apply", "Tell us about your company. It takes about two minutes.", ...numbered(copy.pros.steps).slice(1).flat(),
];
const about = [copy.about.lead, ...copy.about.sections.flat(), copy.about.contact, "Contact us"];
const reviewing = [copy.review.lead, ...numbered(copy.review.steps).flat(), copy.review.after, "Read: how to compare contractor estimates"];
const legal = {
  Privacy: [
    "What personal information TopBuilder collects, how it is used, and the choices you have.",
    "This policy also covers the TopBuilder app. The app sends the same requests, applications, and messages as the website, to the same place, and its assistant works as the website's does. It keeps your checklist ticks and your sign-in on your device, and uses no analytics or advertising. In the app, review drafts and the people you block are kept only on this device. If you block someone while signed in, the app also lets us know, so that we can look into it.",
  ],
  Terms: ["These terms apply when you use topbuilderhome.com or the TopBuilder app. By creating an account or sending a request, you agree to them."],
};
const latest = "The latest version is always at topbuilderhome.com.";
const whole = (name) => {
  const [first, ...note] = legal[name];
  const { updated, sections } = copy.legal[name.toLowerCase()];
  return [first, updated, ...note, ...sections.flatMap(([title, items]) => [title, ...(items.length > 1 ? items.flatMap((item) => ["•", item]) : items)]), "Contact us", latest];
};

// That How it works was opened at one of its steps: its heading stands at the top, what comes
// before it is above, and VoiceOver goes on from it. (The web build has nobody to go on: a
// test build writes down where VoiceOver was led, see moveFocusTo in src/ui.js.)
async function isOpenedAt(page, id) {
  const index = steps.findIndex((step) => step.id === id);
  const [before, own] = [steps[index - 1], steps[index]].map((step) => step && heading(page, "How", step.heading));
  await isAtTheTop(page, own);
  if (before) assert.equal(await onScreen(before), false, "the step before is above");
  await isLedTo(page, steps[index].heading);
}
const isLedTo = (page, words) => until(() => page.evaluate((wanted) => globalThis.__app.ledTo().at(-1) === wanted, words), { timeout: 3000, what: "VoiceOver at the heading" });
const ledSoFar = (page) => page.evaluate(() => globalThis.__app.ledTo().length);

// The contractor's profile: who it is, and what it says while it has the two reviews of
// this group, for somebody who is signed out.
const profile = (page) => on(page, "Contractor");
const openProfile = async (page, uid) => {
  await openPart(page, "HowWeReview"); // any page, for the profile to lie on
  await open(page, "contractor", uid.contractor);
};
const leaveProfile = async (page) => {
  await back(page).click();
  await isAt(page, "AccountTab", ["Account", "HowWeReview"]);
};
const month = (jobId, side) => new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "America/Toronto" }).format(NOW - (jobPlan[jobId].daysAgo - jobPlan[jobId].reviews[side].daysAfter) * DAY);
const review = (jobId, name, text) => [text, `${name}  ·  ${copy.services[jobPlan[jobId].service]}  ·  ${month(jobId, "homeowner")}`, "Report"];
const asking = ["Requests go to TopBuilder, and we match each project with a contractor. To ask for Test Contractor Co., mention them by name in your request.", "Send a request"];
const facts = ["A contractor made up for the app's end-to-end check.", "Services", "Kitchen remodel, Bathroom remodel, Basement finish", "Area served", "Test area", "How reviews work", copy.reviews.howText, "More about reviews", "Reviews"];
const scored = ["4.5", "From 2 reviews", "Scores from homeowners", ...copy.reviews.categories.flatMap((area) => [area, "4.5"])];
const reviewed = [...review("job-published", "Test H.", texts.pairHomeowner), ...review("job-second-old", "Second T.", texts.secondOld)];
const whoItIs = ["TC", BUSINESS, ...scored, ...facts, ...reviewed, ...asking];
const notThere = "This profile could not be loaded. Check your connection and try again.";
// What a load asks for: who it is, and then the reviews.
const ofProfile = (request, url) => forReviews(request, url) && bodyOf(request).includes("/documents/contractors/");
const ofReviews = (request, url) => forReviews(request, url) && bodyOf(request).includes('"reviews"');

// The 3D tour: its rooms, each with its sentence, and the frame that the model is drawn in.
const tryIt = " Turn the model, step inside, or switch to before.";
const rooms = {
  Kitchen: "An example kitchen: a wall came out and an island went in.",
  Bathroom: "An example bathroom: the tub came out and a walk-in shower with no step went in.",
  Basement: "An example basement: a larger window, one tidy bulkhead, and a warm floor turned storage into a family room.",
  Addition: "An example rear addition: the old back wall opened onto a new room with a wall of glass.",
  Café: "An example café: a narrow shop fitted with a counter by the door, bench seating, and an accessible washroom.",
  "Whole floor": "An example main floor: two walls came out, so the kitchen, dining room, and living room became one space.",
};
const loading = "Loading the 3D tour…";
const inRoom = (name) => [...Object.keys(rooms), rooms[name] + tryIt];
const models = (page) => page.locator("iframe"); // also of a page that is not on the screen
const model = (page) => on(page, "Tour").locator('iframe[title="3D tour"]');
// Waits until the model of this room is there, with its notes beneath it, which it tells by
// itself, and gives those: a number, a title and a text each.
async function isBuilt(page, room) {
  const before = inRoom(room);
  let is;
  await until(async () => (is = await lines(page)).length > before.length + 1 && !is.includes(loading), { timeout: 30000, what: `the ${room} to be built` });
  const notes = is.slice(before.length);
  assert.deepEqual(is.slice(0, before.length), before);
  assert.deepEqual(notes.filter((_, index) => index % 3 === 0), Array.from({ length: notes.length / 3 }, (_, index) => String(index + 1)));
  return notes;
}
// A finger that is put down on a part of the page, or goes from it, and whether the page can be
// scrolled.
const touch = (part, type) =>
  part.evaluate((target, kind) => {
    const finger = new Touch({ identifier: 1, target });
    const down = kind === "touchstart" ? [finger] : [];
    target.dispatchEvent(new TouchEvent(kind, { bubbles: true, cancelable: true, touches: down, targetTouches: down, changedTouches: [finger] }));
  }, type);
const scrolls = (page) => on(page, "Tour").evaluate((element) => getComputedStyle(element).overflowY !== "hidden");
// The page in the frame, and what it says to the app. And that the app hears nothing of it for
// now: begun while there is no model, or the app listens first. What a model says once it is
// built it says only once: after `hasTold` nothing more comes of it by itself, and with `comes`
// it says the same again to an app that did not hear it.
const viewer = async (page) => (await model(page).elementHandle()).contentFrame();
const tells = async (page, message) => (await viewer(page)).evaluate((text) => parent.postMessage(text, "*"), JSON.stringify(message));
const unheard = (page, is) =>
  page.evaluate((quiet) => {
    if (globalThis.__quiet === undefined) window.addEventListener("message", (event) => globalThis.__quiet && event.stopImmediatePropagation(), true);
    globalThis.__quiet = quiet;
  }, is);
const whileUnheard = async (page, work) => {
  await unheard(page, true);
  try {
    await work();
  } finally {
    await unheard(page, false);
  }
};
const hasTold = async (page) => {
  const frame = await viewer(page);
  await frame.waitForFunction(() => window.tour, undefined, { timeout: 30000 });
  return frame;
};
const comes = async (page) => {
  const frame = await hasTold(page);
  await unheard(page, false);
  await tells(page, { type: "ready", hotspots: await frame.evaluate(() => window.tour.hotspots) });
};

module.exports = {
  people: ["homeowner", "contractor", "second"],
  jobs: { "job-published": jobPlan["job-published"], "job-second-old": jobPlan["job-second-old"] },
  steps: [
    ["Help: search in the bar, nothing found, answers stay open until pressed again", async ({ page, shot }) => {
      const screen = on(page, "Help");
      const question = (key) => button(page, "Help", helpItems[key][0]);
      const isOpen = (key) => question(key).getAttribute("aria-expanded");
      await openPart(page, "Help");
      await bar(page, "Help centre");
      await says(page, help());
      assert.deepEqual(await grounds(page), pale);
      await shot("help");
      // In any order: what was open stays so, and the question stays under the finger.
      const opened = [];
      for (const key of ["wait", "what", "proFee"]) {
        assert.equal(await isOpen(key), "false");
        await question(key).scrollIntoViewIfNeeded();
        const { y } = await question(key).boundingBox();
        await question(key).click();
        opened.push(key);
        await says(page, help({ opened }));
        assert.equal(await isOpen(key), "true");
        const [asked, told] = [await question(key).boundingBox(), await screen.getByText(helpItems[key][1], { exact: true }).boundingBox()];
        assert.equal(asked.y, y);
        assert.ok(told.y >= asked.y + asked.height, "the answer stands below its question");
      }
      // Beside each question stands a sign, paler than its words: whether it can be opened or closed.
      const keys = copy.help.groups.flatMap(([, those]) => those);
      assert.deepEqual((await icons(screen)).map(({ name, color }) => [name, color]), keys.map((key) => [opened.includes(key) ? "remove" : "add", rgb(colors.field)]));
      await scrollTo(screen, 0);
      await shot("help-opened");

      // The search looks through questions and answers, and what was open is so again.
      const field = await searchField(page, "Search answers");
      for (const [typed, found] of [["Toronto", ["what", "area"]], ["FEE? ", ["proFee"]], ["reset  link.", ["password"]]]) {
        await field.fill(typed);
        await says(page, help({ opened, found }));
      }
      await shot("help-found");
      await field.fill("zzz");
      await says(page, "No answers match that search.", "Clear search", ...stuck);
      await standsAlone(page, "No answers match that search.", "Clear search");
      await until(() => page.evaluate(() => globalThis.__app.said().at(-1) === "No answers match that search."), { timeout: 3000, what: "VoiceOver to say so" });
      await shot("help-nothing");
      await button(page, "Help", "Clear search").click();
      await says(page, help({ opened }));
      assert.equal(await field.count(), 0, "the field is closed");
      // Its end can be brought above the keyboard, as that of Guides (see guides.cjs).
      await page.evaluate(() => globalThis.__app.keyboard(300));
      await until(() => screen.evaluate((element) => __given(element).contentInset?.bottom > 200), { timeout: 3000, what: "Help to reach beyond its end" }).finally(() => page.evaluate(() => globalThis.__app.keyboard(0)));

      // Pressed again a question closes, and no other.
      await question("what").click();
      await says(page, help({ opened: ["wait", "proFee"] }));
      assert.equal(await isOpen("what"), "false");
      // To the form, and back to the same place.
      const end = await toEnd(screen);
      await button(page, "Help", "Contact us").click();
      await isAt(page, "AccountTab", ["Account", "Help"], ["Contact"]);
      await close(page).click();
      await isAt(page, "AccountTab", ["Account", "Help"]);
      assert.equal(await offset(screen), end);
    }],

    ["How it works opened at reviews goes there, also the second time", async ({ page, uid, shot }) => {
      const way = button(page, "Contractor", "More about reviews");
      await openProfile(page, uid);
      await way.scrollIntoViewIfNeeded({ timeout: 25000 });
      await rest(page);
      const place = await offset(profile(page));
      assert.ok(place > 0);
      for (let time = 0; time < 2; time += 1) {
        await way.click();
        await isAt(page, "AccountTab", ["Account", "HowWeReview", "Contractor", "How"]);
        await isOpenedAt(page, "reviews");
        if (!time) await shot("how-at-reviews");
        // Who has gone elsewhere since stays there.
        const led = await ledSoFar(page);
        await scrollTo(on(page, "How"), 100);
        await page.waitForTimeout(300);
        assert.equal(await offset(on(page, "How")), 100);
        assert.equal(await ledSoFar(page), led);
        await back(page).click();
        await isAt(page, "AccountTab", ["Account", "HowWeReview", "Contractor"]);
        assert.equal(await offset(profile(page)), place);
      }
      // Asked for while it is open, in the sheet that lies over it: an answer in Ask can lead
      // there. The sheet goes, and the page to its step, wherever it was.
      await way.click();
      await isOpenedAt(page, "reviews");
      for (const y of [0, 100]) {
        await scrollTo(on(page, "How"), y);
        await open(page, "request");
        await open(page, "ask");
        await isAt(page, "AccountTab", ["Account", "HowWeReview", "Contractor", "How"], ["RequestProject", "Ask"]);
        const led = await ledSoFar(page);
        await open(page, "how", "reviews");
        await isAt(page, "AccountTab", ["Account", "HowWeReview", "Contractor", "How"]);
        await isOpenedAt(page, "reviews");
        assert.equal(await ledSoFar(page), led + 1, "once");
      }
    }],

    ["How it works opens at each of its steps, in every window, and without one at its top", async ({ page }) => {
      const at = (section) => open(page, "tab", "AccountTab", { name: "How", params: { section } });
      // The last ones (`atEnd`) the page is too short for in a tall window: it is at its end then,
      // and shows them in one.
      const each = async (atEnd = 0) => {
        for (const [index, { id, heading: name }] of steps.entries()) {
          await at(id);
          if (index < steps.length - atEnd) {
            await isOpenedAt(page, id);
            continue;
          }
          await isLedTo(page, name);
          await until(async () => (await left(on(page, "How"))) < 1, { timeout: 3000, what: "the page's end" });
          assert.ok(await onScreen(heading(page, "How", name)));
        }
      };
      await inWindows(page, [390, 320, 440], () => each(), { 320: 568, 440: 956 });
      await withTextSize(page, 2, () => each());
      // An iPad on its side, and held upright.
      await inWindows(page, [1180], () => each(1), { 1180: 820 });
      await inWindows(page, [820], () => each(2), { 820: 1180 });
      const led = await ledSoFar(page);
      for (const section of ["", undefined]) {
        await at(section);
        await says(page, how);
        await page.waitForTimeout(200);
        assert.equal(await offset(on(page, "How")), 0);
      }
      // Nor is somebody led there who has gone elsewhere by then.
      await page.evaluate(() => {
        globalThis.__app.open.how("reviews");
        globalThis.__app.open.tab("HomeTab");
      });
      await appTab(page, copy.nav.account).click();
      await isAt(page, "AccountTab", ["Account", "How", "How"]);
      await isAtTheTop(page, heading(page, "How", steps.find(({ id }) => id === "reviews").heading));
      assert.equal(await ledSoFar(page), led);
    }],

    ["each row and button of How it works leads where it says", async ({ page, shot }) => {
      const screen = on(page, "How");
      await openPart(page, "How");
      await bar(page, "How it works");
      await says(page, how);
      assert.deepEqual(await grounds(page), pale);
      await shot("how");
      // What opens a page is a row at the end of its step's card, with the sign that such a row
      // has everywhere. The one button among the steps, which opens the form, stands with the
      // words. Nothing else has a sign, but for the ticks of the points.
      const rows = { plan: ["Ask the assistant", "Read the guides", "Open the checklists"], compare: ["How we review contractors"], hire: ["What a good contract includes"] };
      const [tick, chevron] = [["checkmark", 20, colors.ink], ["chevron-forward", 18, colors.field]].map(([name, size, color]) => ({ name, size, color: rgb(color) }));
      for (const { id, heading: name, points } of steps) {
        const card = heading(page, "How", name).locator("xpath=following-sibling::*[1]");
        const its = rows[id] || [];
        assert.deepEqual(await card.getByRole("button").evaluateAll((all) => all.map((one) => one.ariaLabel || one.textContent)), id === "match" ? ["Get matched"] : its, name);
        assert.deepEqual(await icons(card), [...points.map(() => tick), ...its.map(() => chevron)], name);
        // The card ends as far below the last of its words, or the button, as it begins above the
        // first. Rows take all of its width, and have nothing below them but the card's line.
        const [above, below, beside] = await card.evaluate((box, isRows) => {
          const edges = box.getBoundingClientRect();
          const all = [...box.querySelectorAll("[role=button]")].map((part) => part.getBoundingClientRect());
          const words = [...box.querySelectorAll("[dir=auto], [role=button]")].filter((part) => !isRows || !part.closest("[role=button]")).map((part) => part.getBoundingClientRect());
          const end = isRows ? Math.min(...all.map(({ top }) => top)) : edges.bottom;
          return [
            Math.min(...words.map(({ top }) => top)) - edges.top,
            end - Math.max(...words.map(({ bottom }) => bottom)),
            isRows ? [edges.bottom - Math.max(...all.map(({ bottom }) => bottom)), ...all.map(({ width }) => edges.width - width)] : [],
          ].map((room) => (Array.isArray(room) ? room.map(Math.round) : Math.round(room)));
        }, its.length > 0);
        assert.deepEqual([above, below, beside], [17, 17, its.length ? [1, ...its.map(() => 2)] : []], name);
      }
      // What is not open yet is said as a second line, and begins where the words begin.
      const [said, body] = [notYet, steps.find(({ id }) => id === "compare").body[0]].map((text) => screen.getByText(text, { exact: true }));
      assert.deepEqual(await said.evaluate((text) => [getComputedStyle(text).fontSize, getComputedStyle(text).color]), ["15px", rgb(colors.ink3)]);
      assert.equal((await said.boundingBox()).x, (await body.boundingBox()).x);
      const here = ["Account", "How"];
      const [link, press] = ["link", "button"].map((role) => (name) => screen.getByRole(role, { name, exact: true }));
      const leads = [
        // To the first screen of another tab.
        [press("Ask the assistant"), "AskTab", ["Ask"]],
        [press("Read the guides"), "GuidesTab", ["Guides"]],
        [press("Open the checklists"), "ChecklistsTab", ["Checklists"]],
        // To the request's form, from its step and from the end.
        [press("Get matched").first(), "AccountTab", here, ["RequestProject"]],
        [press("Get matched").last(), "AccountTab", here, ["RequestProject"]],
        // To another page.
        [press("How we review contractors"), "AccountTab", [...here, "HowWeReview"]],
        [press("Try a 3D tour, Six example rooms"), "AccountTab", [...here, "Tour"]],
        [press("What a good contract includes"), "AccountTab", [...here, "Guide"]],
        [link("Do you run a renovation company? Apply to join."), "AccountTab", [...here, "ForContractors"]],
      ];
      assert.equal(await press("Get matched").count(), 2);
      for (const [way, tab, stack, sheet = null] of leads) {
        await way.scrollIntoViewIfNeeded();
        await rest(page);
        const place = await offset(screen);
        await way.click();
        const { name, params } = await isAt(page, tab, stack, sheet);
        if (name === "Guide") assert.equal(params.id, "renovation-contract");
        if (sheet) {
          assert.equal(await typeChosen(page), undefined);
          await close(page).click();
        } else if (tab !== "AccountTab") await appTab(page, copy.nav.account).click();
        else await back(page).click();
        await isAt(page, "AccountTab", here);
        assert.equal(await offset(screen), place, "the page is where it was left");
      }
    }],

    ["For contractors does not speak of a form below", async ({ page, own, shot }) => {
      const screen = on(page, "ForContractors");
      const faq = (opened = []) => ["Questions from contractors", ...questions(copy.pros.faqKeys, opened)];
      const begins = async (wanted) => {
        let is;
        await until(async () => (is = (await lines(page)).slice(0, wanted.length)).join("\n") === wanted.join("\n"), { timeout: 5000 }).catch(() => assert.deepEqual(is, wanted));
      };
      await openPart(page, "ForContractors");
      await bar(page, "For contractors");
      await begins([...joining, ...faq(), "Apply to join"]);
      assert.ok(!(await lines(page)).some((line) => /\bbelow\b/i.test(line)), "nothing is below");
      assert.deepEqual(await grounds(page), pale);
      await shot("for-contractors");
      // Its questions open as Help's do.
      for (const key of ["proWhen", "proFee"]) await button(page, "ForContractors", helpItems[key][0]).click();
      await begins([...joining, ...faq(["proFee", "proWhen"]), "Apply to join"]);
      await button(page, "ForContractors", helpItems.proWhen[0]).click();
      await begins([...joining, ...faq(["proFee"]), "Apply to join"]);

      // The application, until it gets a form of its own: it arrives as from 1.2.0.
      const email = own("applying@example.test");
      const typed = { company: "Test Company", contactName: "Test Applicant", email, phone: "416-555-0100", city: "Test City", intro: "A company made up for the app's end-to-end check." };
      for (const [field, text] of Object.entries(typed)) await screen.getByLabel(copy.pros[field], { exact: true }).fill(text);
      assert.deepEqual(await screen.getByRole("radio").evaluateAll((all) => all.map((one) => one.getAttribute("aria-label"))), serviceKeys.map((key) => copy.services[key]));
      await screen.getByRole("radio", { name: copy.services.basement, exact: true }).click();
      await heading(page, "ForContractors", "Apply to join").scrollIntoViewIfNeeded();
      await shot("for-contractors-form");
      await button(page, "ForContractors", "Send application").click();
      await toast(page, "Application sent. We will reply by email.");
      const [sent, ...others] = await all("contractorApplications", email);
      assert.deepEqual(others, []);
      assert.deepEqual({ ...sent, createdAt: typeof sent.createdAt?.toMillis }, { ...typed, service: "basement", status: "new", source: "app", createdAt: "function" });
    }],

    ["About and How we review contractors: the whole text, and the way on", async ({ page, shot }) => {
      for (const [name, title, text, leads, stack, sheet = null] of [
        ["About", "About TopBuilder", about, "Contact us", ["Account", "About"], ["Contact"]],
        ["HowWeReview", "How we review contractors", reviewing, "Read: how to compare contractor estimates", ["Account", "HowWeReview", "Guide"]],
      ]) {
        await openPart(page, name);
        await bar(page, title);
        await says(page, text);
        assert.deepEqual(await grounds(page), pale);
        await shot(name);
        const place = await toEnd(on(page, name));
        await button(page, name, leads).click();
        const { params } = await isAt(page, "AccountTab", stack, sheet);
        if (!sheet) assert.equal(params.id, "contractor-estimates");
        await (sheet ? close(page) : back(page)).click();
        await isAt(page, "AccountTab", ["Account", name]);
        assert.equal(await offset(on(page, name)), place);
      }
    }],

    ["the legal pages keep their first sentence, date and text, the Privacy Policy its note, and Contact us opens the sheet", async ({ page, shot }) => {
      const link = (name, words) => on(page, name).getByRole("link", { name: words, exact: true });
      // Where a link would open the browser.
      await page.evaluate(() => {
        globalThis.__outside = [];
        window.open = (url) => void globalThis.__outside.push(String(url));
      });
      for (const [name, title] of [["Privacy", "Privacy Policy"], ["Terms", "Terms of Service"]]) {
        await openPart(page, name);
        await bar(page, title);
        await says(page, whole(name));
        assert.deepEqual(await mayBreak(on(page, name)), [], "a line has room for every address");
        assert.deepEqual(await grounds(page), white);
        await shot(name.toLowerCase());
        await link(name, latest).click();
        await until(() => page.evaluate((address) => globalThis.__outside.at(-1) === address, `https://topbuilderhome.com/#${name.toLowerCase()}`), { timeout: 3000, what: "the browser to open" });
        const end = await toEnd(on(page, name));
        await link(name, "Contact us").click();
        await isAt(page, "AccountTab", ["Account", name], ["Contact"]);
        // The same page lies in the sheet, over the form, and leads back to that.
        await link("Contact", name === "Terms" ? copy.auth.terms : copy.auth.privacy).click();
        await isAt(page, "AccountTab", ["Account", name], ["Contact", name]);
        await bar(page, title);
        await says(page, whole(name));
        await link(name, "Contact us").click();
        await isAt(page, "AccountTab", ["Account", name], ["Contact"]);
        await close(page).click();
        await isAt(page, "AccountTab", ["Account", name]);
        assert.equal(await offset(on(page, name)), end);
      }
      // Beside a point's sign a line is shorter: with somewhat larger text an address may break
      // there, while the same one still has room in a text without a sign.
      const points = copy.legal.privacy.sections.flatMap(([, items]) => (items.length > 1 ? items : [])).filter((item) => item.includes("@"));
      assert.equal(points.length, 1);
      await openPart(page, "Privacy");
      await withTextSize(page, 1.4, async () => {
        await until(async () => (await mayBreak(on(page, "Privacy"))).length, { timeout: 3000, what: "an address that may break" });
        assert.deepEqual((await mayBreak(on(page, "Privacy"))).map(([spoken]) => spoken), points);
      });
      // Beyond that the sign stands in the text, and the address has a whole line again.
      await withTextSize(page, 1.45, () => until(async () => !(await mayBreak(on(page, "Privacy"))).length, { timeout: 3000, what: "room for every address" }));
      // On a phone where nothing can open a link the press is answered with a word.
      await page.evaluate(() => {
        window.open = () => {
          throw new Error("No browser.");
        };
      });
      await link("Privacy", latest).click();
      await toast(page, "This device could not open that link.");
    }],

    ["a contractor's name moves into the bar, Send a request opens the form, and a profile that is gone says so", async ({ page, uid, shot }) => {
      const screen = profile(page);
      const request = button(page, "Contractor", "Send a request");
      await openProfile(page, uid);
      await says(page, whoItIs);
      await bar(page, "");
      assert.deepEqual(await grounds(page), pale);
      await shot("contractor");
      // The name stands in the bar once it can no longer be read in the page.
      const name = await heading(page, "Contractor", BUSINESS).locator("xpath=..").boundingBox();
      const end = name.y + name.height - (await measure(page)).bar;
      for (const [place, inTheBar] of [[end - 1, ""], [end + 1, BUSINESS], [end - 1, ""], [1e6, BUSINESS]]) {
        await scrollTo(screen, place);
        await bar(page, inTheBar);
      }
      // The button stays where it is, with its line, as far as the page moves, and what the
      // page ends with is to be read above it.
      const last = on(page, "Contractor").getByRole("button", { name: /^Report/ }).last();
      assert.ok(await onScreen(last), "the page's end stands above the button");
      const foot = await request.boundingBox();
      assert.ok(foot.y > (await measure(page)).button && foot.y + foot.height < (await measure(page)).tabs);
      await shot("contractor-end");
      await scrollTo(screen, 0);
      assert.deepEqual(await request.boundingBox(), foot);
      // It is as wide as what stands in the page, in a bar that is as wide as the window.
      await inWindows(page, [320, 390, 414], async (width) => {
        const margin = width < 414 ? 16 : 20;
        await standsAt(request, [margin, margin], "the button");
        await standsAt(screen.getByTestId("fixed-button"), [0, 0], "its bar");
      });
      const place = await scrollTo(screen, 200);
      await request.click();
      await isAt(page, "AccountTab", ["Account", "HowWeReview", "Contractor"], ["RequestProject"]);
      await close(page).click();
      await isAt(page, "AccountTab", ["Account", "HowWeReview", "Contractor"]);
      assert.equal(await offset(screen), place);

      // Staff take it down: looked at again it is gone, and it is not kept for the next time.
      await changeDocument("contractors", uid.contractor, { active: false });
      await awayAndBack(page);
      await says(page, "This profile is not available.");
      await standsAlone(page, "This profile is not available.");
      await bar(page, "");
      await shot("contractor-gone");
      await leaveProfile(page);
      await open(page, "contractor", uid.contractor);
      assert.equal(await on(page, "Contractor").getByText(BUSINESS, { exact: true }).count(), 0);
      await says(page, "This profile is not available.");
      // And up again.
      await changeDocument("contractors", uid.contractor, { active: true });
      await awayAndBack(page);
      await says(page, whoItIs);
      await leaveProfile(page);
    }],

    ["a profile is there at once the second time, and loads again in view alone, without a word", async ({ page, net, uid, shot }) => {
      let asked = 0;
      net.watch = (request, url) => void (asked += Number(ofProfile(request, url)));
      const again = async (begin, what) => {
        const before = asked;
        await begin();
        await until(() => asked === before + 1, { timeout: 5000, what });
      };
      try {
        // Once the app has started anew nothing is kept.
        await page.reload();
        await appTab(page, copy.nav.account).waitFor();
        net.hold = ofProfile;
        await openProfile(page, uid);
        await says(page, "Loading the profile…");
        await standsAlone(page, "Loading the profile…");
        await shot("contractor-loading");
        net.hold = null;
        await net.letGo();
        await says(page, whoItIs);
        await leaveProfile(page);
        // Shown as it was, while it is asked for again.
        await quietly({ page, net }, ofProfile, texts.secondOld, () => open(page, "contractor", uid.contractor));
        await says(page, whoItIs);
        // Looked at again, after a page over it and after another app. What lies under
        // another page does not ask.
        await open(page, "how", "reviews");
        await isAt(page, "AccountTab", ["Account", "HowWeReview", "Contractor", "How"]);
        const before = asked;
        await awayAndBack(page);
        await page.waitForTimeout(500);
        assert.equal(asked, before, "not while it is covered");
        await again(() => back(page).click(), "the profile to be asked for in view");
        await says(page, whoItIs);
        await again(() => awayAndBack(page), "the profile to be asked for on return");
        // What has come meanwhile is there, and the page stays where it is.
        const place = await scrollTo(profile(page), 200);
        await changeDocument("contractors", uid.contractor, { area: "Another test area" });
        await again(() => awayAndBack(page), "the profile to be asked for on return");
        await until(async () => (await lines(page)).includes("Another test area"), { timeout: 5000, what: "the new area" });
        assert.equal(await offset(profile(page)), place);
        await changeDocument("contractors", uid.contractor, { area: "Test area" });
        await leaveProfile(page);
      } finally {
        net.watch = null;
      }
    }],

    ["another contractor's profile shows nothing of the one before, and says so if there are no reviews", async ({ page, net, uid, own, shot }) => {
      const [other, name] = [own("contractor-without-reviews"), "Another Testconstruction"];
      await changeDocument("contractors", other, { name, services: ["kitchen"], area: "Another test area", intro: "Made up for this check as well.", active: true });
      await openProfile(page, uid);
      await says(page, whoItIs);
      await leaveProfile(page);
      // Neither while it loads nor if that fails.
      net.hold = ofProfile;
      await open(page, "contractor", other);
      await says(page, "Loading the profile…");
      await until(() => net.held.length, { timeout: 5000, what: "the profile to be asked for" });
      await lose(net);
      await says(page, notThere, "Try again");
      await button(page, "Contractor", "Try again").click();
      await says(
        page, "AT", name, "Made up for this check as well.", "Services", "Kitchen remodel", "Area served", "Another test area",
        "How reviews work", copy.reviews.howText, "More about reviews", "Reviews", "No reviews have been published yet.",
        asking.map((words) => words.replace(BUSINESS, name)),
      );
      await shot("contractor-without-reviews");
      // On a narrow phone its long word has no room beside the monogram: the name stands beneath.
      await inWindows(page, [390, 320], async (width) => {
        const [sign, words] = [profile(page).getByText("AT", { exact: true }).locator("xpath=.."), heading(page, "Contractor", name)];
        const isBeneath = async () => (await words.boundingBox()).y >= (await sign.boundingBox()).y + 64;
        await until(async () => (await isBeneath()) === (width === 320), { timeout: 3000, what: `the name to find its place in a window of ${width}` });
        assert.deepEqual(await brokenWords(profile(page)), [], `in a window of ${width}`);
      });
      await leaveProfile(page);
    }],

    ["of two loads the newer one counts, and a profile without its reviews does not take the place of the whole one", async ({ page, net, uid }) => {
      const isKept = async (words) => {
        await leaveProfile(page);
        await quietly({ page, net }, ofProfile, words, () => open(page, "contractor", uid.contractor));
      };
      await openProfile(page, uid);
      await says(page, whoItIs);
      // Asked for before a change and told of it late, when the page has the newer one already.
      net.hold = ofProfile;
      await awayAndBack(page);
      await until(() => net.held.length, { timeout: 5000, what: "the profile to be asked for" });
      net.hold = null;
      const [late] = net.held.splice(0);
      const response = await late.fetch();
      await changeDocument("contractors", uid.contractor, { area: "Another test area" });
      await pullDown(page);
      const newer = whoItIs.map((line) => (line === "Test area" ? "Another test area" : line));
      await says(page, newer);
      await late.fulfill({ response });
      await readsSettled(net);
      await says(page, newer);
      await isKept("Another test area");
      await changeDocument("contractors", uid.contractor, { area: "Test area" });
      await pullDown(page);
      await says(page, whoItIs);
      // And one that comes without its reviews.
      net.fail = ofReviews;
      await pullDown(page);
      await toast(page, live.reviewsFailed);
      net.fail = null;
      await isKept(texts.secondOld);
      await says(page, whoItIs);
      await leaveProfile(page);
    }],

    ["a profile pulled down loads again, and says so if it cannot; one that never came can be tried again", async ({ page, net, uid, shot }) => {
      const noReviews = live.reviewsFailed;
      const said = () => page.evaluate(() => globalThis.__app.said().length);
      await openProfile(page, uid);
      await says(page, whoItIs);
      // Quietly by itself, and with a word for whoever pulls.
      net.fail = toFirestore;
      const before = await said();
      await awayAndBack(page);
      await page.waitForTimeout(1000);
      assert.equal(await said(), before);
      await pullDown(page);
      await toast(page, notThere);
      await says(page, whoItIs);
      assert.equal(await isPulled(page), false);
      // The same if only its reviews did not come.
      net.fail = ofReviews;
      await pullDown(page);
      await toast(page, noReviews);
      await says(page, whoItIs);
      net.fail = null;
      await seed({ homeowner: uid.homeowner, contractor: uid.contractor }, {});
      await pullDown(page);
      await says(page, whoItIs);
      // But not to somebody who has left the page by then.
      net.hold = ofProfile;
      const told = await said();
      await pullDown(page);
      await until(() => net.held.length, { timeout: 5000, what: "the profile to be asked for" });
      await leaveProfile(page);
      await lose(net);
      await page.waitForTimeout(1000);
      assert.equal(await said(), told, "told on another page");

      // Without one to go on showing: first the reviews alone are missing, then all of it. Who
      // presses the button once more while it loads does not make it load twice.
      const again = button(page, "Contractor", "Try again");
      const twice = async () => {
        net.hold = ofProfile;
        await again.click();
        await until(() => net.held.length, { timeout: 5000, what: "the profile to be asked for" });
        await again.click({ force: true });
        await page.waitForTimeout(300);
        assert.equal(net.held.length, 1, "one load");
        net.hold = null;
        await net.letGo();
      };
      await page.reload();
      await appTab(page, copy.nav.account).waitFor();
      net.fail = ofReviews;
      await openProfile(page, uid);
      await says(page, "TC", BUSINESS, ...facts, noReviews, "Try again", ...asking);
      await shot("contractor-no-reviews");
      net.fail = toFirestore;
      await again.click();
      await toast(page, notThere);
      net.fail = null;
      await twice();
      await says(page, whoItIs);

      await page.reload();
      await appTab(page, copy.nav.account).waitFor();
      net.fail = toFirestore;
      await openProfile(page, uid);
      await says(page, notThere, "Try again");
      await standsAlone(page, notThere, "Try again");
      await shot("contractor-failed");
      await again.click();
      await toast(page, notThere);
      net.fail = null;
      await twice();
      await says(page, whoItIs);
      await back(page).click();
    }],

    ["the 3D tour runs only while it is on the screen", async ({ page, shot }) => {
      await openPart(page, "How");
      await button(page, "How", "Try a 3D tour, Six example rooms").click();
      await isAt(page, "AccountTab", ["Account", "How", "Tour"]);
      await bar(page, "3D tour");
      assert.deepEqual(await grounds(page), pale);
      const notes = await isBuilt(page, "Kitchen");
      await shot("tour");
      // Gone while another tab is open, or a sheet lies over it, and there again after that,
      // from its start. The page stays where it was scrolled to: its notes do not go meanwhile.
      await toEnd(on(page, "Tour"));
      const place = await offset(on(page, "Tour"));
      assert.ok(place > 100, `the page is scrolled by ${place} points only`);
      for (const [leave, backAgain] of [
        [() => appTab(page, copy.nav.guides).click(), () => appTab(page, copy.nav.account).click()],
        [() => open(page, "request"), () => close(page).click()],
      ]) {
        assert.equal(await model(page).count(), 1);
        await leave();
        await until(async () => !(await models(page).count()), { timeout: 3000, what: "the model to stop" });
        await unheard(page, true);
        await backAgain();
        await says(page, ...inRoom("Kitchen"), loading, ...notes);
        assert.equal(await offset(on(page, "Tour")), place);
        await unheard(page, false);
        assert.equal(await model(page).count(), 1);
        await open(page, "tab", "HomeTab"); // also while it is being built
        await until(async () => !(await models(page).count()), { timeout: 3000, what: "the model to stop" });
        await appTab(page, copy.nav.account).click();
        assert.deepEqual(await isBuilt(page, "Kitchen"), notes);
      }
      await back(page).click();
      await until(async () => !(await models(page).count()), { timeout: 3000, what: "the model to go with its page" });
    }],

    ["each of the six rooms has its sentence, its model and its notes", async ({ page, shot }) => {
      await unheard(page, true);
      await open(page, "tour");
      for (const name of Object.keys(rooms)) {
        await button(page, "Tour", name).click();
        await says(page, ...inRoom(name), loading);
        const chosen = await on(page, "Tour").getByRole("button").evaluateAll((all) => all.filter((one) => one.getAttribute("aria-selected") === "true").map((one) => one.innerText));
        assert.deepEqual(chosen, [name]);
        if (name !== "Kitchen") continue;
        // The words that it loads stand in the middle of its box, and nothing else is there.
        const cover = on(page, "Tour").getByText(loading, { exact: true }).locator("xpath=..");
        const inside = await model(page).boundingBox();
        assert.deepEqual(await cover.boundingBox(), inside);
        await shot("tour-loading");
      }
      await unheard(page, false);
      const told = [];
      for (const name of Object.keys(rooms)) {
        await button(page, "Tour", name).click();
        told.push((await isBuilt(page, name)).join());
        await shot(`tour-${name.replace(/\W/g, "")}`);
      }
      assert.equal(new Set(told).size, 6, "six rooms with notes of their own");
      await back(page).click();
    }],

    ["the model and its buttons are in sight as the tour opens", async ({ page }) => {
      // Its buttons stand at the foot of its box. As long as the page is at its top that ends 12
      // points above the tab bar, unless it is as tall as it can be at the most before.
      const sizes = { 375: 667, 402: 788, 320: 568 };
      const most = (width) => Math.round(Math.min(width * 1.2, sizes[width] * 0.62));
      const stage = async () => {
        const [box, screen] = await Promise.all([model(page).locator("xpath=.."), on(page, "Tour")].map((part) => part.boundingBox()));
        return { height: box.height, room: screen.y + screen.height - 12 - box.y };
      };
      await whileUnheard(page, async () => {
        await inWindows(page, [375, 402, 320], async (width) => {
          await open(page, "tour");
          for (const name of Object.keys(rooms)) {
            await button(page, "Tour", name).click();
            await says(page, ...inRoom(name), loading);
            await rest(page);
            assert.equal(await offset(on(page, "Tour")), 0);
            const before = await stage();
            const what = `${name} in a window of ${width}: ${JSON.stringify(before)}`;
            // With fewer than 300 points nobody would see much of a model: there it stays tall.
            assert.equal(before.room >= 300, width !== 320, what);
            assert.equal(before.height, width === 320 ? most(width) : Math.min(most(width), before.room), what);
            if (width === 320) continue;
            await comes(page);
            await isBuilt(page, name);
            assert.deepEqual(await stage(), before, `${name}: another height once the model has come`);
            await unheard(page, true);
          }
          await back(page).click();
        }, sizes);
        // What is told last counts: a phone may first tell the page's height without its bar. And
        // beneath another page, where the web build tells a height of 0, the box stays as it is.
        await open(page, "tour");
        await inWindows(page, [402, 375], async (width) => {
          await rest(page);
          const now = await stage();
          assert.equal(now.height, Math.min(most(width), now.room), `in a window that is now ${width} points wide`);
          const box = await model(page).locator("xpath=..").elementHandle();
          await open(page, "help");
          await until(async () => !(await models(page).count()), { timeout: 3000, what: "the model to stop" });
          await rest(page);
          assert.equal(await box.evaluate((element) => getComputedStyle(element).height), `${now.height}px`, "beneath another page");
          await back(page).click();
        }, sizes);
        await back(page).click();
        await inWindows(page, [375], () => withTextSize(page, 2, async () => {
          await open(page, "tour");
          await rest(page);
          assert.equal((await stage()).height, most(375), "with large text");
          await back(page).click();
        }), sizes);
      });
    }],

    ["the page stays where it is as another room is chosen", async ({ page }) => {
      const screen = on(page, "Tour");
      const places = () => page.evaluate(() => [...globalThis.__places]);
      await inWindows(page, [390, 375], async () => {
        await open(page, "tour");
        await isBuilt(page, "Kitchen");
        assert.equal(await scrollTo(screen, 70), 70);
        // Each place that it is seen at: Chromium puts a page back by itself, and a phone does not.
        await screen.evaluate((element) => {
          globalThis.__places = new Set();
          const look = () => {
            globalThis.__places.add(element.scrollTop);
            if (element.isConnected) requestAnimationFrame(look);
          };
          look();
        });
        await whileUnheard(page, async () => {
          await button(page, "Tour", "Café").click();
          await says(page, ...inRoom("Café"), loading);
          await rest(page);
          assert.deepEqual(await places(), [70], "while the model is on its way");
        });
        await comes(page);
        await isBuilt(page, "Café");
        await rest(page);
        assert.deepEqual(await places(), [70], "once it has come");
        await back(page).click();
      }, { 390: 844, 375: 667 });
    }],

    ["the viewer's buttons are the app's", async ({ page, shot }) => {
      const [ink, paper, edge, brand] = [colors.ink, colors.paper, colors.line2, colors.brand].map(rgb);
      await open(page, "tour");
      await isBuilt(page, "Kitchen");
      const frame = await viewer(page);
      const press = async (name) => {
        await frame.getByRole("button", { name, exact: true }).click();
        // Until the model stands still: only then it has its numbers.
        await until(() => frame.evaluate(() => !document.querySelector(".is-fixed") && document.querySelector(".tour-marker:not([hidden])")), { timeout: 10000, what: "the model to stand still" });
      };
      const shown = () => frame.evaluate(() => [...document.querySelectorAll(".tour-ui button")].filter((one) => one.getClientRects().length).map((one) => {
        const { borderTopWidth, borderTopColor, backgroundColor, color, boxShadow, fontFamily } = getComputedStyle(one);
        const isNumber = one.matches(".tour-marker");
        const place = isNumber ? getComputedStyle(one, "::after") : one.getBoundingClientRect();
        return {
          name: one.ariaLabel || one.textContent,
          kind: isNumber ? "number" : one.matches(".tour-note-close") ? "close" : one.ariaPressed === "true" ? "chosen" : "other",
          size: [place.width, place.height].map(parseFloat),
          look: [borderTopWidth, borderTopColor, backgroundColor, color],
          ring: boxShadow,
          fontFamily,
        };
      }));
      const looks = { chosen: ["1px", ink, ink, paper], other: ["1px", edge, paper, ink], number: ["1px", ink, brand, ink] };
      const always = ["Zoom in", "Zoom out", "Before", "After", "Overview", "Inside", "Plan"];
      for (const [name, pressed, more] of [
        ["outside", "Zoom in", []], // the mouse is still on it, as a phone takes the finger to be
        ["note", "2. Island", ["Close the note"]],
        ["inside", "Inside", ["From the doorway", "At the island", "By the sink"]],
      ]) {
        await press(pressed);
        const buttons = await shown();
        for (const wanted of [...always, ...more]) assert.ok(buttons.some((one) => one.name === wanted), `${wanted} is not there: ${buttons.map((one) => one.name)}`);
        for (const { name: button, kind, size, look, ring, fontFamily } of buttons) {
          const what = `${button}, ${name}`;
          assert.ok(Math.min(...size) >= 44, `${what}: ${size}`);
          assert.doesNotMatch(fontFamily, /Archivo/, what);
          const isOpen = name === "note" && button === pressed;
          if (looks[kind]) assert.deepEqual(look, isOpen ? ["1px", ink, ink, paper] : looks[kind], what);
          // A number has a white ring to be seen by on the model, and nothing else has a shadow.
          assert.match(ring, kind === "number" ? /^rgba\(255, 255, 255, 0\.86\) 0px 0px 0px 3px$/ : /^none$/, what);
        }
        const shadows = await frame.evaluate(() => [...document.querySelectorAll(".tour-switch, .tour-note")].map((part) => getComputedStyle(part).boxShadow));
        assert.deepEqual(new Set(shadows), new Set(["none"]), name);
        await shot(`tour-buttons-${name}`);
      }
      await back(page).click();
    }],

    ["a model that cannot be drawn says so, and one that failed can be started again", async ({ page, shot }) => {
      await open(page, "tour");
      const notes = await isBuilt(page, "Kitchen");
      // A finger is on the model as it goes: its box is not told that the finger has left it, and
      // the page moves all the same, also once the model is there again.
      await touch(model(page), "touchstart");
      await until(async () => !(await scrolls(page)), { timeout: 3000, what: "the page to stay" });
      await tells(page, { type: "failed" });
      await says(page, ...inRoom("Kitchen"), "The 3D tour could not be started.", "Try again", ...notes);
      assert.equal(await scrolls(page), true, "the page stands still for a finger that is gone");
      assert.equal(await models(page).count(), 0);
      await shot("tour-failed");
      // Nothing is there to be turned: a finger on its box moves the page, as everywhere.
      const box = on(page, "Tour").getByText("The 3D tour could not be started.", { exact: true });
      await touch(box, "touchstart");
      await page.waitForTimeout(200);
      assert.equal(await scrolls(page), true);
      await touch(box, "touchend");
      await button(page, "Tour", "Try again").click();
      await isBuilt(page, "Kitchen");
      assert.equal(await scrolls(page), true);
      await tells(page, { type: "unsupported" });
      await says(page, ...inRoom("Kitchen"), "This device cannot show the 3D tour.", ...notes);
      await shot("tour-unsupported");
      // Another room is another try, and the notes of the one before go at once. Their place
      // stays, until it is known that none will come.
      const last = (read) => on(page, "Tour").evaluateHandle((element) => element.lastElementChild.lastElementChild).then((part) => part.evaluate(read));
      const high = () => last((part) => part.getBoundingClientRect().height);
      const ofNotes = await high();
      await whileUnheard(page, async () => {
        await button(page, "Tour", "Basement").click();
        await says(page, ...inRoom("Basement"), loading);
        assert.equal(await high(), ofNotes, "the place of the notes");
        await hasTold(page);
      });
      await tells(page, { type: "failed" });
      await says(page, ...inRoom("Basement"), "The 3D tour could not be started.", "Try again");
      assert.equal(await last((part) => part.querySelectorAll('[role="alert"]').length), 1, "the box is the last thing on the page");
      await button(page, "Tour", "Addition").click();
      await isBuilt(page, "Addition");
      await back(page).click();
    }],

    ["while a finger turns the model the page stays where it is, and however that ends it moves again", async ({ page }) => {
      const isHeld = (held) => until(async () => (await scrolls(page)) !== held, { timeout: 3000, what: held ? "the page to stay" : "the page to move again" });
      await open(page, "tab", "AccountTab");
      await open(page, "tour");
      await isBuilt(page, "Kitchen");
      assert.equal(await scrolls(page), true);
      for (const end of ["touchend", "touchcancel"]) {
        await touch(model(page), "touchstart");
        await isHeld(true);
        await touch(model(page), end);
        await isHeld(false);
      }
      // Left while a finger is on it, no end of that is told.
      await touch(model(page), "touchstart");
      await isHeld(true);
      await open(page, "tab", "HomeTab");
      await until(async () => !(await models(page).count()), { timeout: 3000, what: "the model to stop" });
      await appTab(page, copy.nav.account).click();
      await isHeld(false);
      await isBuilt(page, "Kitchen");
      await back(page).click();
    }],

    ["with text twice as large no word is broken, and the button at the foot stands at the page's end", async ({ page, uid, shot }) => {
      const inBoth = (work) => inWindows(page, [390, 320], work);
      const isWhole = async (name, width) => assert.deepEqual(await brokenWords(on(page, name)), [], `${name} in a window of ${width}`);
      await withTextSize(page, 2, async () => {
        await openPart(page, "Help");
        for (const [question] of Object.values(helpItems)) await button(page, "Help", question).click();
        await inBoth(async (width) => {
          await shot(`help-large-${width}`);
          await isWhole("Help", width);
        });
        for (const [name, top] of [["How", "3. Compare before you commit"], ["ForContractors", "Apply to join"], ["About"], ["HowWeReview"], ["Privacy"], ["Terms"]]) {
          await openPart(page, name);
          await inBoth(async (width) => {
            await shot(`${name}-large-${width}`);
            await isWhole(name, width);
            // An address that is longer than a line may break, for the eye alone. (The one in the
            // Terms still has room in the wider window.)
            const addresses = await mayBreak(on(page, name));
            assert.equal(addresses.length > 0, name === "Privacy" || (name === "Terms" && width === 320), `${name} in a window of ${width}`);
            for (const [spoken, shown] of addresses) assert.equal(spoken, shown);
            if (!top) return;
            await heading(page, name, top).evaluate((element) => element.scrollIntoView());
            await shot(`${name}-large-${width}-below`);
          });
        }
        await open(page, "tour");
        await isBuilt(page, "Kitchen");
        await inBoth(async (width) => {
          await shot(`tour-large-${width}`);
          await isWhole("Tour", width);
        });
      });
      await openProfile(page, uid);
      await says(page, whoItIs);
      // The page is the same one all the while, and stays where it is.
      const screen = profile(page);
      await screen.evaluate((element) => [element, ...element.querySelectorAll("*")].find((box) => getComputedStyle(box).overflowY === "auto").setAttribute("data-same", "yes"));
      const request = button(page, "Contractor", "Send a request");
      const isFixed = async () => (await measure(page)).button !== null;
      await withTextSize(page, 1.4, async () => assert.ok(await isFixed()));
      await withTextSize(page, 2, async () => {
        await until(async () => !(await isFixed()), { timeout: 3000, what: "the button to go into the page" });
        await says(page, whoItIs);
        assert.ok(await onScreen(heading(page, "Contractor", BUSINESS)));
        assert.equal(await onScreen(request), false, "it goes with the page");
        await inBoth(async (width) => {
          await scrollTo(screen, 0);
          await shot(`contractor-large-${width}`);
          await isWhole("Contractor", width);
          await toEnd(screen);
          assert.ok(await onScreen(request));
          await shot(`contractor-large-${width}-end`);
        });
      });
      await until(isFixed, { timeout: 3000, what: "the button to stand at the foot again" });
      assert.equal(await screen.locator("[data-same]").count(), 1);
      await back(page).click();
    }],

    ["on an iPad what there is to read is 760 wide, and the tour's card is a low one with its words beside the picture", async ({ page, uid, shot }) => {
      await inWindows(page, [820, 1180], async (width) => {
        const side = (width - 720) / 2;
        for (const [name, part] of [["Help", helpItems.what[0]], ["How", "Get matched"], ["About", "Contact us"], ["HowWeReview", "Read: how to compare contractor estimates"]]) {
          await openPart(page, name);
          const [left, right] = await sides(button(page, name, part).last());
          assert.ok(left >= side && left <= side + 17 && right >= side, `${name} in a window of ${width}: ${left}, ${right}`);
          await shot(`${name}-${width}`);
        }
        await open(page, "contractor", uid.contractor);
        await says(page, whoItIs);
        await standsAt(button(page, "Contractor", "Send a request"), [side, side], "the button");
        await shot(`contractor-${width}`);
        await open(page, "tour");
        await isBuilt(page, "Kitchen");
        await shot(`tour-${width}`);
        for (const name of ["How", "Home"]) {
          if (name === "How") await openPart(page, name);
          else await open(page, "tab", "HomeTab");
          const card = button(page, name, "Try a 3D tour, Six example rooms");
          await card.scrollIntoViewIfNeeded();
          const [box, picture, words] = [await card.boundingBox(), await card.locator("img").boundingBox(), await card.getByText("Try a 3D tour", { exact: true }).boundingBox()];
          assert.ok(box.height <= 200, `${box.height} tall`);
          assert.ok(Math.abs(picture.width / picture.height - 1.9) < 0.02, "its whole picture");
          assert.ok(words.x >= picture.x + picture.width && words.y > box.y && words.y < box.y + box.height, "its words beside it");
          await shot(`tour-card-${name}-${width}`);
        }
      }, { 820: 1180, 1180: 820 });
      // On a phone the words are beneath the picture, which is as wide as the card.
      await openPart(page, "How");
      const card = button(page, "How", "Try a 3D tour, Six example rooms");
      const [box, words] = [await card.boundingBox(), await card.getByText("Try a 3D tour", { exact: true }).boundingBox()];
      assert.ok(words.y > box.y + (box.width - 2) / 1.9);
    }],
  ],
};
