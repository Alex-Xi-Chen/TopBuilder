// Guides: its first page, the guides of one type of project, the search in the bar, and a
// guide. Which guides the search finds is in test/guide-search.test.mjs. A group of the
// browser check: see run.cjs. The web build has a search field and bars of its own (see
// searchField in page.cjs); iOS's, and its keyboard, are looked at on simulators: see
// ../simulator/flows/guides.yaml.
"use strict";

const assert = require("node:assert/strict");
const { colors } = require("../../src/colors.js");
const { countText, firstSentence, guidesOf, searchGuides } = require("../../src/guide-search.js");
const { copy } = require("../../src/web/content.js");
const { serviceImage, serviceKeys } = require("../../src/web/data.js");
const { guides } = require("../../src/web/guides.js");
const {
  appTab, back, bar, brokenWords, close, colorAt, grounds, iconSizes, inWindows, isAt, measure, offset, on, onScreen, rest, says, scrollTo, searchField, standsAlone,
  tellScroll, typeChosen, until, withTextSize,
} = require("./page.cjs");

const byId = (id) => guides.find((guide) => guide.id === id);
const titleOf = (id) => byId(id).title;
const shortOf = (service) => copy.serviceShort[service];

const button = (page, screen, name) => on(page, screen).getByRole("button", { name, exact: true });
const search = (page) => searchField(page, "Search guides");
const toEnd = (screen) => scrollTo(screen, 1e6);
// The first page of Guides from its top, with nothing typed: the open tab pressed again. The
// library goes back to it a moment after the press, also from what a step opens meanwhile. The
// page goes to its top only if the app has been told that it was scrolled. It may not have been
// yet, if another page covered it in the same moment: so it is moved once more before.
async function goToGuides(page) {
  await appTab(page, copy.nav.guides).click();
  await isAt(page, "GuidesTab", ["Guides"]);
  await scrollTo(on(page, "Guides"), 1);
  await appTab(page, copy.nav.guides).click();
  await page.waitForTimeout(100);
  await until(async () => (await offset(on(page, "Guides"))) === 0, { timeout: 3000, what: "the top of the page" });
  await rest(page);
}

// The bar and the page beneath it (see grounds in page.cjs).
const pale = [colors.sheet, colors.sheet];
const white = [colors.paper, colors.paper];

// What the pages say, line by line.
const note = "General information, not advice about your particular building.";
const types = ["Whole home", "Kitchen", "Bathroom", "Basement", "Addition", "Commercial"];
const startHere = ["contractor-estimates", "whole-home-budget", "permit-timeline"].map(titleOf);
const overview = ["Start here", ...startHere, "By project", ...types.flatMap((type) => [type, "6 guides"]), note];
const found = (list) => [countText(list.length), ...list.flatMap(({ title, category }) => [title, shortOf(category)])];
const nothing = ["No guides match that search.", "Clear search"];
const ofType = (service) => [...guidesOf(service).flatMap(({ title, summary }) => [title, firstSentence(summary)]), `Open the ${shortOf(service).toLowerCase()} checklist`];
const whole = ({ id, title, summary, category, sections, takeaways }) => [
  title, summary, ...sections.flat(), "Key points", ...takeaways, `${note} Updated November 2026.`,
  "Get matched", `Open the ${shortOf(category).toLowerCase()} checklist`, `More ${shortOf(category).toLowerCase()} guides`,
  ...guidesOf(category).filter((other) => other.id !== id).map((other) => other.title),
];

// How heavy the letters of each line of a part are: the titles of guides are semibold where a
// second line stands beneath them, and only there.
const weights = (part) => part.locator('[dir="auto"]').evaluateAll((all) => all.filter(({ textContent }) => /\w/.test(textContent)).map((text) => Number(getComputedStyle(text).fontWeight)));

// Letters typed one right after the other, faster than any machine lets a person do it.
const typeFast = (field, text) =>
  field.evaluate((input, letters) => {
    input.focus();
    for (const letter of letters) document.execCommand("insertText", false, letter);
  }, text);
const isFocused = (field) => field.evaluate((input) => document.activeElement === input);

// The page while its search has found nothing.
async function saysNothing(page) {
  await says(page, nothing);
  await standsAlone(page, ...nothing);
}

module.exports = {
  people: [],
  steps: [
    ["three to start with, six types with their number, the small print at the end", async ({ page, shot }) => {
      await goToGuides(page);
      await bar(page, "Guides");
      await says(page, overview);
      await shot("overview");
      assert.deepEqual(await grounds(page), pale);
      // Two tiles on a line, or three on an iPad, each one button with a drawing of its own.
      const tile = (type) => button(page, "Guides", `${type}, 6 guides`);
      const { x: left, y: top } = await tile(types[0]).boundingBox();
      assert.equal(await colorAt(page, left + 8, top + 8), colors.paper, "a tile is white all over, also where its drawing is");
      const drawn = await Promise.all(types.map((type) => tile(type).locator("svg").innerHTML()));
      assert.equal(new Set(drawn).size, 6, "six drawings");
      await inWindows(page, [390, 320, 699, 700, 820, 1180], async (width) => {
        const margin = width < 414 ? 16 : 20;
        const across = width < 700 ? 2 : 3;
        const column = (width - 2 * margin - (across - 1) * 12) / across;
        const wanted = types.map((_, index) => [margin + (index % across) * (column + 12), column].map(Math.round));
        const boxes = () => Promise.all(types.map((type) => tile(type).boundingBox()));
        const places = async () => (await boxes()).map((box) => [box.x, box.width].map(Math.round));
        await until(async () => String(await places()) === String(wanted), { timeout: 3000 }).catch(async () => assert.deepEqual(await places(), wanted, `the tiles in a window of ${width}`));
        const tops = (await boxes()).map((box) => box.y);
        assert.deepEqual(tops, tops.map((_, index) => tops[index - (index % across)]), "those of a line beside each other");
        assert.equal(new Set(tops).size, 6 / across, "and the lines below each other");
        await toEnd(on(page, "Guides"));
        assert.ok(await onScreen(on(page, "Guides").getByText(note, { exact: true })), "the last line stands above the tabs");
        await shot(`overview-end-${width}`);
      }, { 320: 568, 820: 1180, 1180: 820 });
      // Each of the three opens, in this tab.
      for (const title of startHere) {
        assert.deepEqual(await weights(button(page, "Guides", title)), [400], title);
        await button(page, "Guides", title).click();
        await isAt(page, "GuidesTab", ["Guides", "Guide"]);
        await on(page, "Guide").getByRole("heading", { name: title, exact: true }).waitFor();
        await back(page).click();
        await isAt(page, "GuidesTab", ["Guides"]);
      }
    }],

    ["a type's guides and the way to its checklist", async ({ page, shot }) => {
      // Beneath a title the first sentence of the summary, which begins the guide itself.
      assert.deepEqual(ofType("kitchen").slice(0, 2), ["Choosing a kitchen layout that fits the room", "Layout decides how a kitchen works every day for the next twenty years."]);
      for (const service of serviceKeys) {
        await button(page, "Guides", `${shortOf(service)}, 6 guides`).click();
        assert.equal((await isAt(page, "GuidesTab", ["Guides", "GuideType"])).params.service, service);
        await bar(page, `${shortOf(service)} guides`);
        await says(page, ofType(service));
        assert.deepEqual(await grounds(page), pale);
        if (service === "kitchen") await shot("kitchen-guides");
        // Its checklist opens over it, in this tab, and Back returns.
        const end = await toEnd(on(page, "GuideType"));
        await button(page, "GuideType", ofType(service).at(-1)).click();
        assert.equal((await isAt(page, "GuidesTab", ["Guides", "GuideType", "Checklist"])).params.service, service);
        await back(page).click();
        await isAt(page, "GuidesTab", ["Guides", "GuideType"]);
        assert.equal(await offset(on(page, "GuideType")), end, "the page is where it was left");
        const [first] = guidesOf(service);
        const row = button(page, "GuideType", `${first.title}, ${firstSentence(first.summary)}`);
        assert.deepEqual(await weights(row), [600, 400], service);
        await row.click();
        assert.equal((await isAt(page, "GuidesTab", ["Guides", "GuideType", "Guide"])).params.id, first.id);
        await back(page).click();
        await back(page).click();
        await isAt(page, "GuidesTab", ["Guides"]);
      }
    }],

    ["search: all words count, nothing found, Clear search empties the field too", async ({ page, shot }) => {
      // From the top, as the web build closes its keyboard also where the app itself scrolls.
      await goToGuides(page);
      const field = await search(page);
      await field.pressSequentially("permit basement");
      const [only, ...others] = searchGuides("permit basement");
      assert.deepEqual([only.id, others.length], ["basement-suite", 0]);
      await says(page, found([only]));
      await shot("found-one");
      await field.fill(" BASEMENT  permit ");
      await says(page, found([only]));
      // One button for each, with all that it says: the guide's title and its type.
      const row = button(page, "Guides", `${only.title}, Basement`);
      assert.deepEqual(await weights(row), [600, 400]);
      await row.click();
      assert.equal((await isAt(page, "GuidesTab", ["Guides", "Guide"])).params.id, only.id);
      await back(page).click();

      await (await search(page)).fill("kitchen");
      const many = searchGuides("kitchen");
      assert.ok(many.length > 5 && new Set(many.map(({ category }) => category)).size > 1, "guides of more than one type");
      await says(page, found(many));
      await shot("found");
      // Spaces are no search.
      await field.fill("   ");
      await says(page, overview);
      await field.fill("zzz");
      await saysNothing(page);
      await shot("nothing-found");
      await button(page, "Guides", "Clear search").click();
      await says(page, overview);
      assert.equal(await field.count(), 0, "the field is closed");
      assert.equal(await (await search(page)).inputValue(), "", "and empty");
    }],

    ["what is found begins at the top of the page, and so does the page after it", async ({ page }) => {
      await goToGuides(page);
      assert.equal(await scrollTo(on(page, "Guides"), 200), 200);
      const field = await search(page);
      const many = searchGuides("the");
      for (const [text, wanted] of [["the", found(many)], ["the ", found(many)], ["", overview]]) {
        await field.fill(text);
        await says(page, wanted);
        await until(async () => (await offset(on(page, "Guides"))) === 0, { timeout: 3000, what: `the top of the page with "${text}"` });
        await scrollTo(on(page, "Guides"), 200);
      }
      // And after Clear search, which closes the field.
      await field.fill("zzz");
      await button(page, "Guides", "Clear search").click();
      await says(page, overview);
      assert.equal(await offset(on(page, "Guides")), 0);
    }],

    ["how many were found is said once, half a second after the last letter", async ({ page }) => {
      const field = await search(page);
      const said = () => page.evaluate(() => [...globalThis.__app.said()]);
      const before = (await said()).length;
      await page.evaluate((so_far) => {
        const { said } = globalThis.__app;
        const watch = setInterval(() => {
          if (said().length === so_far) return;
          globalThis.__saidAt = performance.now();
          clearInterval(watch);
        }, 5);
        document.addEventListener("input", () => (globalThis.__typedAt = performance.now()), true);
      }, before);
      await typeFast(field, "wall");
      await until(() => page.evaluate(() => globalThis.__saidAt), { timeout: 5000, what: "the number to be said" });
      const waited = await page.evaluate(() => globalThis.__saidAt - globalThis.__typedAt);
      assert.ok(waited >= 495 && waited < 800, `said ${waited} ms after the last letter`);
      await page.waitForTimeout(700);
      const heard = [countText(searchGuides("wall").length)];
      assert.deepEqual((await said()).slice(before), heard, "once, and not at every letter");
      // Whoever clears the search at once does not hear of it any more.
      await typeFast(field, "zzz");
      await page.getByRole("button", { name: "Clear text", exact: true }).click();
      await page.waitForTimeout(700);
      assert.deepEqual((await said()).slice(before), heard);
      // Nothing found: the sentence that stands there, and no number.
      await typeFast(field, "zzz");
      await page.waitForTimeout(1200);
      assert.deepEqual((await said()).slice(before), [...heard, nothing[0]]);
    }],

    ["the Search key and dragging the results close the keyboard, and nothing else", async ({ page }) => {
      const field = await search(page);
      const all = found(searchGuides("the"));
      await field.fill("the");
      await field.press("Enter");
      await until(async () => !(await isFocused(field)), { timeout: 3000, what: "the Search key to close the keyboard" });
      await says(page, all);
      await field.click();
      assert.equal(await isFocused(field), true);
      await scrollTo(on(page, "Guides"), 150);
      await until(async () => !(await isFocused(field)), { timeout: 3000, what: "the page to close the keyboard as it moves" });
      await says(page, all);
      assert.equal(await field.inputValue(), "the", "the search goes on");
    }],

    ["an old search is gone when a link opens Guides", async ({ page }) => {
      const field = await search(page);
      await field.fill("the");
      await says(page, found(searchGuides("the")));
      await scrollTo(on(page, "Guides"), 300);
      // From the very page that has the search, or the web build would have emptied it by itself.
      await page.evaluate(() => globalThis.__app.open.tab("GuidesTab"));
      await says(page, overview);
      assert.equal(await offset(on(page, "Guides")), 0);
      assert.equal(await field.count(), 0, "the field is closed");
      assert.equal(await (await search(page)).inputValue(), "");
    }],

    // What the bar of a phone does in a search the web build cannot show: here it has no large
    // title, and is as high all the time. So this looks at what the app asks for: where the page
    // goes, and whether it slides there. (Where it is then the simulators tell.)
    ["what is found begins where the bar ends, and an iPad keeps its large title", async ({ page }) => {
      const screen = on(page, "Guides");
      await page.evaluate(() => {
        const { scroll } = Element.prototype;
        globalThis.__sent = [];
        Element.prototype.scroll = function (to) {
          globalThis.__sent.push([to.top, to.behavior]);
          return scroll.call(this, to);
        };
      });
      // All that it has asked for since the last time, and will ask for by itself a moment later.
      const sent = async () => {
        await page.waitForTimeout(400);
        return page.evaluate(() => globalThis.__sent.splice(0));
      };
      const { bar: end } = await measure(page);
      for (const isPad of [false, true]) {
        const begin = async () => {
          // Anew, without a search, and scrolled the moment it is there. There it stays. (Until
          // that has come to rest it would close the field again.)
          await page.evaluate(async () => {
            const guides = () => document.querySelector('[data-testid="screen-Guides"]');
            const old = guides();
            globalThis.__app.open.tab("GuidesTab");
            while (!guides() || guides() === old) await new Promise(requestAnimationFrame);
            guides().scrollTop = 25;
          });
          await says(page, overview);
          assert.deepEqual(await sent(), []);
          assert.equal(await offset(screen), 25);
          const field = await search(page);
          await field.click();
          return [field, (name) => field.evaluate((input, name) => __given(input)[name]?.({ nativeEvent: { text: "" } }), name)];
        };
        if (isPad) await page.evaluate(() => Object.defineProperty(Object.prototype, "isPad", { configurable: true, value: true }));
        try {
          const [field, tell] = await begin();
          assert.equal(await field.evaluate((input) => __given(input).hideNavigationBar), isPad ? false : undefined);
          await field.fill("wall");
          await says(page, found(searchGuides("wall")));
          assert.deepEqual(await sent(), [[-end, "auto"]]);
          // Without a word an iPad's search is over, if nobody types. Its bar gets the large title
          // back as the page goes to its top, and moves the page by that: so it slides there once
          // more. An iPhone's search goes on until "Cancel", and then brings the title along.
          const atTheTop = [[0, "auto"], ...(isPad ? [[0, "smooth"]] : [])];
          await field.fill("");
          await says(page, overview);
          assert.deepEqual(await sent(), isPad ? atTheTop : [[-end, "auto"]]);
          // Whoever types on meanwhile has nothing slide away.
          await field.fill("wall");
          await sent();
          await field.evaluate(async (input) => {
            input.select();
            document.execCommand("delete");
            await new Promise((later) => setTimeout(later, 50));
            document.execCommand("insertText", false, "wall");
          });
          await says(page, found(searchGuides("wall")));
          assert.deepEqual(await sent(), [[isPad ? 0 : -end, "auto"], [-end, "auto"]]);
          await tell("onCancelButtonPress");
          await field.fill("");
          await says(page, overview);
          assert.deepEqual(await sent(), atTheTop);
          // And if nothing was typed the page stays where it is, however iOS tells it.
          for (const told of [["onCancelButtonPress", "onChangeText", "onBlur"], ["onBlur", "onCancelButtonPress"], ["onCancelButtonPress", "onCancelButtonPress"]]) {
            const [, tell] = await begin();
            for (const name of told) await tell(name);
            assert.deepEqual(await sent(), [], told.join(" and "));
          }
        } finally {
          await page.evaluate(() => delete Object.prototype.isPad);
        }
      }
    }],

    // For a page that somebody has pushed up see "a page that an iPad leaves half a point below its
    // top …" in home.cjs. In a search the app takes the height of the bar for the page's top, and of
    // the large title's return it hears only after the page has come to rest: it would put the page
    // 50 to 100 points too high. So there it leaves it to iOS.
    ["an iPad's page that was pushed up is put at its top, but not while something is typed", async ({ page }) => {
      const screen = on(page, "Guides");
      await page.reload();
      await appTab(page, copy.nav.guides).click();
      await says(page, overview);
      await tellScroll(screen, "onScroll", -198);
      await page.evaluate(() => Object.defineProperty(Object.prototype, "isPad", { configurable: true, value: true }));
      try {
        for (const [word, place] of [["", 0], ["what", 40], ["", 0]]) {
          await (await search(page)).fill(word);
          await says(page, word ? found(searchGuides(word)) : overview);
          await page.waitForTimeout(400); // the emptied one slides to its top first
          await scrollTo(screen, 40);
          for (const event of ["onScrollBeginDrag", "onScrollEndDrag", "onMomentumScrollEnd"]) await tellScroll(screen, event, -197.5);
          await rest(page);
          assert.equal(await offset(screen), place, `after "${word}"`);
        }
      } finally {
        await page.evaluate(() => delete Object.prototype.isPad);
      }
    }],

    // Dragging the page closes the keyboard. One that was as much shorter as the keyboard is high
    // would get taller under the finger then, and iOS lets it jump (see useKeyboardInset in
    // src/keyboard.js).
    ["the page stays as tall as it is beneath the keyboard, and its end can be brought above that", async ({ page }) => {
      await goToGuides(page);
      const screen = on(page, "Guides");
      const place = await screen.boundingBox();
      const tabs = page.viewportSize().height - place.y - place.height;
      assert.ok(tabs > 40, "the page ends where the tabs begin");
      const keyboard = (height) => page.evaluate((to) => globalThis.__app.keyboard(to), height);
      // (The page of Guides itself, also while another covers it.)
      const beyond = () =>
        page.getByTestId("screen-Guides").evaluate((element) => {
          const { contentInset, scrollIndicatorInsets } = __given(element);
          return [contentInset, scrollIndicatorInsets];
        });
      const isBeyond = async (bottom, when) => {
        const wanted = [{ bottom }, { bottom }];
        let is;
        await until(async () => JSON.stringify((is = await beyond())) === JSON.stringify(wanted), { timeout: 3000 }).catch(() => assert.deepEqual(is, wanted, when));
      };
      try {
        await isBeyond(0, "closed");
        assert.equal(await keyboard(300), false, "nothing of it is moved along with the keyboard");
        await isBeyond(300 - tabs, "open");
        assert.deepEqual(await screen.boundingBox(), place);
        await keyboard(tabs - 10); // no more than a bar, as with a keyboard of one's own
        await isBeyond(0, "as low as the tabs");
        // A page that is left meanwhile stays as it is until the keyboard has closed: then it has
        // nothing to do with it any more.
        await keyboard(300);
        await isBeyond(300 - tabs, "open again");
        await button(page, "Guides", startHere[0]).click();
        await isAt(page, "GuidesTab", ["Guides", "Guide"]);
        await page.waitForTimeout(300);
        await isBeyond(300 - tabs, "left while it is open");
        await keyboard(0);
        await isBeyond(0, "closed on the next page");
        await keyboard(300);
        await page.waitForTimeout(300);
        await isBeyond(0, "opened on the next page");
      } finally {
        await keyboard(0);
      }
    }],

    ["a guide's title moves into the bar, another guide slides in, Back returns to the first", async ({ page, shot }) => {
      const first = byId("permit-timeline");
      // The first of the rows at its foot, and then the last of those at the other's.
      const [second] = guidesOf(first.category).filter(({ id }) => id !== first.id);
      const third = guidesOf(first.category).at(-1);
      const title = (guide) => on(page, "Guide").getByRole("heading", { name: guide.title, exact: true });
      await goToGuides(page);
      await button(page, "Guides", first.title).click();
      await isAt(page, "GuidesTab", ["Guides", "Guide"]);
      await bar(page, "");
      assert.deepEqual(await grounds(page), white);
      await shot("guide");
      // Until the last of it is behind the bar the title can be read in the page.
      const top = (await on(page, "Guide").boundingBox()).y;
      const { y, height } = await title(first).boundingBox();
      const end = y + height - top;
      for (const [place, inTheBar] of [[end - 1, ""], [end + 1, first.title], [end - 1, ""], [500, first.title]]) {
        await scrollTo(on(page, "Guide"), Math.round(place));
        await bar(page, inTheBar);
      }
      await shot("guide-scrolled");

      // Another guide, over the first: from its own top and with its own bar.
      const left = await toEnd(on(page, "Guide"));
      await button(page, "Guide", second.title).click();
      assert.equal((await isAt(page, "GuidesTab", ["Guides", "Guide", "Guide"])).params.id, second.id);
      await title(second).waitFor();
      assert.equal(await offset(on(page, "Guide")), 0);
      await bar(page, "");
      await button(page, "Guide", third.title).click();
      assert.equal((await isAt(page, "GuidesTab", ["Guides", "Guide", "Guide", "Guide"])).params.id, third.id);
      await back(page).click();
      await title(second).waitFor();
      await back(page).click();
      await title(first).waitFor();
      assert.equal(await offset(on(page, "Guide")), left, "the first guide is where it was left");
      await bar(page, first.title);
      await back(page).click();
      await isAt(page, "GuidesTab", ["Guides"]);
      await bar(page, "Guides");
    }],

    ["a guide ends with its small print and date", async ({ page, shot }) => {
      for (const guide of guides) {
        await page.evaluate((id) => globalThis.__app.open.guide(id), guide.id);
        await says(page, whole(guide));
        const [photo, ...more] = await on(page, "Guide").locator("img").evaluateAll((all) => all.map(({ src }) => src.split("/").at(-1)));
        assert.match(photo, new RegExp(`\\b${serviceImage[guide.category]}\\b`), "the picture of its type");
        assert.deepEqual(more, []);
        await toEnd(on(page, "Guide"));
        assert.ok(await onScreen(on(page, "Guide").getByRole("button").last()), "the last row stands above the tabs");
        if (guide.id === "whole-home-budget") await shot("guide-end");
        await page.evaluate(() => globalThis.__app.open.tab("GuidesTab"));
        await isAt(page, "GuidesTab", ["Guides"]);
      }
    }],

    ["on an iPad what there is to read stands in the middle, 760 wide, and no drawing fills the screen", async ({ page, shot }) => {
      try {
        await page.setViewportSize({ width: 820, height: 1180 });
        await goToGuides(page);
        // A row stands within its group's line.
        for (const [name, does, what, last, place] of [["GuideType", "guideType", "kitchen", "Open the kitchen checklist", [51, 718]], ["Guide", "guide", "whole-home-budget", "Get matched", [50, 720]]]) {
          await page.evaluate(([open, id]) => globalThis.__app.open[open](id), [does, what]);
          await isAt(page, "GuidesTab", ["Guides", name]);
          const { x, width } = await button(page, name, last).boundingBox();
          assert.deepEqual([x, width], place, name);
          await shot(`${name.toLowerCase()}-820`);
          await back(page).click();
          await isAt(page, "GuidesTab", ["Guides"]);
        }
        await page.setViewportSize({ width: 1032, height: 1376 });
        await shot("guides-1032");
        // With large text one tile has the whole line.
        await withTextSize(page, 2, async () => {
          const drawn = async () => (await button(page, "Guides", "Kitchen, 6 guides").locator("svg").boundingBox()).height;
          await until(async () => (await drawn()) === 300, { timeout: 3000 }).catch(async () => assert.equal(await drawn(), 300, "a drawing"));
          await shot("guides-large-1032");
        });
        await (await search(page)).fill("zzz");
        await saysNothing(page);
        await shot("nothing-1032");
        await button(page, "Guides", "Clear search").click();
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
    }],

    ["with text twice as large: one tile on a line, the marks grow too, no word is broken", async ({ page, shot }) => {
      const inBoth = (work) => inWindows(page, [390, 320], work);
      await goToGuides(page);
      try {
        await withTextSize(page, 2, async () => {
          const tiles = () => Promise.all(types.map((type) => button(page, "Guides", `${type}, 6 guides`).boundingBox()));
          await inBoth(async (width) => {
            await until(async () => (await tiles())[0].width === width - 32, { timeout: 3000 }).catch(() => {});
            const boxes = await tiles();
            assert.deepEqual(boxes.map((box) => [box.x, box.width]), types.map(() => [16, width - 32]), `the tiles in a window of ${width}`);
            assert.ok(boxes.every(({ y }, index) => !index || y > boxes[index - 1].y + boxes[index - 1].height), "each below the one before");
            await shot(`overview-large-${width}`);
          });
          assert.deepEqual(await iconSizes(on(page, "Guides")), startHere.map(() => 28.8), "the chevrons");
          await (await search(page)).fill("zzz");
          await inBoth(async (width) => {
            await saysNothing(page);
            await shot(`nothing-large-${width}`);
          });
          const isWhole = (screen) => inBoth(async (width) => assert.deepEqual(await brokenWords(on(page, screen)), [], `${screen} in a window of ${width}`));
          // All 36, as every one of them has an "a".
          await (await search(page)).fill("a");
          await says(page, found(guides));
          await isWhole("Guides");
          await inBoth((width) => shot(`found-large-${width}`));
          await (await search(page)).fill("zzz");
          await button(page, "Guides", "Clear search").click();

          // The type and the guide with the longest words.
          await page.evaluate(() => globalThis.__app.open.guideType("bathroom"));
          await isAt(page, "GuidesTab", ["Guides", "GuideType"]);
          await inBoth((width) => shot(`type-large-${width}`));
          await isWhole("GuideType");
          const guide = byId("bathroom-waterproofing");
          await page.evaluate((id) => globalThis.__app.open.guide(id), guide.id);
          await isAt(page, "GuidesTab", ["Guides", "GuideType", "Guide"]);
          await inBoth((width) => shot(`guide-large-${width}`));
          // The ticks of the key points, then the chevrons: the checklist's and the five others'.
          assert.deepEqual(await iconSizes(on(page, "Guide")), [...guide.takeaways.map(() => 32), ...Array(6).fill(28.8)]);
          await isWhole("Guide");
          // The longest word of all the key points is in another guide.
          await page.evaluate(() => globalThis.__app.open.guide("basement-suite"));
          await isAt(page, "GuidesTab", ["Guides", "GuideType", "Guide", "Guide"]);
          await isWhole("Guide");
          await back(page).click();
          await isAt(page, "GuidesTab", ["Guides", "GuideType", "Guide"]);
        });
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await back(page).click();
      await back(page).click();
      await isAt(page, "GuidesTab", ["Guides"]);
    }],

    ["Get matched from a guide has its type chosen", async ({ page }) => {
      await goToGuides(page);
      for (const id of ["bathroom-waterproofing", "commercial-lease-fitout"]) {
        const { category } = byId(id);
        await page.evaluate((guide) => globalThis.__app.open.guide(guide), id);
        await button(page, "Guide", "Get matched").click();
        await isAt(page, "GuidesTab", ["Guides", "Guide"], ["RequestProject"]);
        assert.equal(await typeChosen(page), copy.services[category]);
        await close(page).click();
        await isAt(page, "GuidesTab", ["Guides", "Guide"]);
        // The checklist of the type opens in this tab.
        await button(page, "Guide", `Open the ${shortOf(category).toLowerCase()} checklist`).click();
        assert.equal((await isAt(page, "GuidesTab", ["Guides", "Guide", "Checklist"])).params.service, category);
        await page.evaluate(() => globalThis.__app.open.tab("GuidesTab"));
        await isAt(page, "GuidesTab", ["Guides"]);
      }
    }],

    ["a guide and a type that there are not say so, and lead to the others", async ({ page, shot }) => {
      for (const [name, args] of [["guide", "no-such-guide"], ["guideType", "garage"]]) {
        await page.evaluate(([does, what]) => globalThis.__app.open[does](what), [name, args]);
        await says(page, "That page does not exist", copy.notFound.lead, "Guides");
        await shot(`no-such-${name.toLowerCase()}`);
        await page.getByRole("button", { name: "Guides", exact: true }).click();
        await says(page, overview);
      }
    }],
  ],
};
