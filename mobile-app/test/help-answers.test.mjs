// The Help answers as the app gives them (src/help-answers.js): on the Help
// screen, and in the assistant's replies put together on the phone, whose
// engine (the website's) is built with them. And the search of that screen.
// Nothing here needs the emulator; it runs with the other app tests: npm run
// test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { helpItems, searchHelp } from "../src/help-answers.js";
import { createEngine } from "../src/web/assistant.js";
import { copy } from "../src/web/content.js";
import { cityFsas, parsePostal, serviceKeys } from "../src/web/data.js";
import { guides } from "../src/web/guides.js";
import { withoutYesNo } from "../src/web/retrieval.js";

const inTheApp = ["assistant", "delete"];

test("the app's Help answers are the website's, but for the assistant and deleting an account", () => {
  assert.deepEqual(Object.keys(helpItems), Object.keys(copy.help.items));
  for (const [key, [question, answer]] of Object.entries(helpItems)) {
    assert.equal(question, copy.help.items[key][0], key);
    if (inTheApp.includes(key)) assert.notEqual(answer, copy.help.items[key][1], key);
    else assert.equal(answer, copy.help.items[key][1], key);
  }
  assert.match(helpItems.delete[1], /^In the app, go to Account → Profile → Delete account\. /);
  assert.match(helpItems.assistant[1], /Open the Ask tab\./);
  assert.doesNotMatch(helpItems.assistant[1], /bottom right|page/);
});

test("the assistant's own replies give the app's answers", () => {
  const links = { how: () => "how/", search: () => "match/", guide: (id) => `guide/${id}`, checklist: (type) => `checklist/${type}`, help: () => "help", contact: () => "contact", review: () => "review", privacy: () => "privacy", pros: () => "pros" };
  const engine = createEngine({ copy: { ...copy, help: { ...copy.help, items: helpItems } }, guides, serviceKeys, parsePostal, links, places: Object.keys(cityFsas) });
  const reply = (question) => engine.reply(question).reply;
  assert.deepEqual([reply("How do I delete my account?").topic, reply("How do I delete my account?").text], ["help:delete", withoutYesNo(helpItems.delete[1])]);
  assert.deepEqual([reply("Is there an assistant?").topic, reply("Is there an assistant?").text], ["help:assistant", withoutYesNo(helpItems.assistant[1])]);
});

const found = (query) => searchHelp(query).flatMap(([, keys]) => keys);
const allOf = copy.help.groups.flatMap(([, keys]) => keys);

test("the search looks through the questions and the answers as the app gives them", () => {
  // A word of questions, one of answers alone, and two that no question has both.
  assert.deepEqual(found("tour"), ["tour3d"]);
  assert.ok(!helpItems.area[0].includes("Toronto") && helpItems.area[1].includes("Toronto"));
  assert.deepEqual(found("toronto"), ["what", "area"]);
  assert.deepEqual(found("reset link"), ["password"]);
  assert.deepEqual(found("link, reset"), ["password"]);
  assert.deepEqual(found("zzz"), []);
  assert.deepEqual(found("reset zzz"), []);
  // The website's answer to this speaks of the browser and its page, the app's of a tab.
  assert.deepEqual(found("ask tab"), ["assistant"]);
  assert.deepEqual(found("delete account profile"), ["delete"]);
});

test("the search takes what is typed as a phone's keyboard writes it", () => {
  for (const typed of ["FEE", " fee ", "fee?", "Fee. ", "fee!", "fée"]) assert.deepEqual(found(typed), ["proFee"], typed);
  // A whole question, as somebody would type it, finds itself.
  for (const [own, [asked]] of Object.entries(helpItems)) assert.ok(found(asked).includes(own), asked);
  // And so does one in other words: its little ones do not count. Nor does the spelling.
  assert.deepEqual(found("Where’s the 3D tour?"), ["tour3d"]);
  assert.deepEqual(found("how can I reset my password"), ["password"]);
  assert.deepEqual(found("license"), found("licence"));
  assert.ok(found("licence").length);
});

test("what is found stands in its groups, in their order, and a group without any is left out", () => {
  assert.deepEqual(searchHelp(""), copy.help.groups);
  assert.deepEqual(searchHelp("  ? "), copy.help.groups);
  assert.deepEqual([...allOf].sort(), Object.keys(helpItems).sort(), "each answer is in one group");
  const groups = searchHelp("review");
  assert.ok(groups.length > 1 && groups.every(([title, keys]) => keys.length && copy.help.groups.some(([name]) => name === title)));
  assert.deepEqual(groups.flatMap(([, keys]) => keys), allOf.filter((key) => helpItems[key].join(" ").toLowerCase().includes("review")));
  assert.deepEqual(searchHelp("fee"), [["Contractors", ["proFee"]]]);
});
