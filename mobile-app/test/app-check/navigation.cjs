// Moving around, by the design's rules: tabs with a stack of pages each, and one
// sheet over them. Nobody is signed in. A group of the browser check: see
// run.cjs. What iOS itself draws and does (bars, swipes, the sheet's slide) is
// looked at on simulators: see ../simulator/flows/navigation.yaml.
"use strict";

const assert = require("node:assert/strict");
const { tabs, titles } = require("../../src/nav/routes.js");
const { copy } = require("../../src/web/content.js");
const { guides } = require("../../src/web/guides.js");
const { appTab, back, close, measure, onScreen, shown, until, view } = require("./page.cjs");

const titleOf = (id) => guides.find((guide) => guide.id === id).title;
// The tabs in their order, each named like its first screen, and what that says
// at its top. Not read from routes.js: that is where the app has them from.
const greetings = { Home: copy.home.title, Guides: copy.guides.title, Checklists: copy.checklists.title, Ask: copy.assistant.title, Account: copy.nav.account };

const on = (page, name) => page.locator(shown(name));
const tab = (page, first) => page.getByTestId(`tab-${first}`);
const search = (page) => on(page, "Guides").getByRole("textbox", { name: copy.guides.search, exact: true });
const question = (page) => on(page, "Ask").getByRole("textbox", { name: copy.assistant.placeholder, exact: true });
// A row or link that opens a guide: its name begins with the guide's title.
const guideLink = (scope, id) => scope.getByRole("link").filter({ hasText: titleOf(id) }).first();

// Waits until the person is there: the tab, the pages in its stack and those in
// the sheet, by name and, for a guide, by its id. What the app says of itself
// is not enough, so the page in front has to be on the screen as well.
async function isAt(page, first, stack, sheet = null) {
  const nameOf = ({ name, params }) => (name === "Guide" ? params.id : name);
  const { tab: name } = tabs.find((item) => item.first === first);
  const wanted = { tab: name, stack: [first, ...stack], sheet };
  let is;
  await until(async () => {
    const now = await view(page);
    is = { tab: now.tab, stack: now.stack.map(nameOf), sheet: now.sheet && now.sheet.map(nameOf) };
    return JSON.stringify(is) === JSON.stringify(wanted);
  }, { timeout: 5000, what: "the page" }).catch(() => assert.deepEqual(is, wanted));
  const front = (sheet || [first, ...stack]).at(-1);
  if (front in titles) await on(page, front).waitFor();
  else await on(page, "Guide").getByRole("heading", { name: titleOf(front), exact: true }).waitFor();
}

// The part of a page that scrolls: the page itself, or what is in it.
const scroller = (screen) =>
  screen.evaluateHandle((element) => [element, ...element.querySelectorAll("*")].find((box) => box.scrollHeight > box.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(box).overflowY)));
const offset = async (screen) => (await scroller(screen)).evaluate((box) => box.scrollTop);
const left = async (screen) => (await scroller(screen)).evaluate((box) => box.scrollHeight - box.clientHeight - box.scrollTop);

// Scrolls a page so far down, and gives the place. Not to its end or its top,
// so that a page put there by mistake is not taken for one left there.
async function scrollTo(screen, y) {
  await (await scroller(screen)).evaluate((box, to) => (box.scrollTop = to), y);
  await screen.page().waitForTimeout(100);
  assert.equal(await offset(screen), y, "the page is long enough");
  assert.ok((await left(screen)) > 10, "and goes on");
  return y;
}
// Waits until a page has scrolled there and stays.
const rests = (screen, there, what) =>
  until(async () => {
    if (!(await there(screen))) return false;
    await screen.page().waitForTimeout(300);
    return there(screen);
  }, { timeout: 5000, what });
const isAtTop = (screen) => rests(screen, async () => (await offset(screen)) === 0, "the top of the page");
const isAtEnd = (screen) => rests(screen, async () => (await left(screen)) < 2, "the end of the page");

// Two presses in the same moment, before the app has drawn anything new.
async function pressTwice(locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.evaluate((element) => {
    element.click();
    element.click();
  });
}

// Asks the assistant, and waits for the whole answer (see assistant-stand-in.cjs).
async function askAssistant(page, assistant, text, answer) {
  assistant.next("/chat", answer);
  await question(page).fill(text);
  await question(page).press("Enter");
  await on(page, "Ask").getByText(answer.text, { exact: true }).last().waitFor();
}

module.exports = {
  steps: [
    ["each tab opens its first screen", async ({ page, shot }) => {
      const names = Object.keys(greetings);
      assert.deepEqual(await page.getByRole("tab").evaluateAll((all) => all.map((element) => element.getAttribute("aria-label"))), names);
      for (const first of names) {
        await page.getByRole("tab", { name: first, exact: true }).click();
        await isAt(page, first, []);
        assert.equal(await tab(page, first).getAttribute("aria-selected"), "true");
        assert.equal(await page.locator('[role="tab"][aria-selected="true"]').count(), 1, "the only tab that is open");
        await on(page, first).getByRole("heading", { name: greetings[first], exact: true }).waitFor();
        await page.getByRole("heading", { name: titles[first], exact: true }).first().waitFor();
        assert.equal(await back(page).count(), 0, "nothing to go back to");
        // The page stands between the bars and fills all that is there.
        const { bar, tabs: foot } = await measure(page);
        const box = await on(page, first).boundingBox();
        assert.ok(bar > 40 && foot < page.viewportSize().height - 40, `the bars: ${bar}, ${foot}`);
        assert.ok(Math.abs(box.y - bar) <= 1 && Math.abs(box.y + box.height - foot) <= 1, `the page: ${box.y} to ${box.y + box.height}, the bars: ${bar} and ${foot}`);
        await shot(`tab-${first.toLowerCase()}`);
      }
    }],

    ["a page opens in the tab one is in, Back returns", async ({ page, shot }) => {
      // From far down on Home.
      await tab(page, "Home").click();
      await guideLink(on(page, "Home"), "permit-timeline").scrollIntoViewIfNeeded();
      const home = await offset(on(page, "Home"));
      assert.ok(home > 500);
      await guideLink(on(page, "Home"), "permit-timeline").click();
      await isAt(page, "Home", ["permit-timeline"]);
      await isAtTop(on(page, "Guide"));
      await shot("guide-on-home");
      await back(page).click();
      await isAt(page, "Home", []);
      assert.equal(await offset(on(page, "Home")), home, "Home is where it was left");

      // Two pages, one on the other, in Account.
      await tab(page, "Account").click();
      await on(page, "Account").getByRole("link", { name: new RegExp(`^${titles.How}`) }).click();
      await isAt(page, "Account", ["How"]);
      const contract = on(page, "How").getByRole("button", { name: "What a good contract includes", exact: true });
      await contract.scrollIntoViewIfNeeded();
      const how = await offset(on(page, "How"));
      assert.ok(how > 500);
      await contract.click();
      await isAt(page, "Account", ["How", "renovation-contract"]);
      await isAtTop(on(page, "Guide"));
      await back(page).click();
      await isAt(page, "Account", ["How"]);
      assert.equal(await offset(on(page, "How")), how, "How it works is where it was left");
      await back(page).click();
      await isAt(page, "Account", []);
    }],

    ["a double press opens a page once", async ({ page }) => {
      const list = on(page, "Guides");
      await tab(page, "Guides").click();
      await pressTwice(guideLink(list, "kitchen-layout"));
      await isAt(page, "Guides", ["kitchen-layout"]);
      // Two presses on the way back leave one page as well.
      await pressTwice(back(page));
      await isAt(page, "Guides", []);

      await tab(page, "Account").click();
      await on(page, "Account").getByRole("link", { name: new RegExp(`^${titles.How}`) }).click();
      await pressTwice(on(page, "How").getByRole("button", { name: "What a good contract includes", exact: true }));
      await isAt(page, "Account", ["How", "renovation-contract"]);
      await pressTwice(back(page));
      await isAt(page, "Account", ["How"]);
      await back(page).click();
      await isAt(page, "Account", []);

      await pressTwice(on(page, "Account").getByRole("button", { name: copy.auth.login, exact: true }));
      await isAt(page, "Account", [], ["LogIn"]);
      assert.equal(await page.getByTestId("screen-LogIn").count(), 1, "one sheet, not one over another");
      // And inside the sheet.
      await pressTwice(on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true }));
      await isAt(page, "Account", [], ["CreateAccount"]);
      await pressTwice(on(page, "CreateAccount").getByRole("link", { name: copy.auth.terms, exact: true }));
      await isAt(page, "Account", [], ["CreateAccount", "Terms"]);
      await pressTwice(back(page));
      await isAt(page, "Account", [], ["CreateAccount"]);
      await pressTwice(close(page));
      await isAt(page, "Account", []);
    }],

    ["a link to a tab's first screen shows it from the top, with nothing on it", async ({ page, assistant, shot }) => {
      // Guides, with a search, scrolled, and a guide open.
      await tab(page, "Guides").click();
      await search(page).fill("the");
      await scrollTo(on(page, "Guides"), 300);
      await guideLink(on(page, "Guides"), "kitchen-layout").click();
      await isAt(page, "Guides", ["kitchen-layout"]);
      await tab(page, "Home").click();
      await on(page, "Home").getByRole("button", { name: copy.home.secondary, exact: true }).click();
      await isAt(page, "Guides", []);
      assert.equal(await search(page).inputValue(), "", "no search from before");
      await isAtTop(on(page, "Guides"));
      await shot("guides-from-a-link");

      // Checklists, with one of a type open: the link in How it works.
      await tab(page, "Checklists").click();
      await scrollTo(on(page, "Checklists"), 300);
      await tab(page, "Home").click();
      await on(page, "Home").getByRole("button", { name: copy.home.stepsMore, exact: true }).click();
      await on(page, "How").getByRole("button", { name: "Open the checklists", exact: true }).click();
      await isAt(page, "Checklists", []);
      await isAtTop(on(page, "Checklists"));

      // Ask, where the newest message counts, not the top.
      await tab(page, "Ask").click();
      const words = Array.from({ length: 160 }, (_, n) => `word ${n}`).join(", ");
      await askAssistant(page, assistant, "A first test question?", { text: `First test answer: ${words}.`, sources: [] });
      await askAssistant(page, assistant, "A second test question?", { text: `Second test answer: ${words}.`, sources: [] });
      await isAtEnd(on(page, "Ask"));
      await scrollTo(on(page, "Ask"), 40);
      await tab(page, "Home").click();
      await isAt(page, "Home", ["How"]);
      await on(page, "How").getByRole("link", { name: copy.assistant.launcher, exact: true }).click();
      await isAt(page, "Ask", []);
      await isAtEnd(on(page, "Ask"));
      await shot("ask-from-a-link");
    }],

    ["a form opens in the sheet, the Terms inside it, and what was typed stays", async ({ page, shot }) => {
      await tab(page, "Account").click();
      const account = await scrollTo(on(page, "Account"), 60);
      await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await isAt(page, "Account", [], ["CreateAccount"]);
      const form = on(page, "CreateAccount");
      const field = (label) => form.getByLabel(label, { exact: true });
      const typed = { [copy.auth.name]: "Navigation Tester", [copy.auth.email]: "navigation@example.test", [copy.auth.password]: "typed-once", [copy.auth.confirmPassword]: "typed-twice" };
      for (const [label, text] of Object.entries(typed)) await field(label).fill(text);
      await form.getByRole("link", { name: copy.auth.terms, exact: true }).click();
      await isAt(page, "Account", [], ["CreateAccount", "Terms"]);
      await on(page, "Terms").getByRole("heading", { name: copy.legal.terms.title, exact: true }).waitFor();
      await close(page).waitFor();
      await shot("terms-in-the-sheet");
      await back(page).click();
      await isAt(page, "Account", [], ["CreateAccount"]);
      for (const [label, text] of Object.entries(typed)) assert.equal(await field(label).inputValue(), text, label);
      await shot("form-as-it-was");

      // Closed: the page beneath, as it was. Opened again, the form has what was
      // typed, but for the passwords.
      await close(page).click();
      await isAt(page, "Account", []);
      assert.equal(await offset(on(page, "Account")), account, "Account is where it was left");
      await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await isAt(page, "Account", [], ["CreateAccount"]);
      const kept = { ...typed, [copy.auth.password]: "", [copy.auth.confirmPassword]: "" };
      for (const [label, text] of Object.entries(kept)) assert.equal(await field(label).inputValue(), text, label);
      await close(page).click();
      await isAt(page, "Account", []);
    }],

    ["a guide from the sheet opens on the page beneath", async ({ page, assistant, shot }) => {
      await tab(page, "Guides").click();
      await guideLink(on(page, "Guides"), "bathroom-waterproofing").click();
      await isAt(page, "Guides", ["bathroom-waterproofing"]);
      const match = on(page, "Guide").getByRole("button", { name: copy.guides.nextMatch, exact: true });
      await match.scrollIntoViewIfNeeded();
      const first = await offset(on(page, "Guide"));
      assert.ok(first > 300);
      await match.click();
      await isAt(page, "Guides", ["bathroom-waterproofing"], ["RequestProject"]);
      await on(page, "RequestProject").getByLabel(copy.match.postal, { exact: true }).fill("M5V");
      await on(page, "RequestProject").getByRole("link", { name: copy.assistant.launcher, exact: true }).click();
      await isAt(page, "Guides", ["bathroom-waterproofing"], ["RequestProject", "Ask"]);
      await askAssistant(page, assistant, "And a test question about permits?", { text: "A test answer with a guide.", sources: ["permit-timeline"] });
      await shot("assistant-in-the-sheet");
      await on(page, "Ask").getByRole("link", { name: copy.assistant.readGuide(titleOf("permit-timeline")), exact: true }).last().click();

      await isAt(page, "Guides", ["bathroom-waterproofing", "permit-timeline"]);
      assert.equal(await close(page).count(), 0, "the sheet is gone");
      await isAtTop(on(page, "Guide"));
      await shot("guide-from-the-sheet");
      await back(page).click();
      await isAt(page, "Guides", ["bathroom-waterproofing"]);
      assert.equal(await offset(on(page, "Guide")), first, "the first guide is where it was left");
      // The request keeps what was typed.
      await match.click();
      assert.equal(await on(page, "RequestProject").getByLabel(copy.match.postal, { exact: true }).inputValue(), "M5V");
      await close(page).click();
      await isAt(page, "Guides", ["bathroom-waterproofing"]);
    }],

    ["tabs keep their scroll position and their page", async ({ page }) => {
      const guide = await scrollTo(on(page, "Guide"), 420);
      await tab(page, "Checklists").click();
      const checklists = await scrollTo(on(page, "Checklists"), 260);
      // The same conversation as in the sheet: it goes to what is new there first.
      await tab(page, "Ask").click();
      await on(page, "Ask").getByText("A test answer with a guide.", { exact: true }).waitFor();
      await isAtEnd(on(page, "Ask"));
      const ask = await scrollTo(on(page, "Ask"), 120);
      await question(page).fill("Half a question");
      await tab(page, "Home").click();
      await isAt(page, "Home", ["How"]);

      await tab(page, "Ask").click();
      await isAt(page, "Ask", []);
      assert.equal(await question(page).inputValue(), "Half a question");
      assert.equal(await offset(on(page, "Ask")), ask);
      await tab(page, "Checklists").click();
      await isAt(page, "Checklists", []);
      assert.equal(await offset(on(page, "Checklists")), checklists);
      await tab(page, "Guides").click();
      await isAt(page, "Guides", ["bathroom-waterproofing"]);
      assert.equal(await offset(on(page, "Guide")), guide);
    }],

    ["the open tab pressed again: its first screen, then its top", async ({ page }) => {
      // Guides, with a guide open, and beneath it the list where it was left.
      await back(page).click();
      await guideLink(on(page, "Guides"), "kitchen-island-size").scrollIntoViewIfNeeded();
      const list = await offset(on(page, "Guides"));
      assert.ok(list > 500);
      await guideLink(on(page, "Guides"), "kitchen-island-size").click();
      await isAt(page, "Guides", ["kitchen-island-size"]);
      await tab(page, "Guides").click();
      await isAt(page, "Guides", []);
      await page.waitForTimeout(500);
      assert.equal(await offset(on(page, "Guides")), list, "the list is where it was left");
      await tab(page, "Guides").click();
      await isAtTop(on(page, "Guides"));
      await isAt(page, "Guides", []);
      assert.ok(await onScreen(on(page, "Guides").getByRole("heading", { name: copy.guides.title, exact: true })));

      // Ask goes to its newest message.
      await tab(page, "Ask").click();
      await scrollTo(on(page, "Ask"), 40);
      await tab(page, "Ask").click();
      await isAtEnd(on(page, "Ask"));
      assert.equal(await question(page).inputValue(), "Half a question", "what was typed stays");
    }],
  ],
};
