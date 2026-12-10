// Copied from src/retrieval.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// Finds the parts of the guides and help answers that bear on a question.
//
// Pure functions with no browser APIs, so the same code runs in the page and
// in the assistant service (assistant-worker/), which uses it to choose what
// the language model is given to read.

const stopWords = new Set(
  "a an and are as at be but by can do does for from have how i if in is it me my of on or our should so that the their there this to was we what when where which who why will with would you your about need want much many get any long take really big best good right make thing way know tell see normal typical usual common okay fine problem issue idea worth deal kind sort mean better also just actually please worry someone something anything has had not all its they them then than been were out off into onto over more most some very too each both may might must one two three four five several few couple start hope before after during while ask against upon through between without within behind beside under above below near around per myself yourself".split(
    " ",
  ),
);

// "How long" and "how much" questions are answered by the passage that talks
// about time or money, whichever words it happens to use. The words are given
// as written; hintsFor() returns them as the passages hold them, stemmed.
const hints = [
  [/\bhow long\b|\bhow much time\b|\bhow soon\b|\btimelines?\b|\bwait\b|\bweeks?\b|\bmonths?\b/, "time day week month"],
  [/\bhow much\b|\bcosts?\b|\bprices?\b|\bbudgets?\b|\bexpensive\b|\bcheap(er|est)?\b|\bafford\b|\$/, "cost percent price dollar contingency budget"],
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
  [/\bcontracter/g, "contractor"],
  [/\bresturant/g, "restaurant"],
  [/\bcoffee ?(shop|house)s?\b/g, "cafe"],
  // The two ways to add on, where both are named with "build". On their own
  // "up" and "out" are too common to search for, and "build up" is also what
  // radon, ice and a floor do. The words stay as they are; a word for the pair
  // is added.
  [/\bbuild(ing)? up or (build(ing)? )?out\b|\bbuild(ing)? out or (build(ing)? )?up\b/g, "$& buildup"],
];

// Words that end in "ment" without being built on a shorter word.
const whole = new Set("basement apartment cement element moment comment document compartment department segment sediment instrument supplement casement easement abutment implement complement environment government argument".split(" "));

// Words that end in "ing" without being a verb at work: a season, a part of the house.
const wholeIng = new Set("spring ceiling siding string during".split(" "));

// What a visitor may call something the guides call by another name. Applied
// to the question only, and counted for less than the visitor's own words.
const alsoCalled = [
  ["quote", "estimate", "bid"],
  ["price", "cost", "budget"],
  ["schedule", "timeline"],
  ["cupboard", "cabinet"],
  ["damp", "moisture"],
];

// Words and phrases of a question that point at the guides' wording for the
// same matter without meaning the same thing: a mirror that fogs is about
// moisture, moving out is about living at home during the work, what to ask
// before signing is about the contract.
//
// They point one way, from the visitor's wording to the guides': "brighter"
// brings light, but "light countertops" do not bring brightness. A phrase is
// given where the word alone has other senses ("the signs of water").
//
// They only widen a search that asks for it (`wide`), which the assistant
// service does for the model, since the model is told to use only what
// applies. A passage is never quoted or linked on the strength of one:
// fits() does not know them.
const pointsTo = [
  ["fog", "steam moisture humidity"],
  ["steam", "moisture humidity"],
  ["rent", "rental tenant"],
  ["rental", "rent tenant"],
  ["tenant", "rent rental"],
  ["apartment", "suite unit"],
  [/\bsuites?\b/, "apartment unit"],
  [/\bback ?yards?\b|\b(my|our|the|a|your) yard\b/, "yard garden"],
  ["bright", "light"],
  ["dark", "light"],
  [/\bmov(e|ed|ing) out\b/, "living stay"],
  [/\brent(s|ed|ing)? (it |them |this |that )?out\b/, "rental unit apartment"],
  [/\b(before|when|once|after|until) (i|we|you) sign\b|\bsign(s|ed|ing)? (a|an|the|my|our|this|that|it|anything|with)\b/, "contract"],
  // Everyday words for what the guides call by a trade's or a contract's name.
  ["buffer", "contingency"],
  ["cushion", "contingency"],
  ["plumber", "plumbing"],
  ["electrician", "electrical wiring"],
  ["renter", "tenant rental"],
  ["mortgage", "refinance"],
  ["insurance", "insurers"],
  [/\btaps?\b/, "fixtures faucet"],
  [/\bguarante/, "warranty"],
  [/\b(gut(s|ted|ting)?|demo|tear(ing)? (it |everything |things )?(out|down)|rip(ping)? (it |everything )?out)\b/, "demolition demolishing"],
  [/\b(dump|dumpster|haul(s|ed|ing)? (it |everything )?away|junk removal)\b/, "disposal demolition"],
  [/\b(in writing|verbal(ly)?|a handshake|word of mouth)\b/, "written"],
  [/\b(ask|questions? (to ask|for)) (a|the|my|your|each|every|any) (contractor|builder|bidder)s?\b|\b(paperwork|documents?|credentials?)\b.{0,30}\b(contractor|builder)|\b(contractor|builder)s?\b.{0,30}\b(paperwork|documents?|credentials?)\b/, "insurance wsib certificate updates"],
  // Found by testers who wrote questions without seeing the search.
  ["builder", "contractor"],
  [/\bblue ?prints?\b/, "drawings plans"],
  [/\bgranny (flat|suite|unit)s?\b|\bin-?law (suite|unit|apartment)s?\b|\badus?\b|\bcoach ?houses?\b/, "garden suite laneway"],
  [/\b(approv(e|ed|es|al|als|ing)|permission)\b/, "permit"],
  [/\b(someone|somebody|a guy|a person|anyone|people) from the city\b|\bcity inspectors?\b/, "inspector inspection"],
  [/\bnext ?door\b/, "neighbour"],
  [/\b(another|extra|third|a second) (floor|level|stor(e)?y)\b|\badd(ing)? (a |an |another )?(floor|level|upstairs) on( top)?\b|\bon top of (the|our|my) house\b/, "storey buildup"],
  // The two ways to add on with another verb ("extend out or up"). As a
  // spelling, "expand up or out" made a restaurant's question one about
  // houses.
  [/\b(extend|expand|go|add)(ing)? (up|upward|out|outward) or ((build|extend|expand|go|add)(ing)? )?(out|outward|up|upward)\b/, "buildup storey"],
  // Words that, as spellings, would match in every sense ("drawn out", "a
  // spiral staircase", "brighter tiles"): for the model only.
  ["brighter", "bright light"],
  ["darker", "dark light"],
  ["drawn", "draw drawings"],
  [/\bstaircases?\b/, "stairs"],
  [/\b(extend|bump|build)(ing|ed)? out (the |at the )?back\b|\brear (extension|addition)s?\b/, "addition ground foundation"],
  [/\bexceptions? (to|from) (the )?(zoning|by-?laws?|rules?)\b/, "variance"],
  [/\b(get|got|getting|hand(s|ed)? over) the keys\b|\b(take|taking) possession\b|\bmove-?in day\b/, "handed condition"],
  [/\b(most expensive|biggest (expense|cost)|costs? the most)\b/, "largest cost"],
  [/\b(punch ?lists?|deficienc(y|ies)|snag lists?|keep track of)\b/, "incomplete defective list record"],
  [/\b(a\/?c|air ?condition(ing|er|ers)?)\b/, "cooling heating"],
  [/\bti\b/, "tenant improvement allowance"],
  [/\b(documents?|manuals?)\b/, "paperwork warranties"],
  [/\bmov(e|ed|ing) in\b/, "occupy occupancy"],
  [/\b(automatic|push[- ]?button|power(ed)?) doors?\b|\bdoor openers?\b|\bhandicap buttons?\b/, "power door operator"],
  [/\b(handicap(ped)?|disabled|disabilit(y|ies)|wheel ?chairs?|barrier[- ]free)\b/, "accessible accessibility"],
  [/\b(blind|visually impaired|low vision|(do not|don't|dont|cannot|can't|cant) see( well)?)\b/, "vision"],
  [/\bdoor (handles?|knobs?)\b/, "hardware"],
  ["loud", "noise noisy"],
  [/\b(sundays?|saturdays?|weekends?)\b/, "weekend"],
  ["employee", "staff"],
  [/\b(half|part|area|section|room|floor)s? (of [a-z ]{1,20} )?at a time\b/, "phases"],
];

// Enough that "quotes" finds "quote", "comparing" finds "compare" and
// "permitted" finds "permit". Both the passages and the question go through it.
function stem(word) {
  let out = word;
  if (out.length > 4 && out.endsWith("ies")) out = `${out.slice(0, -3)}y`;
  else if (out.length > 3 && out.endsWith("s") && !/(ss|us|is)$/.test(out)) out = out.slice(0, -1);
  if (out.length > 6 && out.endsWith("ment") && !whole.has(out)) out = out.slice(0, -4);
  const base = out;
  if (out.length > 5 && out.endsWith("ing") && !wholeIng.has(out)) out = out.slice(0, -3);
  else if (out.length > 4 && out.endsWith("ed")) out = out.slice(0, -2);
  if (out !== base && out.length > 3 && /([bdgmnprt])\1$/.test(out)) out = out.slice(0, -1);
  if (out.length > 3 && out.endsWith("e")) out = out.slice(0, -1);
  return out;
}

/** The other names the guides may use for a word of the question. */
export const otherNames = (word) => synonyms.get(word) || [];

/** Whether a question asks about time or money: the words such an answer tends to use, as passages hold them. */
export const hintsFor = (query) => hints.filter(([pattern]) => pattern.test(String(query).toLowerCase())).flatMap(([, list]) => words(list));

/** Whether a text (a guide's title, say) is about what the question asks: how long, or how much. */
const speaksOf = (title, query) => hints.some(([pattern]) => pattern.test(String(query).toLowerCase()) && pattern.test(String(title).toLowerCase()));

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

// How much a pointed-at word counts, against 1 for the visitor's own words
// and 0.5 for another name for the same thing. A phrase says more than a
// single word does: "before I sign" is about a contract, "dark" may be about
// floors.
const POINTED = { word: 0.3, phrase: 0.5 };

const pointedByWord = new Map(pointsTo.filter(([from]) => typeof from === "string").map(([from, to]) => [words(from)[0], words(to)]));
const pointedByPhrase = pointsTo.filter(([from]) => from instanceof RegExp).map(([from, to]) => [from, words(to)]);

/** The guides' words that a question's wording points at, each with what it counts for: `lower` is the question in lower case, `tokens` its words. */
function pointedAt(lower, tokens) {
  const found = new Map();
  const add = (list, share) => list.forEach((word) => found.set(word, Math.max(found.get(word) || 0, share)));
  tokens.forEach((token) => add(pointedByWord.get(token) || [], POINTED.word));
  pointedByPhrase.forEach(([phrase, list]) => phrase.test(lower) && add(list, POINTED.phrase));
  return [...found];
}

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
  // A guide's title counts too: a word that is only in the title ("cafe") is still a word the guides use.
  passages.forEach((passage) => new Set([...passage.body, ...passage.head]).forEach((word) => spread.set(word, (spread.get(word) || 0) + 1)));
  const weight = (word) => (spread.has(word) ? Math.log(1 + passages.length / spread.get(word)) * (placeWords.has(word) ? 0.3 : 1) : 0);

  // A word that is found only in a guide's summary or takeaways ("restaurant",
  // "handover") has no weight above, and a question that uses it could never
  // find the guide. The wide search, made for the model, counts such a word by
  // how many passages it would reach that way. Every other word keeps its weight.
  const reaching = new Map();
  passages.forEach((passage) => new Set([...passage.body, ...passage.head, ...passage.lead]).forEach((word) => reaching.set(word, (reaching.get(word) || 0) + 1)));
  const reach = (word) => weight(word) || (reaching.has(word) ? Math.log(1 + passages.length / reaching.get(word)) * (placeWords.has(word) ? 0.3 : 1) : 0);

  return { passages, weight, reach };
}

/**
 * The passages that best match `query`, best first.
 * `type` is a project type that gets a small preference; `perSource` caps how
 * many passages one guide may contribute, so the result covers more ground.
 * `context` is what was asked just before, for a follow-up that leans on it
 * ("how long would that take?"): its words count, but for half as much.
 * `wide` also looks for the guides' words that the question's wording points
 * at (see pointsTo), and counts the words found only in a guide's summary or
 * takeaways, for a reader who can tell what applies.
 */
export function search(index, query, { type = "", limit = 5, perSource = 2, minScore = 2.2, context = "", wide = false } = {}) {
  const lower = String(query).toLowerCase();
  const own = [...new Set(words(lower))];
  const earlier = [...new Set(words(context))].filter((token) => !own.includes(token));
  if (!own.length && !earlier.length) return [];
  const said = [...own, ...earlier];
  const other = [...new Set(said.flatMap((token) => synonyms.get(token) || []))].filter((token) => !said.includes(token));
  const pointed = wide ? pointedAt(lower, said).filter(([token]) => !said.includes(token) && !other.includes(token)) : [];
  const tokens = [...own.map((token) => [token, 1]), ...earlier.map((token) => [token, 0.5]), ...other.map((token) => [token, 0.5]), ...pointed];
  const hinted = hintsFor(lower);

  const scored = index.passages
    .map((passage) => {
      let score = 0;
      tokens.forEach(([token, share]) => {
        const value = (wide ? index.reach : index.weight)(token) * share;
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
      // The guide whose very title is about how long, or how much, is the one
      // such a question is after; most of all the one for this kind of room.
      if (hinted.length && passage.kind === "guide" && speaksOf(passage.title, lower)) score += type && passage.category === type ? 3 : 1;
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
  // "office", "shop" and "store" alone mean other things ("home office", "shop around", "store the furniture").
  commercial: ["commercial", "restaurant", "cafe", "retail", "clinic", "salon", "storefront", "office space", "office fit-out", "office build-out", "office renovation", "(?:my|our|the|an|new) office", "(?:my|our|the|a|new) (?:shop|store)", "fit-out", "build-out"],
  home: ["whole home", "whole house", "entire house", "full gut", "main floor", "several rooms", "every room", "old house"],
}).map(([type, list]) => [type, list.map((word) => new RegExp(`\\b${word}s?\\b`))]);

/** The project type a text talks about ("kitchen", "basement", ...), or "". */
export function detectType(text) {
  const lower = String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    // A home office is a room in a house.
    .replace(/\bhome office\b/g, "study");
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

// Verbs that turn up in titles and headings without being what they are
// about ("what to check before...", "Choosing a..."). They do not make a
// guide the one that is asked for.
const weak = new Set(words("check choose choosing pick plan planning read set make making work start get need use find know look keep put take want compare ask fix fixing join joining"));

/**
 * Whether `passage` answers a question about `asked` (from subject()), or
 * merely shares a word with it. A wrong passage quoted with confidence is
 * worse than none, so the test is strict:
 *
 * - The guide's title, or the section's heading, has to name something the
 *   question asks about, and most of the question's words have to be found;
 *   failing a title or heading, all of them.
 * - A guide about one kind of room answers a question about another, or about
 *   none, only when its title names what is asked.
 * - A word of the question the guides never use ("cancel", "cheapest") means
 *   its subject may be missing from them, and a question put to TopBuilder
 *   ("Do you ...") is mostly not one for the guides: then the title has to
 *   name what is asked and every other word has to be found.
 *
 * What this cannot tell is whether a passage about the right thing holds the
 * particular fact asked for: "How thick should a slab be?" finds the passage
 * about slabs. The reply names the guide it quotes, so the reader can judge.
 *
 * `type` is the project type of the question, `addressed` says it was put to
 * TopBuilder itself, and `query` is the question as written. `link` asks the
 * stricter question of whether the guide is worth recommending under an
 * answer: then a section's heading is not enough, the guide's title has to
 * name what is asked, or every word has to be found.
 */
export function fits(index, passage, asked, { type = "", addressed = false, query = "", link = false } = {}) {
  const within = (set, word) => set.has(word) || otherNames(word).some((name) => set.has(name));
  // Only the room to go on ("How long does a kitchen remodel take?"): the
  // guide's title has to name all of it and say that it is about how long, or how much.
  if (asked.every((word) => placeWords.has(word))) {
    return passage.kind === "guide" && asked.every((word) => within(passage.head, word)) && speaksOf(passage.title, query);
  }
  const worth = (word) => Math.max(index.weight(word), ...otherNames(word).map(index.weight));
  const known = asked.filter((word) => worth(word) > 0);
  if (!known.length) return false;
  const unknown = asked.length - known.length;
  const strong = known.filter((word) => !weak.has(word));
  const titled = strong.some((word) => within(passage.head, word));
  const headed = strong.some((word) => within(passage.topic, word));
  const hits = known.filter((word) => within(passage.body, word) || within(passage.head, word) || within(passage.topic, word)).length;
  const all = hits === known.length;

  if (passage.kind === "help") {
    // A help answer is about TopBuilder: it has to be asked about by name and
    // in full. Every word of the question counts here, the room included:
    // "the cost to join two rooms" is not "the fee to join".
    const every = query ? [...new Set(words(query))] : asked;
    const named = known.filter((word) => within(passage.head, word)).length;
    return titled && !unknown && every.every((word) => within(passage.body, word) || within(passage.head, word)) && named >= (type ? 2 : 1);
  }

  const rightRoom = passage.category === "home" || (Boolean(type) && passage.category === type);
  if (!rightRoom && !titled) return false;
  // A guide about another kind of room than the one asked about answers only
  // if every word of the question is found in it: "a coffee shop look in my
  // kitchen" is not a question for the guide on opening a cafe.
  if (type && !rightRoom && !all) return false;
  if (known.length === 1) {
    const rare = worth(known[0]) >= 3.9;
    if (addressed || unknown) return rare && titled;
    return titled || (rare && hits === 1);
  }
  if (addressed || unknown) return titled && all;
  // Most of the words have to be found. Where that comes down to a single
  // word, it has to be a telling one, or the guide's title has to name it:
  // "information" in a heading does not make a section the answer.
  const found = known.filter((word) => within(passage.body, word) || within(passage.head, word) || within(passage.topic, word));
  const telling = hits > 1 || titled || found.some((word) => worth(word) >= 3.9);
  return ((titled || (headed && !link)) && telling && hits >= Math.max(1, Math.round(known.length * 0.6))) || all;
}

/**
 * A help answer without its opening "Yes." or "No.". That word answers the
 * help page's own question, and a visitor may ask it the other way round:
 * "Is it free?" where the help page asks "Does it cost anything?".
 */
export const withoutYesNo = (answer) => String(answer).replace(/^(Yes|No)\.\s+/, "");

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
