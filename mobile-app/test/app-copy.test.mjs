// The app's own texts (src/app-copy.js). Nothing here needs the emulator; it runs
// with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { texts } from "../src/app-copy.js";
import { copy } from "../src/web/content.js";
import { serviceKeys } from "../src/web/data.js";

// Every text with its place: "home.toDo". One that is put together is a function;
// its parts are filled in here.
const all = (value, place = []) => {
  if (typeof value === "object") return Object.entries(value).flatMap(([key, part]) => all(part, [...place, key]));
  return [[place.join("."), typeof value === "function" ? value(...Array(value.length).fill("Kitchen")) : value]];
};

test("no text is empty, speaks of a page, of the bottom right or of a phone", () => {
  assert.ok(all(texts).length > 50);
  for (const [place, text] of all(texts)) {
    assert.equal(typeof text, "string", place);
    assert.ok(text && text === text.trim(), place);
    // What is on a screen of the app is not a page, and nothing is where the website has it.
    assert.doesNotMatch(text, /\bpages?\b|bottom right|undefined| {2}/i, place);
    // It runs on iPads too.
    assert.doesNotMatch(text, /\b(this|your) phone\b/i, place);
    // The Privacy Policy is the website's: the app's note in it says what is the same there.
    if (place !== "legal.privacy") assert.doesNotMatch(text, /website/i, place);
  }
});

// The bars' other titles are in nav/routes.js, with a test of their own.
test("the titles are the design's", () => {
  assert.deepEqual(
    serviceKeys.map((service) => [texts.guides.title(copy.serviceShort[service]), texts.checklists.title(copy.serviceShort[service])]),
    [
      ["Whole home guides", "Whole home checklist"],
      ["Kitchen guides", "Kitchen checklist"],
      ["Bathroom guides", "Bathroom checklist"],
      ["Basement guides", "Basement checklist"],
      ["Addition guides", "Addition checklist"],
      ["Commercial guides", "Commercial checklist"],
    ],
  );
});

test("a type of project is named in the middle of a sentence", () => {
  assert.equal(texts.request.started(copy.services.kitchen), "You have started a request for a kitchen remodel.");
  assert.equal(texts.request.started(copy.services.addition), "You have started a request for an addition or new build.");
});
