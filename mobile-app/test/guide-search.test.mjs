// The search of Guides, and what its first page begins with (src/guide-search.js).
// Nothing here needs the emulator; it runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countText, firstSentence, guidesOf, searchGuides, startHere } from "../src/guide-search.js";
import { folded } from "../src/search.js";
import { copy } from "../src/web/content.js";
import { serviceKeys } from "../src/web/data.js";
import { guides } from "../src/web/guides.js";

const ids = (found) => found.map(({ id }) => id);
const found = (query) => ids(searchGuides(query));
// What is looked through first: a guide's title, its summary, its type and its headings.
const names = ({ title, summary, category, sections }) => folded([title, summary, copy.services[category], ...sections.map(([heading]) => heading)].join(" "));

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
  // A type's name finds its guides, and half a word is enough.
  assert.deepEqual(found("bathroom remodel"), ids(guidesOf("bathroom")));
  assert.deepEqual(found("curbl"), ["curbless-shower"]);
});

test("what stands only in the text is found when nothing else is", () => {
  const sink = ["living-through-renovation", "kitchen-layout", "kitchen-island-size", "kitchen-countertops", "kitchen-timeline", "small-bathroom-layout", "cafe-before-opening", "retail-accessibility"];
  for (const guide of guides) assert.ok(!names(guide).includes("sink"), guide.id);
  assert.deepEqual(found("sink"), sink);
  // One word in a title or a type and the other in the text is enough, and so is a key point.
  assert.deepEqual(found("kitchen sink"), sink.slice(0, 5));
  assert.deepEqual(found("knob-and-tube"), ["whole-home-budget", "older-home-surprises"]);
  const inAPoint = guides.find(({ id }) => id === "permit-timeline").takeaways[0];
  assert.deepEqual(found(inAPoint), ["permit-timeline"]);
  // But where the title, the summary, the type or a heading has it the text is not looked at.
  const wall = guides.filter((guide) => names(guide).includes("wall"));
  assert.equal(wall.length, 9);
  assert.ok(guides.some((guide) => !wall.includes(guide) && guide.sections.some(([, text]) => text.includes("wall"))));
  assert.deepEqual(found("wall"), ids(wall));
  assert.deepEqual(found("zzz"), []);
  assert.deepEqual(found("sink zzz"), []);
});

test("a question is searched without its little words", () => {
  for (const [question, words] of [["how much does a kitchen cost", "kitchen cost"], ["Do I need a permit?", "permit"], ["What's a holdback?", "holdback"], ["What’s a holdback?", "holdback"], ["Which of the walls can I move?", "walls move"]]) {
    assert.ok(found(words).length, words);
    assert.deepEqual(found(question), found(words), question);
  }
  assert.deepEqual(found("What's a holdback?"), ["renovation-contract"]);
  // Where there is nothing else they count like any word.
  for (const only of [["how"], ["what"], ["how", "to"], ["is", "there"]]) {
    const wanted = guides.filter((guide) => only.every((word) => names(guide).includes(word)));
    assert.ok(wanted.length && wanted.length < 36, only.join(" "));
    assert.deepEqual(found(only.join(" ")), ids(wanted), only.join(" "));
  }
});

test("either spelling finds the guide", () => {
  const pairs = [["mould", "mold"], ["colour", "color"], ["labour", "labor"], ["neighbour", "neighbor"], ["vapour", "vapor"], ["storey", "story"], ["licence", "license"]];
  for (const [one, other] of pairs) {
    assert.ok(found(one).length, one);
    assert.deepEqual(found(other), found(one), `${one} and ${other}`);
  }
  // Inside a longer word, and with another word.
  assert.deepEqual(found("neighbours"), ["addition-neighbours"]);
  assert.deepEqual(found("neighbors"), ["addition-neighbours"]);
  assert.deepEqual(found("Will my NEIGHBORS zoning"), ["addition-neighbours"]);
  // "mold" is nowhere in the texts themselves, or "old" would find it there. And while somebody
  // types one of these words it finds what it is going to find.
  assert.equal(found("old").length, 7);
  assert.ok(!found("old").includes(found("mold")[0]));
  for (const part of ["mou", "moul", "colo", "neighbo"]) assert.ok(names(guides.find(({ id }) => id === found(part)[0])).includes(part), part);
});

test("each word of a title, a summary, a type or a heading finds the guides that have it there, and no other", () => {
  const words = new Set(guides.flatMap((guide) => names(guide).split(/[^a-z0-9'-]+/).filter(Boolean)));
  assert.ok(words.size > 650, `${words.size} words`);
  for (const word of words) assert.deepEqual(found(word), ids(guides.filter((guide) => names(guide).includes(word))), word);
});

test("the first sentence of every summary stands on its own", () => {
  for (const { id, summary } of guides) {
    const sentence = firstSentence(summary);
    assert.ok(summary.startsWith(sentence) && /[.!?]$/.test(sentence), `${id}: ${sentence}`);
    assert.ok(sentence.length <= 150, `${id}: ${sentence.length} letters`);
  }
  assert.ok(guides.some(({ summary }) => firstSentence(summary) !== summary));
  // A point within a number ends none, and a text without an end is one sentence.
  assert.equal(firstSentence("1.5 metres are enough. More is better."), "1.5 metres are enough.");
  assert.equal(firstSentence("Is it enough? Yes."), "Is it enough?");
  assert.equal(firstSentence("All of it"), "All of it");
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
