// The search of Guides, and which guides its pages show. No React in here, so that the
// tests can run it (test/guide-search.test.mjs).
import { copy } from "./web/content.js";
import { guides } from "./web/guides.js";

// The guides, by id, for whoever has no type of project in mind: on Guides' first page
// and on Home.
export const startHere = ["contractor-estimates", "whole-home-budget", "permit-timeline"];

export const guidesOf = (service) => guides.filter((guide) => guide.category === service);

// A text as it is compared. The phone's keyboard makes ’ of an apostrophe, and some people
// write café: the guides have neither.
const folded = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’]/g, "'");

const searched = guides.map((guide) => ({
  guide,
  text: folded([guide.title, guide.summary, copy.services[guide.category], ...guide.sections.map(([heading]) => heading)].join(" ")),
}));

// The guides that have every word of `query` in their title, their summary, the name of
// their type or a heading; without a word, all of them. A comma ends a word, and so does a
// full stop, which the phone's keyboard makes of two spaces.
export function searchGuides(query) {
  const words = folded(query).split(/[\s,.]+/).filter(Boolean);
  return searched.filter(({ text }) => words.every((word) => text.includes(word))).map(({ guide }) => guide);
}

// "4 of 36 guides", where `found` were found.
export const countText = (found) => copy.guides.count(found, guides.length);
