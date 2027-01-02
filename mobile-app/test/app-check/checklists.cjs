// Checklists: the first page of their tab, with the six lists and how far each is, and a list
// on a page of its own, where a press anywhere on a row ticks it. What the phone keeps of the
// ticks, and which list is in use, has tests of its own in test/stores.test.mjs, and steps in
// stores.cjs. A group of the browser check: see run.cjs. iOS's bars, its button for sharing
// and what opens with that are looked at on simulators: see
// ../simulator/flows/checklists.yaml.
"use strict";

const assert = require("node:assert/strict");
const { colors } = require("../../src/colors.js");
const { checklists, stageNames } = require("../../src/web/checklists.js");
const { copy } = require("../../src/web/content.js");
const { serviceKeys } = require("../../src/web/data.js");
const { guides } = require("../../src/web/guides.js");
const {
  appTab, back, bar, brokenWords, close, colorAt, dialog, filled, fromStorage, goToLists, grounds, icons, iconSizes, inWindows, isAt, looksLikeABar, offset, on, onScreen, rgb, says,
  scrollTo, toast, typeChosen, until, withTextSize,
} = require("./page.cjs");

const shortOf = (service) => copy.serviceShort[service];
const itemsOf = (service) => checklists[service].stages.flat();
// What the phone keeps for the items of a list, in their order: for all, or the first `many`.
const idsOf = (service, many = Infinity) => checklists[service].stages.flatMap((items, stage) => items.map((_, index) => `${service}-${stage}-${index}`)).slice(0, many);
const guidesOf = (service) => guides.filter(({ category }) => category === service);

// How far a list is, in the words that stand for it everywhere.
const howFar = (service, done = 0) => {
  const total = itemsOf(service).length;
  if (!done) return "Not started";
  return done === total ? `All ${total} done` : `${done} of ${total} done`;
};
// What the pages say, line by line: the first one, with so many ticks in each list, and that
// of a list, with these ticks, or with `null` as long as the phone has not told them.
const overview = (many = {}) => [...serviceKeys.flatMap((service) => [shortOf(service), howFar(service, many[service])]), "Your ticks are saved on this device."];
const whole = (service, ids = []) => {
  const { intro, stages } = checklists[service];
  const counted = (stage) => (ids ? [`${ids.filter((id) => id.startsWith(`${service}-${stage}-`)).length} of ${stages[stage].length}`] : []);
  return [
    ids ? howFar(service, ids.length) : "Loading your checklist…", intro, ...stages.flatMap((items, stage) => [stageNames[stage], ...counted(stage), ...items]),
    "Clear ticks", "Related guides", ...guidesOf(service).slice(0, 4).map(({ title }) => title), "Get matched",
  ];
};

const lists = (page) => on(page, "Checklists");
const list = (page) => on(page, "Checklist");
// The row of a list on the first page, which has so many ticks; and one of a list's items.
const listRow = (page, service, done) => lists(page).getByRole("button", { name: `${shortOf(service)}, ${howFar(service, done)}`, exact: true });
const itemRow = (page, text) => list(page).getByRole("checkbox", { name: text, exact: true });
const listBar = (page) => list(page).getByRole("progressbar");
// The bars in rows, which are hidden from VoiceOver: a list's row has one once something in
// it is ticked.
const rowBars = (part) => part.locator('[role="progressbar"]');
const button = (page, name) => list(page).getByRole("button", { name, exact: true });
// The button at the right end of a list's bar.
const share = (page) => page.getByRole("button", { name: "Share", exact: true });
const pale = [colors.sheet, colors.sheet];
// All that the app keeps on the phone, as it is written there.
const kept = (page) => page.evaluate(() => ({ ...localStorage }));

// What the app tells of a part, which the web build leaves out in part: whether a button is
// off, and what VoiceOver has of a bar.
const isOff = (part) => part.evaluate((element) => [element.getAttribute("aria-disabled"), __given(element).accessibilityState.disabled]);
const spoken = (part) =>
  part.evaluate((element) => {
    const { accessible, accessibilityLabel: label, accessibilityValue: value } = __given(element);
    return { accessible, label, value };
  });
const ofBar = (service, done) => ({ accessible: true, label: `${shortOf(service)} checklist`, value: { min: 0, max: itemsOf(service).length, now: done } });
// The mark of a row that can be ticked, the one part of it with a line around it: how large it
// is, whether it is round, its ground and that line, and what stands in it.
const markOf = async (row) => {
  const mark = await row.evaluate((element) => {
    const drawn = [...element.querySelectorAll("*")].find((part) => parseFloat(getComputedStyle(part).borderTopWidth));
    const { width, height } = drawn.getBoundingClientRect();
    const { backgroundColor, borderTopColor } = getComputedStyle(drawn);
    const { borderRadius, borderWidth } = __given(drawn).style;
    return { size: [width, height].map((points) => Math.round(points * 10) / 10), isRound: Math.abs(borderRadius - width / 2) < 0.1, ground: backgroundColor, line: [borderWidth, borderTopColor] };
  });
  return { ...mark, icons: await icons(row) };
};
const [white, grey, orange, dark] = [colors.paper, colors.field, colors.brand, colors.ink].map(rgb);
const openMark = (size) => ({ size: [size, size], isRound: true, ground: white, line: [1.5, grey], icons: [] });
const tickedMark = (size, tick) => ({ size: [size, size], isRound: true, ground: orange, line: [1.5, orange], icons: [{ name: "checkmark-sharp", size: tick, color: dark }] });

// The app as it opens on a phone that keeps these ticks, the first so many of each list, and
// `saved` as the list in use: on the first page of Checklists.
async function openWith(page, many, saved = "") {
  await page.evaluate(([ids, chosen]) => {
    localStorage.clear();
    localStorage.setItem("topbuilder:checks", JSON.stringify(ids));
    if (chosen) localStorage.setItem("topbuilder:checklist", JSON.stringify(chosen));
  }, [Object.entries(many).flatMap(([service, number]) => idsOf(service, number)), saved]);
  await page.reload();
  await appTab(page, copy.nav.checklists).waitFor();
  await goToLists(page);
}
// From the first page to a list, which has so many ticks.
async function openList(page, service, done) {
  await listRow(page, service, done).click();
  assert.equal((await isAt(page, "ChecklistsTab", ["Checklists", "Checklist"])).params.service, service);
}
// What Home says of the list in use, in its row, which has a bar by the same rule.
async function homeSays(page, service, done) {
  await appTab(page, "Home").click();
  const next = itemsOf(service)[done];
  const row = on(page, "Home").getByRole("button", { name: [`${shortOf(service)} checklist`, howFar(service, done), next && `Next: ${next}`].filter(Boolean).join(", "), exact: true });
  await row.waitFor();
  const bars = await Promise.all((await rowBars(row).all()).map((line) => filled(line, itemsOf(service).length)));
  assert.deepEqual(bars, done ? [done] : [], "the bar in Home's row");
}

// What the phone is asked to share from now on, in the order asked, and how it vibrates. What
// is shared goes nowhere. With `open` the phone's page for it stays open until __close(), as if
// the person closed it without sharing: that tells of the first page not told of yet.
const keepShared = (page, open = false) =>
  page.evaluate((stays) => {
    globalThis.__shared ??= [];
    const pages = [];
    globalThis.__close = () => pages.shift()(new DOMException("Share canceled", "AbortError"));
    navigator.share = async (what) => {
      globalThis.__shared.push(what);
      if (stays) await new Promise((_, refuse) => pages.push(refuse));
    };
  }, open);
const shared = (page) => page.evaluate(() => globalThis.__shared.splice(0));
const keepFelt = (page) =>
  page.evaluate(() => {
    globalThis.__felt = [];
    navigator.vibrate = (pattern) => globalThis.__felt.push(pattern) > 0;
  });
const felt = (page) => page.evaluate(() => globalThis.__felt.splice(0));

// Runs in the page before the app does, and only while a step has asked for it with SLOW: the
// phone takes its time to tell what it keeps of the ticks, until __tell().
const SLOW = "check:slow";
function tellLate([key, late]) {
  if (!sessionStorage.getItem(key)) return;
  const { getItem } = Storage.prototype;
  const told = new Promise((tell) => (globalThis.__tell = tell));
  Storage.prototype.getItem = function (name) {
    const kept = getItem.call(this, name);
    return late.includes(name) ? told.then(() => kept) : kept;
  };
}

module.exports = {
  people: [],
  steps: [
    ["six lists with their progress, and where the ticks are saved", async ({ page, shot }) => {
      await goToLists(page);
      await bar(page, "Checklists");
      await says(page, overview());
      assert.deepEqual(await grounds(page), pale);
      // The tab has the mark of a ticked row: one for when it is open, over one for when it is not.
      const marks = (await icons(page.getByTestId("tab-Checklists"))).map(({ name, color }) => [name, color]);
      assert.deepEqual(marks, [["checkmark-circle", dark], ["checkmark-circle-outline", rgb(colors.ink3)]], "the tab's icon");
      assert.equal(await rowBars(lists(page)).count(), 0, "where nothing is ticked there is no bar");
      await shot("lists-new");
      const many = { home: 1, kitchen: 5, bathroom: 18, commercial: 16 };
      await openWith(page, many);
      await says(page, overview(many));
      const rows = serviceKeys.map((service) => listRow(page, service, many[service]));
      for (const [place, service] of serviceKeys.entries()) {
        const line = rowBars(rows[place]);
        assert.equal(await line.count(), many[service] ? 1 : 0, `whether ${service} has a bar`);
        if (!many[service]) continue;
        assert.equal(await filled(line, itemsOf(service).length), many[service], `the bar of ${service}`);
        await looksLikeABar(line);
        const { accessible, label } = await spoken(line);
        assert.deepEqual([accessible, label], [false, undefined], "its row says in words what it shows");
      }
      // Each is one white button from side to side, with a drawing of its own beside its words.
      const drawn = await Promise.all(rows.map((row) => row.locator("svg").innerHTML()));
      assert.equal(new Set(drawn).size, 6, "six drawings");
      await inWindows(page, [390, 320, 820], async (width) => {
        // Within the line around them, which is a point wide here.
        const side = (width < 414 ? 16 : 20) + 1;
        await until(async () => (await rows[0].boundingBox()).x === side, { timeout: 3000, what: "the page in a window of another width" });
        for (const [place, row] of rows.entries()) {
          const { x, y, width: wide } = await row.boundingBox();
          assert.equal(wide, width - 2 * side, `as wide as the page in a window of ${width}`);
          assert.equal(await colorAt(page, x + 4, y + 20), colors.paper);
          const [drawing, words] = [await row.locator("svg").boundingBox(), await row.getByText(shortOf(serviceKeys[place]), { exact: true }).boundingBox()];
          assert.ok(words.x >= drawing.x + drawing.width, `the words stand beside the drawing in a window of ${width}`);
          // Beside its lines, and not in a corner, where a ground of its own would be round.
          assert.equal(await colorAt(page, drawing.x + 2, drawing.y + drawing.height / 2), colors.paper, "the drawing stands on white");
        }
        await shot(`lists-${width}`);
      }, { 320: 568, 820: 1180 });
      // Each opens in this tab, and Back returns to the place left.
      for (const service of serviceKeys) {
        await openList(page, service, many[service]);
        await bar(page, `${shortOf(service)} checklist`);
        await back(page).click();
        await isAt(page, "ChecklistsTab", ["Checklists"]);
      }
    }],

    ["a press anywhere on a row ticks it, and its group, the list and Home count it", async ({ page, shot }) => {
      await openWith(page, {});
      await openList(page, "kitchen");
      await says(page, whole("kitchen"));
      assert.deepEqual(await grounds(page), pale);
      await shot("list-new");
      // The bar stands beneath the words that say the same, also while nothing is ticked.
      const [state, line] = [await list(page).getByText("Not started", { exact: true }).boundingBox(), await listBar(page).boundingBox()];
      assert.equal(Math.round(line.y - state.y - state.height), 8);
      await looksLikeABar(listBar(page));
      assert.equal(await filled(listBar(page), 18), 0);
      const [items, ids] = [itemsOf("kitchen"), idsOf("kitchen")];
      const rows = items.map((text) => itemRow(page, text));
      assert.equal(await list(page).getByRole("checkbox").count(), items.length, "each item is one box to tick");
      const boxes = () => Promise.all(rows.map((row) => row.evaluate((element) => [element.offsetTop, element.offsetHeight])));
      const before = await boxes();
      assert.ok(before.every(([, height]) => height >= 52), `how tall the rows are: ${before}`);
      // At their very corners, on the mark and on the words: rows from the middle of a group, as
      // the first and the last one have round corners.
      const at = [() => [1, 1], ({ width, height }) => [width - 1, height - 1], ({ width }) => [width - 1, 1], () => [28, 24], ({ width, height }) => [width / 2, height / 2]];
      const ticked = [];
      for (const [turn, place] of [1, 2, 3, 6, 7].entries()) {
        const [x, y] = at[turn](await rows[place].boundingBox());
        await rows[place].click({ position: { x, y } });
        ticked.push(ids[place]);
        await says(page, whole("kitchen", ticked));
        assert.equal(await rows[place].getAttribute("aria-checked"), "true", items[place]);
        assert.equal(await filled(listBar(page), items.length), ticked.length, "the bar");
        assert.deepEqual(await spoken(listBar(page)), ofBar("kitchen", ticked.length));
      }
      assert.deepEqual(await Promise.all(rows.map((row) => row.getAttribute("aria-checked"))), ids.map((id) => String(ticked.includes(id))));
      const look = (row) => row.getByText(/./).last().evaluate((words) => [getComputedStyle(words).textDecorationLine, getComputedStyle(words).color]);
      assert.deepEqual([await look(rows[1]), await look(rows[0])], [["none", rgb(colors.ink3)], ["none", rgb(colors.ink)]], "ticked, and not");
      assert.deepEqual([await markOf(rows[1]), await markOf(rows[0])], [tickedMark(24, 18), openMark(24)]);
      await shot("list-five");
      // The first page and Home count the same.
      await back(page).click();
      await says(page, overview({ kitchen: 5 }));
      await appTab(page, "Home").click();
      await on(page, "Home").getByRole("button", { name: `Kitchen checklist, 5 of 18 done, Next: ${items[0]}`, exact: true }).waitFor();

      // All of them, and no row has moved or grown. Then one less again.
      await goToLists(page);
      await openList(page, "kitchen", 5);
      for (const [place, row] of rows.entries()) if (!ticked.includes(ids[place])) await row.click();
      await says(page, whole("kitchen", ids));
      assert.deepEqual(await boxes(), before, "a ticked row takes the room it had");
      await shot("list-all");
      await rows[17].click();
      await says(page, whole("kitchen", ids.slice(0, 17)));
      await back(page).click();
      await says(page, overview({ kitchen: 17 }));
      await homeSays(page, "kitchen", 17);
      assert.deepEqual((await fromStorage(page, "topbuilder:checks")).sort(), ids.slice(0, 17).sort());
    }],

    ["quick presses all count: on and off on one row, and ten rows at once", async ({ page }) => {
      await openWith(page, {});
      await openList(page, "basement");
      const press = (places) => list(page).getByRole("checkbox").evaluateAll((all, wanted) => wanted.forEach((place) => all[place].click()), places);
      await press([0, 1, 0, 0, 0]);
      await says(page, whole("basement", ["basement-0-1"]));
      await press([1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      await says(page, whole("basement", idsOf("basement", 10)));
      await page.reload();
      await homeSays(page, "basement", 10);
    }],

    ["a tick vibrates", async ({ page }) => {
      await openWith(page, { kitchen: 2 });
      await keepFelt(page);
      await openList(page, "kitchen", 2);
      assert.deepEqual(await felt(page), [], "a list that is opened does not");
      const row = itemRow(page, itemsOf("kitchen")[4]);
      // Lightly, on and off alike: 40 is what the web build has for iOS's light tap.
      for (const checked of ["true", "false"]) {
        await row.click();
        await until(async () => (await row.getAttribute("aria-checked")) === checked, { what: "the tick" });
        assert.deepEqual(await felt(page), [[40]]);
      }
      // The last one of a list is a tick like any other, and nothing else here vibrates.
      await list(page).getByRole("checkbox").evaluateAll((all) => all.slice(2).forEach((one) => one.click()));
      await says(page, whole("kitchen", idsOf("kitchen")));
      assert.deepEqual(await felt(page), Array(16).fill([40]));
      await keepShared(page);
      await share(page).click();
      await button(page, "Clear ticks").click();
      await dialog(page, "Clear ticks?").getByRole("button", { name: "Clear ticks", exact: true }).click();
      await toast(page, "Checklist cleared.");
      await back(page).click();
      assert.deepEqual(await felt(page), []);
    }],

    ["looking at a list does not change the one in use", async ({ page }) => {
      await openWith(page, { kitchen: 5, bathroom: 1 }, "bathroom");
      const before = await kept(page);
      for (const service of serviceKeys) {
        await openList(page, service, { kitchen: 5, bathroom: 1 }[service]);
        await scrollTo(list(page), 400);
        await back(page).click();
        await isAt(page, "ChecklistsTab", ["Checklists"]);
      }
      await homeSays(page, "bathroom", 1);
      // From a guide, and from Home's own row, neither.
      await page.evaluate(() => globalThis.__app.open.checklist("addition"));
      await says(page, whole("addition"));
      await homeSays(page, "bathroom", 1).catch(() => assert.fail("another list is in use"));
      assert.deepEqual(await kept(page), before, "nothing is written by looking");
      // A tick does, and goes on doing so once it is taken back.
      await goToLists(page);
      await openList(page, "commercial");
      const [first] = itemsOf("commercial");
      await itemRow(page, first).click();
      await homeSays(page, "commercial", 1);
      await appTab(page, copy.nav.checklists).click();
      await itemRow(page, first).click();
      await says(page, whole("commercial"));
      await homeSays(page, "commercial", 0);
      assert.equal(await fromStorage(page, "topbuilder:checklist"), "commercial");
    }],

    ["Clear ticks asks, clears this list only, and is off while nothing is ticked", async ({ page, shot }) => {
      const question = dialog(page, "Clear ticks?");
      const asks = async (what) => assert.deepEqual((await question.innerText()).split("\n").filter(Boolean), ["Clear ticks?", `${what}. This cannot be undone.`, "Clear ticks", "Cancel"]);
      const answer = (name) => question.getByRole("button", { name, exact: true }).click();
      const clear = button(page, "Clear ticks");
      const ink = () => clear.locator('[dir="auto"]').evaluate((words) => getComputedStyle(words).color);
      // The list on the page, though another one is in use, which stays so.
      await openWith(page, { kitchen: 5, bathroom: 18 }, "kitchen");
      await openList(page, "bathroom", 18);
      assert.equal(await ink(), rgb(colors.danger), "red, as what cannot be taken back is");
      await clear.click();
      await asks("Bathroom checklist: All 18 done");
      await answer("Clear ticks");
      await toast(page, "Checklist cleared.");
      await says(page, whole("bathroom"));
      assert.deepEqual([await fromStorage(page, "topbuilder:checks"), await fromStorage(page, "topbuilder:checklist")], [idsOf("kitchen", 5), "kitchen"]);

      await openWith(page, { kitchen: 5, bathroom: 3 }, "kitchen");
      await openList(page, "kitchen", 5);
      assert.deepEqual(await isOff(clear), [null, false]);
      await clear.click();
      await asks("Kitchen checklist: 5 of 18 done");
      await shot("clear-ticks");
      await answer("Cancel");
      await question.waitFor({ state: "detached" });
      await says(page, whole("kitchen", idsOf("kitchen", 5)));
      await clear.click();
      await answer("Clear ticks");
      await toast(page, "Checklist cleared.");
      await says(page, whole("kitchen"));
      assert.deepEqual(await fromStorage(page, "topbuilder:checks"), idsOf("bathroom", 3), "the other list's stay");
      // Now there is nothing to clear. The button says so, and a press on it does nothing.
      assert.deepEqual(await isOff(clear), ["true", true]);
      assert.equal(await ink(), rgb(colors.ink3), "grey, as there is nothing to clear");
      await clear.click({ force: true });
      await page.waitForTimeout(300);
      assert.equal(await question.count(), 0);
      await shot("cleared");
      // It stays the list in use, also when the app is opened again.
      await homeSays(page, "kitchen", 0);
      await shot("cleared-home");
      await page.reload();
      await homeSays(page, "kitchen", 0);
      await goToLists(page);
      await says(page, overview({ bathroom: 3 }));
    }],

    ["the text that is shared begins with the list's own name, and goes on as 1.2.0's did", async ({ page }) => {
      const many = { home: 20, kitchen: 7, basement: 1 };
      await openWith(page, many);
      await keepShared(page);
      for (const service of serviceKeys) {
        const ticked = idsOf(service, many[service] ?? 0);
        const { stages } = checklists[service];
        const text = [
          `${shortOf(service)} checklist`, "",
          ...stages.flatMap((items, stage) => [stageNames[stage], ...items.map((item, index) => `${ticked.includes(`${service}-${stage}-${index}`) ? "[x]" : "[ ]"} ${item}`), ""]),
          `From the TopBuilder checklists: https://topbuilderhome.com/#checklists/${service}`,
        ].join("\n");
        await openList(page, service, many[service]);
        await share(page).click();
        assert.deepEqual(await shared(page), [{ title: undefined, text, url: undefined }], service);
        await back(page).click();
        await isAt(page, "ChecklistsTab", ["Checklists"]);
      }
      // What is ticked meanwhile goes along: it is worked out as the button is pressed.
      await openList(page, "kitchen", 7);
      await share(page).click();
      await page.waitForTimeout(700);
      await itemRow(page, itemsOf("kitchen")[17]).click();
      await share(page).click();
      const marks = (await shared(page)).map(({ text }) => text.match(/^\[x\]/gm).length);
      assert.deepEqual(marks, [7, 8]);
      // The other pages have no such button, neither the lists' first one nor a guide.
      await back(page).click();
      await isAt(page, "ChecklistsTab", ["Checklists"]);
      assert.equal(await share(page).count(), 0);
    }],

    // From iOS 26 on a press beside that page goes on to what lies there. That a phone does so
    // only the simulators show: their flow closes the page by a press on a row. Here the phone
    // closes nothing by itself, but tells that a page has closed when a step says so.
    ["the press that closes the phone's page for sharing ticks nothing, and any other does", async ({ page }) => {
      await openWith(page, { kitchen: 7 });
      await keepShared(page, true);
      await keepFelt(page);
      await openList(page, "kitchen", 7);
      const rows = itemsOf("kitchen").map((text) => itemRow(page, text));
      const has = (many) => says(page, whole("kitchen", idsOf("kitchen", many)));
      const closes = () => page.evaluate(() => globalThis.__close()); // the phone tells it
      const changesNothing = async (press, many, when) => {
        const before = await kept(page);
        await press();
        await page.waitForTimeout(200);
        await has(many).catch(() => assert.fail(`the press ${when} changes the list`));
        assert.deepEqual([await kept(page), await felt(page)], [before, []], when);
      };
      const ticks = async (row, many) => {
        await row.click();
        await has(many);
        assert.deepEqual(await felt(page), [[40]]);
      };
      // The phone tells of it a moment after the press, and until then another one ticks nothing either.
      await share(page).click();
      await changesNothing(() => rows[7].dblclick(), 7, "beside the open page");
      await closes();
      await ticks(rows[7], 8);
      // A slow press leaves the page open. The next one closes it, and ticks nothing either.
      await share(page).click();
      await changesNothing(() => rows[8].click({ delay: 900 }), 8, "of a finger that stays on the row");
      await page.waitForTimeout(1200);
      await changesNothing(() => rows[8].click(), 8, "after a slow one");
      await closes();
      // It tells so while the finger still lies there. The press would have taken a tick away.
      await share(page).click();
      await changesNothing(async () => {
        await rows[2].hover();
        await page.mouse.down();
        await page.waitForTimeout(200);
        await closes();
        await page.waitForTimeout(700);
        await page.mouse.up();
      }, 8, "during which the page closes");
      await ticks(rows[8], 9);
      // Closed in another way, right before the press.
      await share(page).click();
      await closes();
      await ticks(rows[9], 10);
      // Opened again before the phone has told of the page before.
      await share(page).click();
      await changesNothing(() => rows[10].click(), 10, "beside the first page");
      await share(page).click();
      await closes();
      await page.waitForTimeout(1200);
      await changesNothing(() => rows[10].click(), 10, "beside the second page");
      await closes();
      await ticks(rows[10], 11);
      // It never tells: a second after a press beside it the page counts as closed, and once the
      // list has been left.
      await share(page).click();
      await changesNothing(() => rows[11].click(), 11, "after which the phone tells nothing");
      await page.waitForTimeout(1200);
      await ticks(rows[11], 12);
      await share(page).click();
      await appTab(page, "Home").click();
      await appTab(page, copy.nav.checklists).click();
      await ticks(rows[12], 13);
      // "Get matched" beside it opens the request, as always, and the rows answer after that.
      await share(page).click();
      await button(page, "Get matched").click();
      await isAt(page, "ChecklistsTab", ["Checklists", "Checklist"], ["RequestProject"]);
      await close(page).click();
      await ticks(rows[13], 14);
      assert.equal(await page.getByRole("alert").count(), 0, "nothing is said of a page that is closed");
    }],

    ["at a list's end up to four of its guides, and Get matched with its type chosen", async ({ page, shot }) => {
      await openWith(page, { kitchen: 5 });
      for (const service of serviceKeys) {
        await openList(page, service, { kitchen: 5 }[service]);
        await scrollTo(list(page), 1e6);
        assert.ok(await onScreen(button(page, "Get matched")), "the last button stands above the tabs");
        if (service === "kitchen") await shot("list-end");
        const [first, , , last] = guidesOf(service);
        const place = await offset(list(page));
        for (const guide of [first, last]) {
          await button(page, guide.title).click();
          assert.equal((await isAt(page, "ChecklistsTab", ["Checklists", "Checklist", "Guide"])).params.id, guide.id);
          await back(page).click();
          await isAt(page, "ChecklistsTab", ["Checklists", "Checklist"]);
        }
        await button(page, "Get matched").click();
        await isAt(page, "ChecklistsTab", ["Checklists", "Checklist"], ["RequestProject"]);
        assert.equal(await typeChosen(page), copy.services[service]);
        await close(page).click();
        await isAt(page, "ChecklistsTab", ["Checklists", "Checklist"]);
        assert.equal(await offset(list(page)), place, "the page is where it was left");
        await back(page).click();
        await isAt(page, "ChecklistsTab", ["Checklists"]);
      }
    }],

    ["on a narrow phone and on an iPad a list stands as it should", async ({ page, shot }) => {
      await openWith(page, { kitchen: 7 });
      await openList(page, "kitchen", 7);
      const row = itemRow(page, itemsOf("kitchen")[0]);
      await inWindows(page, [320, 820, 1180], async (width) => {
        // No wider than 760 points, in the middle: a row stands within its group's line.
        const wide = Math.min(width, 760) - 2 * (width < 414 ? 16 : 20) - 2;
        await until(async () => (await row.boundingBox()).width === wide, { timeout: 3000 }).catch(() => {});
        const box = await row.boundingBox();
        assert.deepEqual([box.width, box.x], [wide, (width - wide) / 2], `a row in a window of ${width}`);
        await scrollTo(list(page), 0);
        await shot(`list-${width}`);
        await scrollTo(list(page), 1e6);
        await shot(`list-end-${width}`);
      }, { 320: 568, 820: 1180, 1180: 820 });
    }],

    ["with text twice as large: the words beneath the drawings, counts and bars whole, no word broken", async ({ page, shot }) => {
      const many = { home: 1, kitchen: 7, bathroom: 18 };
      await openWith(page, many);
      const inside = async (part, row, what) => {
        const [one, all] = [await part.boundingBox(), await row.boundingBox()];
        assert.ok(one.x >= all.x + 15 && one.x + one.width <= all.x + all.width - 15 && one.y >= all.y + 11 && one.y + one.height <= all.y + all.height - 11, `${what} stands in its row`);
      };
      await withTextSize(page, 2, async () => {
        await inWindows(page, [390, 320], async (width) => {
          for (const service of serviceKeys) {
            const row = listRow(page, service, many[service]);
            const parts = [row.getByText(shortOf(service), { exact: true }), row.getByText(howFar(service, many[service]), { exact: true }), ...(many[service] ? [rowBars(row)] : [])];
            const above = [row.locator("svg"), ...parts];
            for (const [place, part] of parts.entries()) {
              await inside(part, row, `${service}: ${place ? "a part" : "the name"} in a window of ${width}`);
              const [upper, lower] = [await above[place].boundingBox(), await part.boundingBox()];
              assert.ok(lower.y >= upper.y + upper.height - 1, `${service}: each beneath the one before in a window of ${width}`);
              assert.equal(lower.x, (await above[0].boundingBox()).x, "from the left on");
            }
          }
          await shot(`lists-large-${width}`);
          await scrollTo(lists(page), 1e6);
          await shot(`lists-large-end-${width}`);
          await scrollTo(lists(page), 0);
        });
        assert.deepEqual(await iconSizes(lists(page)), serviceKeys.map(() => 28.8), "the chevrons grow too");

        await openList(page, "kitchen", 7);
        const [ticked, open] = [itemRow(page, itemsOf("kitchen")[0]), itemRow(page, itemsOf("kitchen")[7])];
        assert.deepEqual([await markOf(ticked), await markOf(open)], [tickedMark(38.4, 28.8), openMark(38.4)], "the circles and their ticks grow too");
        await inWindows(page, [390, 320], async (width) => {
          await says(page, whole("kitchen", idsOf("kitchen", 7)));
          assert.deepEqual(await brokenWords(list(page)), [], `in a window of ${width}`);
          await scrollTo(list(page), 0);
          await shot(`list-large-${width}`);
          // The end of the last group, and what stands below it.
          await scrollTo(list(page), 1e6);
          await shot(`list-large-end-${width}`);
          await button(page, "Clear ticks").scrollIntoViewIfNeeded();
          await shot(`list-large-clear-${width}`);
        });
        // A ticked row keeps its height here as well.
        const row = itemRow(page, itemsOf("kitchen").at(-1));
        const { height } = await row.boundingBox();
        await row.click();
        await says(page, whole("kitchen", [...idsOf("kitchen", 7), idsOf("kitchen").at(-1)]));
        assert.equal((await row.boundingBox()).height, height);
      });
    }],

    ["until the phone has told its ticks nothing is said of them, and what is ticked meanwhile is added", async ({ page, shot }) => {
      await openWith(page, { kitchen: 5 }, "kitchen");
      const before = await kept(page);
      await page.addInitScript(tellLate, [SLOW, ["topbuilder:checks"]]);
      await page.evaluate((key) => sessionStorage.setItem(key, "yes"), SLOW);
      try {
        await page.reload();
        await goToLists(page);
        await says(page, serviceKeys.map(shortOf), "Your ticks are saved on this device.");
        assert.equal(await rowBars(lists(page)).count(), 0);
        await shot("lists-not-yet-told");
        await lists(page).getByRole("button", { name: "Bathroom", exact: true }).click();
        await says(page, whole("bathroom", null));
        const [first] = itemsOf("bathroom");
        await itemRow(page, first).click();
        await until(async () => (await itemRow(page, first).getAttribute("aria-checked")) === "true", { what: "the tick" });
        await says(page, whole("bathroom", null));
        // Neither by the bar, and nobody is asked whether to clear so and so many.
        const clear = button(page, "Clear ticks");
        assert.deepEqual([await spoken(listBar(page)), await filled(listBar(page), 18)], [{ ...ofBar("bathroom"), value: undefined }, 0], "the bar");
        assert.deepEqual(await isOff(clear), ["true", true]);
        await shot("list-not-yet-told");
        assert.deepEqual(await kept(page), before, "it is not written over the others");
        // Nor by a bar in its row, though there is one tick by now.
        await back(page).click();
        await says(page, serviceKeys.map(shortOf), "Your ticks are saved on this device.");
        assert.equal(await rowBars(lists(page)).count(), 0);
        await lists(page).getByRole("button", { name: "Bathroom", exact: true }).click();
        await says(page, whole("bathroom", null));
        await page.evaluate(() => globalThis.__tell());
        await says(page, whole("bathroom", idsOf("bathroom", 1)));
        assert.deepEqual([await spoken(listBar(page)), await isOff(clear)], [ofBar("bathroom", 1), [null, false]]);
        await back(page).click();
        await says(page, overview({ kitchen: 5, bathroom: 1 }));
      } finally {
        await page.evaluate((key) => sessionStorage.removeItem(key), SLOW);
      }
      await page.reload();
      await homeSays(page, "bathroom", 1);
      assert.deepEqual(await fromStorage(page, "topbuilder:checks"), [...idsOf("kitchen", 5), ...idsOf("bathroom", 1)]);
    }],

    ["a list that there is not says so, and leads to the others", async ({ page, shot }) => {
      await page.evaluate(() => globalThis.__app.open.checklist("garage"));
      await says(page, "That page does not exist", copy.notFound.lead, "Checklists");
      assert.equal(await share(page).count(), 0);
      await shot("no-such-list");
      await button(page, "Checklists").click();
      await isAt(page, "ChecklistsTab", ["Checklists"]);
    }],
  ],
};
