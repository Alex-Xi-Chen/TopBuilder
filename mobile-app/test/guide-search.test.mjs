// The search of Guides, and what its first page begins with (src/guide-search.js).
// Nothing here needs the emulator; it runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countText, guidesOf, searchGuides, startHere } from "../src/guide-search.js";
import { copy } from "../src/web/content.js";
import { serviceKeys } from "../src/web/data.js";
import { guides } from "../src/web/guides.js";

const ids = (found) => found.map(({ id }) => id);
const found = (query) => ids(searchGuides(query));

test("the same guides as 1.2.0 for the same words", () => {
  assert.deepEqual(found("permit"), ["renovation-sequence", "basement-suite", "addition-up-or-out", "permit-timeline"]);
  assert.deepEqual(found("permit basement"), ["basement-suite"]);
  assert.deepEqual(found("KITCHEN cost"), ["kitchen-layout", "restaurant-kitchen-exhaust"]);
  assert.deepEqual(found("curbless"), ["curbless-shower"]);
  assert.deepEqual(found("waterproofing"), ["bathroom-waterproofing"]);
  assert.deepEqual(found("restaurant"), ["restaurant-kitchen-exhaust"]);
  assert.deepEqual(found("  "), ids(guides));
  assert.deepEqual(found("zzz"), []);
});

test("every word counts, in any order, in the title, the summary, the type or a heading", () => {
  const { category, title, summary, sections } = guides.find(({ id }) => id === "curbless-shower");
  const longest = (text) => text.split(/[^a-z]+/i).reduce((one, other) => (other.length > one.length ? other : one));
  const words = [title, summary, copy.services[category], sections.at(-1)[0]].map(longest);
  assert.equal(new Set(words).size, 4, words.join(" "));
  assert.deepEqual(found(words.join(" ")), ["curbless-shower"]);
  assert.deepEqual(found(` ${words.reverse().join("  \n ").toUpperCase()} `), ["curbless-shower"]);
  assert.deepEqual(found(`${words.join(" ")} zzz`), []);
  // A type's name finds its guides, half a word is enough, and what only stands in the text
  // under a heading is not looked at.
  assert.deepEqual(found("bathroom remodel"), ids(guidesOf("bathroom")));
  assert.deepEqual(found("curbl"), ["curbless-shower"]);
  assert.ok(guides.some(({ sections: all }) => all.some(([, text]) => text.includes("knob-and-tube"))));
  assert.deepEqual(found("knob-and-tube"), []);
});

test("a word is found as the phone's keyboard writes it", () => {
  assert.deepEqual(found("landlord's"), ["commercial-lease-fitout"]);
  assert.deepEqual(found("landlord’s"), ["commercial-lease-fitout"]);
  assert.deepEqual(found("cafe"), ["cafe-before-opening"]);
  assert.deepEqual(found("café"), ["cafe-before-opening"]);
  assert.deepEqual(found("basement, permit"), ["basement-suite"]);
  // Of two spaces it makes a full stop and one space.
  assert.deepEqual(found("basement permit. "), ["basement-suite"]);
  assert.deepEqual(found("basement permit?"), ["basement-suite"]);
});

test("how many were found, of all there are", () => {
  assert.equal(countText(4), "4 of 36 guides");
  assert.equal(countText(1), "1 of 36 guides");
  assert.equal(countText(0), "0 of 36 guides");
  assert.equal(countText(36), "36 guides");
});

test("the first page begins with three general guides, and each type has six", () => {
  assert.deepEqual(startHere, ["contractor-estimates", "whole-home-budget", "permit-timeline"]);
  for (const id of startHere) assert.ok(guides.some((guide) => guide.id === id), id);
  assert.equal(serviceKeys.length, 6);
  for (const service of serviceKeys) assert.equal(guidesOf(service).length, 6, service);
  assert.deepEqual(serviceKeys.flatMap(guidesOf), guides);
  assert.deepEqual(guidesOf("garage"), []);
});
