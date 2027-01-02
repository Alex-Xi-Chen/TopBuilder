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

// The little words of a question: nearly every text has them, or none, whatever it is about.
const little = new Set(
  (
    "a an and any are at be by can could do does for from have how how's i i'm if in is it it's me much my need of on or " +
    "should the there this to what what's when when's where where's which who who's why will with you your"
  ).split(" "),
);

// Words that are spelt in two ways in Canada. The texts have mostly the first.
const spellings = [["mould", "mold"], ["colour", "color"], ["labour", "labor"], ["neighbour", "neighbor"], ["vapour", "vapor"], ["storey", "story"], ["licence", "license"]];

// A word as it was typed and as others spell it, also where it is part of a longer one
// ("neighbors"). The texts stay as they are: with "mold" written into them "old" would find it.
const spelt = (word) => [...new Set([word, ...spellings.flatMap(([one, other]) => [word.replace(one, other), word.replace(other, one)])])];

// Gives what says of a folded text whether it has every word of `query`, in any order and in
// either spelling; a part of a word is enough, and without a word every text will do. The little
// words count only if there are no others. A comma ends a word, and so does what ends a sentence:
// the phone's keyboard makes a full stop of two spaces.
export function hasWordsOf(query) {
  const typed = folded(query).split(/[\s,.?!]+/).filter(Boolean);
  const telling = typed.filter((word) => !little.has(word));
  const words = (telling.length ? telling : typed).map(spelt);
  return (text) => words.every((either) => either.some((word) => text.includes(word)));
}
