// The search of Guides, and which guides its pages show. No React in here, so that the
// tests can run it (test/guide-search.test.mjs).
import { folded, hasWordsOf } from "./search.js";
import { copy } from "./web/content.js";
import { guides } from "./web/guides.js";

// The guides, by id, for whoever has no type of project in mind: on Guides' first page
// and on Home.
export const startHere = ["contractor-estimates", "whole-home-budget", "permit-timeline"];

export const guidesOf = (service) => guides.filter((guide) => guide.category === service);

// Each guide with what tells what it is about, and with that and all of its text.
const searched = guides.map((guide) => {
  const { title, summary, category, sections, takeaways } = guide;
  const about = folded([title, summary, copy.services[category], ...sections.map(([heading]) => heading)].join(" "));
  return { guide, about, whole: folded([about, ...sections.map(([, text]) => text), ...takeaways].join(" ")) };
});

// The guides that have every word of `query` in their title, their summary, the name of
// their type or a heading; without a word, all of them. If there is none, those that have
// them anywhere.
export function searchGuides(query) {
  const fits = hasWordsOf(query);
  const found = searched.filter(({ about }) => fits(about));
  return (found.length ? found : searched.filter(({ whole }) => fits(whole))).map(({ guide }) => guide);
}

// A text up to the first mark that ends a sentence: what a list says of a guide.
export const firstSentence = (text) => text.slice(0, text.search(/[.!?](\s|$)/) + 1) || text;

// "4 of 36 guides", where `found` were found.
export const countText = (found) => copy.guides.count(found, guides.length);
