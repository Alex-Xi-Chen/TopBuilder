// The search of Guides, and which guides its pages show. No React in here, so that the
// tests can run it (test/guide-search.test.mjs).
import { folded, hasWordsOf } from "./search.js";
import { copy } from "./web/content.js";
import { guides } from "./web/guides.js";

// The guides, by id, for whoever has no type of project in mind: on Guides' first page
// and on Home.
export const startHere = ["contractor-estimates", "whole-home-budget", "permit-timeline"];

export const guidesOf = (service) => guides.filter((guide) => guide.category === service);

const searched = guides.map((guide) => ({
  guide,
  text: folded([guide.title, guide.summary, copy.services[guide.category], ...guide.sections.map(([heading]) => heading)].join(" ")),
}));

// The guides that have every word of `query` in their title, their summary, the name of
// their type or a heading; without a word, all of them.
export function searchGuides(query) {
  const fits = hasWordsOf(query);
  return searched.filter(({ text }) => fits(text)).map(({ guide }) => guide);
}

// "4 of 36 guides", where `found` were found.
export const countText = (found) => copy.guides.count(found, guides.length);
