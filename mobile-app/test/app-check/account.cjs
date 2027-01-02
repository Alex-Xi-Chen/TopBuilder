// Account and the screens of its own (Your requests, Reviews, Profile), and what a change
// of account does: what goes when somebody logs out, deletes the account or another one
// takes its place, what stays when a sign-in ends by itself, and that nothing one person
// has asked for reaches the next. Where each job stands in Reviews, a review from both
// sides and the way to delete an account are in reviews.cjs; when the lists load again is
// in stores.cjs. A group of the browser check: see run.cjs. What iOS draws and does itself
// is looked at on simulators: see ../simulator/flows/account.yaml and private-reviews.yaml.
"use strict";

const assert = require("node:assert/strict");
const app = require("../../app.json");
const { texts } = require("../../src/app-copy.js");
const { colors } = require("../../src/colors.js");
const { BLOCKED_KEY, deletionRequest, moderationCopy } = require("../../src/moderation.js");
const { titles } = require("../../src/nav/routes.js");
const { draftsKey } = require("../../src/review-writing.js");
const { copy } = require("../../src/web/content.js");
const {
  accountExists, all, BUSINESS, changeAccount, changeDocument, createPerson, DAY, jobPlan, NOW, PASSWORD, requestPlan, seed, seedRequests, stored,
} = require("./data.cjs");
const {
  accountRow, appHolds, appTab, awayAndBack, back, bar, bodyOf, brokenWords, card, close, countLoads, day, dialog, forProfile, forRequests, forReviews, fromStorage, grounds, hurry, iconSizes,
  inFront, inWindows, isAt, isAtTheTop, isPulled, leftAtThat, lines, logIn, lose, mayBreak, newAccount, offset, on, openAccount, openPart, openReviews, passTime,
  pullDown, reportButtons, rgb, says, scrollTo, signIn, signOut, tellPlaces, toast, toAuth, toFirestore, typeChosen, until, view, withBadge, withTextSize,
} = require("./page.cjs");

const words = texts.account;
const live = copy.liveReviews;
const DELETE_ACCOUNT = "Delete account"; // the heading and the button on Profile

// ------------------------------------------------------------ what Account says

const version = `TopBuilder ${app.expo.version} (test)`;
// The rows of the three groups by their titles. Each opens a page, and "Contact us" a form.
const pages = ["Help", "How", "ForContractors", "HowWeReview", "About", "Privacy", "Terms"].map((name) => titles[name]);
const more = ["Help", pages[0], pages[1], "Contact us", "Contractors", pages[2], pages[3], "About", ...pages.slice(4)];
const blockedLines = (n) => [`Blocked people (${n})`, "Unblock all", "Their reviews are hidden on this device."];
const verifyLines = [copy.account.verifyTitle, copy.account.verifyCopy, copy.account.verifyResend, copy.account.verifyRefresh];

const signedOut = ({ blocked = [] } = {}) => [words.lead, "Log in", "Create an account", ...blocked, ...more, version];
const signedIn = ({ name, email }, { waiting = 0, verify = [], blocked = [] } = {}) => [
  [...name][0], name, email, ...verify, "Your requests", "Reviews", ...(waiting ? [String(waiting)] : []), "Profile", ...blocked, ...more, "Log out", version,
];
// What Your requests, Reviews and Profile say to nobody.
const loggedOut = ["You are logged out.", "Log in"];

const nameField = (page) => on(page, "Profile").getByLabel(copy.account.name, { exact: true });
const saveButton = (page) => on(page, "Profile").getByRole("button", { name: copy.account.saveProfile, exact: true });
const save = (page) => saveButton(page).click();
const deleteButton = (page) => on(page, "Profile").getByRole("button", { name: DELETE_ACCOUNT, exact: true });
const answer = (page, title, name) => dialog(page, title).getByRole("button", { name, exact: true }).click();
async function deleteAccount(page) {
  await deleteButton(page).click();
  await answer(page, moderationCopy.deleteTitle, moderationCopy.delete);
}
const alerts = (page) => page.getByRole("alert").allInnerTexts();
// What VoiceOver was told from now on, which is all that a short message said.
const told = (page) => page.evaluate(() => globalThis.__app.said().splice(0));

// The sign-in ends by itself: the account has been disabled, and the app finds out as it
// asks for a new token, which it does by itself within the hour.
async function endSignIn(page, uid) {
  await changeAccount(uid, { disableUser: true });
  await page.evaluate(() => globalThis.__app.renewToken().catch(() => {}));
}
const allow = (uid) => changeAccount(uid, { disableUser: false });
// What there is of an account: its sign-in, and its record with the name and the email.
const thereIs = async (id) => ({ signIn: await accountExists(id), record: (await stored("users", id)) !== null });
const nothingLeft = { signIn: false, record: false };
// What writes or deletes that record, and what gives a sign-in its name or ends it.
const forRecord = (request, url) => toFirestore(request, url) && url.pathname.endsWith(":commit") && bodyOf(request).includes("/documents/users/");
const naming = (request, url) => toAuth(request, url) && url.pathname.endsWith("accounts:update");
const endOfSignIn = (request, url) => toAuth(request, url) && url.pathname.endsWith("accounts:delete");
// The library that signs in sees no network in here, and gives up a request after five seconds.
// From now on, until the app is loaded again, it waits for thirty.
const hasNetwork = (page) => page.evaluate(() => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true }));
// What was held arrives, and its answer is lost.
async function loseAnswers(net) {
  net.hold = null;
  for (const handled of net.held.splice(0)) {
    await handled.fetch();
    await handled.abort("connectionrefused");
  }
}
// Somebody makes their account, from Account.
async function signUp(page, person) {
  await openAccount(page);
  await accountRow(page, copy.auth.freeSignup).click();
  await (await newAccount(page, person.name, person.email)).click();
}
// Who has just signed in (`begin`) deletes the account as fast as a person presses, and every
// request takes `ms` milliseconds: as many as it took for the deletion to overtake, every time,
// the record that was being written. Then whatever is still on its way arrives.
async function deletedAtOnce({ page, net }, person, begin, ms) {
  const press = async (button) => {
    await page.waitForTimeout(700);
    await button.click();
  };
  net.watch = () => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    await begin(page, person);
    await on(page, "Account").getByRole("heading", { name: person.name, exact: true }).waitFor();
    await press(accountRow(page, titles.Profile));
    await press(deleteButton(page));
    const question = dialog(page, moderationCopy.deleteTitle);
    await question.waitFor();
    await press(question.getByRole("button", { name: moderationCopy.delete, exact: true }));
    await toast(page, moderationCopy.deleted);
    await page.waitForTimeout(5000);
  } finally {
    net.watch = null;
  }
}
// Somebody signs in beneath a question, which covers the app.
async function signInBeneath(page, person) {
  await page.evaluate(() => globalThis.__app.open.logIn());
  const form = on(page, "LogIn");
  await form.getByLabel(copy.auth.email, { exact: true }).fill(person.email);
  await form.getByLabel(copy.auth.password, { exact: true }).fill(PASSWORD);
  await form.getByRole("button", { name: copy.auth.login, exact: true }).dispatchEvent("click");
  await on(page, "Account").getByRole("heading", { name: person.name, exact: true }).waitFor();
}

// --------------------------------------------------- what somebody leaves behind

// The forms, by what opens each and the page it is.
const forms = { request: ["request", "RequestProject"], contact: ["contact", "Contact"], application: ["forContractors", "ForContractors"] };
async function openForm(page, form) {
  const [opens, name] = forms[form];
  await page.evaluate((does) => globalThis.__app.open[does](), opens);
  await on(page, name).getByRole("textbox").first().waitFor();
  return on(page, name);
}
const closeForm = (page, form) => (form === "application" ? back(page) : close(page)).click();

// Something typed or begun in each place that a log-out empties: two forms and the
// application half filled in, a conversation with a question not yet sent.
const halfway = { request: "M4C", contact: "Half a message.", application: "Half a company" };
const question = "What does a dumpster cost?";
const unsent = "And where may it stand";
const typeIn = {
  async request(page) {
    const form = await openForm(page, "request");
    await form.getByRole("radio", { name: new RegExp(`^${copy.services.bathroom}`) }).click();
    await form.getByRole("textbox").fill(halfway.request);
    await closeForm(page, "request");
  },
  async message(page) {
    const form = await openForm(page, "contact");
    await form.getByRole("textbox").last().fill(halfway.contact);
    await closeForm(page, "contact");
  },
  async application(page) {
    const form = await openForm(page, "application");
    await form.getByRole("textbox").first().fill(halfway.application);
    await closeForm(page, "application");
  },
  async talk(page) {
    await appTab(page, "Ask").click();
    const field = on(page, "Ask").getByRole("textbox");
    await field.fill(question);
    await field.press("Enter");
    await until(async () => (await lines(page)).some((line) => line.endsWith("This is its last sentence.")), { what: "the answer" });
    await field.fill(unsent);
  },
};
async function typeEverywhere(page) {
  for (const type of Object.values(typeIn)) await type(page);
}
// What stands in all of them now.
async function typed(page) {
  const found = {};
  for (const form of Object.keys(forms)) {
    const fields = (await openForm(page, form)).getByRole("textbox");
    found[form] = await fields.evaluateAll((all) => all.map(({ value }) => value));
    if (form === "request") found.type = await typeChosen(page);
    await closeForm(page, form);
  }
  // (Pressed while it is open, a tab goes back to its first page in the next moment, and what
  // has been opened in it by then would go too.)
  if ((await view(page)).tab !== "AskTab") await appTab(page, "Ask").click();
  found.unsent = await on(page, "Ask").getByRole("textbox").inputValue();
  found.asked = (await lines(page)).includes(question);
  return found;
}
// That, with everything still there, and with nothing. The account fills in Contact's first two.
const everything = ({ name, email }) => ({
  request: [halfway.request], type: copy.services.bathroom, contact: [name, email, halfway.contact], application: [halfway.application, "", "", "", "", ""], unsent, asked: true,
});
const nothing = ({ name, email } = { name: "", email: "" }) => ({
  request: [""], type: undefined, contact: [name, email, ""], application: ["", "", "", "", "", ""], unsent: "", asked: false,
});

// What stands in the two forms to log in, which open for nobody who is signed in.
async function typedToLogIn(page) {
  const found = {};
  for (const [opens, name] of [["logIn", "LogIn"], ["createAccount", "CreateAccount"]]) {
    await page.evaluate((does) => globalThis.__app.open[does](), opens);
    const form = on(page, name);
    await form.locator("input").first().waitFor();
    found[name] = await form.locator("input").evaluateAll((all) => all.map(({ value }) => value));
    if (name === "CreateAccount") found.agreed = await form.getByRole("checkbox").isChecked();
  }
  await close(page).click();
  return found;
}

// What is sent and gets no answer is told of after fifteen seconds: from now on when the step
// says so, with `timeIsUp`, until the app is loaded again. That gives how many have waited.
const stopTime = (page) =>
  page.evaluate(() => {
    const { setTimeout: wait } = window;
    window.__late = [];
    window.setTimeout = (run, time, ...rest) => (time === 15000 ? void window.__late.push(run) : wait(run, time, ...rest));
  });
const timeIsUp = (page) => page.evaluate(() => window.__late.splice(0).map((run) => run()).length);

// What the phone keeps for whoever holds it, and for one person: ticks, blocked people, and
// the reviews that `uid` has half written.
const kept = (page, uid) => Promise.all(["topbuilder:checks", "topbuilder:checklist", BLOCKED_KEY, draftsKey(uid)].map((key) => fromStorage(page, key)));

// Every tab is at its first screen, at the top of it.
const firsts = { Home: "HomeTab", Guides: "GuidesTab", Checklists: "ChecklistsTab", Ask: "AskTab", Account: "AccountTab" };
async function allTabsAreAtTheirFirst(page) {
  for (const [name, tab] of Object.entries(firsts)) {
    await appTab(page, name).click();
    await isAt(page, tab, [name]);
    if (name !== "Ask") assert.equal(await offset(on(page, name)), 0, name);
  }
}
// A page open in each tab but Ask's: Your requests, Reviews, Profile and a guide on the way.
const opened = { HomeTab: "Requests", GuidesTab: "Reviews", ChecklistsTab: "Checklist", AccountTab: "Profile" };
async function openInEveryTab(page) {
  for (const [tab, name] of Object.entries(opened)) {
    await page.evaluate(([to, page_]) => globalThis.__app.open.tab(to, page_), [tab, { name, params: name === "Checklist" ? { service: "kitchen" } : undefined }]);
  }
  await isAt(page, "AccountTab", ["Account", "Profile"]);
}

// ------------------------------------------------------------------ requests

const firstLine = (message) => message.split("\n")[0];
const sentOn = async (page, { daysAgo }) => (daysAgo === undefined ? [] : [`Sent ${await day(page, NOW - daysAgo * DAY)}`]);
const [replied, latest] = requestPlan.planning;
const ofThem = {
  long: { service: "basement", message: `${Array.from({ length: 12 }, (_, n) => `Line ${n + 1} of a test request.`).join("\n")}\n\nTimeline: In 1 to 3 months\nBudget: $25,000 to $75,000`, status: "quoted", daysAgo: 30 },
  named: { contractorId: "a-contractor", contractorName: BUSINESS, service: "kitchen", message: "Test request: to one contractor.", status: "new", daysAgo: 200 },
  nameless: { contractorId: "a-contractor", contractorName: 7, service: "home", message: "Test request: to a contractor without a name.", status: "new", daysAgo: 250 },
  strange: { service: "constructor", message: "Test request: a type that there is not.", status: "toString", daysAgo: 300 },
  // With another address than the account has: that of whoever typed it.
  unaddressed: { service: "commercial", email: "", message: "Test request: answered, and nobody knows at which address.", status: "replied", daysAgo: 350 },
  undated: { service: "addition", message: "Test request: without a date.", status: "new" },
};
// Where the answer to a request is, once somebody has answered it.
const answerAt = (email) => `Replies come by email, to ${email}. Nothing there? Check your spam folder.`;
const answerSomewhere = "Replies come by email. Nothing there? Check your spam folder.";

// The card of a request, by a line of its text: the box around it and its title.
const requestCard = (page, line) => on(page, "Requests").getByText(line).locator('xpath=ancestor::*[.//*[@role="heading"]][1]');

// Nothing of the page in front is wider than the window, and no text is cut off: none is wider
// than its place, or higher where it hides what there is no room for. A word that is longer than
// its line breaks on a phone; a browser lets it stick out of a line whose parts stand side by
// side, unless it is told not to (`givesWay` in fitsAPhone, page.cjs).
async function fitsTheWindow(page) {
  const found = await (await inFront(page)).evaluate((screen) => {
    const nameOf = (element) => element.textContent.slice(0, 50);
    const drawn = [...screen.querySelectorAll("*")].filter((element) => element.checkVisibility() && element.getBoundingClientRect().width);
    const texts = drawn.filter((element) => element.matches('[dir="auto"]'));
    const giveWay = texts.filter((text) => ["flex", "flexShrink"].some((key) => __given(text).style[key]));
    for (const text of giveWay) text.style.minWidth = "0";
    const wide = drawn.filter((element) => {
      const { left, right } = element.getBoundingClientRect();
      return !element.closest("svg") && __given(element).style.position !== "absolute" && (left < -0.5 || right > innerWidth + 0.5);
    });
    const hides = (text) => getComputedStyle(text).overflowY !== "visible";
    const cut = texts.filter((text) => text.scrollWidth > text.clientWidth + 1 || (hides(text) && text.scrollHeight > text.clientHeight + 1));
    for (const text of giveWay) text.style.minWidth = "";
    return { wide: wide.map(nameOf), cut: cut.map(nameOf) };
  });
  assert.deepEqual(found, { wide: [], cut: [] });
}

const many = (from, count) => Object.fromEntries(Array.from({ length: count }, (_, n) => [`many-${from + n}`, { homeowner: "leaving", title: `Job ${from + n} (test)`, service: "home", daysAgo: 1 + ((from + n) % 12) }]));
const PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

module.exports = {
  people: ["homeowner", "contractor", "second", "leaving", "planning"],
  jobs: Object.fromEntries(["job-write", "job-hidden", "job-published", "job-second-old", "job-second-new"].map((id) => [id, jobPlan[id]])),
  steps: [
    ["signed out: the words, two buttons, three groups", async ({ page, shot }) => {
      await openAccount(page);
      await says(page, signedOut());
      assert.deepEqual(await grounds(page), [colors.sheet, colors.sheet], "the bar and the page");
      assert.equal(await on(page, "Account").locator("img").count(), 0, "no photograph");
      // Only a row that a page slides in from has a chevron.
      for (const name of pages) assert.equal((await iconSizes(accountRow(page, name))).length, 1, name);
      assert.deepEqual(await iconSizes(accountRow(page, "Contact us")), []);
      await shot("signed-out");
      const loads = countLoads(page);
      await pullDown(page);
      await until(async () => !(await isPulled(page)), { what: "the page to go back up" });
      await page.waitForTimeout(300);
      assert.deepEqual([loads, await alerts(page)], [{ requests: 0, reviews: 0 }, []], "there is nothing to load");
    }],

    ["signed in: name, email, the rows, the count on Reviews and on the tab", async ({ page, net, people, uid, shot }) => {
      await signIn(page, people.homeowner);
      await says(page, signedIn(people.homeowner, { waiting: 2 }));
      await page.getByRole("tab", { name: withBadge("Account", 2), exact: true }).waitFor();
      await on(page, "Account").getByRole("button", { name: withBadge("Reviews", 2), exact: true }).waitFor();
      assert.deepEqual(await iconSizes(accountRow(page, "Log out")), [], "nothing slides in");
      await shot("signed-in");
      for (const name of ["Requests", "Reviews", "Profile"]) {
        await accountRow(page, titles[name]).click();
        await isAt(page, "AccountTab", ["Account", name]);
        await bar(page, titles[name]);
        assert.deepEqual(await grounds(page), [colors.sheet, colors.sheet], `${name}: the bar and the page`);
        await back(page).click();
        await isAt(page, "AccountTab", ["Account"]);
      }

      // Opened again, while it is not known yet who is signed in: all that does not depend
      // on that is there.
      net.hold = toAuth;
      try {
        await page.reload();
        await appTab(page, "Account").click();
        await says(page, "Loading your account…", more, version);
        await shot("loading");
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await says(page, signedIn(people.homeowner, { waiting: 2 }));

      // Who has a picture is shown by that, not by a letter.
      await signOut(page);
      await changeAccount(uid.homeowner, { photoUrl: PHOTO });
      await signIn(page, people.homeowner);
      await says(page, signedIn(people.homeowner, { waiting: 2 }).slice(1));
      assert.equal(await on(page, "Account").locator("img").first().getAttribute("src"), PHOTO);
      await shot("with-a-picture");
      await changeAccount(uid.homeowner, { deleteAttribute: ["PHOTO_URL"] });
      await signOut(page);
    }],

    ["pulled down, Account loads the reviews and their count again, and says so if it cannot", async ({ page, net, people, uid, own }) => {
      await signIn(page, people.homeowner);
      await accountRow(page, withBadge("Reviews", 2)).waitFor();
      await seed(uid, { [own("job-closed")]: { ...jobPlan["job-closed"], daysAgo: 1 } });
      const loads = countLoads(page);
      await pullDown(page);
      await accountRow(page, withBadge("Reviews", 3)).waitFor();
      await until(async () => !(await isPulled(page)), { what: "the page to go back up" });
      assert.deepEqual(loads, { requests: 0, reviews: 1 });
      net.fail = forReviews;
      try {
        await pullDown(page);
        await toast(page, live.loadFailed);
        await accountRow(page, withBadge("Reviews", 3)).waitFor();
      } finally {
        net.fail = null;
      }
      await seed(uid, { [own("job-closed")]: jobPlan["job-closed"] });
      await pullDown(page);
      await accountRow(page, withBadge("Reviews", 2)).waitFor();
      await signOut(page);
    }],

    ["a count of twelve, and one of more than ninety-nine, are whole on the row and on the tab", async ({ page, people, uid, own, shot }) => {
      const ofGroup = (plan) => Object.fromEntries(Object.entries(plan).map(([id, job]) => [own(id), job]));
      await seed(uid, ofGroup(many(1, 12)));
      await signIn(page, people.leaving);
      await accountRow(page, withBadge("Reviews", 12)).waitFor();
      await shot("twelve");
      await seed(uid, ofGroup(many(13, 88)));
      await pullDown(page);
      await page.getByRole("tab", { name: withBadge("Account", 100), exact: true }).waitFor({ timeout: 30000 });
      await accountRow(page, withBadge("Reviews", 100)).waitFor();
      const badges = page.getByText("99+", { exact: true });
      assert.equal(await badges.count(), 2, "on the row and on the tab");
      for (const badge of await badges.all()) assert.ok(await badge.evaluate((text) => text.scrollWidth <= text.clientWidth), "cut off");
      await shot("more-than-ninety-nine");
      // Beside it the row's name keeps its word whole, with the largest text on the narrowest phone too.
      await inWindows(page, [320], () => withTextSize(page, 3.5, () => shot("more-than-ninety-nine-large")));
      await signOut(page);
    }],

    ["an email to verify: its two buttons, and the notice goes once it is verified", async ({ page, people, uid, shot }) => {
      await changeAccount(uid.second, { emailVerified: false });
      await signIn(page, people.second);
      await says(page, signedIn(people.second, { waiting: 1, verify: verifyLines }));
      await shot("to-verify");
      const press = (name) => accountRow(page, name).click();
      await press("Resend email");
      await toast(page, "Verification email sent.");
      await press("I have verified");
      await toast(page, copy.account.verifyPending);
      await says(page, signedIn(people.second, { waiting: 1, verify: verifyLines }));
      await changeAccount(uid.second, { emailVerified: true });
      await press("I have verified");
      await toast(page, "Email verified.");
      await says(page, signedIn(people.second, { waiting: 1 }));
      await signOut(page);
    }],

    ["what one person asked about the email is not told to the next", async ({ page, net, people, uid }) => {
      await changeAccount(uid.second, { emailVerified: false });
      for (const [name, asks] of [["I have verified", "accounts:lookup"], ["Resend email", "accounts:sendOobCode"]]) {
        await signIn(page, people.second);
        net.hold = (request, url) => toAuth(request, url) && url.pathname.endsWith(asks);
        try {
          await accountRow(page, name).click();
          await until(() => net.held.length > 0, { what: "the question to be asked" });
          net.hold = null;
          await signOut(page);
          await signIn(page, people.homeowner);
          await page.getByRole("alert").waitFor({ state: "detached" });
          await told(page);
        } finally {
          net.hold = null;
          await net.letGo();
        }
        await page.waitForTimeout(1000);
        assert.deepEqual([await told(page), await alerts(page)], [[], []], name);
        await signOut(page);
      }
      await changeAccount(uid.second, { emailVerified: true });
    }],

    ["blocked people are on Account, signed in or not", async ({ page, people, uid, shot }) => {
      // Two people are blocked, signed out, from the contractor's profile.
      await page.evaluate((id) => globalThis.__app.open.contractor(id), uid.contractor);
      for (const { display } of [people.homeowner, people.second]) {
        await page.getByRole("button", { name: moderationCopy.reportLabel(display), exact: true }).click({ timeout: 25000 });
        await answer(page, moderationCopy.title, moderationCopy.blockPerson);
        await answer(page, moderationCopy.blockTitle(display), moderationCopy.block);
        await toast(page, moderationCopy.blockedToast);
      }
      assert.equal(await reportButtons(on(page, "Contractor")).count(), 0);
      await openAccount(page);
      await says(page, signedOut({ blocked: blockedLines(2) }));
      await shot("blocked-signed-out");
      await signIn(page, people.homeowner);
      await says(page, signedIn(people.homeowner, { waiting: 2, blocked: blockedLines(2) }));
      await shot("blocked-signed-in");
      // Not once more in Profile.
      await openPart(page, "Profile");
      assert.deepEqual((await lines(page)).filter((line) => /block/i.test(line)), []);
      await openAccount(page);
      const unblock = () => accountRow(page, "Unblock all").click();
      await unblock();
      await dialog(page, moderationCopy.unblockTitle).getByText(moderationCopy.unblockText, { exact: true }).waitFor();
      await answer(page, moderationCopy.unblockTitle, "Cancel");
      await says(page, signedIn(people.homeowner, { waiting: 2, blocked: blockedLines(2) }));
      await unblock();
      await answer(page, moderationCopy.unblockTitle, moderationCopy.unblockAll);
      await toast(page, moderationCopy.unblockedToast);
      await says(page, signedIn(people.homeowner, { waiting: 2 }));
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), []);
    }],

    ["log out asks, then every tab is at its first screen and Account is shown", async ({ page, people, shot }) => {
      await openInEveryTab(page);
      await openAccount(page);
      await scrollTo(on(page, "Account"), 300);
      await accountRow(page, "Log out").click();
      await dialog(page, "Log out?").waitFor();
      await shot("log-out");
      await answer(page, "Log out?", "Cancel");
      await says(page, signedIn(people.homeowner, { waiting: 2 }));
      await told(page);
      await accountRow(page, "Log out").click();
      await answer(page, "Log out?", "Log out");
      await toast(page, "Logged out.");
      await isAt(page, "AccountTab", ["Account"]);
      await says(page, signedOut());
      // (That one is logged out is for a sign-in that ended by itself.)
      assert.deepEqual(await told(page), ["Logged out."]);
      await allTabsAreAtTheirFirst(page);
    }],

    ["the question before a log-out names what would be lost for good, and nothing else", async ({ page, people, own, shot }) => {
      // What stands between its title and its two buttons.
      const beneath = async (picture) => {
        await openAccount(page);
        await accountRow(page, "Log out").click();
        const said = (await dialog(page, "Log out?").innerText()).split("\n").filter(Boolean);
        if (picture) await shot(picture);
        assert.deepEqual([said[0], ...said.slice(-2)], ["Log out?", "Log out", "Cancel"]);
        await answer(page, "Log out?", "Cancel");
        return said.slice(1, -2);
      };
      await signIn(page, people.homeowner);
      assert.deepEqual(await beneath(), []);
      // The phone keeps a review that is half written, for whoever wrote it.
      await page.evaluate((id) => globalThis.__app.open.writeReview(id), own("job-write"));
      await on(page, "WriteReview").getByRole("textbox").fill("Half a review.");
      await close(page).click();
      assert.deepEqual(await beneath(), []);

      const names = [];
      for (const [what, name] of Object.entries({ request: "request", message: "message", application: "application" })) {
        await typeIn[what](page);
        names.push(`your unsent ${name}`);
        const all = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
        assert.deepEqual(await beneath(), [`Y${all.slice(1)} will be lost. This cannot be undone.`]);
      }
      await typeIn.talk(page);
      assert.deepEqual(await beneath("log-out-lost"), [
        "Your unsent request, your unsent message, your unsent application and your conversation with the assistant will be lost. This cannot be undone.",
      ]);

      // With its person it has gone, and the next question names nothing any more.
      await signOut(page);
      await signIn(page, people.homeowner);
      assert.deepEqual(await beneath(), []);
      await page.evaluate((id) => globalThis.__app.open.writeReview(id), own("job-write"));
      await on(page, "WriteReview").getByRole("textbox").fill("");
      await close(page).click();
      await signOut(page);
    }],

    ["logging out clears the conversation, the request and the message, and keeps ticks and blocked people", async ({ page, people, uid, own }) => {
      // Who began to create an account, and logs in then.
      await page.evaluate(() => globalThis.__app.open.createAccount());
      await on(page, "CreateAccount").getByLabel(copy.auth.name, { exact: true }).fill(people.homeowner.name);
      await on(page, "CreateAccount").getByRole("checkbox").click();
      await close(page).click();
      await signIn(page, people.homeowner);
      await typeEverywhere(page);
      assert.deepEqual(await typed(page), everything(people.homeowner));
      // A tick, somebody blocked, and a review half written.
      await page.evaluate(() => globalThis.__app.open.checklist("kitchen"));
      await on(page, "Checklist").getByRole("checkbox").first().click();
      await page.evaluate((id) => globalThis.__app.open.contractor(id), uid.contractor);
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click({ timeout: 25000 });
      await answer(page, moderationCopy.title, moderationCopy.blockPerson);
      await answer(page, moderationCopy.blockTitle(people.second.display), moderationCopy.block);
      await page.evaluate((id) => globalThis.__app.open.writeReview(id), own("job-write"));
      await on(page, "WriteReview").getByRole("textbox").fill("Half a review.");
      await until(async () => (await fromStorage(page, draftsKey(uid.homeowner)))?.[own("job-write")]?.text === "Half a review.", { what: "the draft on the phone" });
      await close(page).click();
      const before = await kept(page, uid.homeowner);
      assert.deepEqual(before.slice(0, 3), [["kitchen-0-0"], "kitchen", [uid.second]]);

      await signOut(page);
      // Not only out of sight: no page has it any more.
      for (const text of [halfway.contact, question, people.homeowner.email]) assert.equal(await appHolds(page, text), false, text);
      assert.deepEqual(await typed(page), nothing());
      assert.deepEqual(await typedToLogIn(page), { LogIn: ["", ""], CreateAccount: ["", "", "", ""], agreed: false });
      assert.deepEqual(await kept(page, uid.homeowner), before);
      await openAccount(page);
      await says(page, signedOut({ blocked: blockedLines(1) }));
      // And the one who comes back finds their half review.
      await signIn(page, people.homeowner);
      await page.evaluate((id) => globalThis.__app.open.writeReview(id), own("job-write"));
      await until(async () => (await on(page, "WriteReview").getByRole("textbox").inputValue()) === "Half a review.", { what: "the half review" });
      await close(page).click();
      await openAccount(page);
      await accountRow(page, "Unblock all").click();
      await answer(page, moderationCopy.unblockTitle, moderationCopy.unblockAll);
      await signOut(page);
    }],

    ["a form still on its way as its person leaves is told to nobody, and leaves nothing", async ({ page, net, people }) => {
      const fill = async (form, values) => {
        const fields = form.getByRole("textbox");
        for (const [index, value] of values.entries()) await fields.nth(index).fill(value);
      };
      const press = (form, name) => form.getByRole("button", { name, exact: true }).click();
      const sends = {
        async request() {
          const form = await openForm(page, "request");
          await press(form, copy.match.next);
          await fill(form, ["Test request: on its way as its person leaves."]);
          await press(form, copy.match.next);
          await press(form, copy.match.submit);
        },
        async contact() {
          const form = await openForm(page, "contact");
          await fill(form, [people.homeowner.name, people.homeowner.email, "On its way."]);
          await press(form, copy.contact.submit);
        },
        async application() {
          const form = await openForm(page, "application");
          await fill(form, ["A test company", people.homeowner.name, people.homeowner.email, "416-555-0100", "Testville"]);
          await press(form, copy.pros.submit);
        },
      };
      for (const [form, send] of Object.entries(sends)) {
        await signIn(page, people.homeowner);
        // (The type of project is chosen with the request, as from a guide.)
        if (form === "request") await page.evaluate(() => globalThis.__app.open.request("bathroom"));
        await stopTime(page);
        net.hold = toFirestore;
        try {
          await send();
          await until(() => net.held.length > 0, { what: "the form to be sent" });
          await closeForm(page, form);
          await signOut(page);
          await page.getByRole("alert").waitFor({ state: "detached" });
          await told(page);
          assert.equal(await timeIsUp(page), 1, form);
          await page.waitForTimeout(1000);
          assert.deepEqual([await told(page), await alerts(page)], [[], []], `${form}: that it takes long`);
        } finally {
          net.hold = null;
          await net.letGo();
        }
        await page.waitForTimeout(1500);
        assert.deepEqual([await told(page), await alerts(page)], [[], []], `${form}: that it was sent`);
        assert.deepEqual(await typed(page), nothing(), form);
        await page.reload();
        await appTab(page, "Account").waitFor();
      }
    }],

    ["a request still on its way as its person leaves is in the list of who comes back, once it has arrived", async ({ page, net, own }) => {
      const form = on(page, "RequestProject");
      const press = (name) => form.getByRole("button", { name, exact: true }).click();
      // It arrives within the fifteen seconds, or after them.
      for (const late of [false, true]) {
        const person = { email: own(`comes-back-${late ? "late" : "soon"}@example.test`), name: "Comes Back" };
        const description = `Test request: ${late ? "long" : "a moment"} on its way while its person is gone.`;
        await createPerson(person);
        await signIn(page, person);
        await page.evaluate(() => globalThis.__app.open.request("bathroom"));
        await press(copy.match.next);
        await form.getByRole("textbox").fill(description);
        await press(copy.match.next);
        await stopTime(page);
        // By this way it is sent, and by another the list is read.
        net.hold = (request, url) => url.pathname.includes("/Write/channel");
        try {
          await press(copy.match.submit);
          await until(() => net.held.length > 0, { what: "the request to be sent" });
          await close(page).click();
          await signOut(page);
          if (late) assert.equal(await timeIsUp(page), 1);
          await signIn(page, person);
          await openPart(page, "Requests");
          await says(page, "Requests you send appear here.", "Get matched");
        } finally {
          net.hold = null;
          await net.letGo();
        }
        await until(async () => (await lines(page)).includes(description), { what: description });
        await page.reload();
        await appTab(page, "Account").waitFor();
        await signOut(page);
      }
    }],

    ["a sign-in that ends by itself moves nobody and clears nothing", async ({ page, people, uid, shot }) => {
      await signIn(page, people.homeowner);
      await typeEverywhere(page);
      await openInEveryTab(page);
      await nameField(page).fill("Half a name");
      await told(page);
      await endSignIn(page, uid.homeowner);
      await toast(page, "You are logged out.");
      await isAt(page, "AccountTab", ["Account", "Profile"]);
      await says(page, loggedOut);
      await shot("logged-out", { toast: true });
      for (const [name, tab] of [["Home", "HomeTab"], ["Guides", "GuidesTab"]]) {
        await appTab(page, name).click();
        await isAt(page, tab, [name, opened[tab]]);
        await says(page, loggedOut);
      }
      assert.deepEqual(await told(page), ["You are logged out."], "once");
      const { contact, ...rest } = everything(people.homeowner);
      const { contact: now, ...others } = await typed(page);
      assert.deepEqual(others, rest);
      assert.equal(now.at(-1), contact.at(-1));
      await openAccount(page);
      await says(page, signedOut());

      // The same person again, from the page that said so, and goes on there.
      await allow(uid.homeowner);
      await page.evaluate(() => globalThis.__app.open.tab("HomeTab", { name: "Requests" }));
      await page.evaluate(() => globalThis.__app.open.tab("AccountTab", { name: "Profile" }));
      await nameField(page).waitFor({ state: "detached" });
      await logIn(page, people.homeowner);
      await isAt(page, "AccountTab", ["Account", "Profile"]);
      await nameField(page).waitFor();
      assert.deepEqual(await typed(page), everything(people.homeowner));
      await signOut(page);
    }],

    ["a name half typed is still there for the one who logs in again", async ({ page, people, uid }) => {
      await signIn(page, people.homeowner);
      await openPart(page, "Profile");
      await nameField(page).fill("Half a name");
      await endSignIn(page, uid.homeowner);
      await says(page, loggedOut);
      await allow(uid.homeowner);
      await logIn(page, people.homeowner);
      await nameField(page).waitFor();
      assert.equal(await nameField(page).inputValue(), "Half a name");
      await signOut(page);
    }],

    ["another account afterwards finds nothing of the first", async ({ page, people, uid }) => {
      await signIn(page, people.homeowner);
      await typeEverywhere(page);
      await openInEveryTab(page);
      await endSignIn(page, uid.homeowner);
      await toast(page, "You are logged out.");
      // From Your requests, which the first has left open on Home.
      await appTab(page, "Home").click();
      await isAt(page, "HomeTab", ["Home", "Requests"]);
      await logIn(page, people.second);
      await isAt(page, "AccountTab", ["Account"]);
      await says(page, signedIn(people.second, { waiting: 1 }));
      for (const text of [people.homeowner.name, people.homeowner.email, halfway.contact, question]) assert.equal(await appHolds(page, text), false, text);
      await allTabsAreAtTheirFirst(page);
      assert.deepEqual(await typed(page), nothing(people.second));
      await allow(uid.homeowner);
      await signOut(page);
    }],

    ["another account afterwards finds neither the open form nor the half review of the first", async ({ page, people, uid, own }) => {
      const review = on(page, "WriteReview").getByRole("textbox");
      const write = () => page.evaluate((id) => globalThis.__app.open.writeReview(id), own("job-write"));
      await signIn(page, people.homeowner);
      await openReviews(page);
      await write();
      await review.fill("Half a review of the first.");
      await endSignIn(page, uid.homeowner);
      await toast(page, "You are logged out.");
      // The other side of the same job logs in, over the form that still stands open.
      await page.evaluate(() => globalThis.__app.open.logIn());
      const form = on(page, "LogIn");
      await form.getByLabel(copy.auth.email, { exact: true }).fill(people.contractor.email);
      await form.getByLabel(copy.auth.password, { exact: true }).fill(PASSWORD);
      await form.getByRole("button", { name: copy.auth.login, exact: true }).click();
      await on(page, "Account").getByRole("heading", { name: people.contractor.name, exact: true }).waitFor();
      await isAt(page, "AccountTab", ["Account"]);
      await openReviews(page);
      await write();
      await review.waitFor();
      assert.equal(await review.inputValue(), "");
      await close(page).click();
      await allow(uid.homeowner);
      await signOut(page);
    }],

    ["a question about deleting reaches nobody but the one who asked", async ({ page, net, people }) => {
      // Before it asks, the app has the server say how old the sign-in is.
      for (const how of ["letGo", "fail"]) {
        await signIn(page, people.leaving);
        await openPart(page, "Profile");
        net.hold = (request, url) => toAuth(request, url) && url.pathname.endsWith("/token");
        try {
          await deleteButton(page).click();
          await until(() => net.held.length > 0, { what: "the check before the question" });
          net.hold = null;
          await signOut(page);
          await signIn(page, people.second);
          await page.getByRole("alert").waitFor({ state: "detached" });
          await told(page);
        } finally {
          net.hold = null;
          if (how === "fail") await lose(net);
          else await net.letGo();
        }
        await page.waitForTimeout(1000);
        assert.equal(await page.getByRole("alertdialog").count(), 0, "nobody is asked");
        assert.deepEqual([await told(page), await alerts(page)], [[], []], how);
        await signOut(page);
      }
    }],

    ["who has left Profile while the app checks whether the account can be deleted is asked and told nothing any more", async ({ page, net, people }) => {
      await signIn(page, people.leaving);
      const leave = {
        // "Delete" would stand where "Log out" has stood.
        toLogOut: async () => {
          await back(page).click();
          await accountRow(page, "Log out").click();
          await dialog(page, "Log out?").waitFor();
        },
        toHome: async () => {
          await appTab(page, "Home").click();
          await isAt(page, "HomeTab", ["Home"]);
        },
      };
      for (const [where, arrives] of [["toLogOut", true], ["toLogOut", false], ["toHome", true], ["toHome", false]]) {
        await openPart(page, "Profile");
        await told(page);
        net.hold = (request, url) => toAuth(request, url) && url.pathname.endsWith("/token");
        try {
          await deleteButton(page).click();
          await until(() => net.held.length > 0, { what: "the check before the question" });
          await leave[where]();
        } finally {
          net.hold = null;
          if (arrives) await net.letGo();
          else await lose(net);
        }
        await page.waitForTimeout(1000);
        const asked = where === "toLogOut" ? 1 : 0;
        assert.deepEqual([await page.getByRole("alertdialog").count(), await dialog(page, "Log out?").count(), await told(page)], [asked, asked, []], `${where}, ${arrives}`);
        if (asked) await answer(page, "Log out?", "Cancel");
      }
      await signOut(page);
    }],

    ["a sign-in that ends with that check is told of once, and nobody is asked", async ({ page, people, uid }) => {
      await signIn(page, people.leaving);
      await openPart(page, "Profile");
      await told(page);
      await changeAccount(uid.leaving, { disableUser: true });
      await deleteButton(page).click();
      await toast(page, "You are logged out.");
      await page.waitForTimeout(1000);
      assert.deepEqual([await told(page), await page.getByRole("alertdialog").count()], [["You are logged out."], 0]);
      await allow(uid.leaving);
    }],

    ["a deletion that has only begun as its person leaves goes no further", async ({ page, net, people, uid }) => {
      await signIn(page, people.leaving);
      await openPart(page, "Profile");
      await until(async () => (await thereIs(uid.leaving)).record, { what: "the account's record" });
      await deleteButton(page).click();
      await dialog(page, moderationCopy.deleteTitle).waitFor();
      // Before anything else the app has the server say once more how old the sign-in is.
      net.hold = (request, url) => toAuth(request, url) && url.pathname.endsWith("/token");
      try {
        await answer(page, moderationCopy.deleteTitle, moderationCopy.delete);
        await until(() => net.held.length > 0, { what: "the check before the deletion" });
        net.hold = null;
        await signOut(page);
        await signIn(page, people.second);
        await page.getByRole("alert").waitFor({ state: "detached" });
        await told(page);
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await page.waitForTimeout(1500);
      assert.deepEqual([await told(page), await alerts(page), await page.getByRole("alertdialog").count()], [[], [], 0]);
      assert.deepEqual((await all("contactMessages")).filter(({ message }) => message === deletionRequest(uid.leaving)), [], "staff are told nothing");
      for (const id of [uid.leaving, uid.second]) assert.deepEqual(await thereIs(id), { signIn: true, record: true });
      await signOut(page);
    }],

    ["once staff are asked to delete the account a log-out waits for the end of that, and it is told to who asked", async ({ page, net, people, own }) => {
      // All that a deletion sends once it is certain, one after the other: a message to staff and
      // the end of the account's records, each a request of its own, and then of the sign-in.
      const ofDeletion = (request, url) => (toFirestore(request, url) && url.pathname.endsWith("documents:commit")) || endOfSignIn(request, url);
      const partOf = (request) => (bodyOf(request).match(/\/documents\/(\w+)\//) || [])[1] || "the sign-in";
      const parts = ["contactMessages", "users", "profiles", "the sign-in"];
      // The last of them that is sent, and what becomes of it: then what is said, and what is left.
      const ends = [
        ["contactMessages", () => lose(net), [moderationCopy.notDeleted], { signIn: true, record: true }],
        ["users", () => lose(net), [copy.errors.generic, moderationCopy.notDeleted], { signIn: true, record: true }],
        // Here the app cannot know whether the account is still there.
        ["the sign-in", () => loseAnswers(net), [copy.authErrors["auth/network-request-failed"]], nothingLeft],
        ["the sign-in", () => net.letGo(), [moderationCopy.deleted], nothingLeft],
      ];
      for (const [number, [last, ending, said, left]] of ends.entries()) {
        // (Its first sign, which stands in the round picture, is two halves for JavaScript.)
        const person = { email: own(`not-for-long-${number}@example.test`), name: "\u{1F333} Not For Long" };
        const id = await createPerson(person);
        await signIn(page, person);
        await openPart(page, "Profile");
        await until(async () => (await thereIs(id)).record, { what: "the account's record" });
        net.hold = ofDeletion;
        try {
          await deleteAccount(page);
          await until(() => net.held.length > 0, { what: "staff to be asked" });
          await openAccount(page);
          await told(page);
          await accountRow(page, "Log out").click();
          await answer(page, "Log out?", "Log out");
          // Whichever of them takes long, nobody has left by then, and the message says why.
          for (const part of parts.slice(0, parts.indexOf(last) + 1)) {
            await until(() => net.held.length > 0, { what: `${part} to be sent` });
            await page.waitForTimeout(800);
            assert.deepEqual(net.held.map((held) => partOf(held.request())), [part]);
            await says(page, signedIn(person));
            assert.deepEqual(await alerts(page), [moderationCopy.deleting]);
            if (part !== last) await net.letGo();
          }
          assert.deepEqual(await told(page), [moderationCopy.deleting]);
        } finally {
          net.hold = null;
          await ending();
        }
        await says(page, signedOut());
        await toast(page, said.at(-1));
        assert.deepEqual([await told(page), await thereIs(id)], [said, left], last);
        if (last === "contactMessages") await answer(page, moderationCopy.notDeleted, "OK");
      }
      // And the next one stays.
      await signIn(page, people.second);
      await told(page);
      await page.waitForTimeout(1500);
      await says(page, signedIn(people.second, { waiting: 1 }));
      assert.deepEqual(await told(page), []);
      await signOut(page);
    }],

    ["a deletion that loses its connection once staff are asked says so, and the next try does it all", async ({ page, net, own }) => {
      const person = { email: own("tries-twice@example.test"), name: "Tries Twice" };
      const id = await createPerson(person);
      await signIn(page, person);
      await openPart(page, "Profile");
      await until(async () => (await thereIs(id)).record, { what: "the account's record" });
      let asked = false;
      net.fail = (request) => {
        if (asked) return true;
        asked = bodyOf(request).includes("/documents/contactMessages/");
        return false;
      };
      try {
        await deleteAccount(page);
        await toast(page, copy.errors.generic);
      } finally {
        net.fail = null;
      }
      assert.deepEqual([asked, await thereIs(id)], [true, { signIn: true, record: true }]);
      await deleteAccount(page);
      await toast(page, moderationCopy.deleted);
      assert.deepEqual(await thereIs(id), nothingLeft);
    }],

    ["a new account deleted at once, on a slow connection, leaves neither its sign-in nor its record", async ({ page, net, own }) => {
      const person = { email: own("at-once@example.test"), name: "Gone At Once" };
      await deletedAtOnce({ page, net }, person, signUp, 1000);
      const [{ uid: id }] = await all("contactMessages", person.email);
      assert.deepEqual(await thereIs(id), nothingLeft);
    }],

    ["nor does one whose deletion has lost its end, as it is deleted again after the next log-in", async ({ page, net, own }) => {
      const person = { email: own("once-more@example.test"), name: "Once More" };
      const id = await createPerson(person);
      await signIn(page, person);
      await openPart(page, "Profile");
      await until(async () => (await thereIs(id)).record, { what: "the account's record" });
      net.fail = endOfSignIn;
      try {
        await deleteAccount(page);
        await toast(page, copy.authErrors["auth/network-request-failed"]);
      } finally {
        net.fail = null;
      }
      assert.deepEqual(await thereIs(id), { signIn: true, record: false });
      await signOut(page);
      // Logged in again the app writes the record anew.
      await deletedAtOnce({ page, net }, person, signIn, 500);
      assert.deepEqual(await thereIs(id), nothingLeft);
    }],

    ["what becomes of an account's record goes one after the other, its end last, and nobody else waits for it", async ({ page, net, people, uid, own }) => {
      const person = { email: own("in-order@example.test"), name: "In Order" };
      const id = await createPerson(person);
      const fromWebsite = "Name From The Website";
      await changeDocument("users", uid.second, { name: fromWebsite });
      net.hold = forRecord;
      try {
        // Their first log-in writes the record, which takes long. Who logs in next has theirs.
        await signIn(page, person);
        await until(() => net.held.length > 0, { what: "the record to be written" });
        await signOut(page);
        await logIn(page, people.second);
        await on(page, "Account").getByRole("heading", { name: fromWebsite, exact: true }).waitFor();
        await signOut(page);
        await changeDocument("users", uid.second, { name: people.second.name });
        // The deletion waits for it, once staff have been asked.
        await signIn(page, person);
        await openPart(page, "Profile");
        await deleteAccount(page);
        await until(async () => (await all("contactMessages", person.email)).length > 0, { what: "staff to be asked" });
        await page.waitForTimeout(1000);
        assert.equal(net.held.length, 1, "nothing but the first is on its way");
        await hasNetwork(page);
        net.hold = endOfSignIn;
        await net.letGo();
        await until(() => net.held.length > 0, { what: "the end of the sign-in" });
        assert.deepEqual(await thereIs(id), { signIn: true, record: false });
        // And nothing is written after it, such as a name that is saved only now.
        await openPart(page, "Profile");
        await nameField(page).fill("Too Late");
        await Promise.all([page.waitForResponse((response) => response.url().includes("accounts:update")), save(page)]);
        await page.waitForTimeout(1500);
        assert.deepEqual(await thereIs(id), { signIn: true, record: false });
        await told(page);
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await toast(page, moderationCopy.deleted);
      await page.waitForTimeout(1000);
      assert.deepEqual([await thereIs(id), await told(page)], [nothingLeft, [moderationCopy.deleted]]);
    }],

    ["a second deletion waits for the first, and does what that one has not", async ({ page, net, own }) => {
      const person = { email: own("asks-twice@example.test"), name: "Asks Twice" };
      const id = await createPerson(person);
      await signIn(page, person);
      await openPart(page, "Profile");
      await until(async () => (await thereIs(id)).record, { what: "the account's record" });
      await hasNetwork(page);
      const toStaff = (request, url) => toFirestore(request, url) && bodyOf(request).includes("/documents/contactMessages/");
      net.hold = (request, url) => toStaff(request, url) || endOfSignIn(request, url);
      try {
        // It begins, from a Profile opened anew, while the first one is still asking staff.
        for (const asking of [1, 2]) {
          await openPart(page, "Profile");
          await deleteAccount(page);
          await until(() => net.held.length === asking, { what: `message ${asking} to staff` });
        }
        await net.letGo();
        await until(() => net.held.length > 0, { what: "the end of the sign-in" });
        await page.waitForTimeout(1000);
        assert.deepEqual([net.held.length, await thereIs(id)], [1, { signIn: true, record: false }]);
        await told(page);
      } finally {
        await lose(net);
      }
      await toast(page, moderationCopy.deleted);
      assert.deepEqual([await told(page), await thereIs(id)], [[copy.authErrors["auth/network-request-failed"], moderationCopy.deleted], nothingLeft]);
    }],

    ["a record that does not come is given up, and its account can be deleted", async ({ page, net, own }) => {
      const person = { email: own("no-answer@example.test"), name: "No Answer" };
      const id = await createPerson(person);
      await hurry(page, 10000);
      net.hold = forProfile;
      try {
        await signIn(page, person);
        await until(() => net.held.length > 0, { what: "the record to be asked for" });
        await openPart(page, "Profile");
        await deleteAccount(page);
        await toast(page, moderationCopy.deleted);
        assert.deepEqual([net.held.length, await thereIs(id)], [1, nothingLeft]);
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await page.reload();
      await appTab(page, "Account").waitFor();
    }],

    ["a new account's record has the name that was typed, however late the first one arrives", async ({ page, net, own }) => {
      const person = { email: own("typed-name@example.test"), name: "As It Was Typed" };
      const record = async () => (await all("users", person.email))[0];
      net.hold = (request, url) => naming(request, url) || forRecord(request, url);
      try {
        await signUp(page, person);
        // The record is first written for a sign-in that has no name yet.
        await until(() => net.held.length === 2, { what: "the name and the record to be sent" });
        await net.letGo(1);
        await on(page, "Account").getByRole("heading", { name: person.name, exact: true }).waitFor();
        await page.waitForTimeout(1000);
        assert.equal(net.held.length, 1, "the second waits for the first");
      } finally {
        net.hold = null;
        await net.letGo();
      }
      await until(async () => (await record())?.name === person.name, { what: "the name in the record" });
      await page.waitForTimeout(1000);
      const { uid, createdAt, updatedAt, ...rest } = await record();
      assert.deepEqual(rest, { name: person.name, email: person.email, photoURL: "", provider: "Email and password" });
      assert.ok(createdAt.toMillis() < updatedAt.toMillis(), "it is made once");
      assert.equal(await accountExists(uid), true);
      await signOut(page);
    }],

    ["a question left open does nothing for the next person: both accounts are still there", async ({ page, net, people, uid }) => {
      const asked = {
        [moderationCopy.deleteTitle]: [async () => { await openPart(page, "Profile"); await deleteButton(page).click(); }, moderationCopy.delete],
        "Log out?": [() => accountRow(page, "Log out").click(), "Log out"],
      };
      for (const [title, [ask, press]] of Object.entries(asked)) {
        await signIn(page, people.leaving);
        await ask();
        await dialog(page, title).waitFor();
        await endSignIn(page, uid.leaving);
        await signInBeneath(page, people.second);
        await told(page);
        const asks = [];
        net.watch = (request, url) => void (toAuth(request, url) && asks.push(url.pathname));
        await answer(page, title, press);
        await page.waitForTimeout(1500);
        net.watch = null;
        await on(page, "Account").getByRole("heading", { name: people.second.name, exact: true }).waitFor();
        assert.deepEqual([asks, await told(page)], [[], []], title);
        assert.deepEqual([await accountExists(uid.leaving), await accountExists(uid.second)], [true, true], title);
        assert.notEqual(await stored("users", uid.second), null, "the profile too");
        assert.deepEqual(await all("contactMessages", people.second.email), [], "staff are told nothing");
        await allow(uid.leaving);
        await signOut(page);
      }
    }],

    ["somebody blocked once another person is signed in is hidden, and staff are told nothing", async ({ page, people, uid }) => {
      const question = moderationCopy.blockTitle(people.second.display);
      await signIn(page, people.homeowner);
      await page.evaluate((id) => globalThis.__app.open.contractor(id), uid.contractor);
      await page.getByRole("button", { name: moderationCopy.reportLabel(people.second.display), exact: true }).click({ timeout: 25000 });
      await answer(page, moderationCopy.title, moderationCopy.blockPerson);
      await dialog(page, question).waitFor();
      await endSignIn(page, uid.homeowner);
      await signInBeneath(page, people.planning);
      await answer(page, question, moderationCopy.block);
      await toast(page, moderationCopy.blockedToast);
      await page.waitForTimeout(1500);
      assert.deepEqual(await fromStorage(page, BLOCKED_KEY), [uid.second]);
      assert.deepEqual((await all("contactMessages")).filter((message) => message.uid === uid.planning), [], "in the name of the one who is there");
      await accountRow(page, "Unblock all").click();
      await answer(page, moderationCopy.unblockTitle, moderationCopy.unblockAll);
      await allow(uid.homeowner);
      await signOut(page);
    }],

    ["Your requests: the cards, one to a named contractor, none, and a failed load with Try again", async ({ page, net, people, uid, shot }) => {
      await seedRequests({ uid: uid.planning, ...people.planning }, [replied, latest, ...Object.values(ofThem)]);
      await signIn(page, people.planning);
      await openPart(page, "Requests");
      const { long, named, nameless, strange, unaddressed, undated } = ofThem;
      // The lines at a card's top, what somebody wrote, and beneath it what they chose, a row
      // for each.
      const cardOf = ({ message }, ...top) => {
        const [written, chosen = ""] = message.split(/\n\n(?=Timeline: )/);
        return [...top, ...written.split("\n"), ...chosen.split("\n").filter(Boolean).flatMap((line) => line.split(": "))];
      };
      const sent = (request) => sentOn(page, request).then(([line]) => line);
      const byEmail = answerAt(people.planning.email);
      const cards = [
        cardOf(latest, copy.services.bathroom, await sent(latest)),
        cardOf(replied, copy.services.kitchen, "Replied", await sent(replied), byEmail),
        cardOf(long, copy.services.basement, "Quote received", await sent(long), byEmail),
        cardOf(named, copy.services.kitchen, `Request to ${BUSINESS}`, await sent(named)),
        cardOf(nameless, copy.services.home, await sent(nameless)),
        // What staff typed wrong is left out.
        cardOf(strange, "Match request", await sent(strange)),
        cardOf(unaddressed, copy.services.commercial, "Replied", await sent(unaddressed), answerSomewhere),
        // Without a date nothing else says that it was sent.
        cardOf(undated, copy.services.addition, "Sent"),
      ].flat();
      await says(page, cards);
      await shot("requests");
      // What was sent can be read to its end, however long it is: what a text has no room for
      // lies beyond its box.
      const basement = requestCard(page, firstLine(long.message));
      const beyond = await basement.getByText(firstLine(long.message)).evaluate((text, wanted) => {
        const place = document.createRange();
        const at = text.firstChild.data.indexOf(wanted);
        place.setStart(text.firstChild, at);
        place.setEnd(text.firstChild, at + wanted.length);
        return Math.round(Math.max(0, place.getBoundingClientRect().bottom - text.getBoundingClientRect().bottom));
      }, "Line 12 of a test request.");
      assert.equal(beyond, 0, "its last line");
      // What they chose VoiceOver says with its name. That there is an answer is good news, and
      // where it is stands in the size of the line above it, and darker than that.
      for (const fact of ["Timeline, In 1 to 3 months", "Budget, $25,000 to $75,000"]) assert.equal(await on(page, "Requests").getByLabel(fact, { exact: true }).count(), 2, fact);
      const lookOf = (words) => basement.getByText(words, { exact: true }).evaluate((text) => ["color", "fontSize", "fontWeight"].map((key) => getComputedStyle(text)[key]));
      assert.deepEqual(await lookOf("Quote received"), [rgb(colors.ok), "15px", "600"]);
      assert.deepEqual([await lookOf(byEmail), await lookOf(await sent(long))], [[rgb(colors.ink), "15px", "400"], [rgb(colors.ink3), "15px", "400"]]);
      await scrollTo(on(page, "Requests"), 9999);
      await shot("requests-older");
      await signOut(page);

      // Nobody's yet.
      await signIn(page, people.second);
      await openPart(page, "Requests");
      await says(page, "Requests you send appear here.", "Get matched");
      await shot("no-requests");
      await on(page, "Requests").getByRole("button", { name: "Get matched", exact: true }).click();
      await isAt(page, "AccountTab", ["Account", "Requests"], ["RequestProject"]);
      await close(page).click();
      await signOut(page);

      net.hold = forRequests;
      try {
        await signIn(page, people.planning);
        await openPart(page, "Requests");
        await says(page, "Loading your requests…");
        await shot("requests-loading");
        net.fail = forRequests;
        await lose(net);
        await says(page, "Your requests could not be loaded. Try again later.", "Try again");
        await leftAtThat(page);
        await shot("requests-not-loaded");
      } finally {
        net.hold = null;
        net.fail = null;
      }
      await on(page, "Requests").getByRole("button", { name: "Try again", exact: true }).click();
      await says(page, cards);
      await signOut(page);
    }],

    ["a request's row on Home opens Your requests at that card", async ({ page, net, own, shot }) => {
      const person = { email: own("five@example.test"), name: "Person With Five" };
      const mine = { uid: await createPerson(person), ...person };
      const { long, named, nameless } = ofThem;
      await seedRequests(mine, [replied, latest, long, named, nameless]);
      await signIn(page, person);
      await appTab(page, "Home").click();
      // The second of the two that Home shows.
      const row = on(page, "Home").getByRole("button", { name: new RegExp(`^${copy.services.kitchen}, Replied`) });
      await row.waitFor();
      const ids = await page.evaluate(() => globalThis.__app.requests().items.map(({ id }) => id));
      assert.equal(ids.length, 5);
      const basement = requestCard(page, "Line 1 of a test request.");
      // A newer one, which comes as the app is looked at again after a while.
      const oneMore = async (message, daysAgo) => {
        await seedRequests(mine, [{ service: "addition", message, status: "new", daysAgo }]);
        await passTime(page, 31000);
        await awayAndBack(page);
        await until(async () => (await lines(page)).includes(message), { what: "the newer request" });
        await tellPlaces(page);
      };
      await page.setViewportSize({ width: 390, height: 480 });
      try {
        // Every time, however often it is opened.
        for (let time = 0; time < 2; time += 1) {
          await appTab(page, "Home").click();
          await row.click();
          assert.equal((await isAt(page, "HomeTab", ["Home", "Requests"])).params.requestId, ids[1]);
          await isAtTheTop(page, requestCard(page, firstLine(replied.message)));
          if (!time) await shot("at-the-second");
          await back(page).click();
        }

        // The list comes only once the page is open, and then a newer request above it.
        net.hold = forRequests;
        try {
          await page.reload();
          await appTab(page, "Account").waitFor();
          await page.evaluate((id) => globalThis.__app.open.requests(id), ids[2]);
          await until(() => net.held.length > 0, { what: "the requests to be asked for" });
          await says(page, "Loading your requests…");
        } finally {
          net.hold = null;
          await net.letGo();
        }
        await isAtTheTop(page, basement);
        await oneMore("Test request: a newer one.", 0);
        await isAtTheTop(page, basement);

        // Who has moved the page since stays where they are.
        await scrollTo(on(page, "Requests"), 40);
        await oneMore("Test request: the newest one.", -1);
        await page.waitForTimeout(300);
        assert.equal(await offset(on(page, "Requests")), 40);
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await signOut(page);
    }],

    ["the cards of Your requests in large text: no word is broken, nor an address that a line has room for", async ({ page, own, shot }) => {
      const person = { email: own("large@example.test"), name: "Large Text" };
      const [short, long] = ["a.b@example.test", "alexandra.tester@mail.examplecompany.test"];
      // The widest words there are to choose, and an answer to a request without a date.
      const chosen = ["Timeline: Just researching for now", "Budget: $75,000 to $150,000"];
      const [dated, undated] = ["Test request: with an address that fits.", "Test request: with one that is longer than a line."];
      await seedRequests({ uid: await createPerson(person), ...person }, [
        { service: "addition", email: short, message: `${dated}\n\n${chosen.join("\n")}`, status: "quoted", daysAgo: 2 },
        { service: "commercial", email: long, message: undated, status: "replied" },
      ]);
      await signIn(page, person);
      await openPart(page, "Requests");
      const sent = `Sent ${await day(page, NOW - 2 * DAY)}`;
      await says(
        page,
        copy.services.addition, "Quote received", sent, answerAt(short), dated, chosen.flatMap((line) => line.split(": ")),
        copy.services.commercial, "Replied", answerAt(long), undated,
      );
      const screen = on(page, "Requests");
      // What is spoken has none of the signs that mark where an address may break.
      const may = async () => (await mayBreak(screen)).map(([spoken, seen]) => (spoken === seen ? spoken : [spoken, seen]));
      for (const [size, width, those] of [[1, 390, [long]], [1, 320, [long]], [1.5, 390, [long]], [2, 390, [long]], [2, 320, [short, long]]]) {
        await withTextSize(page, size, () => inWindows(page, [width], async () => {
          const what = `${size} times, in a window of ${width}`;
          await until(async () => String(await may()) === String(those.map(answerAt)), { timeout: 3000 }).catch(async () => assert.deepEqual(await may(), those.map(answerAt), what));
          assert.deepEqual(await brokenWords(screen), [], what);
          await shot(`requests-${size}-${width}`);
        }));
      }
      await signOut(page);
    }],

    ["Reviews opens at the job asked for, each time, and when the list comes later", async ({ page, net, people, uid, own }) => {
      const openAt = (id) => page.evaluate((jobId) => globalThis.__app.open.tab("AccountTab", { name: "Reviews", params: { jobId } }), own(id));
      await seed(uid, { [own("job-sent")]: jobPlan["job-sent"] });
      await signIn(page, people.homeowner);
      await openReviews(page);
      await page.setViewportSize({ width: 390, height: 480 });
      try {
        for (const id of ["job-published", "job-hidden", "job-published"]) {
          await openAt(id);
          await isAtTheTop(page, card(page, id));
        }
        net.hold = forReviews;
        try {
          await page.reload();
          await appTab(page, "Account").waitFor();
          await openAt("job-published");
          await until(() => net.held.length > 0, { what: "the reviews to be asked for" });
          await says(page, "Loading your reviews…");
        } finally {
          net.hold = null;
          await net.letGo();
        }
        await isAtTheTop(page, card(page, "job-published"));
        // Another job above it pushes it down, and it stays in place.
        await seed(uid, { [own("one-more")]: { homeowner: "homeowner", title: "One more (test)", service: "home", daysAgo: 1 } });
        await pullDown(page);
        await page.getByRole("heading", { name: "One more (test)", exact: true }).waitFor();
        await tellPlaces(page);
        await isAtTheTop(page, card(page, "job-published"));
        // But for who has moved the page.
        await scrollTo(on(page, "Reviews"), 40);
        await seed(uid, { [own("and-one-more")]: { homeowner: "homeowner", title: "And one more (test)", service: "home", daysAgo: 1 } });
        await pullDown(page);
        await page.getByRole("heading", { name: "And one more (test)", exact: true }).waitFor();
        await tellPlaces(page);
        await page.waitForTimeout(300);
        assert.equal(await offset(on(page, "Reviews")), 40);
        // A job that there is not any more: the page begins at its top.
        await openAt("no-such-job");
        await page.getByRole("heading", { name: "One more (test)", exact: true }).waitFor();
        await page.waitForTimeout(300);
        assert.equal(await offset(on(page, "Reviews")), 0);
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await signOut(page);
    }],

    ["the name in Profile follows the account until something is typed", async ({ page, net, people, uid, shot }) => {
      const fromWebsite = "Name From The Website";
      const isNamed = (name) => until(async () => (await nameField(page).inputValue()) === name, { what: `the name "${name}"` });
      // The sign-in has a name, and the account's record another, which comes a moment later.
      const signInAhead = async () => {
        net.hold = forProfile;
        await signIn(page, people.second);
        await openPart(page, "Profile");
        await isNamed(people.second.name);
      };
      const letThemCome = async () => {
        net.hold = null;
        await net.letGo();
      };
      await changeDocument("users", uid.second, { name: fromWebsite });
      try {
        await signInAhead();
        await letThemCome();
        await isNamed(fromWebsite);
        await says(page, "Name", "Save profile", "Email", people.second.email, "Sign-in method", "Email and password", DELETE_ACCOUNT, moderationCopy.deleteNote, DELETE_ACCOUNT);
        // There is nothing to save yet; what cannot be taken back is in red, as Log out is.
        assert.equal(await saveButton(page).isDisabled(), true, "nothing has been typed");
        assert.deepEqual(await deleteButton(page).locator('[dir="auto"]').evaluateAll((all) => all.map((part) => getComputedStyle(part).color)), [rgb(colors.danger), rgb(colors.danger)], "its icon and its words");
        await shot("profile");
        await nameField(page).fill(`${fromWebsite} `);
        assert.equal(await saveButton(page).isDisabled(), true, "the same name");
        await signOut(page);
        await signInAhead();
        await nameField(page).fill("Typed Name");
        await letThemCome();
        await page.waitForTimeout(1500);
        await isNamed("Typed Name");
      } finally {
        await letThemCome();
      }

      // Saved, it is the account's.
      await save(page);
      await toast(page, copy.account.profileSaved);
      await isNamed("Typed Name");
      assert.equal((await stored("users", uid.second)).name, "Typed Name");
      await until(() => saveButton(page).isDisabled(), { what: "nothing more to save" });
      // What is typed while that is on its way stays.
      await nameField(page).fill("Another Name");
      net.hold = toAuth;
      try {
        await save(page);
        await until(() => net.held.length > 0, { what: "the name to be sent" });
        await nameField(page).fill("And One More");
      } finally {
        await letThemCome();
      }
      await saveButton(page).waitFor();
      assert.deepEqual([await nameField(page).inputValue(), await saveButton(page).isDisabled()], ["And One More", false]);
      assert.equal((await stored("users", uid.second)).name, "Another Name");
      await nameField(page).fill("  ");
      await save(page);
      await on(page, "Profile").getByText("Enter your name.", { exact: true }).waitFor();
      await shot("no-name");
      await nameField(page).fill(people.second.name);
      assert.equal(await on(page, "Profile").getByText("Enter your name.", { exact: true }).count(), 0);
      await save(page);
      await toast(page, copy.account.profileSaved);
      await back(page).click();
      await on(page, "Account").getByRole("heading", { name: people.second.name, exact: true }).waitFor();
      await signOut(page);
    }],

    ["long names fit a phone 320 points wide", async ({ page, uid, own, shot }) => {
      const sixty = (start) => start.padEnd(60, " and more of it");
      const person = { email: own("long@example.test"), name: sixty("Test Person with a long name") };
      const mine = await createPerson(person);
      const jobOf = (contractorName, more_) => ({ homeowner: "leaving", contractorName, title: sixty("Test job with a long name"), service: "bathroom", daysAgo: 2, ...more_ });
      const requestTo = (contractorName, daysAgo) => ({ contractorId: "a-contractor", contractorName, service: "bathroom", message: "Test request: with a long name.", status: "quoted", daysAgo });
      const contractor = sixty("Test Contractor with a long name");
      const forty = "Testcontractorswithoutaspaceintheirnames";
      assert.deepEqual([person.name.length, contractor.length, forty.length], [60, 60, 40]);
      const { reviews } = jobPlan["job-published"];
      await seed({ ...uid, leaving: mine }, {
        [own("long-write")]: jobOf(contractor),
        [own("long-published")]: jobOf(contractor, { daysAgo: 25, reviews }),
      });
      // (A type of sixty letters is none of the app's: it is left out.)
      await seedRequests({ uid: mine, ...person }, [requestTo(contractor, 3), { ...requestTo(contractor, 4), service: sixty("a type with a long name") }]);
      const everywhere = async (look) => {
        for (const open of [() => appTab(page, "Home").click(), () => openAccount(page), () => openPart(page, "Requests"), () => openReviews(page)]) {
          await open();
          await look((await view(page)).stack.at(-1).name);
        }
      };
      await signIn(page, person);
      await inWindows(page, [320], async () => {
        await everywhere(async (name) => {
          await fitsTheWindow(page);
          await shot(`long-${name}`);
        });
      }, { 320: 568 });
      // A word that no line has room for breaks.
      await seed({ ...uid, leaving: mine }, { [own("long-word")]: jobOf(forty, { title: forty }), [own("long-word-published")]: jobOf(forty, { daysAgo: 24, reviews }) });
      await seedRequests({ uid: mine, ...person }, [requestTo(forty, 1)]);
      await page.reload();
      await on(page, "Home").getByText(`Review ${forty}`).waitFor();
      await inWindows(page, [320], () => everywhere(() => fitsTheWindow(page)), { 320: 568 });
      await signOut(page);
    }],

    ["in large text an email address breaks after its @ and its dots only, and is no smaller than its longest part needs", async ({ page, people, own, shot }) => {
      // 27, 37 and 49 letters. (A hyphen ends a line everywhere.)
      const addresses = [own("anna.t@example.test"), people.second.email, own("alexandra.tester@mail.examplecompany.test")];
      for (const email of addresses) {
        const person = { ...people.second, email };
        if (email !== people.second.email) await createPerson(person);
        await signIn(page, person);
        const address = on(page, "Account").getByText(email, { exact: true });
        // The lines it stands in, how large its letters are, and how wide its longest part is, as
        // the app reckons: in the widest of its fonts, for letters of one point.
        const look = () => address.evaluate(async (text) => {
          await document.fonts.load("17px Archivo-Bold");
          const pencil = new OffscreenCanvas(1, 1).getContext("2d");
          pencil.font = "100px Archivo-Bold";
          const [{ data }, letter, drawn] = [text.firstChild, document.createRange(), []];
          for (let at = 0, last; at < data.length; at += 1) {
            letter.setStart(text.firstChild, at);
            letter.setEnd(text.firstChild, at + 1);
            const { top, width } = letter.getBoundingClientRect();
            if (!width) continue;
            if (top !== last) drawn.push("");
            last = top;
            drawn[drawn.length - 1] += data[at];
          }
          const widest = Math.max(...data.replace(/\u200B/g, "").match(/[^@.-]+[@.]?/g).map((part) => pencil.measureText(part).width / 100));
          return { lines: drawn, size: parseFloat(getComputedStyle(text).fontSize), widest };
        });
        for (const size of [2, 3]) {
          await withTextSize(page, size, () => inWindows(page, [320, 390], async (width) => {
            let is;
            await until(async () => {
              is = await look();
              // Beneath the round picture it has the page's line, without the sides of page and card.
              const atLeast = Math.min(size * 15, (0.85 * (width - 64)) / is.widest);
              return is.lines.join("") === email && is.lines.slice(0, -1).every((line) => /[@.-]$/.test(line)) && is.size >= atLeast;
            }, { timeout: 5000 }).catch(() => assert.fail(`${email}, ${size} times, in ${width} points: ${JSON.stringify(is)}`));
          }));
        }
        assert.equal(await address.evaluate((text) => __given(text).accessibilityLabel), email, "what VoiceOver says");
        await withTextSize(page, 3, () => shot(`address-${email.length}`));
        // The signs that mark these places are there and nowhere else: not on Profile, and not in
        // a message, whose address staff answer to.
        await openPart(page, "Profile");
        await page.evaluate(() => globalThis.__app.open.contact());
        assert.equal(await on(page, "Contact").getByLabel(copy.contact.email, { exact: true }).inputValue(), email);
        const marked = await page.evaluate(() =>
          [...document.querySelectorAll("#root *")].filter((element) => [element.value, ...[...element.childNodes].map(({ data }) => data)].some((text) => String(text).includes("\u200B"))).map(({ textContent }) => textContent.replace(/\u200B/g, "")));
        assert.deepEqual(marked, [email]);
        await close(page).click();
        await signOut(page);
      }
    }],

    ["with text twice as large the pages and a short message over them still fit", async ({ page, people, uid, shot }) => {
      await changeAccount(uid.second, { emailVerified: false });
      await signIn(page, people.second);
      await accountRow(page, "I have verified").click();
      await toast(page, copy.account.verifyPending);
      await shot("message", { toast: true });
      // The name and the address stand beside the round picture, and beneath it once the text is
      // large: there an address, which is one long word, has the whole line. An iPad has room.
      const isBeneath = async () => {
        const [letter, name] = await Promise.all([people.second.name[0], people.second.name].map((text) => on(page, "Account").getByText(text, { exact: true }).boundingBox()));
        return letter.y + letter.height < name.y;
      };
      assert.equal(await isBeneath(), false);
      await withTextSize(page, 1.2, async () => assert.equal(await isBeneath(), false));
      // (Each of these windows wants the other of the two: a page takes up its window's width a
      // moment later, and what it still shows from the one before must not pass.)
      const stands = (width) => until(async () => (await isBeneath()) === (width < 820), { what: `the name ${width < 820 ? "beneath" : "beside"} the picture in a window of ${width}` });
      await withTextSize(page, 1.5, () => inWindows(page, [820, 320, 820, 390, 820, 440], stands));
      await withTextSize(page, 2, async () => {
        await accountRow(page, "I have verified").click();
        await toast(page, copy.account.verifyPending);
        await shot("message-large", { toast: true });
        await shot("account-large");
        await openPart(page, "Requests");
        await shot("no-requests-large");
        await openPart(page, "Profile");
        await shot("profile-large");
        await openReviews(page);
        await shot("reviews-large");
      });
      await changeAccount(uid.second, { emailVerified: true });
      await signOut(page);
      await seedRequests({ uid: uid.planning, ...people.planning }, [replied, ofThem.named]);
      await signIn(page, people.planning);
      await openPart(page, "Requests");
      await on(page, "Requests").getByRole("heading").first().waitFor();
      await withTextSize(page, 2, () => shot("requests-large"));
      await signOut(page);
      // What nobody is shown, in large text too.
      await page.evaluate(() => globalThis.__app.open.requests());
      await says(page, loggedOut);
      await shot("nobody");
      await withTextSize(page, 2, () => shot("nobody-large"));
    }],
  ],
};
