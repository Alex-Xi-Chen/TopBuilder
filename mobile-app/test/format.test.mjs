// How the app writes dates, names and counts, and tells an email address
// (src/format.js). Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addressToShow, checkId, formatDate, formatMonth, howFar, initialOf, isEmail, labelIn, lostByLogOut, needAttention, plain, requestParts, requestWords, serviceLabel } from "../src/format.js";
import { copy } from "../src/web/content.js";
import { serviceKeys } from "../src/web/data.js";

test("a checklist item's id is the one 1.2.0 saved", () => {
  assert.equal(checkId("kitchen", 1, 2), "kitchen-1-2");
});

test("how far a checklist is, in the design's words", () => {
  const said = (total, ...ticked) => ticked.map((done) => howFar({ done, total }));
  assert.deepEqual(said(18, 0, 1, 5, 17, 18), ["Not started", "1 of 18 done", "5 of 18 done", "17 of 18 done", "All 18 done"]);
  assert.deepEqual(said(20, 0, 19, 20), ["Not started", "19 of 20 done", "All 20 done"]);
});

test("a type of project by its key, and nothing for any other text", () => {
  assert.deepEqual(serviceKeys.map(serviceLabel), serviceKeys.map((key) => copy.services[key]));
  assert.ok(serviceKeys.map(serviceLabel).every(Boolean));
  for (const typed of ["garage", "constructor", "Kitchen", "", undefined, null, {}]) assert.equal(serviceLabel(typed), "", String(typed));
});

test("the words for a value of the form's lists, and nothing for any other", () => {
  assert.deepEqual(["asap", "1-3", "sometime", "", undefined, null].map((value) => labelIn(copy.match.timelines, value)), ["As soon as possible", "In 1 to 3 months", "", "", "", ""]);
  assert.deepEqual(["", "25-75", "a lot"].map((value) => labelIn(copy.match.budgets, value)), ["Not sure yet", "$25,000 to $75,000", ""]);
});

test("dates as people here write them, and nothing for what is no date", () => {
  const noon = new Date(2026, 11, 23, 12);
  assert.equal(formatDate(noon), "Dec 23, 2026");
  assert.equal(formatDate(noon.getTime()), "Dec 23, 2026");
  assert.equal(formatMonth(noon), "December 2026");
  for (const none of [undefined, null, "", 0, NaN, "yesterday", new Date(NaN)]) assert.deepEqual([formatDate(none), formatMonth(none)], ["", ""], String(none));
});

test("a request says once that it was sent, how it stands, and whether somebody has answered", () => {
  const createdAt = { toMillis: () => new Date(2026, 11, 23, 12).getTime() };
  const words = (request) => Object.values(requestWords({ service: "kitchen", createdAt, ...request }));
  const sent = "Sent Dec 23, 2026";
  assert.deepEqual(requestWords({ service: "kitchen", status: "replied", createdAt }), { title: "Kitchen remodel", sent, status: "Replied", answered: true });
  assert.deepEqual(words({ status: "quoted" }), ["Kitchen remodel", sent, "Quote received", true]);
  // The line with the date has said it already.
  for (const status of ["new", "opened", "constructor", "", undefined, null, 7]) assert.deepEqual(words({ status }), ["Kitchen remodel", sent, "", false], String(status));
  // Without a date there is no such line.
  for (const none of [undefined, null, "Dec 23, 2026", {}]) {
    assert.deepEqual(["new", "opened", "replied", "quoted"].map((status) => words({ status, createdAt: none }).slice(1)), [["", "Sent", false], ["", "Sent", false], ["", "Replied", true], ["", "Quote received", true]]);
  }
  for (const service of ["roof", "constructor", "", undefined, null, 7]) assert.equal(words({ service })[0], "Match request", String(service));
});

test("a request's text in what was written and what was chosen", () => {
  const [start, budget] = ["Timeline: In 1 to 3 months", "Budget: $25,000 to $75,000"];
  const facts = [["Timeline", "In 1 to 3 months"], ["Budget", "$25,000 to $75,000"]];
  assert.deepEqual(requestParts(`New cabinets.\n\n${start}\n${budget}`), { words: "New cabinets.", facts });
  assert.deepEqual(requestParts(`New cabinets.\n\n${start}`), { words: "New cabinets.", facts: facts.slice(0, 1) });
  assert.deepEqual(requestParts(`Two rooms.\n\nThe kitchen: first.\n\n${start}\n${budget}`), { words: "Two rooms.\n\nThe kitchen: first.", facts });
  assert.deepEqual(requestParts(`New cabinets.\n\n\n${start}`), { words: "New cabinets.", facts: facts.slice(0, 1) });
  // Staff have written a second one.
  assert.deepEqual(requestParts(`New cabinets.\n\n${budget}\nBudget: $30,000`), { words: "New cabinets.", facts: [facts[1], ["Budget", "$30,000"]] });
  // Whatever ends in another way stays as it is.
  const others = [
    "New cabinets.", "", "New cabinets.\n\nAnd a longer counter.", "New cabinets.\nTwo of them.", `New cabinets.\n\n${start}\nCall me before that.`, `New cabinets.\n\nCall me.\n${start}`,
    `New cabinets.\n${start}`, start, "New cabinets.\n\nTimeline:", "New cabinets.\n\nTimelines: two", "New cabinets.\n\nThe Budget: $25,000", "New cabinets.\n\nbudget: $25,000", "New cabinets.\n\nWhere: Toronto",
  ];
  for (const text of others) assert.deepEqual(requestParts(text), { words: text, facts: [] }, text);
  for (const none of [undefined, null, 7, {}]) assert.deepEqual(requestParts(none), { words: "", facts: [] }, String(none));
});

test("a name's first letter is a whole one", () => {
  const names = ["Anna Tester", " élodie", "\u{1F333} Tree", "\u{20BB7}\u91CE", "", "  "];
  assert.deepEqual(names.map(initialOf), ["A", "É", "\u{1F333}", "\u{20BB7}", "T", "T"]);
});

test("what a log-out would take for good is named, if there is anything", () => {
  assert.equal(lostByLogOut([]), undefined);
  assert.equal(lostByLogOut(["request"]), "Your unsent request will be lost. This cannot be undone.");
  assert.equal(lostByLogOut(["message", "talk"]), "Your unsent message and your conversation with the assistant will be lost. This cannot be undone.");
  assert.equal(
    lostByLogOut(["request", "message", "application", "talk"]),
    "Your unsent request, your unsent message, your unsent application and your conversation with the assistant will be lost. This cannot be undone.",
  );
});

test("what looks like an email address", () => {
  for (const good of ["anna@example.test", "a.b+c@mail.example.test"]) assert.ok(isEmail(good), good);
  for (const bad of ["", "anna", "anna@example", "anna@ example.test", "anna@@example.test", "anna@example.test and more"]) assert.ok(!isEmail(bad), bad);
});

test("a shown address may break after its @ and its dots, and nowhere else", () => {
  const parts = (text) => addressToShow(text).split("\u200B");
  assert.deepEqual(parts("anna.tester@mail.example.test"), ["anna.", "tester@", "mail.", "example.", "test"]);
  // No line begins with nothing: what staff typed wrong may end in a dot.
  assert.deepEqual(["nobody", "anna@", "anna.", ""].map(parts), [["nobody"], ["anna@"], ["anna."], [""]]);
  // In a text too, where a sentence ends in a dot as well, and may end in a bracket.
  assert.deepEqual(parts("Open example.test. Write (to anna@example.test.) One. Two."), ["Open example.", "test. Write (to anna@", "example.", "test.) One. Two."]);
});

test("how many fields need attention", () => {
  assert.equal(needAttention(1), "1 field needs attention.");
  assert.equal(needAttention(3), "3 fields need attention.");
});

test("text that staff typed, and nothing for anything else", () => {
  assert.equal(plain("  Kitchen cabinets "), "Kitchen cabinets");
  for (const other of [undefined, null, 7, {}, ["Kitchen"]]) assert.equal(plain(other), "");
});
