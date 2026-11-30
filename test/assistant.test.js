// The assistant's replies when no language model is asked: `node --test test/*.test.js`.
//
// These are the replies of the demonstration version, and of the public site
// whenever the assistant service cannot answer. A wrong answer given with
// confidence is worse than "I could not find that", so each question below is
// pinned to where its answer has to come from, and the questions that only look
// like one about TopBuilder are pinned to not being answered as one.

import test from "node:test";
import assert from "node:assert/strict";

import { copy, demoCopy } from "../src/content.js";
import { guides } from "../src/guides.js";
import { cityFsas, parsePostal, serviceKeys } from "../src/data.js";
import { conversationFor, createEngine, readBudget, readTimeline } from "../src/assistant.js";
import { hintsFor, words } from "../src/retrieval.js";

const links = {
  how: (section) => (section ? `#how/${section}` : "#how"),
  search: (type) => (type ? `#match/${type}` : "#match"),
  guide: (id) => `#guide/${id}`,
  checklist: (type) => `#checklists/${type}`,
  help: () => "#help",
  contact: () => "#contact",
  review: () => "#review",
  privacy: () => "#privacy",
  pros: () => "#pros",
};

// A fixed day, so that "in the spring" always means the same number of months.
const today = new Date(2026, 10, 30);
const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links, places: Object.keys(cityFsas), now: () => today });
const topic = (question) => {
  const step = engine.reply(question);
  return step.reply.topic || (step.flow ? "flow" : "other");
};
// Answered as a question about TopBuilder or the assistant, or started a request.
const aboutSite = (where) => /^(help:|about|kept|human|request|next|quote|join|browse|flow)/.test(where);

// [question, where the answer must come from].
const expected = [
  // TopBuilder itself.
  ["Do you check contractors?", "help:choose"],
  ["Are contractors background checked?", "help:choose"],
  ["Are your contractors licensed and insured?", "help:choose"],
  ["How do you vet companies?", "help:choose"],
  ["Can I trust the contractors on TopBuilder?", "help:choose"],
  ["Do you review contractors before listing them?", "help:choose"],
  ["How do you choose contractors?", "help:choose"],
  ["Is every company on your site verified somehow?", "help:choose"],
  ["How do reviews work?", "help:reviewsHow"],
  ["Can I leave a review?", "help:reviewsHow"],
  ["Can a contractor review me?", "help:reviewsClient"],
  ["Do contractors rate homeowners?", "help:reviewsClient"],
  ["What is a 3D tour?", "help:tour3d"],
  ["Do you sell my data?", "help:data"],
  ["What do you do with my information?", "help:data"],
  ["Is my email shared with contractors?", "help:data"],
  ["What happens to my information?", "help:data"],
  ["Is there a fee to join?", "help:proFee"],
  ["Is it free for contractors?", "help:proFee"],
  ["How do I sign up as a contractor?", "join"],
  ["Is TopBuilder free?", "help:cost"],
  ["Does it cost anything to send a request?", "help:cost"],
  ["How much do you charge?", "help:cost"],
  ["Does it cost anything?", "help:cost"],
  ["Is it free?", "help:cost"],
  ["How does it work?", "help:how"],
  ["How does matching work?", "help:how"],
  ["How do I get matched?", "help:how"],
  ["What is TopBuilder?", "help:what"],
  ["Do you have contractors in Oakville?", "help:area"],
  ["Is TopBuilder available where I live?", "help:area"],
  ["Do you cover Hamilton?", "help:area"],
  ["Do you work in Mississauga?", "help:area"],
  ["Do you cover Ottawa?", "help:area"],
  ["Do I have to hire the contractor you introduce?", "help:obligation"],
  ["How long until I hear back?", "help:wait"],
  ["I sent a request yesterday and have not heard back", "help:wait"],
  ["Do I need an account?", "help:account"],
  ["How do I reset my password?", "help:password"],
  ["How do I delete my account?", "help:delete"],
  ["Can you recommend a contractor?", "browse"],
  ["Show me kitchen contractors", "browse"],
  ["Can you give me a quote?", "quote"],
  ["Can I cancel my request?", "request"],
  ["How do I change my request after sending it?", "request"],
  ["What happens after I send a request?", "next"],
  // The assistant, and reaching people.
  ["Who are you?", "about"],
  ["Are you a bot?", "about"],
  ["Are you a real person?", "about"],
  ["Does the assistant save what I type?", "kept"],
  ["Is this conversation private?", "kept"],
  ["Can I talk to a human?", "human"],
  ["Who do I call if something goes wrong?", "human"],
  ["Who runs TopBuilder?", "human"],
  ["thanks", "thanks"],
  ["Hello", "hello"],
  // The guides.
  ["Do I need a permit to finish my basement?", "guide:permit-timeline"],
  ["How do I compare contractor quotes?", "guide:contractor-estimates"],
  ["How long does a kitchen remodel take?", "guide:kitchen-timeline"],
  ["How big should a kitchen island be?", "guide:kitchen-island-size"],
  ["Is a curbless shower a good idea?", "guide:curbless-shower"],
  ["What should a renovation contract include?", "guide:renovation-contract"],
  ["Should I test for radon?", "guide:basement-radon"],
  ["Should I get three bids?", "guide:contractor-estimates"],
  ["How much should I pay up front?", "guide:renovation-contract"],
  ["What is a holdback?", "guide:renovation-contract"],
  ["Is knob and tube dangerous?", "guide:older-home-surprises"],
  ["What about asbestos?", "guide:older-home-surprises"],
  ["How long do permits take?", "guide:permit-timeline"],
  ["what's the best countertop", "guide:kitchen-countertops"],
  // Nothing in the guides: say so.
  ["How deep do footings need to be?", "none"],
  ["What is the capital of France?", "none"],
  ["Can you write me a poem?", "none"],
  ["What is the weather tomorrow?", "none"],
  ["Do you work in winter?", "none"],
  ["How do I check a contractor's references?", "none"],
  // The visitor's wording, where the guides word it differently.
  ["Is it cheaper to build up or out?", "guide:addition-up-or-out"],
  ["What do I need before opening a coffee shop?", "guide:cafe-before-opening"],
  // "Brighter" points the model's search at light; as a spelling it also made "brighter tiles" quote the tile guide.
  ["How do I make a basement brighter?", "offer"],
  // The same words in another sense, or in a question that needs each of them.
  ["Do I need to build up the basement floor before laying flooring?", "guide:basement-insulation-floors"],
  ["Should the bathroom fan vent up or out?", "guide:bathroom-ventilation"],
  ["Will we need to move for a second storey addition?", "guide:addition-up-or-out"],
  ["Can I rent out my laneway house?", "guide:adu-design"],
  ["Why does ice build up on my roof?", "none"],
  ["Does the landlord have to agree to my renovation?", "none"],
  // Wording that only points at the guides' own ("fogs up" at moisture) is for the model's search, not for quoting.
  ["My bathroom mirror always fogs up", "offer"],
  ["Should we move out during the renovation?", "none"],
];

// Questions about renovating that only look like questions about TopBuilder,
// and statements that only look like asking for a request to be drafted.
const notAboutSite = [
  "How do you find a leak behind a wall?",
  "How do you pick a countertop material?",
  "How do you match new tile to old tile?",
  "How do you find out if a wall is load-bearing?",
  "What do you do if the contractor finds mould?",
  "What do you do about asbestos?",
  "How does it work with a condo board?",
  "How does this work if we live in the house during the renovation?",
  "What fire rating does a basement ceiling need?",
  "What amp rating do I need for the electrical panel?",
  "How long does the review of a permit application take?",
  "Will the contractor review the drawings with me before we sign?",
  "Do contractors charge a higher rate for homeowners in condos?",
  "What is the going rate for a kitchen?",
  "Should I review the contract before signing?",
  "Should a bathroom window have privacy glass?",
  "How much privacy does a garden suite need from the neighbours?",
  "We share a wall with the neighbour. What information do they need before we start?",
  "Should I tour the house with the contractor before the quote?",
  "Can I get a 3D rendering of my kitchen design?",
  "What should I look for in the final walkthrough?",
  "Do I have to pay for lead pipe replacement?",
  "Who should pay for lead paint removal?",
  "How much does it cost to join two rooms into one?",
  "What does it cost to join an addition to an old house?",
  "What does it cost to register a second unit with the city?",
  "Is there a fee to register a basement apartment?",
  "How do I apply for a permit and what does it cost?",
  "How much do contractors charge for a kitchen?",
  "How much should I pay for the service upgrade?",
  "Can I trust a contractor who asks for cash?",
  "Are permits approved faster with a contractor?",
  "Who checks the contractor's work when it is finished?",
  "Does my contractor need to be licensed for electrical work?",
  "My contractor is not insured. Is that a problem?",
  "Is my contractor required to have insurance?",
  "How do I check a contractor's licence?",
  "How do I know a contractor is legit?",
  "Can a contractor work on Sundays in Toronto?",
  "What hours can contractors work in my area?",
  "What permits do contractors have to get in Toronto?",
  "Do I need a permit in Toronto?",
  "Do you have any advice for renovating in January?",
  "Should I show my budget to the contractor?",
  "How do I find out if my contractor pulled a permit?",
  "What should I see in a contractor's quote?",
  "Where can I see if a contractor has complaints against them?",
  "How do I find a good contractor?",
  "Should I shop around for quotes?",
  "Where do I store my furniture during the renovation?",
  "Can you help me with a permit question?",
  "My project is over budget, what should I do",
  "Do I need a permit for my project?",
  "What should I ask a contractor before I sign?",
  "Do I need to move out for a kitchen renovation?",
];

// Guides that were once quoted for these questions and do not answer them.
const notFromGuide = [
  ["How long does a basement take?", "basement-radon"],
  ["How long does a bathroom renovation take?", "living-through-renovation"],
  ["What is the cheapest way to redo a bathroom?", "older-home-surprises"],
  ["Can I do my own electrical work?", "bathroom-heated-floor"],
  ["Can I get an extension on my building permit?", "permit-timeline"],
  ["What should I ask a contractor before I sign?", "commercial-lease-fitout"],
  ["Is my contractor required to have insurance?", "commercial-lease-fitout"],
  ["Do I need to move out for a kitchen renovation?", "kitchen-layout"],
  ["How do I check a contractor's licence?", "basement-suite"],
  ["Do you work in winter?", "restaurant-kitchen-exhaust"],
  ["Do I need to build up the basement floor before laying flooring?", "addition-up-or-out"],
  ["Can radon build up in a finished basement?", "addition-up-or-out"],
  ["Does the landlord have to agree to my renovation?", "renovation-contract"],
  ["My bathroom mirror always fogs up", "basement-moisture"],
  // Found by a tester trying to make the page quote the wrong guide.
  ["How do I get a coffee shop look in my kitchen?", "cafe-before-opening"],
  ["How do I get a cafe look in my kitchen?", "cafe-before-opening"],
  ["Our permit process feels so drawn out, is that normal?", "addition-design-team"],
  ["Can our restaurant expand up or out without closing?", "addition-up-or-out"],
  ["Can we fit a staircase to the basement beside the kitchen?", "kitchen-layout"],
  ["Should I pick brighter tiles for a small bathroom?", "tile-selection"],
  ["How big should the island be in my backyard kitchen?", "kitchen-island-size"],
  ["Can I build an office in my backyard?", "office-fitout"],
];

test("each question is answered from the right place, or not at all", () => {
  const wrong = [];
  expected.forEach(([question, want]) => {
    const got = topic(question);
    if (got !== want) wrong.push(`${question} -> ${got} (wanted ${want})`);
  });
  assert.deepEqual(wrong, []);
});

test("a question about renovating is never answered as one about TopBuilder, and never starts a request", () => {
  const wrong = notAboutSite.map((question) => [question, topic(question)]).filter(([, got]) => aboutSite(got));
  assert.deepEqual(
    wrong.map(([question, got]) => `${question} -> ${got}`),
    [],
  );
});

test("a guide that only shares a word with the question is not quoted for it", () => {
  const wrong = notFromGuide.map(([question, guide]) => [question, guide, topic(question)]).filter(([, guide, got]) => got === `guide:${guide}`);
  assert.deepEqual(
    wrong.map(([question, , got]) => `${question} -> ${got}`),
    [],
  );
});

test("a price question the guides cannot answer says why, and what does", () => {
  ["How much does it cost to finish a basement?", "How much does a kitchen cost?", "How much does a bathroom cost?"].forEach((question) => {
    const { reply } = engine.reply(question);
    assert.ok(reply.topic === "cost" || reply.topic === "guide:whole-home-budget", `${question} -> ${reply.topic}`);
  });
  assert.match(engine.reply("How much does a bathroom cost?").reply.text, /contractor's written quote|contractor's price/);
});

test("an answer about checking contractors says what TopBuilder does, never 'No'", () => {
  const { reply } = engine.reply("Do you check contractors?");
  assert.equal(reply.text, copy.help.items.choose[1]);
  assert.doesNotMatch(reply.text, /^No\b/);
  assert.deepEqual(reply.links, [[copy.assistant.reviewLink, "#review"]]);
});

test("a help answer never opens with a yes or no the visitor did not ask for", () => {
  // "Is it free?" and "Does it cost anything?" have opposite answers in one word.
  assert.equal(engine.reply("Is TopBuilder free?").reply.text, "Sending a request and using the guides and checklists are free.");
  ["Is it free?", "Do I have to hire the contractor you introduce?", "Do I need an account?", "Can a contractor review me?"].forEach((question) => {
    assert.doesNotMatch(engine.reply(question).reply.text, /^(Yes|No)\b/, question);
  });
});

test("a guide answer quotes the guide, names it and links to it", () => {
  const { reply } = engine.reply("How do I compare contractor quotes?");
  const guide = guides.find((item) => item.id === "contractor-estimates");
  assert.ok(reply.text.includes(guide.title));
  assert.equal(reply.links[0][1], "#guide/contractor-estimates");
  // What is quoted is in the guide word for word.
  const quoted = reply.text.split("\n\n")[0];
  assert.ok(guide.sections.some(([, body]) => body.includes(quoted)), quoted);
});

test("what is quoted from a passage is the part that answers", () => {
  // The holdback comes third in its passage; the opening two sentences do not mention it.
  assert.match(engine.reply("What is a holdback?").reply.text, /hold back 10 percent/);
  // Here the opening is the answer.
  assert.match(engine.reply("How big should a kitchen island be?").reply.text, /^Below about four feet long/);
  // A question about a whole guide is answered from its summary and the points that speak of time.
  assert.match(engine.reply("How long does a kitchen remodel take?").reply.text, /four to eight weeks of construction/);
});

test("the words that mark a how-long or how-much question are in the form the passages hold", () => {
  const known = new Set(guides.flatMap((guide) => words(`${guide.title} ${guide.summary} ${guide.takeaways.join(" ")} ${guide.sections.map(([heading, body]) => `${heading} ${body}`).join(" ")}`)));
  [...hintsFor("how long"), ...hintsFor("how much")].forEach((word) => assert.ok(known.has(word), `"${word}" occurs in no guide`));
});

test("which questions go to a model when there is one", () => {
  // About the assistant, or about reaching people: answered here either way.
  assert.equal(engine.reply("Are you a bot?").ask, null);
  assert.equal(engine.reply("Can I talk to a human?").ask, null);
  assert.equal(engine.reply("Can I cancel my request?").ask, null);
  assert.equal(engine.reply("Hello").ask, undefined);
  // About TopBuilder: a model answers, the help answer is kept for when there is none, and its link goes under the answer.
  const site = engine.reply("Do you check contractors?");
  assert.deepEqual(site.ask, { links: [[copy.assistant.reviewLink, "#review"]] });
  assert.equal(site.reply.topic, "help:choose");
  // A guide question, and one the guides do not answer.
  assert.deepEqual(engine.reply("How long does a kitchen remodel take?").ask, { links: [] });
  assert.deepEqual(engine.reply("How deep do footings need to be?").ask, {});
  assert.equal(engine.reply("How deep do footings need to be?").reply.topic, "none");
  // Starting a request, and answering its steps, never goes to a model.
  const start = engine.reply("Help me describe my project");
  assert.equal(start.ask, undefined);
  const typed = engine.reply("Kitchen", { flow: start.flow, choice: "kitchen" });
  assert.equal(typed.ask, undefined);
  // A question in the middle of a request does, and the step is asked again after it.
  const aside = engine.reply("Do I need a permit to move a sink?", { flow: typed.flow });
  assert.match(aside.ask.after, /^Back to your request\. Where is the property/);
  assert.deepEqual(aside.ask.choices, [[copy.assistant.skip, "skip"]]);
});

test("the request flow asks for what is missing and ends with a draft", () => {
  let step = engine.reply("Help me describe my project");
  assert.equal(step.flow.ask, "service");
  step = engine.reply("Kitchen", { flow: step.flow, choice: "kitchen" });
  assert.equal(step.flow.ask, "postal");
  step = engine.reply("M4K 1A1", { flow: step.flow });
  assert.equal(step.flow.postal, "M4K 1A1");
  assert.equal(step.flow.ask, "timeline");
  // A question in the middle is answered, then the step is asked again.
  const aside = engine.reply("How long does a kitchen remodel take?", { flow: step.flow });
  assert.equal(aside.flow.ask, "timeline");
  assert.ok(aside.reply.text.includes(copy.assistant.backToRequest));
  step = engine.reply("in the spring", { flow: step.flow });
  assert.equal(step.flow.timeline, "3-6");
  // A typed answer is said back as it was read.
  assert.match(step.reply.text, /^I have put that down as "In 3 to 6 months"\./);
  step = engine.reply("about 60k", { flow: step.flow });
  assert.equal(step.flow.budget, "25-75");
  assert.match(step.reply.text, /^I have put that down as "\$25,000 to \$75,000"\./);
  step = engine.reply("We want to take out the wall to the dining room and add an island with seating", { flow: step.flow });
  assert.equal(step.flow.ask, "done");
  assert.deepEqual(Object.keys(step.reply.draft), ["service", "postal", "timeline", "budget", "description"]);
  assert.match(step.reply.text, /you can change any of it in the form/);
});

test("when the visitor wants to start is read as said, or asked again, never guessed", () => {
  const read = (said) => readTimeline(said, today);
  // Today is 30 November 2026.
  const cases = {
    "I don't know": "research",
    "I do not know yet": "research",
    "not now, maybe later": "research",
    "no idea": "research",
    whenever: "research",
    "just looking": "research",
    asap: "asap",
    "as soon as possible": "asap",
    "right away": "asap",
    "in 10 days": "asap",
    "in 2 weeks": "asap",
    "within 6 weeks": "1-3",
    "in a couple of months": "1-3",
    "in two months": "1-3",
    "in January": "1-3",
    "february 2027": "1-3",
    "in 4 months": "3-6",
    "in the spring": "3-6",
    "next April": "3-6",
    "in May": "3-6",
    "in 2 years": "",
    "next year": "",
    "June 2027": "",
    "next summer": "",
    "after the snow melts": "",
    "we may do it": "",
  };
  const wrong = Object.entries(cases)
    .map(([said, want]) => [said, want, read(said)])
    .filter(([, want, got]) => got !== want);
  assert.deepEqual(
    wrong.map(([said, want, got]) => `"${said}" -> "${got}" (wanted "${want}")`),
    [],
  );
});

test("a budget is read in thousands, with its units", () => {
  const cases = {
    "about 40 grand": "25-75",
    40: "25-75",
    "$40 000": "25-75",
    "around 50": "25-75",
    "30 k": "25-75",
    "60k": "25-75",
    "about $60,000": "25-75",
    "20k": "under-25",
    "under 20,000": "under-25",
    "100 to 150 thousand": "75-150",
    "80 to 120k": "75-150",
    "200 grand": "over-150",
    "$1.2 million": "over-150",
    "1.5 million": "over-150",
    "2 million": "over-150",
    "half a million": "over-150",
    "I don't know": "",
    "not sure yet": "",
    "as little as possible": null,
  };
  const wrong = Object.entries(cases)
    .map(([said, want]) => [said, want, readBudget(String(said))])
    .filter(([, want, got]) => got !== want);
  assert.deepEqual(
    wrong.map(([said, want, got]) => `"${said}" -> ${JSON.stringify(got)} (wanted ${JSON.stringify(want)})`),
    [],
  );
});

test("a time that fits none of the options brings the options back", () => {
  let step = engine.reply("Help me describe my project");
  step = engine.reply("Kitchen", { flow: step.flow, choice: "kitchen" });
  step = engine.reply("skip", { flow: step.flow, choice: "skip" });
  const again = engine.reply("in 2 years", { flow: step.flow });
  assert.equal(again.flow.ask, "timeline");
  assert.equal(again.flow.timeline, undefined);
  assert.equal(again.reply.text, copy.assistant.askTypeRetry);
  assert.equal(again.reply.choices.length, copy.match.timelines.length);
});

test("at the description, what is typed is the description", () => {
  const at = () => {
    let step = engine.reply("Help me describe my project");
    step = engine.reply("Kitchen", { flow: step.flow, choice: "kitchen" });
    step = engine.reply("skip", { flow: step.flow, choice: "skip" });
    step = engine.reply("asap", { flow: step.flow, choice: "asap" });
    return engine.reply("Not sure yet", { flow: step.flow, choice: "none" });
  };
  // Opening with "Would" or "Can" does not make it a question.
  let step = engine.reply("Would like to open the kitchen to the dining room and add an island with seating.", { flow: at().flow });
  assert.equal(step.flow.ask, "done");
  assert.match(step.reply.draft.description, /^Would like to open the kitchen/);
  // "Stop" at the start of a sentence does not cancel the request.
  step = engine.reply("Stop the water coming in at the back wall, then finish the walls and floor.", { flow: at().flow });
  assert.equal(step.flow.ask, "done");
  // The word on its own does.
  assert.equal(engine.reply("stop", { flow: at().flow }).flow, null);
  // Too little is kept, and more is asked for in other words.
  step = engine.reply("new cabinets", { flow: at().flow });
  assert.equal(step.flow.ask, "description");
  assert.equal(step.reply.text, copy.assistant.askMore);
  step = engine.reply("and quartz counters, about 12 by 14 feet", { flow: step.flow });
  assert.equal(step.reply.draft.description, "New cabinets. And quartz counters, about 12 by 14 feet.");
  // A chip left over from earlier in the conversation is not a description.
  step = engine.reply("Help me describe my project", { flow: at().flow });
  assert.equal(step.flow.ask, "description");
  assert.equal(step.flow.description, "");
});

test("a project described in a sentence starts a request with that sentence", () => {
  const step = engine.reply("We want to finish our basement as a rec room with a bathroom");
  assert.equal(step.flow.service, "basement");
  assert.match(step.flow.description, /rec room/);
  // A home office is a room in a house, and shopping around is not a shop.
  assert.notEqual(engine.reply("I want to turn the spare bedroom into a home office with built-in shelves").flow?.service, "commercial");
  assert.notEqual(topic("Should I shop around for quotes?"), "offer");
});

test("what is sent to the service is the conversation, without the request's own questions and answers", () => {
  const starters = copy.assistant.starters;
  const messages = [
    { from: "bot", text: "Hello. What are you planning?" },
    { from: "you", text: "Do I need a permit to move a sink?" },
    { from: "bot", text: "Moving a sink needs a plumbing permit.\n\nBack to your request.", said: "Moving a sink needs a plumbing permit." },
    { from: "you", text: starters[0] },
    { from: "bot", text: "What kind of project is it?", local: true },
    { from: "you", text: "Kitchen", local: true },
    { from: "bot", text: "Where is the property?", local: true },
    { from: "you", text: "M4K 1A1", local: true },
    { from: "bot", text: "When would you like to start?", local: true },
    { from: "you", text: "Should the island have seating?" },
  ];
  assert.deepEqual(conversationFor(messages, starters), [
    { role: "user", content: "Do I need a permit to move a sink?" },
    { role: "assistant", content: "Moving a sink needs a plumbing permit." },
    { role: "user", content: "Should the island have seating?" },
  ]);
  // The request to draft a request is kept when it is the last thing said.
  assert.deepEqual(conversationFor(messages.slice(0, 4), starters).at(-1), { role: "user", content: starters[0] });
  // Turns alternate, start and end with the visitor, and stay within the service's limits.
  const long = [{ from: "bot", text: "Hello." }];
  for (let turn = 0; turn < 12; turn += 1) long.push({ from: "you", text: `Question ${turn} ${"x".repeat(900)}` }, { from: "you", text: "and another thing" }, { from: "bot", text: `Answer ${turn}` });
  long.push({ from: "you", text: "Last question?" });
  const sent = conversationFor(long, starters);
  assert.ok(sent.length <= 7 && sent.length % 2 === 1);
  assert.deepEqual(sent.map((turn) => turn.role).join(), Array.from({ length: sent.length }, (_, at) => (at % 2 ? "assistant" : "user")).join());
  assert.ok(sent.every((turn) => turn.content.length <= 800));
  assert.ok(sent.reduce((sum, turn) => sum + turn.content.length, 0) <= 6000);
  assert.equal(sent.at(-1).content, "Last question?");
});

test("the demonstration says what it is", () => {
  const merged = { ...copy, assistant: { ...copy.assistant, ...demoCopy.assistant }, help: { items: { ...copy.help.items, ...demoCopy.help.items } } };
  const demo = createEngine({ copy: merged, guides, serviceKeys, parsePostal, links, places: [] });
  assert.match(demo.reply("Are you a bot?").reply.text, /scripted demonstration/);
  assert.match(demo.reply("Is this conversation private?").reply.text, /Nothing you type here is sent anywhere/);
  assert.match(merged.assistant.note, /Nothing you type is sent/);
});
