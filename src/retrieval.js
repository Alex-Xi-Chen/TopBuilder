// Finds the parts of the guides and help answers that bear on a question.
//
// Pure functions with no browser APIs, so the same code runs in the page and
// in the assistant service (assistant-worker/), which uses it to choose what
// the language model is given to read.

const stopWords = new Set(
  "a an and are as at be but by can do does for from have how i if in is it me my of on or our should so that the their there this to was we what when where which who why will with would you your about need want much many get any long take really big best good right make thing way know tell see".split(
    " ",
  ),
);

// Words that say which room or project is meant but not what is being asked.
// They count for little when choosing a passage.
const placeWords = new Set([
  "kitchen",
  "bathroom",
  "basement",
  "house",
  "home",
  "renovation",
  "renovate",
  "remodel",
  "finish",
  "project",
  "room",
  "addition",
  "commercial",
  "contractor",
  "build",
  "work",
  "new",
  "old",
]);

// "How long" and "how much" questions are answered by the passage that talks
// about time or money, whichever words it happens to use.
const hints = [
  [/\bhow long\b|\bhow much time\b|\bhow soon\b|\btimeline\b|\bwait\b|\bweeks?\b|\bmonths?\b/, ["time", "day", "week", "month"]],
  [/\bhow much\b|\bcost\b|\bprice\b|\bbudget\b|\bexpensive\b|\bafford\b|\$/, ["cost", "percent", "price", "dollar", "contingency", "budget"]],
];

/** The words of a text that carry meaning, lightly stemmed. */
export function words(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stopWords.has(word))
    .map((word) => word.replace(/(ing|ed|es|s)$/, ""))
    .filter((word) => word.length > 2 && !stopWords.has(word));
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
 */
export function search(index, query, { type = "", limit = 5, perSource = 2, minScore = 2.2 } = {}) {
  const lower = String(query).toLowerCase();
  const tokens = [...new Set(words(lower))];
  if (!tokens.length) return [];
  const hinted = hints.filter(([pattern]) => pattern.test(lower)).flatMap(([, list]) => list);

  const scored = index.passages
    .map((passage) => {
      let score = 0;
      tokens.forEach((token) => {
        const value = index.weight(token);
        if (!value) return;
        if (passage.body.has(token)) score += value;
        if (passage.head.has(token)) score += value * 1.2;
        if (passage.lead.has(token)) score += value * 0.4;
      });
      if (!score) return null;
      score += hinted.filter((word) => passage.body.has(word)).length * 0.6;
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
