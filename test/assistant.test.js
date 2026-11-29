// The scripted replies of the assistant: `node --test test/*.test.js`.
//
// A wrong confident answer is worse than "I could not find that", so each
// question below is pinned to where its answer has to come from.

import test from "node:test";
import assert from "node:assert/strict";

import { copy, demoCopy } from "../src/content.js";
import { guides } from "../src/guides.js";
import { cityFsas, parsePostal, serviceKeys } from "../src/data.js";
import { createEngine } from "../src/assistant.js";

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

const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links, places: Object.keys(cityFsas) });
const topic = (question) => engine.reply(question).reply.topic || (engine.reply(question).flow ? "flow" : "other");

// [question, where the answer must come from]. "guide:" alone accepts any guide.
const expected = [
  // TopBuilder itself.
  ["Do you check contractors?", "help:choose"],
  ["Are contractors background checked?", "help:choose"],
  ["Are your contractors licensed and insured?", "help:choose"],
  ["How do you vet companies?", "help:choose"],
  ["Can I trust the contractors on TopBuilder?", "help:choose"],
  ["Do you review contractors before listing them?", "help:choose"],
  ["How do you choose contractors?", "help:choose"],
  ["How do reviews work?", "help:reviewsHow"],
  ["Can I leave a review?", "help:reviewsHow"],
  ["Can a contractor review me?", "help:reviewsClient"],
  ["Do contractors rate homeowners?", "help:reviewsClient"],
  ["What is a 3D tour?", "help:tour3d"],
  ["Do you sell my data?", "help:data"],
  ["What do you do with my information?", "help:data"],
  ["Is there a fee to join?", "help:proFee"],
  ["Is it free for contractors?", "help:proFee"],
  ["Is TopBuilder free?", "help:cost"],
  ["Does it cost anything to send a request?", "help:cost"],
  ["How much do you charge?", "help:cost"],
  ["Does it cost anything?", "help:cost"],
  ["Is it free?", "help:cost"],
  ["How does it work?", "help:how"],
  ["How does matching work?", "help:how"],
  ["What is TopBuilder?", "help:what"],
  ["Do you have contractors in Oakville?", "help:area"],
  ["Is TopBuilder available where I live?", "help:area"],
  ["Do you cover Hamilton?", "help:area"],
  ["Do I have to hire the contractor you introduce?", "help:obligation"],
  ["How long until I hear back?", "help:wait"],
  ["Do I need an account?", "help:account"],
  ["How do I reset my password?", "help:password"],
  ["How do I delete my account?", "help:delete"],
  ["Can you recommend a contractor?", "browse"],
  ["Show me kitchen contractors", "browse"],
  ["Who are you?", "about"],
  ["Are you a bot?", "about"],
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
  ["How do I deal with dust?", "guide:living-through-renovation"],
  ["How much does it cost to finish a basement?", "guide:whole-home-budget"],
  ["How long do permits take?", "guide:permit-timeline"],
  // No guide is about how long a bathroom takes; one that merely says "renovation" is not an answer.
  ["How long does a bathroom renovation take?", "!guide:living-through-renovation"],
  // Questions that look like one thing and are another.
  ["What is the going rate for a kitchen?", "!help:reviewsHow"],
  ["How do I apply for a permit and what does it cost?", "!help:proFee"],
  ["What does it cost to join an addition to an old house?", "!help:proFee"],
  ["How much do contractors charge for a kitchen?", "!help:cost"],
  ["How much should I pay for the service upgrade?", "!help:cost"],
  ["What should I look for in the final walkthrough?", "!help:tour3d"],
  ["Should I review the contract before signing?", "!help:reviewsHow"],
  ["Do I need a permit in Toronto?", "!help:area"],
  ["Do I need a permit for my project?", "!flow"],
  ["Do you work in winter?", "none"],
  ["How do I check a contractor's references?", "none"],
  // Nothing in the guides: say so.
  ["How deep do footings need to be?", "none"],
  ["What is the capital of France?", "none"],
  ["Can you write me a poem?", "none"],
  ["What is the weather tomorrow?", "none"],
];

test("each question is answered from the right place, or not at all", () => {
  const wrong = [];
  expected.forEach(([question, want]) => {
    const got = topic(question);
    const ok = want.startsWith("!") ? got !== want.slice(1) : want.endsWith(":") ? got.startsWith(want) : got === want;
    if (!ok) wrong.push(`${question} -> ${got} (wanted ${want})`);
  });
  assert.deepEqual(wrong, []);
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
});

test("a question a model could answer better is marked, with what to say if there is none", () => {
  // Certain: recognised by its wording and answered in the site's own words.
  assert.equal(engine.reply("Do you check contractors?").ask, null);
  assert.equal(engine.reply("Hello").ask, undefined);
  // Worth asking a model: a guide question, and one the guides do not answer.
  assert.deepEqual(engine.reply("How long does a kitchen remodel take?").ask, {});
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
  assert.equal(step.flow.timeline, "1-3");
  step = engine.reply("about 60k", { flow: step.flow });
  assert.equal(step.flow.budget, "25-75");
  step = engine.reply("We want to take out the wall to the dining room and add an island with seating", { flow: step.flow });
  assert.equal(step.flow.ask, "done");
  assert.deepEqual(Object.keys(step.reply.draft), ["service", "postal", "timeline", "budget", "description"]);
});

test("a project described in a sentence starts a request with that sentence", () => {
  const step = engine.reply("We want to finish our basement as a rec room with a bathroom");
  assert.equal(step.flow.service, "basement");
  assert.match(step.flow.description, /rec room/);
});

test("the demonstration says what it is", () => {
  const merged = { ...copy, assistant: { ...copy.assistant, ...demoCopy.assistant }, help: { items: { ...copy.help.items, ...demoCopy.help.items } } };
  const demo = createEngine({ copy: merged, guides, serviceKeys, parsePostal, links, places: [] });
  assert.match(demo.reply("Are you a bot?").reply.text, /scripted demonstration/);
  assert.match(merged.assistant.note, /Nothing you type is sent/);
});
