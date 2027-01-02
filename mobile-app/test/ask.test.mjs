// The assistant's conversation (src/ask.js): what of it leaves the phone, what the
// answers become, and that it goes on without a screen. The test plays the service:
// `call` gets just what callService would send, and answers when the test has it
// answer. Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { texts } from "../src/app-copy.js";
import { createAsk, spokenStart } from "../src/ask.js";
import { Problem } from "../src/assistant-service.js";
import { copy } from "../src/web/content.js";
import { guides } from "../src/web/guides.js";

const text = copy.assistant;
const PAUSE = 550; // before the phone itself answers, in ms
const titleOf = (id) => guides.find((guide) => guide.id === id).title;
const readPermits = [text.readGuide(titleOf("permit-timeline")), "guide/permit-timeline"];
const permits = "Do I need a permit for this?";
// What the guides on the phone say to that.
const fromPermits = text.fromGuide(titleOf("permit-timeline"));

// A choice for each of the request's questions but the last, in their order, as pressed.
const choices = { service: ["Kitchen", "kitchen"], postal: [text.skip, "skip"], timeline: ["As soon as possible", "asap"], budget: ["Not sure yet", "none"] };
// And how each question is asked.
const questions = { service: text.askType, postal: text.askPostal, timeline: text.askTimeline, budget: text.askBudget, description: text.askDescription("kitchen") };

// A conversation, with its clock in the hand of the test. `calls` are those that the
// service would have got, each with its `path`, the `body` as it is sent and its
// `patience`, and with what can come of it: some more of the answer is there (`writes`), it
// is there whole with the guides it rests on (`answers`), the fields of a request were
// found (`finds`), or it fails, with what had arrived (`fails`).
function onPhone() {
  const calls = [];
  const due = [];
  let time = 1e12;
  const call = (path, body, { patience, onText, register }) =>
    new Promise((resolve, reject) => {
      const then = (does) => async (...given) => {
        does(...given);
        await new Promise(setImmediate);
      };
      const made = {
        path,
        body: JSON.parse(JSON.stringify(body)),
        patience,
        stopped: false,
        writes: onText,
        answers: then((written, sources = []) => resolve({ header: (name) => (name === "x-assistant-sources" ? sources.join(",") : ""), body: "", written })),
        finds: then((draft) => resolve({ header: () => "", body: JSON.stringify(draft), written: "" })),
        fails: then((code, written) => reject(new Problem(code, written))),
      };
      register(() => (made.stopped = true));
      calls.push(made);
    });
  const ask = createAsk({ call, now: () => time, later: (run, ms) => due.push({ run, at: time + ms }) });
  const phone = {
    ...ask,
    calls,
    now: ask.store.get,
    last: () => ask.store.get().messages.at(-1),
    // So much time passes, and what was to come by then has come.
    pass(ms) {
      time += ms;
      for (const one of due.splice(0)) {
        if (one.at <= time) one.run();
        else due.push(one);
      }
    },
    // Said or pressed, and answered by the phone itself after its pause.
    says(...said) {
      ask.say(...said);
      phone.pass(PAUSE);
    },
    presses(...choice) {
      ask.choose(...choice);
      phone.pass(PAUSE);
    },
    // A request is begun, and its questions are answered by presses up to the one named.
    requestUpTo(question) {
      phone.presses(text.starters[0], "");
      for (const [name, choice] of Object.entries(choices)) {
        assert.equal(phone.last().text, questions[name]);
        if (name === question) return;
        phone.presses(...choice);
      }
      assert.equal(phone.last().text, questions.description);
    },
    // Everything that has left the phone, as it was sent.
    sent: () => JSON.stringify(calls.map(({ body }) => body)),
  };
  return phone;
}

const user = (content) => ({ role: "user", content });
const assistant = (content) => ({ role: "assistant", content });

// ------------------------------------------------------ what leaves the phone

test("a question is sent with the conversation and nothing else", async () => {
  const phone = onPhone();
  assert.deepEqual(phone.now(), { messages: [{ from: "bot", text: text.intro, choices: text.starters.map((name) => [name, ""]) }], busy: false, writing: "", input: "" });
  phone.say("How long does a kitchen take?");
  assert.deepEqual([phone.now().busy, phone.calls.length], [true, 1]);
  assert.deepEqual([phone.calls[0].path, phone.calls[0].patience], ["/chat", 15000]);
  assert.deepEqual(phone.calls[0].body, { messages: [user("How long does a kitchen take?")] });
  await phone.calls[0].answers("Four to eight weeks.", ["permit-timeline"]);
  assert.deepEqual(phone.last(), { from: "bot", topic: "model", said: "Four to eight weeks.", text: "Four to eight weeks.", links: [readPermits], choices: [[text.starters[0], "start"]], local: false });
  assert.equal(phone.now().busy, false);

  // Nor does the type of a request that is under way go along, or that there is one.
  phone.requestUpTo("postal");
  phone.say(permits);
  assert.equal(phone.calls.length, 2);
  assert.deepEqual(Object.keys(phone.calls[1].body), ["messages"]);
  assert.deepEqual(phone.calls[1].body.messages, [user("How long does a kitchen take?"), assistant("Four to eight weeks."), user(permits)]);
  await phone.calls[1].answers("Mostly yes.");

  // Once the request is ready none of its questions is open any more: what is said then is sent, by itself.
  for (const question of ["postal", "timeline", "budget"]) phone.presses(...choices[question]);
  phone.says("New cabinets and a longer counter at 12 Elm Street");
  assert.ok(phone.last().draft);
  phone.say("Tell me more about counters made of stone");
  assert.deepEqual(Object.keys(phone.calls[2].body), ["messages"]);
  assert.deepEqual(phone.calls[2].body.messages.slice(-2), [assistant("Mostly yes."), user("Tell me more about counters made of stone")]);
  assert.doesNotMatch(phone.sent(), /Elm Street|cabinets/);
  // And there is one now: under an answer no other is offered.
  await phone.calls[2].answers("They last, and they are heavy.");
  assert.deepEqual(phone.last().choices, []);
});

test("what is said to an open question stays on the phone", async () => {
  const said = {
    service: ["It is the flat above our shop in Leaside", "Our old house on Pape Avenue needs all of it"],
    // (A mark in the middle makes no question of it, nor does one that something else ends.)
    postal: ["It is on Main Street in Markham near the station", "My house is on Birchmount Road in Scarborough", "Do you need the street as well? It is Elm Street, behind the school", 'The neighbours call it "the house with the well?"', "It is the one on Elm Street (the green one?)"],
    timeline: ["When our tenants have moved out of the basement"],
    budget: ["Whatever the bank lets us borrow against the house", "We have some savings from selling the old condo"],
    description: ["Do you know Elm Street? Nineteen is ours"],
  };
  for (const [question, sentences] of Object.entries(said)) {
    for (const sentence of sentences.flatMap((words) => [words, `${words}.`])) {
      const phone = onPhone();
      phone.requestUpTo(question);
      phone.say(sentence);
      assert.deepEqual([phone.now().busy, phone.now().messages.at(-1)], [true, { from: "you", text: sentence, local: true }]);
      phone.pass(PAUSE);
      assert.equal(phone.calls.length, 0, sentence);
      // The phone answers by itself, or asks again, and does not say that no model was there.
      assert.deepEqual([phone.now().busy, phone.last().from, phone.last().local, phone.last().note], [false, "bot", true, undefined], sentence);
      if (!["service", "description"].includes(question)) assert.ok(phone.last().choices.some(([name]) => name === choices[question][0]), `${sentence}: ${phone.last().text}`);

      // Neither does it go along later: with a question in between, with one after the
      // request, and when the next request looks for what has been said.
      phone.say(permits);
      await phone.calls[0].answers("You may need one for the walls, and for the pipes as well if they move.");
      if (phone.last().choices.some(([, value]) => value === "kitchen")) phone.presses(...choices.service);
      for (const name of ["postal", "timeline", "budget"]) if (phone.last().text.endsWith(questions[name])) phone.presses(...choices[name]);
      if (!phone.now().messages.some(({ draft }) => draft)) phone.says("Two rooms at the back become one of them");
      assert.ok(phone.now().messages.some(({ draft }) => draft), `the request is ready: ${phone.last().text}`);
      phone.filledIn();
      phone.say("How long does a permit take, as a rule, in a town like ours?");
      await phone.calls[1].answers("Two to eight weeks.");
      phone.choose(text.starters[0], "start");
      assert.deepEqual(phone.calls.map(({ path }) => path), ["/chat", "/chat", "/draft"]);
      for (const { body } of phone.calls) assert.deepEqual(Object.keys(body), ["messages"]);
      const gone = phone.now().messages.filter(({ local }) => local).map((message) => message.text);
      assert.ok(gone.includes(sentence));
      for (const words of gone) assert.ok(!phone.sent().includes(JSON.stringify(words).slice(1, -1)), `"${words}" has left the phone`);
      assert.ok(!phone.sent().includes("kitchen"), "the type");
    }
  }
});

test("a question with its mark is answered, then the open question is asked again", async () => {
  for (const [question, asked] of Object.entries(questions)) {
    for (const sentence of [permits, `${permits}  `, "Do I need a permit for this？", "我需要许可证吗？"]) {
      const phone = onPhone();
      phone.requestUpTo(question);
      const { choices: offered = [] } = phone.last();
      phone.say(sentence);
      assert.deepEqual(phone.calls.map(({ body }) => body), [{ messages: [user(sentence.trim())] }], `${question}: ${sentence}`);
      await phone.calls[0].answers("For most of it, yes.", ["permit-timeline"]);
      const { said, text: answer, links, choices: next, local } = phone.last();
      assert.deepEqual([said, answer], ["For most of it, yes.", `For most of it, yes.\n\n${text.backToRequest} ${asked}`]);
      assert.deepEqual([links, next, local], [[readPermits], offered, false]);
    }
  }
  // And the request goes on where it was.
  const phone = onPhone();
  phone.requestUpTo("postal");
  phone.say(permits);
  await phone.calls[0].answers("For most of it, yes.");
  phone.says("m4k 1a5");
  assert.equal(phone.last().text, text.askTimeline);
  assert.equal(phone.calls.length, 1);
});

test("a question without its mark is answered from the guides on the phone", () => {
  const phone = onPhone();
  phone.requestUpTo("postal");
  phone.says("Do I need a permit for this");
  assert.equal(phone.calls.length, 0);
  assert.deepEqual([phone.last().text.includes(fromPermits), phone.last().text.endsWith(`${text.backToRequest} ${text.askPostal}`), phone.last().note], [true, true, undefined]);
});

test("what was said before fills in the request's first answers", async () => {
  const phone = onPhone();
  // 59 characters, and the question that starts the request counts for nothing.
  phone.say("Our bath is from 1970, and the tub leaks. Should it all go?");
  await phone.calls[0].answers("Have a plumber look at the drain first.");
  phone.presses(text.starters[0], "start");
  assert.deepEqual([phone.calls.length, phone.last().text], [1, text.askType], "too little was said");
  phone.says("Cancel");
  phone.say("Why?");
  await phone.calls[1].answers("Because of the floor.");

  phone.choose(text.starters[0], "start");
  const draft = phone.calls[2];
  assert.deepEqual([draft.path, draft.patience], ["/draft", 12000]);
  assert.deepEqual(draft.body, {
    messages: [
      user("Our bath is from 1970, and the tub leaks. Should it all go?"),
      assistant(`Have a plumber look at the drain first. ${text.cancelled}`),
      user("Why?"),
      assistant("Because of the floor."),
      user(text.starters[0]),
    ],
  });
  await draft.finds({ service: "bathroom", postal: "", timeline: "asap", budget: "", description: "The tub leaks and the room is from 1970." });
  const noted = text.noted([copy.services.bathroom.toLowerCase(), text.notedTimeline("As soon as possible"), text.notedDescription]);
  assert.deepEqual([phone.last().text, phone.last().choices], [`${noted}\n\n${text.askPostal}`, [[text.skip, "skip"]]]);
  // Only what is still open is asked.
  phone.presses(...choices.postal);
  assert.equal(phone.last().text, text.askBudget);
  phone.presses(...choices.budget);
  assert.deepEqual(phone.last().draft, { service: "bathroom", postal: "", timeline: "asap", budget: "", description: "The tub leaks and the room is from 1970." });
  assert.equal(phone.calls.length, 3);

  // "Start over" means it, and what stayed on the phone is not counted.
  phone.presses(text.restart, "restart");
  assert.deepEqual([phone.calls.length, phone.last().text], [3, text.askType]);
  const other = onPhone();
  other.requestUpTo("postal");
  other.says("It is the third house behind the station, with the green door and the old tree");
  other.says("Cancel");
  other.presses(text.starters[0], "");
  assert.deepEqual([other.calls.length, other.last().text], [0, text.askType]);
});

test("what the service reads out of a conversation never takes the place of what was said", async () => {
  // Somebody asks about the kitchen they have just had done, then says what they want now.
  const phone = onPhone();
  phone.say("We have just had our kitchen done and it took five months, is that usual?");
  await phone.calls[0].answers("It is on the long side.");
  const wish = "I want to renovate my bathroom: a new shower in place of the tub, and better light.";
  phone.say(wish);
  assert.equal(phone.calls[1].path, "/draft");
  await phone.calls[1].finds({ service: "kitchen", postal: "m4k1a5", timeline: "3-6", budget: "25-75", description: "A kitchen that takes less than five months, with new cabinets." });
  assert.deepEqual([phone.last().text, phone.last().draft], [text.draftFromTalk, { service: "bathroom", postal: "M4K 1A5", timeline: "3-6", budget: "25-75", description: wish }]);
});

test("of what the service reads out only what the request can take is taken", async () => {
  const begun = async (found) => {
    const phone = onPhone();
    phone.say("The roof leaks above the room where the children sleep, what comes first?");
    await phone.calls[0].answers("Find out where the water comes in.");
    phone.choose(text.starters[0], "start");
    await phone.calls[1].finds(found);
    return phone;
  };
  // No type, no postal code, no start and no budget that the form has, and too little to go on:
  // all of it is asked. And nothing is wrong with the service, so it is not left alone.
  const phone = await begun({ service: "roof", postal: "Toronto", timeline: "sometime", budget: "a lot", description: "The roof leaks." });
  assert.equal(phone.last().text, text.askType);
  phone.say(permits);
  assert.equal(phone.calls.length, 3);
  // As much of a description as the service gives at most.
  const long = await begun({ service: "addition", postal: "M4K", timeline: "asap", budget: "25-75", description: "x".repeat(701) });
  assert.equal(long.last().draft.description, "x".repeat(700));
});

test("a request that is begun while the service rests is not looked up", async () => {
  const phone = onPhone();
  phone.say("Our kitchen is from 1970 and its cabinets fall apart, what would you do first?");
  await phone.calls[0].fails("quota");
  const begins = [
    [() => phone.presses(text.starters[0], "start"), text.askType],
    [() => phone.says("We want to redo our kitchen: new cabinets, a longer counter, better light."), text.askPostal],
  ];
  for (const [begin, asked] of begins) {
    begin();
    assert.deepEqual([phone.calls.length, phone.now().busy, phone.last().text], [1, false, asked]);
    phone.says("Cancel");
  }
  phone.pass(30 * 60000);
  phone.choose(text.starters[0], "start");
  assert.equal(phone.calls.length, 2);
});

test("a request for which nothing could be looked up asks all its questions", async () => {
  for (const ends of [(call) => call.fails("unavailable"), (call) => call.finds({}), (call) => call.finds(null)]) {
    const phone = onPhone();
    phone.say("We want to redo our kitchen: new cabinets, a longer counter, better light.");
    assert.deepEqual(phone.calls.map(({ path, body }) => [path, Object.keys(body)]), [["/draft", ["messages"]]]);
    await ends(phone.calls[0]);
    assert.deepEqual([phone.last().text, phone.now().busy], [text.askPostal, false]);
  }
});

// -------------------------------------------------- what an answer becomes

test("an answer that mentions Get matched has the link under it", async () => {
  const link = ["Get matched", "match/"];
  const answered = async (question, answer, sources, before = () => {}) => {
    const phone = onPhone();
    before(phone);
    phone.say(question);
    await phone.calls[0].answers(answer, sources);
    return phone.last().links;
  };
  assert.deepEqual(await answered("How do I find a contractor?", "Press Get matched and describe the job."), [link]);
  assert.deepEqual(await answered("How do I find a contractor?", "To get matched, describe the job.", ["permit-timeline"]), [readPermits, link]);
  assert.deepEqual(await answered("How do I find a contractor?", "Ask three of them for a written quote."), []);
  assert.deepEqual(await answered(permits, "Yes. Then use Get matched.", [], (phone) => phone.requestUpTo("budget")), [link]);
  // One leads there already.
  assert.deepEqual(await answered("Can you recommend a contractor?", "Not yet: press Get matched."), [link]);
  const ofType = await answered("Can you recommend a kitchen contractor?", "Not yet: press Get matched.");
  assert.deepEqual(ofType.map(([, target]) => target), ["match/kitchen"]);
});

test("an answer that rests on a guide newer than the app is shown, with the guides the app has", async () => {
  // The service reads the website's guides, and the app has those of its own release.
  const phone = onPhone();
  for (const [sources, links] of [[["a-guide-of-next-year", "permit-timeline"], [readPermits]], [["a-guide-of-next-year"], []]]) {
    phone.say("What does a heat pump do?");
    await phone.calls.at(-1).answers("It moves heat in place of making it.", sources);
    assert.deepEqual([phone.last().text, phone.last().links, phone.last().note], ["It moves heat in place of making it.", links, undefined]);
  }
  assert.equal(phone.calls.length, 2, "the service is not left alone for that");
});

test("a question about TopBuilder itself has the page about it below the answer", async () => {
  const phone = onPhone();
  phone.say("How do reviews work?");
  await phone.calls[0].answers("Both sides write one.", ["permit-timeline"]);
  assert.deepEqual(phone.last().links, [[copy.reviews.howLink, "how/reviews"]]);
  // And what becomes of the words typed here the phone says by itself, in the app's own words.
  phone.says("Is this conversation saved?");
  assert.deepEqual([phone.calls.length, phone.last().text], [1, texts.ask.kept]);
  assert.match(texts.ask.kept, /stay on your device/);
});

// ------------------------------------------- without a screen, and the next person

test("an answer goes on without the screen, and a cleared conversation drops it", async () => {
  const phone = onPhone();
  phone.setInput("Half a question");
  phone.say("How long does a kitchen take?");
  phone.calls[0].writes("Four to");
  assert.deepEqual([phone.now().busy, phone.now().writing], [true, "Four to"]);
  phone.calls[0].writes("Four to eight weeks.");
  assert.equal(phone.now().writing, "Four to eight weeks.");
  await phone.calls[0].answers("Four to eight weeks.");
  assert.deepEqual([phone.last().text, phone.now().busy, phone.now().writing, phone.now().input], ["Four to eight weeks.", false, "", "Half a question"]);

  // Cleared, it begins again, whatever was on its way: a question, the request's first
  // answers, the phone's own.
  const anew = onPhone().now();
  const ways = [
    async () => {
      phone.say("And a bathroom?");
      return () => phone.calls.at(-1).answers("Two to four weeks.");
    },
    async () => {
      phone.say("How long does a bathroom take, with a new tub and a new floor?");
      await phone.calls.at(-1).answers("Two to four weeks.");
      phone.choose(text.starters[0], "start");
      assert.equal(phone.calls.at(-1).path, "/draft");
      return () => phone.calls.at(-1).finds({ service: "bathroom", postal: "M4K" });
    },
    async () => {
      phone.presses(text.starters[0], "");
      phone.say("Kitchen", "kitchen");
      return () => phone.pass(PAUSE);
    },
  ];
  for (const begin of ways) {
    const comes = await begin();
    assert.equal(phone.now().busy, true);
    phone.setInput("Not sent");
    phone.clear();
    assert.deepEqual(phone.now(), anew);
    await comes();
    assert.deepEqual(phone.now(), anew, "what comes late is dropped");
  }
  assert.deepEqual(phone.calls.map(({ stopped }) => stopped), [false, true, false, true], "and what can be ended is");

  // No request is under way any more either, and the next answer is the next person's.
  phone.say("How long does an addition take?");
  const late = phone.calls.length - 1;
  phone.clear();
  phone.say("Do I need a permit for a deck?");
  phone.calls[late].writes("For the other");
  await phone.calls[late].answers("For the other person.");
  assert.deepEqual([phone.now().busy, phone.now().writing], [true, ""]);
  assert.deepEqual(phone.calls.at(-1).body.messages, [user("Do I need a permit for a deck?")]);
  await phone.calls.at(-1).answers("Above a certain height.");
  assert.deepEqual(phone.now().messages.slice(1).map((message) => message.text), ["Do I need a permit for a deck?", "Above a certain height."]);
});

test("a call that ends because a conversation is cleared says nothing about the service", async () => {
  const phone = onPhone();
  for (const said of ["How long does a bathroom take?", "We want to redo our kitchen: new cabinets, a longer counter, better light."]) {
    phone.say(said);
    phone.clear();
    await phone.calls.at(-1).fails("cancelled"); // as callService ends it
  }
  assert.deepEqual(phone.calls.map(({ path, stopped }) => [path, stopped]), [["/chat", true], ["/draft", true]]);
  phone.say(permits);
  assert.equal(phone.calls.length, 3, "the next person is answered by it");
});

test("one thing at a time, and what was typed stays until it is sent", async () => {
  const phone = onPhone();
  phone.setInput("  Do I need a permit?  ");
  // A suggestion is pressed meanwhile.
  phone.choose(text.starters[3], "");
  assert.equal(phone.now().input, "  Do I need a permit?  ");
  // While that is answered nothing else is asked.
  phone.say(phone.now().input);
  phone.choose(text.starters[1], "");
  assert.deepEqual([phone.calls.length, phone.now().messages.length, phone.now().input], [1, 2, "  Do I need a permit?  "]);
  await phone.calls[0].answers("Both sides write one.");
  phone.say(phone.now().input);
  assert.deepEqual([phone.calls.length, phone.now().input, phone.last().text], [2, "", "Do I need a permit?"]);
  await phone.calls[1].answers("Often.");
  phone.say("   ");
  assert.deepEqual([phone.calls.length, phone.now().busy], [2, false]);
});

test("a conversation has begun once something is said or typed, and not before", async () => {
  const phone = onPhone();
  assert.equal(phone.begun(), false);
  for (const [typed, begun] of [["  ", false], ["Do I", true], ["", false]]) {
    phone.setInput(typed);
    assert.equal(phone.begun(), begun, JSON.stringify(typed));
  }
  phone.say(permits);
  assert.equal(phone.begun(), true);
  await phone.calls[0].answers("Often.");
  assert.equal(phone.begun(), true);
  phone.clear();
  assert.equal(phone.begun(), false);
});

test("a filled-in form ends the request, and the conversation says so", async () => {
  const phone = onPhone();
  phone.requestUpTo("description");
  phone.says("New cabinets and a longer counter");
  assert.deepEqual(phone.last().draft, { service: "kitchen", postal: "", timeline: "asap", budget: "", description: "New cabinets and a longer counter." });
  phone.filledIn();
  assert.deepEqual([phone.last().text, phone.now().busy], [text.filled, false]);
  // What the phone answers from then on belongs to the conversation again.
  phone.say(permits);
  await phone.calls[0].fails("network");
  phone.pass(45000);
  phone.say("And how long does one take?");
  assert.ok(phone.calls[1].body.messages.some(({ role, content }) => role === "assistant" && content.includes(fromPermits)), phone.sent());
  await phone.calls[1].answers("Two to eight weeks.");
  // The offer to begin one starts a new one, unless one is under way.
  phone.presses(text.starters[0], "start");
  assert.equal(phone.last().text, text.askType);
  const { length } = phone.now().messages;
  phone.presses(text.starters[0], "start");
  assert.equal(phone.now().messages.length, length);
});

test("a form filled in while an answer is on its way ends the request too, and is spoken of once", async () => {
  const phone = onPhone();
  phone.requestUpTo("description");
  phone.says("New cabinets and a longer counter");
  phone.say("How long does a permit take?");
  phone.filledIn();
  phone.filledIn(); // the button was pressed twice
  assert.equal(phone.now().messages.filter((message) => message.text === text.filled).length, 1);
  await phone.calls[0].answers("Two to eight weeks.");
  // What the phone answers from then on belongs to the conversation again.
  phone.says("Thank you");
  assert.deepEqual([phone.last().text, phone.last().local], [text.welcome, false]);

  // A new request has been begun since, and the form is filled in from the one above: the
  // question that stands under the answer is open, and what is said to it stays on the phone.
  phone.requestUpTo("postal");
  phone.say(permits);
  phone.filledIn();
  await phone.calls[1].answers("Mostly yes.");
  assert.ok(phone.last().text.endsWith(text.askPostal), phone.last().text);
  phone.says("My house is on Birchmount Road in Scarborough");
  assert.deepEqual([phone.calls.length, phone.last().text], [2, text.postalRetry]);
});

// ------------------------------------------------- without the service

test("after a failure the phone answers, says why once, and rests", async () => {
  const phone = onPhone();
  phone.say("Do I need a permit to finish my basement?");
  await phone.calls[0].fails("rate_limited");
  assert.deepEqual([phone.last().note, phone.last().text.includes(text.fromGuide("")), phone.now().busy], [text.offline, false, false]);
  assert.match(phone.last().topic, /^guide:/);

  phone.pass(59999);
  phone.says("How do I compare contractor quotes?");
  assert.deepEqual([phone.calls.length, phone.last().note || ""], [1, ""], "59,999 ms later it still rests, and has said why");
  phone.pass(60001 - 59999 - PAUSE);
  assert.equal(phone.now().busy, false);
  phone.say("How do I compare contractor quotes?");
  assert.equal(phone.calls.length, 2);
  await phone.calls[1].fails("network");
  assert.equal(phone.last().note, "");

  // When an answer has come meanwhile, it is said again. It does not say that an answer is
  // from the guides if they had none.
  phone.pass(45000);
  phone.say("What is a shim?");
  await phone.calls[2].answers("A thin piece of wood.");
  phone.say("What is a zorbing gusset?");
  await phone.calls[3].fails("quota");
  assert.deepEqual([phone.last().text, phone.last().note], [text.noAnswer, text.offlineNone]);
  phone.pass(30 * 60000 - 1);
  phone.says("What is a zorbing gusset?");
  assert.equal(phone.calls.length, 4);
  phone.say("What is a zorbing gusset?");
  assert.equal(phone.calls.length, 5);
  // An empty answer is none.
  await phone.calls[4].answers("  \n ");
  assert.equal(phone.last().text, text.noAnswer);
});

test("who has not been told yet why the phone answers is told", async () => {
  // The request's first answers could not be looked up, which nobody is told of.
  const phone = onPhone();
  phone.say("We want to redo our kitchen: new cabinets, a longer counter, better light.");
  await phone.calls[0].fails("unavailable");
  assert.equal(phone.last().note, undefined);
  phone.says(permits);
  assert.deepEqual([phone.calls.length, phone.last().note], [1, text.offline]);
  phone.says(permits);
  assert.equal(phone.last().note, "");
  // The next person, while it still rests.
  phone.clear();
  phone.says("Do I need a permit to finish my basement?");
  assert.deepEqual([phone.calls.length, phone.last().note], [1, text.offline]);
});

test("a call cut off half way keeps whole sentences", async () => {
  const whole = "A permit takes two to eight weeks in most towns. Ask at the counter what the plan has to show.";
  const phone = onPhone();
  phone.say("How long does a permit take?");
  await phone.calls[0].fails("stalled", `${whole} If it comes back wi`);
  assert.deepEqual([phone.last().text, phone.last().topic, phone.last().note, phone.last().links], [whole, "model", undefined, []]);
  // That was an answer: nothing rests. So is one of 80 characters, and a shorter one is none.
  for (const [length, kept] of [[80, true], [79, false]]) {
    const sentence = `${"It takes two weeks".padEnd(length - 1, "x")}.`;
    phone.say("And for a deck?");
    await phone.calls.at(-1).fails("network", `${sentence} After th`);
    assert.deepEqual([phone.last().text === sentence, phone.last().topic === "model", Boolean(phone.last().note)], [kept, kept, !kept], `${length} characters`);
  }
  assert.equal(phone.calls.length, 3);
});

// --------------------------------------------------------- read aloud

test("an answer is announced by its beginning, in whole words", () => {
  assert.equal(spokenStart("Two things:\n- a permit\n- a plan"), "Two things: a permit a plan");
  const long = spokenStart(Array.from({ length: 80 }, (_, n) => `word${n}`).join(" "));
  assert.ok(long.length <= 200 && long.length > 190, String(long.length));
  assert.match(long, / word\d+$/);
  assert.equal(spokenStart(`${"x".repeat(250)}`), "x".repeat(200));
  assert.equal(spokenStart(undefined), "");
});
