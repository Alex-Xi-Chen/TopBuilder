// The app's pages by name (src/nav/routes.js), and what the page names of the
// website mean in it. Nothing here needs the emulator; it runs with the other
// app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fromWebsite, inBoth, lastPages, pages, requestPages, sheetPages, tabs, titles } from "../src/nav/routes.js";
import { createEngine } from "../src/web/assistant.js";
import { copy } from "../src/web/content.js";
import { cityFsas, parsePostal, serviceKeys } from "../src/web/data.js";
import { guides } from "../src/web/guides.js";

// The functions of `open` (src/nav/open.js) that a page name can mean.
const functions = ["request", "contact", "guide", "checklist", "help", "how", "forContractors", "howWeReview", "about", "privacy", "terms", "tab"];
const opens = (target) => {
  const [name, ...rest] = fromWebsite(target) || [];
  assert.ok(functions.includes(name), `${target}: ${name}`);
  return [name, ...rest];
};

test("every page name in the website's shared texts opens something", () => {
  const inSteps = copy.how.steps.flatMap((step) => step.actions.map(([, target]) => target));
  assert.ok(inSteps.length >= 5);
  const inFooter = copy.footer.groups.flatMap(([, links]) => links.map(([, target]) => target));
  assert.ok(inFooter.length >= 11);
  for (const target of [...inSteps, ...inFooter]) opens(target);

  // What the assistant links to: every guide, every type, every section, and
  // the links of its engine as src/screens/assistant.js names them.
  assert.equal(guides.length, 36);
  for (const { id } of guides) assert.deepEqual(opens(`guide/${id}`), ["guide", id]);
  assert.equal(serviceKeys.length, 6);
  for (const type of serviceKeys) {
    assert.deepEqual(opens(`match/${type}`), ["request", type]);
    assert.deepEqual(opens(`checklist/${type}`), ["checklist", type]);
  }
  const sections = copy.how.steps.map((step) => step.id);
  assert.deepEqual(sections, ["plan", "match", "compare", "hire", "reviews"]);
  for (const section of sections) assert.deepEqual(opens(`how/${section}`), ["how", section]);
  for (const target of ["help", "contact", "review", "privacy", "pros"]) opens(target);
});

test("whatever the assistant's engine answers from the guides leads somewhere", () => {
  const made = new Set();
  const link = (target) => {
    made.add(target);
    return target;
  };
  const links = { how: (section = "") => link(`how/${section}`), search: (type = "") => link(`match/${type}`), guide: (id) => link(`guide/${id}`), checklist: (type) => link(`checklist/${type}`), help: () => link("help"), contact: () => link("contact"), review: () => link("review"), privacy: () => link("privacy"), pros: () => link("pros") };
  const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links, places: Object.keys(cityFsas) });
  const questions = [...copy.assistant.starters, ...Object.values(copy.help.items).map(([question]) => question), ...guides.map((guide) => guide.title), ...serviceKeys.map((type) => `I want to renovate: ${copy.services[type]}`), "Where is the checklist?", "How do reviews work?", "How do I compare contractors?"];
  for (const question of questions) engine.reply(question);
  assert.ok(made.size > 20, [...made].join(", "));
  for (const target of made) opens(target);
});

test("examples", () => {
  assert.deepEqual(fromWebsite("guides"), ["tab", "GuidesTab"]);
  assert.deepEqual(fromWebsite("checklists"), ["tab", "ChecklistsTab"]);
  assert.deepEqual(fromWebsite("match"), ["request", ""]);
  assert.deepEqual(fromWebsite("match/kitchen"), ["request", "kitchen"]);
  assert.deepEqual(fromWebsite("match/"), ["request", ""]);
  assert.deepEqual(fromWebsite("checklist/bathroom"), ["checklist", "bathroom"]);
  assert.deepEqual(fromWebsite("review"), ["howWeReview"]);
  assert.deepEqual(fromWebsite("pros"), ["forContractors"]);
  assert.deepEqual(fromWebsite("how"), ["how", ""]);
  assert.deepEqual(fromWebsite("how/"), ["how", ""]);
  assert.deepEqual(fromWebsite("how/reviews"), ["how", "reviews"]);
  assert.deepEqual(fromWebsite("guide/permit-timeline"), ["guide", "permit-timeline"]);
});

test("an unknown page, guide or type opens nothing", () => {
  for (const target of ["garage", "guide/nope", "guide", "guide/", "checklist/garage", "match/garage", "how/garage", "help/garage", "", undefined, "constructor", "guide/constructor"]) {
    assert.equal(fromWebsite(target), null, String(target));
  }
});

test("no tab has the name of its first screen", () => {
  assert.deepEqual(tabs.map(({ first }) => first), ["Home", "Guides", "Checklists", "Ask", "Account"]);
  const names = tabs.map(({ tab }) => tab);
  assert.deepEqual(names, ["HomeTab", "GuidesTab", "ChecklistsTab", "AskTab", "AccountTab"]);
  for (const { first } of tabs) assert.ok(!names.includes(first), first);
});

// The library shows the first page for a name it does not know, or nothing,
// without a word, so these tables are what the names are checked against.
test("each page stands in its place once, and has a title", () => {
  const first = tabs.map((tab) => tab.first);
  for (const names of [pages, sheetPages, first]) assert.equal(new Set(names).size, names.length);
  assert.deepEqual(first.filter((name) => pages.includes(name)), []);
  // Ask, Privacy and Terms open in the tabs and in the sheet; nothing else does.
  assert.deepEqual([...first, ...pages].filter((name) => sheetPages.includes(name)).sort(), [...inBoth].sort());
  assert.deepEqual(inBoth, ["Ask", "Privacy", "Terms"]);
  for (const name of [...requestPages, ...Object.keys(lastPages), ...Object.values(lastPages)]) assert.ok(sheetPages.includes(name), name);
  // These carry the name of what they show: a type, a guide, a contractor.
  const own = ["GuideType", "Guide", "Checklist", "Contractor"];
  assert.deepEqual([...first, ...pages, ...sheetPages].filter((name) => !titles[name]), own);
});

// Written out here once more, so that a title does not change unnoticed.
test("the titles are the design's words", () => {
  assert.deepEqual(titles, {
    Home: "Your renovation",
    Guides: "Guides",
    Checklists: "Checklists",
    Ask: "Ask",
    Account: "Account",
    Requests: "Your requests",
    Reviews: "Reviews",
    Profile: "Profile",
    Help: "Help centre",
    How: "How it works",
    ForContractors: "For contractors",
    HowWeReview: "How we review contractors",
    About: "About TopBuilder",
    Privacy: "Privacy Policy",
    Terms: "Terms of Service",
    Tour: "3D tour",
    RequestProject: "Get matched",
    RequestDetails: "Details",
    RequestContact: "Contact",
    LogIn: "Log in",
    CreateAccount: "Create your account",
    WriteReview: "Write your review",
    Contact: "Contact us",
    Report: "Report a review",
    Apply: "Apply to join",
    RequestSent: "Request sent",
    ContactSent: "Message sent",
    ApplySent: "Application sent",
  });
});
