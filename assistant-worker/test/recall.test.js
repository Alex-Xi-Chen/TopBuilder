// Does the service hand the model the guide that answers a question?
//
// The model may only answer from the excerpts it is given, so a guide that
// the search misses is a question answered with "the guides do not cover
// that". These are questions as a visitor would word them, which is rarely
// how the guide words its title, each with the guide that holds the answer.
//
//   node --test assistant-worker/test/*.test.js

import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/index.js";
import { guides } from "../../src/guides.js";

const SITE = "https://topbuilderhome.com";
const idOf = new Map(guides.map((guide) => [guide.title, guide.id]));

/** What the service does with `messages`: the guides whose passages the model is given, best first, and the guides linked under the answer. */
async function answerFor(messages) {
  let system = "";
  const AI = {
    async run(model, inputs) {
      system = inputs.messages[0].content;
      return new Response("data: [DONE]\n\n").body;
    },
  };
  const request = new Request("https://assistant.example/chat", {
    method: "POST",
    headers: { "content-type": "application/json", origin: SITE },
    body: JSON.stringify({ messages }),
  });
  const response = await worker.fetch(request, { AI });
  assert.equal(response.status, 200);
  const excerpts = system.split("\n\nEXCERPTS\n")[1] ?? "";
  // A guide's summary ("In short") goes with its first section; it is not a passage of its own.
  const sections = [...excerpts.matchAll(/^\[Guide: (.+?) \/ ([^\]]+)\]$/gm)].filter((match) => match[2] !== "In short").map((match) => [idOf.get(match[1]) ?? match[1], match[2]]);
  return {
    given: sections.map(([id]) => id),
    sections: sections.map(([id, heading]) => `${id} / ${heading}`),
    excerpts,
    linked: (response.headers.get("x-assistant-sources") || "").split(",").filter(Boolean),
  };
}

const excerptsFor = async (messages) => (await answerFor(messages)).given;

const asked = (question) => [{ role: "user", content: question }];

// [question, the guide (or one of the guides, separated by "|") that answers it]
const questions = [
  // Planning, money and paperwork
  ["What should I ask a contractor before I sign?", "renovation-contract|contractor-estimates"],
  ["What should be in the contract?", "renovation-contract"],
  ["How much deposit should I pay up front?", "renovation-contract"],
  ["What happens if I change my mind halfway through the job?", "renovation-contract"],
  ["What warranty should a contractor give?", "renovation-contract"],
  ["How do I compare quotes from different contractors?", "contractor-estimates"],
  ["Why are the quotes I got so different?", "contractor-estimates"],
  ["What is an allowance in a quote?", "contractor-estimates"],
  ["How much contingency should I set aside?", "whole-home-budget"],
  ["How do I budget for renovating my whole house?", "whole-home-budget"],
  ["What order should I renovate my house in?", "renovation-sequence"],
  ["Should we move out during the renovation?", "living-through-renovation"],
  ["Can we stay in the house while the work is done?", "living-through-renovation"],
  ["How do we keep dust out of the rest of the house?", "living-through-renovation"],
  ["My house was built in 1950, what problems should I expect?", "older-home-surprises"],
  ["Is knob and tube wiring a problem?", "older-home-surprises"],
  ["What if they find asbestos?", "older-home-surprises"],
  // Kitchens
  ["How big should a kitchen island be?", "kitchen-island-size"],
  ["How much space do I need around an island?", "kitchen-island-size"],
  ["Quartz or granite?", "kitchen-countertops"],
  ["Which countertop is easiest to look after?", "kitchen-countertops"],
  ["How long will my kitchen be out of use?", "kitchen-timeline"],
  ["How long do cabinets take to arrive?", "kitchen-timeline"],
  ["Can I move my sink to the island?", "kitchen-layout"],
  ["What's the best layout for a narrow kitchen?", "kitchen-layout"],
  ["How do I get more storage in a small kitchen?", "kitchen-storage"],
  ["Where should pot lights go in a kitchen?", "kitchen-lighting"],
  ["Do I need under cabinet lighting?", "kitchen-lighting"],
  // Bathrooms
  ["How do I know the shower won't leak?", "bathroom-waterproofing"],
  ["What should go behind shower tile?", "bathroom-waterproofing"],
  ["What tile is best for a bathroom floor?", "tile-selection"],
  ["Are large tiles harder to install?", "tile-selection"],
  ["What size bathroom fan do I need?", "bathroom-ventilation"],
  ["My bathroom mirror always fogs up", "bathroom-ventilation"],
  ["Can I have a shower with no step?", "curbless-shower"],
  ["Can a tub be swapped for a walk-in shower?", "small-bathroom-layout"],
  ["Can I move the toilet?", "small-bathroom-layout"],
  ["How do I make a tiny bathroom feel bigger?", "small-bathroom-layout"],
  ["Is a heated floor worth it in a bathroom?", "bathroom-heated-floor"],
  // Basements
  ["My basement smells musty, can I still finish it?", "basement-moisture"],
  ["Do I need a sump pump?", "basement-moisture"],
  ["Can I rent out my basement?", "basement-suite"],
  ["Can I rent out my laneway house?", "adu-design"],
  ["What makes a basement apartment legal?", "basement-suite"],
  ["What do I need for a legal basement suite?", "basement-suite"],
  ["My basement ceiling is only 6 foot 5, what can I do?", "basement-ceiling-height"],
  ["How much does it cost to dig down a basement?", "basement-ceiling-height"],
  ["What flooring is good for a basement?", "basement-insulation-floors"],
  ["How should basement walls be insulated?", "basement-insulation-floors"],
  ["How do I make a basement brighter?", "basement-lighting"],
  ["My basement is dark, what helps?", "basement-lighting"],
  ["Should I test for radon before finishing the basement?", "basement-radon"],
  ["Do I need a permit to finish my basement?", "permit-timeline|basement-suite"],
  // Additions and permits
  ["Is it cheaper to build up or out?", "addition-up-or-out"],
  ["Can I add a second storey to my bungalow?", "addition-up-or-out"],
  ["Can I build a house in my backyard?", "adu-design"],
  ["What is a garden suite?", "adu-design"],
  ["How long does a building permit take?", "permit-timeline"],
  ["Do I need a permit to take out a wall?", "permit-timeline"],
  ["When does the inspector come?", "permit-timeline"],
  ["Do I need an architect for an addition?", "addition-design-team"],
  ["Who can draw plans for a permit?", "addition-design-team"],
  ["What is a minor variance?", "addition-neighbours"],
  ["My neighbour is objecting to my addition", "addition-neighbours"],
  ["Will the new addition crack where it meets the old house?", "addition-foundation"],
  // Shops, offices and restaurants
  ["Who pays for the build-out, me or the landlord?", "commercial-lease-fitout"],
  ["What is a tenant improvement allowance?", "commercial-lease-fitout"],
  ["What do I need before opening a coffee shop?", "cafe-before-opening"],
  ["Does my restaurant need a hood?", "restaurant-kitchen-exhaust"],
  ["What should I check before taking over an office space?", "office-fitout"],
  ["Does my store need a ramp?", "retail-accessibility"],
  ["Do I need an accessible washroom in my shop?", "retail-accessibility"],
  ["Can we stay open during the renovation?", "commercial-after-hours"],
  ["Can the work be done at night?", "commercial-after-hours"],
  // Written by testers who never saw the search, and missed by it at first.
  ["Baby number three is on the way and we're out of bedrooms. Is it cheaper to add a floor on top or extend out the back?", "addition-up-or-out"],
  ["what stops a granny flat getting approved", "adu-design"],
  ["cheapest way to get blueprints drawn", "addition-design-team"],
  ["If the man next door turns up to complain about our extension, who actually makes the call?", "addition-neighbours"],
  ["We're looking at a ground floor unit in a 6 story building. Can it be turned into a resturant?", "restaurant-kitchen-exhaust"],
  ["What's the most expensive part of a restaurant build?", "restaurant-kitchen-exhaust"],
  ["What shape will the place be in when we get the keys?", "commercial-lease-fitout"],
  ["How do we keep track of all the little things the contractor still has to fix?", "office-fitout"],
  ["move in before final inspection?", "office-fitout"],
  ["Do I need one of those push button automatic doors?", "retail-accessibility"],
  ["what goes in a handicap bathroom", "retail-accessibility"],
  ["How can I make the shop easier for customers who don't see well?", "retail-accessibility"],
  ["special door handles for disabled customers?", "retail-accessibility"],
  ["can they do the loud work on sundays", "commercial-after-hours"],
  ["how often should we update employees on the construction", "commercial-after-hours"],
];

test("a plainly worded question brings the guide that answers it", async () => {
  const missed = [];
  for (const [question, answer] of questions) {
    const found = await excerptsFor(asked(question));
    if (!answer.split("|").some((id) => found.includes(id))) missed.push(`${question}  (wanted ${answer}; got ${found.join(", ") || "nothing"})`);
  }
  assert.deepEqual(missed, []);
});

// Questions written by independent testers in a visitor's voice, which the
// search first answered with the wrong section of the right guide, or with
// another guide. [question, the section that holds the answer]
const sections = [
  ["Should the bathroom fan vent up or out?", "bathroom-ventilation / Send the air outside"],
  ["What kind of vent pipe should a bathroom fan be hooked up to?", "bathroom-ventilation / Send the air outside"],
  ["If there's no lip on the shower, won't the water run all over the bathroom floor?", "curbless-shower / More of the room gets wet"],
  ["How much of a buffer should we keep for things going wrong?", "whole-home-budget / Carry a real contingency"],
  ["What paperwork should a contractor show me before I hire him?", "contractor-estimates / Weigh the things that are not numbers"],
  ["Is tearing out the old stuff and hauling it to the dump usually in the quote?", "contractor-estimates / Look for what is missing"],
  ["What comes right after demo?", "renovation-sequence / Structure, then everything inside the walls"],
  ["Should the contract say how long the work is guaranteed?", "renovation-contract / Dates, warranty, and responsibilities"],
  ["does the contract need a deadline", "renovation-contract / Dates, warranty, and responsibilities"],
];

test("the section that holds the answer is among the passages, not only its guide", async () => {
  const missed = [];
  for (const [question, section] of sections) {
    const found = (await answerFor(asked(question))).sections;
    if (!found.includes(section)) missed.push(`${question}  (wanted ${section}; got ${found.join(", ") || "nothing"})`);
  }
  assert.deepEqual(missed, []);
});

test("the guide that matches best is read whole, with its summary, and no more than six passages are given", async () => {
  // The question matches the sections on sizing a fan and on how long it should
  // run; the answer is in the one on ducting.
  const fan = await answerFor(asked("Should the bathroom fan vent up or out?"));
  const ofGuide = fan.sections.filter((section) => section.startsWith("bathroom-ventilation / "));
  assert.deepEqual(ofGuide, ["Size it to the room", "Send the air outside", "Buy the quiet one", "Make it run long enough"].map((heading) => `bathroom-ventilation / ${heading}`));
  assert.match(fan.excerpts, /^\[Guide: Bathroom fans: sizing, ducting, and noise \/ In short\]\nA bathroom fan has one job, removing moist air/);
  // Every guide in the reading brings its summary once, just before its first section.
  const blocks = [...fan.excerpts.matchAll(/^\[Guide: (.+?) \/ ([^\]]+)\]$/gm)].map((match) => [match[1], match[2]]);
  const titles = [...new Set(blocks.map(([title]) => title))];
  for (const title of titles) {
    const first = blocks.findIndex(([name]) => name === title);
    assert.equal(blocks[first][1], "In short", title);
    assert.equal(blocks.filter(([name, heading]) => name === title && heading === "In short").length, 1, title);
  }
  for (const [question] of [...questions, ...sections]) {
    const count = (await answerFor(asked(question))).sections.length;
    assert.ok(count <= 6, `${count} passages for: ${question}`);
  }
});

test("words that keep company with the question's do not crowd out what it asks", async () => {
  // The wider search made for the model follows "bright" to light and a
  // signature to the contract. Followed from every "light" and every "sign",
  // those took the places of the passages that answer.
  const countertops = await answerFor(asked("Do light countertops stain?"));
  assert.ok(countertops.given.includes("kitchen-countertops"), countertops.given.join(", "));
  const signs = await answerFor(asked("What are the signs of water in a basement?"));
  assert.equal(signs.given[0], "basement-moisture");
  assert.ok(!signs.given.includes("renovation-contract"), signs.given.join(", "));
});

test("a guide's summary is read with it, since a summary sometimes holds the answer", async () => {
  const cost = await answerFor(asked("What's the most expensive part of a restaurant build?"));
  assert.match(cost.excerpts, /\[Guide: Commercial kitchen ventilation basics \/ In short\]\nThe exhaust system is often the single largest cost in a restaurant build/);
});

test("a phrase in another sense does not bring, or link, the guide named after it", async () => {
  const radon = await answerFor(asked("Can radon build up in a finished basement?"));
  assert.ok(!radon.given.includes("addition-up-or-out"), radon.given.join(", "));
  assert.deepEqual(radon.linked, ["basement-radon"]);
  const neighbour = await answerFor(asked("What if my neighbour does not agree with my addition?"));
  assert.deepEqual(neighbour.linked, ["addition-neighbours"]);
});

test("a second guide is linked only when it holds about as much of the question as the first", async () => {
  // Both guides say "open"; only one is about opening a cafe.
  const cafe = await answerFor(asked("What do I need before opening a coffee shop?"));
  assert.deepEqual(cafe.linked, ["cafe-before-opening"]);
  const wall = await answerFor(asked("Do I need a permit to take out a wall?"));
  assert.deepEqual(wall.linked, ["permit-timeline"]);
  // Two guides that both bear on the question are both linked.
  const island = await answerFor(asked("how much walking room around an island"));
  assert.deepEqual(island.linked, ["kitchen-island-size", "kitchen-layout"]);
  // Not a guide about another room, however many words it shares.
  const storage = await answerFor(asked("How do I get more storage in a small kitchen?"));
  assert.deepEqual(storage.linked, ["kitchen-storage"]);
  const floors = await answerFor(asked("What flooring is good for a basement?"));
  assert.deepEqual(floors.linked, ["basement-insulation-floors"]);
});

test("a follow-up brings the guide for what it asks about what came before", async () => {
  const found = await excerptsFor([
    { role: "user", content: "Do I need a permit to take out the wall between my kitchen and dining room?" },
    { role: "assistant", content: "In Ontario you generally need a building permit for structural changes." },
    { role: "user", content: "and how long would that take?" },
  ]);
  assert.ok(found.includes("permit-timeline"), found.join(", "));
});
