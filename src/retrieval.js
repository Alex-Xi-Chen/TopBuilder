// Finds the parts of the guides and help answers that bear on a question.
//
// Pure functions with no browser APIs, so the same code runs in the page and
// in the assistant service (assistant-worker/), which uses it to choose what
// the language model is given to read.

const stopWords = new Set(
  "a an and are as at be but by can do does for from have how i if in is it me my of on or our should so that the their there this to was we what when where which who why will with would you your about need want much many get any long take really big best good right make thing way know tell see normal typical usual common okay fine problem issue idea worth deal kind sort mean better also just actually please worry someone something anything has had not all its they them then than been were out off into onto over more most some very too each both may might must one two three four five several few couple start hope".split(
    " ",
  ),
);

// "How long" and "how much" questions are answered by the passage that talks
// about time or money, whichever words it happens to use.
const hints = [
  [/\bhow long\b|\bhow much time\b|\bhow soon\b|\btimeline\b|\bwait\b|\bweeks?\b|\bmonths?\b/, ["time", "day", "week", "month"]],
  [/\bhow much\b|\bcost\b|\bprice\b|\bbudget\b|\bexpensive\b|\bafford\b|\$/, ["cost", "percent", "price", "dollar", "contingency", "budget"]],
];

// The guides use Canadian spelling and their own names for things; a visitor may not.
const spellings = [
  [/\blicens/g, "licenc"],
  [/\bstor(y|ies)\b/g, "storey"],
  [/\bmold/g, "mould"],
  [/\bcolor/g, "colour"],
  [/\bgray\b/g, "grey"],
  [/\blabor\b/g, "labour"],
  [/\bneighbor/g, "neighbour"],
  [/\baluminium\b/g, "aluminum"],
  [/\bup[- ]?front\b/g, "deposit"],
  [/\bdown ?payments?\b/g, "deposit"],
  [/\brenos?\b/g, "renovation"],
  [/\bwashrooms?\b/g, "bathroom"],
  [/\bhold(s|ing)? back\b/g, "holdback"],
];

// Words that end in "ment" without being built on a shorter word.
const whole = new Set("basement apartment cement element moment comment document compartment department segment sediment instrument supplement casement easement abutment implement complement environment government argument".split(" "));

// What a visitor may call something the guides call by another name. Applied
// to the question only, and counted for less than the visitor's own words.
const alsoCalled = [
  ["quote", "estimate", "bid"],
  ["price", "cost"],
  ["schedule", "timeline"],
  ["cupboard", "cabinet"],
  ["damp", "moisture"],
];

// Enough that "quotes" finds "quote", "comparing" finds "compare" and
// "permitted" finds "permit". Both the passages and the question go through it.
function stem(word) {
  let out = word;
  if (out.length > 4 && out.endsWith("ies")) out = `${out.slice(0, -3)}y`;
  else if (out.length > 3 && out.endsWith("s") && !/(ss|us|is)$/.test(out)) out = out.slice(0, -1);
  if (out.length > 6 && out.endsWith("ment") && !whole.has(out)) out = out.slice(0, -4);
  const base = out;
  if (out.length > 5 && out.endsWith("ing")) out = out.slice(0, -3);
  else if (out.length > 4 && out.endsWith("ed")) out = out.slice(0, -2);
  if (out !== base && out.length > 3 && /([bdgmnprt])\1$/.test(out)) out = out.slice(0, -1);
  if (out.length > 3 && out.endsWith("e")) out = out.slice(0, -1);
  return out;
}

/** The other names the guides may use for a word of the question. */
export const otherNames = (word) => synonyms.get(word) || [];

/** Whether a question asks about time or money: the words such an answer tends to use. */
export const hintsFor = (query) => hints.filter(([pattern]) => pattern.test(String(query).toLowerCase())).flatMap(([, list]) => list);

/** The words of a text that carry meaning, lightly stemmed. */
export function words(text) {
  const lower = spellings.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), String(text).toLowerCase());
  return lower
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stopWords.has(word))
    .map(stem)
    .filter((word) => word.length > 2 && !stopWords.has(word));
}

// Words that say which room or project is meant but not what is being asked.
// They count for little when choosing a passage.
export const placeWords = new Set(words("kitchen bathroom basement house home renovation renovate remodel finish project room addition commercial contractor build work new old"));

const synonyms = new Map();
alsoCalled.forEach((group) => {
  const stems = group.map((word) => words(word)[0]);
  stems.forEach((word) => synonyms.set(word, stems.filter((other) => other !== word)));
});

/**
 * Prepares the guides and help answers for searching.
 * `guides` is the list from guides.js; `help` is copy.help.items ({ key: [question, answer] }).
 */
export function createIndex({ guides, help = {} }) {
  const passages = [];
  guides.forEach((guide) => {
    const title = new Set(words(guide.title));
    const lead = new Set(words(`${guide.summary} ${guide.takeaways.join(" ")}`));
    guide.sections.forEach(([heading, text], position) => {
      passages.push({
        kind: "guide",
        id: guide.id,
        position,
        category: guide.category,
        title: guide.title,
        heading,
        text,
        body: new Set(words(`${heading} ${text}`)),
        head: title,
        topic: new Set(words(heading)),
        lead,
      });
    });
  });
  Object.entries(help).forEach(([key, [question, answer]]) => {
    passages.push({
      kind: "help",
      id: key,
      position: 0,
      category: "",
      title: question,
      heading: "",
      text: answer,
      body: new Set(words(`${question} ${answer}`)),
      head: new Set(words(question)),
      topic: new Set(),
      lead: new Set(),
    });
  });

  // A word found in few passages says more about what is being asked than one found in most.
  const spread = new Map();
  passages.forEach((passage) => passage.body.forEach((word) => spread.set(word, (spread.get(word) || 0) + 1)));
  const weight = (word) => (spread.has(word) ? Math.log(1 + passages.length / spread.get(word)) * (placeWords.has(word) ? 0.3 : 1) : 0);

  return { passages, weight };
}

/**
 * The passages that best match `query`, best first.
 * `type` is a project type that gets a small preference; `perSource` caps how
 * many passages one guide may contribute, so the result covers more ground.
 * `context` is what was asked just before, for a follow-up that leans on it
 * ("how long would that take?"): its words count, but for half as much.
 */
export function search(index, query, { type = "", limit = 5, perSource = 2, minScore = 2.2, context = "" } = {}) {
  const lower = String(query).toLowerCase();
  const own = [...new Set(words(lower))];
  const earlier = [...new Set(words(context))].filter((token) => !own.includes(token));
  if (!own.length && !earlier.length) return [];
  const said = [...own, ...earlier];
  const other = [...new Set(said.flatMap((token) => synonyms.get(token) || []))].filter((token) => !said.includes(token));
  const tokens = [...own.map((token) => [token, 1]), ...earlier.map((token) => [token, 0.5]), ...other.map((token) => [token, 0.5])];
  const hinted = hintsFor(lower);

  const scored = index.passages
    .map((passage) => {
      let score = 0;
      tokens.forEach(([token, share]) => {
        const value = index.weight(token) * share;
        if (!value) return;
        if (passage.body.has(token)) score += value;
        if (passage.head.has(token)) score += value * 1.2;
        if (passage.topic.has(token)) score += value * 0.5;
        if (passage.lead.has(token)) score += value * 0.4;
      });
      if (!score) return null;
      // A follow-up is about its own question first: how long, how much.
      score += hinted.filter((word) => passage.body.has(word)).length * (context ? 1.2 : 0.6);
      if (type && passage.category === type) score += 0.5;
      return { passage, score };
    })
    .filter((entry) => entry && entry.score >= minScore)
    .sort((a, b) => b.score - a.score);

  const taken = new Map();
  const results = [];
  for (const entry of scored) {
    const source = `${entry.passage.kind}:${entry.passage.id}`;
    const count = taken.get(source) || 0;
    if (count >= perSource) continue;
    taken.set(source, count + 1);
    results.push({ ...entry.passage, score: entry.score });
    if (results.length >= limit) break;
  }
  return results;
}

// Words that point to a project type. Whole words only: "tube" is not a tub.
const typeWords = Object.entries({
  kitchen: ["kitchen", "cabinet", "countertop", "island", "backsplash", "pantry", "pantries"],
  bathroom: ["bathroom", "bath", "shower", "tub", "bathtub", "vanity", "vanities", "ensuite", "powder room", "toilet"],
  basement: ["basement", "second unit", "in-law", "underpin", "underpinning", "rec room"],
  addition: ["addition", "second storey", "second story", "extension", "garden suite", "laneway", "dormer", "sunroom"],
  commercial: ["commercial", "office", "restaurant", "cafe", "retail", "shop", "store", "clinic", "salon"],
  home: ["whole home", "whole house", "entire house", "full gut", "main floor", "several rooms", "every room", "old house"],
}).map(([type, list]) => [type, list.map((word) => new RegExp(`\\b${word}s?\\b`))]);

/** The project type a text talks about ("kitchen", "basement", ...), or "". */
export function detectType(text) {
  const lower = String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  let best = "";
  let bestCount = 0;
  typeWords.forEach(([type, list]) => {
    const count = list.filter((pattern) => pattern.test(lower)).length;
    if (count > bestCount) {
      best = type;
      bestCount = count;
    }
  });
  return best;
}

/**
 * What a question is about, apart from which room it is in. "How long does a
 * kitchen remodel take?" has no word of its own beyond the room: then the room
 * is what is asked about, as long as the question asks how long or how much.
 */
export function subject(query) {
  const tokens = [...new Set(words(query))];
  const specific = tokens.filter((word) => !placeWords.has(word));
  return specific.length ? specific : hintsFor(query).length ? tokens : [];
}

/**
 * Whether `passage` answers a question about `asked` (from subject()), or
 * merely shares a word with it. Each word counts by how telling it is. `type`
 * is the project type of the question; `addressed` says the question was put
 * to TopBuilder itself ("Do you ...").
 */
export function fits(index, passage, asked, { type = "", addressed = false } = {}) {
  const worth = (word) => Math.max(index.weight(word), ...otherNames(word).map(index.weight));
  // Words the guides never use ("worry", "tomorrow") say nothing either way.
  const known = asked.filter((word) => worth(word) > 0);
  if (!known.length) return false;
  const within = (set, word) => set.has(word) || otherNames(word).some((name) => set.has(name));
  // Only the room to go on ("How long does a kitchen remodel take?"): the
  // guide's title has to name all of it, or any guide about a renovation would do.
  if (asked.every((word) => placeWords.has(word))) return passage.kind === "guide" && asked.every((word) => within(passage.head, word));
  const titled = (word) => within(passage.head, word) || within(passage.topic, word);
  const hit = known.filter((word) => within(passage.body, word) || titled(word));
  const total = known
    .map(worth)
    .sort((a, b) => b - a)
    .slice(0, 4)
    .reduce((sum, value) => sum + value, 0);
  const cover = Math.min(1, hit.reduce((sum, word) => sum + worth(word), 0) / total);
  const named = known.filter(titled).length;
  // A help answer is about TopBuilder. A question about a room is for the
  // guides unless it shares more than one word with the help question.
  if (passage.kind === "help") return named >= (type ? 2 : 1) && cover >= 0.5;
  if (known.length === 1) {
    // One word to go on. A guide with the word in its title is about it. A
    // section headed by it counts in the right room, or when the word is rare.
    // A rare word in the text alone counts too. A question put to TopBuilder
    // ("Do you check contractors?") is not answered by a guide on one common word.
    const rare = worth(known[0]) >= 3.9;
    const rightRoom = !type || passage.category === type || passage.category === "home";
    if (addressed) return rare && within(passage.head, known[0]);
    if (within(passage.head, known[0])) return true;
    if (within(passage.topic, known[0])) return rare || (Boolean(type) && rightRoom);
    return rare && rightRoom && hit.length === 1;
  }
  // A question put to TopBuilder is mostly not one for the guides: only a
  // passage that covers nearly all of it counts.
  if (addressed) return named >= 1 && cover >= 0.75;
  return (named >= 1 && cover >= 0.55) || (hit.length >= 2 && cover >= 0.7);
}

/**
 * Whether a question is put to TopBuilder itself rather than asked about
 * renovating. "Can you tell me about permits?" is the second kind.
 */
export const isAddressed = (query) =>
  /\b(you|your|yours|topbuilder)\b/i.test(
    String(query)
      .trim()
      .replace(/^(can|could|would|will) you (please )?(tell me|explain|say|describe|help me( understand| with)?)\b/i, "")
      .replace(/^do you know\b/i, ""),
  );
