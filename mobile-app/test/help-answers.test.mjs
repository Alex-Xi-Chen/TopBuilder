// The Help answers as the app gives them (src/help-answers.js): on the Help
// screen, and in the assistant's replies put together on the phone, whose
// engine (the website's) is built with them. Nothing here needs the emulator;
// it runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { helpItems } from "../src/help-answers.js";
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
  assert.match(helpItems.assistant[1], /Choose Ask at the top of any screen\./);
  assert.doesNotMatch(helpItems.assistant[1], /bottom right|page/);
});

test("the assistant's own replies give the app's answers", () => {
  const links = { how: () => "how/", search: () => "match/", guide: (id) => `guide/${id}`, checklist: (type) => `checklist/${type}`, help: () => "help", contact: () => "contact", review: () => "review", privacy: () => "privacy", pros: () => "pros" };
  const engine = createEngine({ copy: { ...copy, help: { ...copy.help, items: helpItems } }, guides, serviceKeys, parsePostal, links, places: Object.keys(cityFsas) });
  const reply = (question) => engine.reply(question).reply;
  assert.deepEqual([reply("How do I delete my account?").topic, reply("How do I delete my account?").text], ["help:delete", withoutYesNo(helpItems.delete[1])]);
  assert.deepEqual([reply("Is there an assistant?").topic, reply("Is there an assistant?").text], ["help:assistant", withoutYesNo(helpItems.assistant[1])]);
});
