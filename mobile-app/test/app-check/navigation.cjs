// Moving around, by the design's rules: tabs with a stack of pages each, and one
// sheet over them. The first steps have nobody signed in; the last ones sign in
// and out, or make an account, and leave the app signed out. A group of the
// browser check: see run.cjs. What iOS itself draws and does (bars, swipes, the
// sheet's slide) is looked at on simulators: see
// ../simulator/flows/navigation.yaml.
"use strict";

const assert = require("node:assert/strict");
const { texts } = require("../../src/app-copy.js");
const { tabs, titles } = require("../../src/nav/routes.js");
const { checklists, stageNames } = require("../../src/web/checklists.js");
const { copy } = require("../../src/web/content.js");
const { guides } = require("../../src/web/guides.js");
const { all, BUSINESS, drafts, jobPlan, PASSWORD } = require("./data.cjs");
const {
  back, bar, card, close, fillReview, groupsShown, left, listLink, measure, offset, on, onScreen, openAccount, openReviews, scrollTo, searchField, sendReview, signIn,
  signOut, toast, toAuth, toFirestore, until, view, withTextSize, writeButton,
} = require("./page.cjs");

const live = copy.liveReviews;
const titleOf = (id) => guides.find((guide) => guide.id === id).title;
// The tabs in their order, each named like its first screen, and a text that is there.
// Not read from routes.js: that is where the app has them from.
const greetings = { Home: texts.home.checklist, Guides: copy.guides.featured, Checklists: texts.checklists.note, Ask: texts.ask.note, Account: copy.nav.account };

const tab = (page, first) => page.getByTestId(`tab-${first}`);
const search = (page) => searchField(page, copy.guides.search);
const question = (page) => on(page, "Ask").getByRole("textbox", { name: copy.assistant.placeholder, exact: true });
// A row or link that opens a guide: its name begins with the guide's title.
const guideLink = (scope, id) => scope.getByRole("link").or(scope.getByRole("button")).filter({ hasText: titleOf(id) }).first();
// The tile on Guides' first page that opens the guides for a kitchen.
const guidesOfKitchen = (page) => on(page, "Guides").getByRole("button", { name: new RegExp(`^${copy.serviceShort.kitchen}, `) });
// What opens the request on Home, whatever it says by now (GetMatched in src/screens/home.js).
const requestOnHome = (page) => on(page, "Home").getByRole("button", { name: new RegExp(`^(${copy.home.primary}|${texts.home.continue}), `) });

// Waits until the person is there: the tab, by its first screen, the pages over that
// one, and those in the sheet, by name; a guide by its id, and a page for one type of
// project with that type ("Checklist kitchen"). What the app says of itself is not
// enough, so the page in front has to be on the screen as well.
async function arrives(page, first, stack, sheet = null) {
  const nameOf = ({ name, params }) => (name === "Guide" ? params.id : [name, params?.service].filter(Boolean).join(" "));
  const { tab: name } = tabs.find((item) => item.first === first);
  const wanted = { tab: name, stack: [first, ...stack], sheet };
  let is;
  await until(async () => {
    const now = await view(page);
    is = { tab: now.tab, stack: now.stack.map(nameOf), sheet: now.sheet && now.sheet.map(nameOf) };
    return JSON.stringify(is) === JSON.stringify(wanted);
  }, { timeout: 5000, what: "the page" }).catch(() => assert.deepEqual(is, wanted));
  const front = (sheet || [first, ...stack]).at(-1);
  const guide = guides.find(({ id }) => id === front);
  if (guide) await on(page, "Guide").getByRole("heading", { name: guide.title, exact: true }).waitFor();
  else await on(page, front.split(" ")[0]).waitFor();
}

// Waits until the page of that name says it is that one: its title in the bar,
// and in the page a heading that belongs to it.
async function isTitled(page, name, title, heading) {
  await page.getByRole("heading", { name: title, exact: true }).and(page.locator('[aria-level="1"]')).waitFor();
  await on(page, name).getByRole("heading", { name: heading, exact: true }).first().waitFor();
}

// Scrolls a page so far down, and gives the place. Not to its end or its top,
// so that a page put there by mistake is not taken for one left there.
async function scrollDown(screen, y) {
  assert.equal(await scrollTo(screen, y), y, "the page is long enough");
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

// Waits until a field holds exactly this.
async function holds(field, text) {
  await until(async () => (await field.inputValue()) === text, { timeout: 5000, what: "the field" }).catch(() => {});
  assert.equal(await field.inputValue(), text);
}

// The request, opened on Home and filled in up to its last page but for who
// sends it. Gives the form.
async function requestUpToContact(page) {
  const form = on(page, "RequestProject");
  const next = form.getByRole("button", { name: copy.match.next, exact: true });
  await tab(page, "Home").click();
  await requestOnHome(page).click();
  await form.getByRole("radio", { name: new RegExp(`^${copy.services.bathroom}`) }).click();
  await next.click();
  await form.getByLabel(copy.match.description, { exact: true }).fill("Test request: new floor tiles.");
  await next.click();
  return form;
}
// The link on that page for somebody who is signed out (trackPrompt in
// src/screens/match.js).
const track = (form) => form.getByRole("link", { name: "Log in or create an account to track this request", exact: true });

// Fills in Create your account, and gives its button.
async function newAccount(page, name, email) {
  const form = on(page, "CreateAccount");
  const typed = { [copy.auth.name]: name, [copy.auth.email]: email, [copy.auth.password]: PASSWORD, [copy.auth.confirmPassword]: PASSWORD };
  for (const [label, text] of Object.entries(typed)) await form.getByLabel(label, { exact: true }).fill(text);
  // The box itself: the middle of its label is the link to the Terms. A tick
  // from before stays, as what was typed does.
  const agree = form.getByRole("checkbox");
  if ((await agree.getAttribute("aria-checked")) !== "true") await agree.click({ position: { x: 12, y: 12 } });
  return form.getByRole("button", { name: copy.auth.register, exact: true });
}

// What a page asks for just before the person leaves it: presses `button`, and
// keeps the request of that kind on its way until letGo(), which can keep back
// the one of another kind that follows it.
async function pressAndHold(net, kind, button) {
  net.hold = kind;
  await button.click();
  await until(() => net.held.length, { what: "the request" });
}
async function letGo(net, next = null) {
  net.hold = next;
  await net.letGo();
  if (next) await until(() => net.held.length, { what: "the request after it" });
}
const signingIn = (request, url) => toAuth(request, url) && /accounts:(signInWithPassword|signUp)$/.test(url.pathname);
const settingName = (request, url) => toAuth(request, url) && /accounts:update$/.test(url.pathname);
const sendingReview = (request, url) => toFirestore(request, url) && /:commit$/.test(url.pathname);

module.exports = {
  people: ["homeowner", "contractor"],
  jobs: { "job-write": jobPlan["job-write"] },
  steps: [
    ["each tab opens its first screen", async ({ page, shot }) => {
      const names = Object.keys(greetings);
      assert.deepEqual(await page.getByRole("tab").evaluateAll((all) => all.map((element) => element.getAttribute("aria-label"))), names);
      for (const first of names) {
        await page.getByRole("tab", { name: first, exact: true }).click();
        await arrives(page, first, []);
        assert.equal(await tab(page, first).getAttribute("aria-selected"), "true");
        assert.equal(await page.locator('[role="tab"][aria-selected="true"]').count(), 1, "the only tab that is open");
        await on(page, first).getByText(greetings[first], { exact: true }).first().waitFor();
        await page.getByRole("heading", { name: titles[first], exact: true }).first().waitFor();
        assert.equal(await back(page).count(), 0, "nothing to go back to");
        // The page stands between the bars and fills all that is there.
        const { bar, tabs: foot } = await measure(page);
        const box = await on(page, first).boundingBox();
        assert.ok(bar > 40 && foot < page.viewportSize().height - 40, `the bars: ${bar}, ${foot}`);
        assert.ok(Math.abs(box.y - bar) <= 1 && Math.abs(box.y + box.height - foot) <= 1, `the page: ${box.y} to ${box.y + box.height}, the bars: ${bar} and ${foot}`);
        await shot(`tab-${first.toLowerCase()}`);
      }
      // Nothing of the app's own lies around what scrolls in them, or a phone draws the large title
      // over the page's words (see `titled` in src/nav/navigator.js). The web build shows nothing of
      // it, but there is a box more then around that one page. (Home has one: with it, it is pulled
      // down to be refreshed.)
      const boxesAround = (first) =>
        page.getByTestId(`screen-${first}`).evaluate((element) => {
          let count = 0;
          for (let box = element.parentElement; box; box = box.parentElement) count += 1;
          return count;
        });
      const [guides, ...others] = await Promise.all(["Guides", "Checklists", "Account"].map(boxesAround));
      assert.deepEqual(others, [guides, guides], "as many boxes around Checklists and Account as around Guides");
    }],

    ["a page opens in the tab one is in, Back returns", async ({ page, shot }) => {
      // From further down on Home.
      await tab(page, "Home").click();
      const home = await scrollDown(on(page, "Home"), 300);
      await guideLink(on(page, "Home"), "permit-timeline").click();
      await arrives(page, "Home", ["permit-timeline"]);
      await isAtTop(on(page, "Guide"));
      await shot("guide-on-home");
      await back(page).click();
      await arrives(page, "Home", []);
      assert.equal(await offset(on(page, "Home")), home, "Home is where it was left");

      // Two pages, one on the other, in Account.
      await tab(page, "Account").click();
      await on(page, "Account").getByRole("link", { name: new RegExp(`^${titles.How}`) }).click();
      await arrives(page, "Account", ["How"]);
      const contract = on(page, "How").getByRole("button", { name: "What a good contract includes", exact: true });
      await contract.scrollIntoViewIfNeeded();
      const how = await offset(on(page, "How"));
      assert.ok(how > 500);
      await contract.click();
      await arrives(page, "Account", ["How", "renovation-contract"]);
      await isAtTop(on(page, "Guide"));
      await back(page).click();
      await arrives(page, "Account", ["How"]);
      assert.equal(await offset(on(page, "How")), how, "How it works is where it was left");
      await back(page).click();
      await arrives(page, "Account", []);
    }],

    ["a double press opens a page once", async ({ page }) => {
      await tab(page, "Guides").click();
      await pressTwice(guideLink(on(page, "Guides"), "whole-home-budget"));
      await arrives(page, "Guides", ["whole-home-budget"]);
      // Two presses on the way back leave one page as well.
      await pressTwice(back(page));
      await arrives(page, "Guides", []);

      await tab(page, "Account").click();
      await on(page, "Account").getByRole("link", { name: new RegExp(`^${titles.How}`) }).click();
      await pressTwice(on(page, "How").getByRole("button", { name: "What a good contract includes", exact: true }));
      await arrives(page, "Account", ["How", "renovation-contract"]);
      await pressTwice(back(page));
      await arrives(page, "Account", ["How"]);
      await back(page).click();
      await arrives(page, "Account", []);

      await pressTwice(on(page, "Account").getByRole("button", { name: copy.auth.login, exact: true }));
      await arrives(page, "Account", [], ["LogIn"]);
      assert.equal(await page.getByTestId("screen-LogIn").count(), 1, "one sheet, not one over another");
      // And inside the sheet.
      await pressTwice(on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true }));
      await arrives(page, "Account", [], ["CreateAccount"]);
      await pressTwice(on(page, "CreateAccount").getByRole("link", { name: copy.auth.terms, exact: true }));
      await arrives(page, "Account", [], ["CreateAccount", "Terms"]);
      await pressTwice(back(page));
      await arrives(page, "Account", [], ["CreateAccount"]);
      await pressTwice(close(page));
      await arrives(page, "Account", []);
    }],

    ["a link to a tab's first screen shows it from the top, with nothing on it", async ({ page, assistant, shot }) => {
      // Guides, with a search, scrolled, and a guide open.
      await tab(page, "Guides").click();
      await (await search(page)).fill("the");
      await guideLink(on(page, "Guides"), "kitchen-layout").waitFor();
      await scrollDown(on(page, "Guides"), 300);
      await guideLink(on(page, "Guides"), "kitchen-layout").click();
      await arrives(page, "Guides", ["kitchen-layout"]);
      await tab(page, "Home").click();
      await on(page, "Home").getByRole("link", { name: `${texts.home.seeAll}, ${copy.nav.guides}`, exact: true }).click();
      await arrives(page, "Guides", []);
      await isAtTop(on(page, "Guides"));
      await on(page, "Guides").getByRole("heading", { name: greetings.Guides, exact: true }).waitFor();
      await shot("guides-from-a-link");
      assert.equal(await (await search(page)).inputValue(), "", "no search from before");

      // Checklists, scrolled, which only a low window lets it, and a list open: the link in
      // How it works.
      const { width, height } = page.viewportSize();
      await tab(page, "Checklists").click();
      try {
        await page.setViewportSize({ width, height: 568 });
        await scrollDown(on(page, "Checklists"), 100);
        await on(page, "Checklists").getByRole("button", { name: `${copy.serviceShort.kitchen}, ${texts.checklists.none}`, exact: true }).click();
        await arrives(page, "Checklists", ["Checklist kitchen"]);
        await openAccount(page);
        await listLink(page, titles.How).click();
        await on(page, "How").getByRole("button", { name: "Open the checklists", exact: true }).click();
        await arrives(page, "Checklists", []);
        await isAtTop(on(page, "Checklists"));
      } finally {
        await page.setViewportSize({ width, height });
      }

      // Ask, where the newest message counts, not the top.
      await tab(page, "Ask").click();
      const words = Array.from({ length: 160 }, (_, n) => `word ${n}`).join(", ");
      await askAssistant(page, assistant, "A first test question?", { text: `First test answer: ${words}.`, sources: [] });
      await askAssistant(page, assistant, "A second test question?", { text: `Second test answer: ${words}.`, sources: [] });
      await isAtEnd(on(page, "Ask"));
      await scrollDown(on(page, "Ask"), 40);
      await tab(page, "Account").click();
      await arrives(page, "Account", ["How"]);
      await on(page, "How").getByRole("link", { name: copy.assistant.launcher, exact: true }).click();
      await arrives(page, "Ask", []);
      await isAtEnd(on(page, "Ask"));
      await shot("ask-from-a-link");
    }],

    ["a form opens in the sheet, the Terms inside it, and what was typed stays", async ({ page, shot }) => {
      await openAccount(page);
      const account = await scrollDown(on(page, "Account"), 60);
      await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await arrives(page, "Account", [], ["CreateAccount"]);
      const form = on(page, "CreateAccount");
      const field = (label) => form.getByLabel(label, { exact: true });
      const typed = { [copy.auth.name]: "Navigation Tester", [copy.auth.email]: "navigation@example.test", [copy.auth.password]: "typed-once", [copy.auth.confirmPassword]: "typed-twice" };
      for (const [label, text] of Object.entries(typed)) await field(label).fill(text);
      await form.getByRole("link", { name: copy.auth.terms, exact: true }).click();
      await arrives(page, "Account", [], ["CreateAccount", "Terms"]);
      await on(page, "Terms").getByRole("heading", { name: copy.legal.terms.title, exact: true }).waitFor();
      await close(page).waitFor();
      await shot("terms-in-the-sheet");
      await back(page).click();
      await arrives(page, "Account", [], ["CreateAccount"]);
      for (const [label, text] of Object.entries(typed)) assert.equal(await field(label).inputValue(), text, label);
      await shot("form-as-it-was");

      // Closed: the page beneath, as it was. Opened again, the form has what was
      // typed, but for the passwords.
      await close(page).click();
      await arrives(page, "Account", []);
      assert.equal(await offset(on(page, "Account")), account, "Account is where it was left");
      await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await arrives(page, "Account", [], ["CreateAccount"]);
      const kept = { ...typed, [copy.auth.password]: "", [copy.auth.confirmPassword]: "" };
      for (const [label, text] of Object.entries(kept)) assert.equal(await field(label).inputValue(), text, label);
      await close(page).click();
      await arrives(page, "Account", []);
    }],

    ["a guide from the sheet opens on the page beneath", async ({ page, assistant, shot }) => {
      await tab(page, "Guides").click();
      await guideLink(on(page, "Guides"), "whole-home-budget").click();
      await arrives(page, "Guides", ["whole-home-budget"]);
      const match = on(page, "Guide").getByRole("button", { name: copy.nav.match, exact: true });
      await match.scrollIntoViewIfNeeded();
      const first = await offset(on(page, "Guide"));
      assert.ok(first > 300);
      await match.click();
      await arrives(page, "Guides", ["whole-home-budget"], ["RequestProject"]);
      await on(page, "RequestProject").getByLabel(copy.match.postal, { exact: true }).fill("M5V");
      await on(page, "RequestProject").getByRole("link", { name: copy.assistant.launcher, exact: true }).click();
      await arrives(page, "Guides", ["whole-home-budget"], ["RequestProject", "Ask"]);
      await askAssistant(page, assistant, "And a test question about permits?", { text: "A test answer with a guide.", sources: ["permit-timeline"] });
      await shot("assistant-in-the-sheet");
      await on(page, "Ask").getByRole("link", { name: copy.assistant.readGuide(titleOf("permit-timeline")), exact: true }).last().click();

      await arrives(page, "Guides", ["whole-home-budget", "permit-timeline"]);
      assert.equal(await close(page).count(), 0, "the sheet is gone");
      await isAtTop(on(page, "Guide"));
      await shot("guide-from-the-sheet");
      await back(page).click();
      await arrives(page, "Guides", ["whole-home-budget"]);
      assert.equal(await offset(on(page, "Guide")), first, "the first guide is where it was left");
      // The request keeps what was typed.
      await match.click();
      assert.equal(await on(page, "RequestProject").getByLabel(copy.match.postal, { exact: true }).inputValue(), "M5V");
      await close(page).click();
      await arrives(page, "Guides", ["whole-home-budget"]);
    }],

    ["tabs keep their scroll position and their page", async ({ page }) => {
      await tab(page, "Home").click();
      await guideLink(on(page, "Home"), "contractor-estimates").click();
      await arrives(page, "Home", ["contractor-estimates"]);
      await tab(page, "Guides").click();
      const guide = await scrollDown(on(page, "Guide"), 420);
      await tab(page, "Checklists").click();
      await on(page, "Checklists").getByRole("button", { name: `${copy.serviceShort.kitchen}, ${texts.checklists.none}`, exact: true }).click();
      await arrives(page, "Checklists", ["Checklist kitchen"]);
      const checklist = await scrollDown(on(page, "Checklist"), 260);
      // The same conversation as in the sheet: it goes to what is new there first.
      await tab(page, "Ask").click();
      await on(page, "Ask").getByText("A test answer with a guide.", { exact: true }).waitFor();
      await isAtEnd(on(page, "Ask"));
      const ask = await scrollDown(on(page, "Ask"), 120);
      await question(page).fill("Half a question");
      await tab(page, "Home").click();
      await arrives(page, "Home", ["contractor-estimates"]);

      await tab(page, "Ask").click();
      await arrives(page, "Ask", []);
      assert.equal(await question(page).inputValue(), "Half a question");
      assert.equal(await offset(on(page, "Ask")), ask);
      await tab(page, "Checklists").click();
      await arrives(page, "Checklists", ["Checklist kitchen"]);
      assert.equal(await offset(on(page, "Checklist")), checklist);
      await tab(page, "Guides").click();
      await arrives(page, "Guides", ["whole-home-budget"]);
      assert.equal(await offset(on(page, "Guide")), guide);
    }],

    ["the open tab pressed again: its first screen, then its top", async ({ page }) => {
      // Guides, with two pages open, and beneath them the first one where it was left.
      await back(page).click();
      const first = await scrollDown(on(page, "Guides"), 150);
      await guidesOfKitchen(page).click();
      await guideLink(on(page, "GuideType"), "kitchen-island-size").click();
      await arrives(page, "Guides", ["GuideType kitchen", "kitchen-island-size"]);
      await tab(page, "Guides").click();
      await arrives(page, "Guides", []);
      await page.waitForTimeout(500);
      assert.equal(await offset(on(page, "Guides")), first, "the first page is where it was left");
      await tab(page, "Guides").click();
      await isAtTop(on(page, "Guides"));
      await arrives(page, "Guides", []);
      assert.ok(await onScreen(on(page, "Guides").getByRole("heading", { name: greetings.Guides, exact: true })));

      // Ask goes to its newest message.
      await tab(page, "Ask").click();
      await scrollDown(on(page, "Ask"), 40);
      await tab(page, "Ask").click();
      await isAtEnd(on(page, "Ask"));
      assert.equal(await question(page).inputValue(), "Half a question", "what was typed stays");
    }],

    ["a type of project goes along: its guides, its checklist, the request", async ({ page, own, shot }) => {
      await tab(page, "Guides").click();
      await guidesOfKitchen(page).click();
      await arrives(page, "Guides", ["GuideType kitchen"]);
      await page.getByRole("heading", { name: "Kitchen guides", exact: true }).waitFor();
      const ofType = guides.filter(({ category }) => category === "kitchen");
      for (const { id } of ofType) await guideLink(on(page, "GuideType"), id).waitFor();

      // From a guide: the checklist of its type, and the request.
      await guideLink(on(page, "GuideType"), "kitchen-layout").click();
      await arrives(page, "Guides", ["GuideType kitchen", "kitchen-layout"]);
      await on(page, "Guide").getByRole("button", { name: copy.guides.nextChecklist("kitchen"), exact: true }).click();
      await arrives(page, "Guides", ["GuideType kitchen", "kitchen-layout", "Checklist kitchen"]);
      await isTitled(page, "Checklist", "Kitchen checklist", stageNames[0]);
      await on(page, "Checklist").getByText(checklists.kitchen.intro, { exact: true }).waitFor();
      await shot("kitchen-checklist");
      await back(page).click();
      await on(page, "Guide").getByRole("button", { name: copy.nav.match, exact: true }).click();
      await arrives(page, "Guides", ["GuideType kitchen", "kitchen-layout"], ["RequestProject"]);

      // The type is chosen there, in place of the one of an earlier guide: the
      // web build does not say so, but the request that arrives does. Its last
      // page leads to the same places.
      const form = on(page, "RequestProject");
      const email = own("type@example.test");
      const next = form.getByRole("button", { name: copy.match.next, exact: true });
      await next.click();
      await form.getByLabel(copy.match.description, { exact: true }).fill("Test request: a longer counter.");
      await next.click();
      await form.getByLabel(copy.match.name, { exact: true }).fill("Type Tester");
      await form.getByLabel(copy.match.email, { exact: true }).fill(email);
      await form.getByRole("button", { name: copy.match.submit, exact: true }).click();
      await form.getByRole("heading", { name: copy.match.doneTitle, exact: true }).waitFor();
      assert.deepEqual((await all("inquiries", email)).map(({ service }) => service), ["kitchen"]);
      await form.getByRole("button", { name: copy.match.doneGuides(copy.services.kitchen.toLowerCase()), exact: true }).click();
      await arrives(page, "Guides", ["GuideType kitchen"]);
    }],

    ["a message stands at the top, also over a sheet, and lets a press through", async ({ page, shot }) => {
      // Two pages with something to press in the bar: a guide, with its way back,
      // and over it the form to log in, with its Close.
      await tab(page, "Guides").click();
      await tab(page, "Guides").click();
      await guideLink(on(page, "Guides"), "permit-timeline").click();
      await arrives(page, "Guides", ["permit-timeline"]);
      await page.evaluate(() => globalThis.__app.open.logIn());
      await arrives(page, "Guides", ["permit-timeline"], ["LogIn"]);
      const email = on(page, "LogIn").getByLabel(copy.auth.email, { exact: true });
      await email.fill("nobody@example.test");
      await on(page, "LogIn").getByRole("link", { name: copy.auth.forgot, exact: true }).click();

      // The message, once (not under the sheet as well), at the top of the screen, and
      // nothing lies over it. Then a press on it, at the place where the button is
      // beneath it.
      const message = page.locator('[role="alert"]');
      async function pressThrough(button, name) {
        await toast(page, copy.auth.resetSent);
        assert.equal(await message.count(), 1, "drawn once");
        const box = await message.boundingBox();
        assert.ok(box.y >= 0 && box.y < 20, `it begins ${box.y} points from the top`);
        const seen = await message.evaluate((element) => {
          // As presses go through it, the browser would not find it there.
          element.style.setProperty("pointer-events", "auto", "important");
          const { x, y, width, height } = element.getBoundingClientRect();
          const found = element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
          element.style.removeProperty("pointer-events");
          return found;
        });
        assert.ok(seen, "in front of the page");
        await shot(name, { toast: true });
        const under = await button.boundingBox();
        const [x, y] = [under.x + under.width / 2, under.y + under.height / 2];
        assert.ok(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height, "it covers the button");
        await page.mouse.click(x, y);
      }
      await pressThrough(close(page), "message-over-the-sheet");
      await arrives(page, "Guides", ["permit-timeline"]);
      await pressThrough(back(page), "message-over-the-tabs");
      await arrives(page, "Guides", []);

      // It goes by itself, and what was typed is still there.
      await message.waitFor({ state: "detached", timeout: 8000 });
      await page.evaluate(() => globalThis.__app.open.logIn());
      assert.equal(await email.inputValue(), "nobody@example.test");
      await email.fill("");
      await close(page).click();
      await arrives(page, "Guides", []);
    }],

    ["a form further back in the sheet is gone back to, Close closes the whole sheet", async ({ page }) => {
      const contactUs = (name) => on(page, name).getByRole("link", { name: copy.contact.title, exact: true });
      const message = on(page, "Contact").getByLabel(copy.contact.message, { exact: true });
      await openAccount(page);
      await listLink(page, copy.contact.title).click();
      await message.fill("Half a message");
      await on(page, "Contact").getByRole("link", { name: copy.auth.privacy, exact: true }).click();
      await arrives(page, "Account", [], ["Contact", "Privacy"]);
      await contactUs("Privacy").click();
      await arrives(page, "Account", [], ["Contact"]);
      assert.equal(await message.inputValue(), "Half a message");
      assert.equal(await back(page).count(), 0, "nothing beneath it");
      await close(page).click();
      await arrives(page, "Account", []);

      // Three pages: the same form, not in the sheet yet, opens on top.
      await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await on(page, "CreateAccount").getByRole("link", { name: copy.auth.terms, exact: true }).click();
      await contactUs("Terms").click();
      await arrives(page, "Account", [], ["CreateAccount", "Terms", "Contact"]);
      await close(page).click();
      await arrives(page, "Account", []);
      assert.equal(await close(page).count(), 0, "the sheet is gone");
    }],

    ["an answer asked for in the sheet arrives in the Ask tab after Close", async ({ page, assistant, shot }) => {
      const use = on(page, "Ask").getByRole("button", { name: copy.assistant.useDraft, exact: true });
      const toAssistant = on(page, "RequestProject").getByRole("link", { name: copy.assistant.launcher, exact: true });
      // A request made ready in the tab: the form opens over it, and the
      // assistant in the form goes on with the same conversation.
      await tab(page, "Ask").click();
      assistant.next("/draft", { draft: { postal: "M5V", timeline: "asap", budget: "25-75" } });
      await question(page).fill("I want to renovate my kitchen: new cabinets, a longer counter and better light.");
      await question(page).press("Enter");
      await use.click();
      await arrives(page, "Ask", [], ["RequestProject"]);
      await toAssistant.click();
      await arrives(page, "Ask", [], ["RequestProject", "Ask"]);
      await use.click();
      await arrives(page, "Ask", [], ["RequestProject"]);
      await toAssistant.click();

      // Asked there, and closed before the answer: that goes on without the sheet.
      const answer = assistant.next("/chat", "hold");
      const asked = assistant.received.length;
      await question(page).fill("How long does a building permit take?");
      await question(page).press("Enter");
      await until(() => assistant.received.length > asked, { what: "the question to be asked" });
      await close(page).click();
      await arrives(page, "Ask", []);
      answer();
      await on(page, "Ask").getByText(/^This is a test answer: .+ This is its last sentence\.$/).waitFor();
      await isAtEnd(on(page, "Ask"));
      await shot("answer-after-close");
    }],

    ["the keyboard closes before a page opens", async ({ page }) => {
      // An iPhone would open it again on the way back (see `go` in src/nav/open.js). Here a field
      // that has the focus stands for it. A press on something takes that away by itself, and a
      // moment later so does the page that is hidden: so the app itself is asked, and at once.
      await tab(page, "Ask").click();
      const typing = (name, id) =>
        page.evaluate(([way, given]) => {
          const isTyping = () => document.activeElement.matches("input, textarea");
          const before = isTyping();
          globalThis.__app.open[way](given);
          return [before, isTyping()];
        }, [name, id]);
      await question(page).click();
      assert.deepEqual(await typing("guide", "permit-timeline"), [true, false], "a guide");
      await arrives(page, "Ask", ["permit-timeline"]);
      await back(page).click();
      await arrives(page, "Ask", []);
      await question(page).click();
      assert.deepEqual(await typing("request"), [true, false], "a form");
      await arrives(page, "Ask", [], ["RequestProject"]);
      await close(page).click();
      await arrives(page, "Ask", []);
    }],

    ["each page opens under its name, with a heading of its own", async ({ page, people, shot }) => {
      // From Account, signed out: pages in the tab, forms in the sheet.
      const rows = [
        [copy.nav.how, "How", copy.how.title],
        [copy.help.title, "Help", copy.help.title],
        [copy.pros.formTitle, "ForContractors", copy.pros.title],
        [copy.review.title, "HowWeReview", copy.review.title],
        ["About", "About", copy.about.title],
        [copy.legal.privacy.title, "Privacy", copy.legal.privacy.title],
        [copy.legal.terms.title, "Terms", copy.legal.terms.title],
      ];
      await openAccount(page);
      for (const [row, name, heading] of rows) {
        await listLink(page, row).click();
        await arrives(page, "Account", [name]);
        await isTitled(page, name, titles[name], heading);
        // Large text makes an address in it longer than its line: a phone breaks it there.
        if (name === "Privacy") await withTextSize(page, 2, () => shot("privacy-large"));
        await back(page).click();
        await arrives(page, "Account", []);
      }
      const button = (name) => on(page, "Account").getByRole("button", { name, exact: true });
      const forms = [
        [button(copy.auth.login), "LogIn", copy.auth.loginTitle],
        [button(copy.auth.freeSignup), "CreateAccount", copy.auth.registerTitle],
        [listLink(page, copy.contact.title), "Contact", copy.contact.title],
      ];
      for (const [opens, name, heading] of forms) {
        await opens.click();
        await arrives(page, "Account", [], [name]);
        await isTitled(page, name, titles[name], heading);
        await close(page).click();
        await arrives(page, "Account", []);
      }

      // From Home: the tour, and the request with what opens inside the sheet.
      await tab(page, "Home").click();
      await tab(page, "Home").click();
      await on(page, "Home").getByRole("button", { name: `${copy.home.featuresLink.tour[0]}, ${texts.home.tourNote}`, exact: true }).click();
      await arrives(page, "Home", ["Tour"]);
      await isTitled(page, "Tour", titles.Tour, copy.how.tourTitle);
      await back(page).click();
      await requestOnHome(page).click();
      await arrives(page, "Home", [], ["RequestProject"]);
      await isTitled(page, "RequestProject", titles.RequestProject, copy.match.title);
      await on(page, "RequestProject").getByRole("link", { name: copy.assistant.launcher, exact: true }).click();
      await arrives(page, "Home", [], ["RequestProject", "Ask"]);
      await bar(page, titles.Ask); // and in place of a heading it has the line about its answers
      await on(page, "Ask").getByText(greetings.Ask, { exact: true }).waitFor();
      await close(page).click();

      // Signed in. The first three are tabs of Account today: no button leads to
      // each of them yet.
      await signIn(page, people.homeowner);
      const parts = [
        ["requests", "Requests", copy.account.messagesTitle],
        ["reviews", "Reviews", copy.account.reviewsTitle],
        ["profile", "Profile", copy.account.profileTitle],
      ];
      for (const [open, name, heading] of parts) {
        await page.evaluate((does) => globalThis.__app.open[does](), open);
        await arrives(page, "Account", [name]);
        await isTitled(page, name, titles[name], heading);
        await back(page).click();
        await arrives(page, "Account", []);
      }
      await openReviews(page);
      await card(page, "job-write").getByRole("link", { name: BUSINESS, exact: true }).click();
      await arrives(page, "Account", ["Contractor"]);
      await isTitled(page, "Contractor", BUSINESS, BUSINESS);
      await back(page).click();
      await writeButton(page, "job-write").click();
      await arrives(page, "Account", [], ["WriteReview"]);
      await isTitled(page, "WriteReview", titles.WriteReview, copy.reviews.write);
      await shot("write-your-review");
      await close(page).click();
      await signOut(page);
    }],

    ["the request takes the name and email of an account made from its last page", async ({ page, net, own, shot }) => {
      const form = await requestUpToContact(page);
      const name = form.getByLabel(copy.match.name, { exact: true });
      const toSignUp = on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true });
      const email = own("request@example.test");
      await track(form).click();
      await toSignUp.click();
      // The account is there before its name is, and its record is read
      // meanwhile, which has the email's name in it: neither counts yet.
      await pressAndHold(net, settingName, await newAccount(page, "Request Tester", email));
      await page.waitForTimeout(500);
      await arrives(page, "Home", [], ["RequestProject", "CreateAccount"]);
      await letGo(net);
      await arrives(page, "Home", [], ["RequestProject"]);
      await holds(name, "Request Tester");
      await holds(form.getByLabel(copy.match.email, { exact: true }), email);
      await shot("request-after-signing-up");
      await form.getByRole("button", { name: copy.match.submit, exact: true }).click();
      await form.getByRole("link", { name: copy.match.doneAccount, exact: true }).click();
      await arrives(page, "Account", ["Requests"]);
      await on(page, "Requests").getByText("Test request: new floor tiles.", { exact: false }).waitFor();
      assert.deepEqual((await all("inquiries", email)).map((request) => request.name), ["Request Tester"]);
      await signOut(page);

      // The same when the person goes on before the account is there: to Log in,
      // which waits for the name as well, or back to the request.
      const ways = [
        [on(page, "CreateAccount").getByRole("link", { name: copy.auth.login, exact: true }), ["RequestProject", "LogIn"]],
        [back(page), ["RequestProject"]],
      ];
      for (const [n, [way, sheet]] of ways.entries()) {
        await requestUpToContact(page);
        await track(form).click();
        await toSignUp.click();
        await pressAndHold(net, signingIn, await newAccount(page, `Tester ${n + 2}`, own(`request-${n + 2}@example.test`)));
        await way.click();
        await arrives(page, "Home", [], sheet);
        await letGo(net, settingName);
        await page.waitForTimeout(500);
        await arrives(page, "Home", [], sheet);
        await letGo(net);
        await arrives(page, "Home", [], ["RequestProject"]);
        await holds(name, `Tester ${n + 2}`);
        await close(page).click();
        await signOut(page);
      }
    }],

    ["an account whose name could not be set counts all the same", async ({ page, net, own }) => {
      await openAccount(page);
      await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      net.fail = settingName;
      try {
        await (await newAccount(page, "Nameless Tester", own("nameless@example.test"))).click();
        await toast(page, copy.auth.registerSuccess);
        await arrives(page, "Account", []);
      } finally {
        net.fail = null;
      }
      // The name typed is in the account's record all the same.
      await on(page, "Account").getByRole("heading", { name: "Nameless Tester", exact: true }).waitFor();
      await signOut(page);
    }],

    ["a sign-in that ends late closes its own form, and no other", async ({ page, net, people, own, shot }) => {
      const account = on(page, "Account");
      async function logInAndHold() {
        await openAccount(page);
        await account.getByRole("button", { name: copy.auth.login, exact: true }).click();
        const form = on(page, "LogIn");
        await form.getByLabel(copy.auth.email, { exact: true }).fill(people.homeowner.email);
        await form.getByLabel(copy.auth.password, { exact: true }).fill(PASSWORD);
        await pressAndHold(net, signingIn, form.getByRole("button", { name: copy.auth.login, exact: true }));
      }

      // Its form closed, and another one opened and typed in by then.
      await logInAndHold();
      await close(page).click();
      await listLink(page, copy.contact.title).click();
      const message = on(page, "Contact").getByLabel(copy.contact.message, { exact: true });
      await message.fill("Typed while the sign-in was on its way");
      await letGo(net);
      await toast(page, copy.auth.loginSuccess);
      await page.waitForTimeout(500);
      await arrives(page, "Account", [], ["Contact"]);
      assert.equal(await message.inputValue(), "Typed while the sign-in was on its way");
      await shot("contact-after-a-late-sign-in", { toast: true });
      await close(page).click();
      await account.getByRole("heading", { name: people.homeowner.name, exact: true }).waitFor();
      await signOut(page);

      // The same with a new account, and in another tab.
      await account.getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await pressAndHold(net, signingIn, await newAccount(page, "Late Tester", own("late@example.test")));
      await close(page).click();
      await tab(page, "Home").click();
      await requestOnHome(page).click();
      const postal = on(page, "RequestProject").getByLabel(copy.match.postal, { exact: true });
      await postal.fill("M5V");
      await letGo(net);
      await toast(page, copy.auth.registerSuccess);
      await page.waitForTimeout(500);
      await arrives(page, "Home", [], ["RequestProject"]);
      assert.equal(await postal.inputValue(), "M5V");
      await close(page).click();
      await signOut(page);

      // The other form of the two, opened in its place, is done with as well.
      await logInAndHold();
      await on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true }).click();
      await arrives(page, "Account", [], ["CreateAccount"]);
      await letGo(net);
      await arrives(page, "Account", []);
      await account.getByRole("heading", { name: people.homeowner.name, exact: true }).waitFor();
      await signOut(page);
    }],

    ["a sign-in that fails late says why in the form that is open by then", async ({ page, net, people, shot }) => {
      const account = on(page, "Account");
      const button = (name, text) => on(page, name).getByRole("button", { name: text, exact: true });
      const why = (name, text) => on(page, name).getByText(text, { exact: true });
      const wrong = copy.authErrors["auth/wrong-password"];
      const password = on(page, "LogIn").getByLabel(copy.auth.password, { exact: true });
      await openAccount(page);
      await account.getByRole("button", { name: copy.auth.login, exact: true }).click();
      await on(page, "LogIn").getByLabel(copy.auth.email, { exact: true }).fill(people.homeowner.email);
      await password.fill("not-the-password");

      // Its form closed, and opened again.
      await pressAndHold(net, signingIn, button("LogIn", copy.auth.login));
      await close(page).click();
      await account.getByRole("button", { name: copy.auth.login, exact: true }).click();
      await button("LogIn", copy.auth.working).waitFor();
      await letGo(net);
      await why("LogIn", wrong).waitFor();
      await button("LogIn", copy.auth.login).waitFor();
      await shot("why-the-log-in-failed");
      // The next change takes the reason away, a password as well, and so does
      // the next try.
      await password.fill("not-the-password");
      assert.equal(await why("LogIn", wrong).count(), 0, "gone with a change");
      await button("LogIn", copy.auth.login).click();
      await why("LogIn", wrong).waitFor();
      await pressAndHold(net, signingIn, button("LogIn", copy.auth.login));
      assert.equal(await why("LogIn", wrong).count(), 0, "gone with a try");

      // The other form of the two, opened in its place.
      await on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true }).click();
      await arrives(page, "Account", [], ["CreateAccount"]);
      await letGo(net);
      await why("CreateAccount", wrong).waitFor();
      // And the other way round, with no form open when it fails: the next one
      // that opens says so.
      const taken = copy.authErrors["auth/email-already-in-use"];
      await pressAndHold(net, signingIn, await newAccount(page, "Taken Tester", people.homeowner.email));
      assert.equal(await why("CreateAccount", wrong).count(), 0);
      await close(page).click();
      await arrives(page, "Account", []);
      await letGo(net);
      await page.waitForTimeout(500);
      await account.getByRole("button", { name: copy.auth.login, exact: true }).click();
      await why("LogIn", taken).waitFor();
      // Read here, it is not said again over the form that the person goes to.
      await on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true }).click();
      await arrives(page, "Account", [], ["CreateAccount"]);
      assert.equal(await why("CreateAccount", taken).count(), 0, "told once");
      await close(page).click();
    }],

    ["a name that is set late is that of its own account only, and nobody else is told of it", async ({ page, net, people, own }) => {
      // The account is there, and its name on the way. By the time that has
      // been set, the person has closed the form and logged out, and somebody
      // else has logged in.
      const account = on(page, "Account");
      const heading = (name) => account.getByRole("heading", { name, exact: true });
      await openAccount(page);
      await account.getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await pressAndHold(net, settingName, await newAccount(page, "First Tester", own("first@example.test")));
      await close(page).click();
      await signOut(page);
      await signIn(page, people.homeowner);
      await page.getByRole("alert").waitFor({ state: "detached" });
      // The last thing asked for once the name is set: the email to that address.
      const email = page.waitForRequest((sent) => sent.url().includes("accounts:sendOobCode"));
      await letGo(net);
      await email;
      await page.waitForTimeout(500);
      assert.deepEqual(await page.getByRole("alert").allInnerTexts(), [], "it is not their account");
      assert.equal(await heading("First Tester").count(), 0, "not the first one's name");
      await heading(people.homeowner.name).waitFor();
      await signOut(page);
    }],

    ["the request waits for the name of an account that is being made", async ({ page, net, own }) => {
      const form = on(page, "RequestProject");
      const name = form.getByLabel(copy.match.name, { exact: true });
      const email = form.getByLabel(copy.match.email, { exact: true });
      const next = form.getByRole("button", { name: copy.match.next, exact: true });
      const ways = [
        // Made from the request's last page: back to it, and to the page before.
        async (made) => {
          await requestUpToContact(page);
          await track(form).click();
          await on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true }).click();
          await made();
          await back(page).click();
          await arrives(page, "Home", [], ["RequestProject"]);
          await form.getByRole("button", { name: copy.match.back, exact: true }).click();
          await next.click();
        },
        // Made from Account, and the request opened meanwhile.
        async (made) => {
          await openAccount(page);
          await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
          await made();
          await close(page).click();
          await requestUpToContact(page);
        },
      ];
      for (const [n, way] of ways.entries()) {
        const address = own(`waiting-${n + 1}@example.test`);
        await way(async () => pressAndHold(net, settingName, await newAccount(page, `Waiting Tester ${n + 1}`, address)));
        await name.waitFor();
        await page.waitForTimeout(500);
        assert.equal(await name.inputValue(), "", "not the start of the email address");
        await letGo(net);
        await holds(name, `Waiting Tester ${n + 1}`);
        await holds(email, address);
        await close(page).click();
        await signOut(page);
      }
    }],

    ["what a covered page does late leaves the page in front alone", async ({ page, net, people, own, shot }) => {
      // An account is there while its Terms are read: its form goes from under
      // them, and they stay, alone in the sheet or on the request.
      await openAccount(page);
      await on(page, "Account").getByRole("button", { name: copy.auth.freeSignup, exact: true }).click();
      await pressAndHold(net, signingIn, await newAccount(page, "Terms Tester", own("terms@example.test")));
      await on(page, "CreateAccount").getByRole("link", { name: copy.auth.terms, exact: true }).click();
      await arrives(page, "Account", [], ["CreateAccount", "Terms"]);
      await letGo(net);
      await arrives(page, "Account", [], ["Terms"]);
      await close(page).click();
      await signOut(page);

      const form = await requestUpToContact(page);
      await track(form).click();
      await on(page, "LogIn").getByRole("link", { name: copy.auth.freeSignup, exact: true }).click();
      await pressAndHold(net, signingIn, await newAccount(page, "Terms Tester", own("terms-2@example.test")));
      await on(page, "CreateAccount").getByRole("link", { name: copy.auth.terms, exact: true }).click();
      await arrives(page, "Home", [], ["RequestProject", "CreateAccount", "Terms"]);
      await letGo(net);
      await arrives(page, "Home", [], ["RequestProject", "Terms"]);
      await back(page).click();
      await arrives(page, "Home", [], ["RequestProject"]);
      await holds(form.getByLabel(copy.match.name, { exact: true }), "Terms Tester");
      await close(page).click();
      await signOut(page);

      // A review is stored while its Terms are read: the form gives way to the
      // reviews once it is in view again, and not before.
      await signIn(page, people.homeowner);
      await openReviews(page);
      await writeButton(page, "job-write").click();
      await fillReview(page, "homeowner", drafts.homeowner);
      net.hold = sendingReview;
      await sendReview(page);
      await until(() => net.held.length, { what: "the review on its way" });
      await on(page, "WriteReview").getByRole("link", { name: copy.auth.terms, exact: true }).first().click();
      await arrives(page, "Account", [], ["WriteReview", "Terms"]);
      await letGo(net);
      await toast(page, live.sentToast);
      await page.waitForTimeout(500);
      await arrives(page, "Account", [], ["WriteReview", "Terms"]);
      await shot("terms-after-the-review", { toast: true });
      await back(page).click();
      await arrives(page, "Account", ["Reviews"]);
      assert.deepEqual(await groupsShown(page), [[live.sentTitle, ["job-write"]]]);
      await signOut(page);
    }],

    ["a name that is in no table stops a test build", async ({ page }) => {
      const wrong = [["tab", "Nope"], ["tab", "GuidesTab", { name: "Contact" }], ["requestAt", "Contact"], ["last", "Contact"], ["website", "garage"]];
      const before = await view(page);
      for (const [does, ...given] of wrong) {
        const said = await page.evaluate(([name, args]) => {
          try {
            globalThis.__app.open[name](...args);
            return "nothing";
          } catch (error) {
            return error.message;
          }
        }, [does, given]);
        const name = given.at(-1).name || given.at(-1);
        assert.equal(said, `No page is called "${name}"`, `open.${does}(${JSON.stringify(given).slice(1, -1)})`);
      }
      assert.deepEqual(await view(page), before, "and nobody was moved");
    }],
  ],
};
