// How a search of the app, Guides' or Help's, compares what is typed with its texts. No
// React in here, so that the tests can run it (test/guide-search.test.mjs and
// test/help-answers.test.mjs).

// A text as it is compared. The phone's keyboard makes ’ of an apostrophe, and some people
// write café: the app's texts have neither.
export const folded = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’]/g, "'");

// Gives what says of a folded text whether it has every word of `query`, in any order; a part
// of a word is enough, and without a word every text will do. A comma ends a word, and so does
// what ends a sentence: the phone's keyboard makes a full stop of two spaces.
export function hasWordsOf(query) {
  const words = folded(query).split(/[\s,.?!]+/).filter(Boolean);
  return (text) => words.every((word) => text.includes(word));
}
