// The assistant's conversation: one for as long as the app is open, whichever screen
// shows it, or none. It works as the website's chat panel does (src/assistant.js there):
// the replies to questions are written by a language model in the assistant service, which
// reads the site's own guides; and whenever the service cannot answer, the reply is put
// together here from the guides by the website's own engine.
//
// The questions of a request and the answers to them never leave the phone. So while one of
// them is open only a text that ends with a question mark is sent to the service. Whatever
// else is said then is `local`, also what the phone cannot read as an answer: it gets the
// phone's own reply, or the question again, and does not go along later either.
//
// It knows neither React nor the phone, so that Node tests can run it.
import { texts } from "./app-copy.js";
import { Problem, restFor } from "./assistant-service.js";
import { labelIn } from "./format.js";
import { helpItems } from "./help-answers.js";
import { createStore } from "./stores/store.js";
import { ASSISTANT_SERVICE } from "./web/assistant-config.js";
import { conversationFor, createEngine, tidyReply } from "./web/assistant.js";
import { copy as webCopy } from "./web/content.js";
import { cityFsas, parsePostal, serviceKeys } from "./web/data.js";
import { guides } from "./web/guides.js";

// A few answers speak of the browser; in the app they speak of the app, and
// the Help answers are those of the app's Help screen (see help-answers.js).
const copy = { ...webCopy, assistant: { ...webCopy.assistant, kept: texts.ask.kept }, help: { ...webCopy.help, items: helpItems } };
const text = copy.assistant;

// What a reply links to, by the website's names (see fromWebsite in
// nav/routes.js): "guide/<id>", "checklist/<type>", and so on.
const links = {
  how: (section = "") => `how/${section}`,
  search: (type = "") => `match/${type}`,
  guide: (id) => `guide/${id}`,
  checklist: (type) => `checklist/${type}`,
  help: () => "help",
  contact: () => "contact",
  review: () => "review",
  privacy: () => "privacy",
  pros: () => "pros",
};

const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links, places: Object.keys(cityFsas) });

// A question by its mark, that of a Chinese keyboard too.
const MARKED = /[?？]\s*$/;
// Whether one of the request's questions is open.
const isOpen = (flow) => Boolean(flow?.ask) && flow.ask !== "done";

// The conversation as it begins. `messages`: { from: "you" or "bot", text, local }, a reply
// also with its `links` and `choices` (suggestions), the `draft` of a request, and a `note`
// that says why the phone has answered. `busy` while a reply is on its way, and `writing` as
// much of it as has arrived. `input` is what stands in the field and has not been sent.
const anew = { messages: [{ from: "bot", text: text.intro, choices: text.starters.map((name) => [name, ""]) }], busy: false, writing: "", input: "" };

// `call(path, body, options)` is callService (assistant-service.js), `now()` the time, and
// `later(run, ms)` has something done so many ms later.
export function createAsk({ call, now, later }) {
  const store = createStore(anew);
  let flow = null; // the request being put together, with the question that is open as `ask`
  let turn = null; // the reply that is on its way. What comes for an earlier one is dropped
  let quietUntil = 0; // no calls to the service before this time
  let told = false; // the person has been told why the phone answers

  const canCall = () => Boolean(ASSISTANT_SERVICE) && now() >= quietUntil;
  const sent = () => conversationFor(store.get().messages, text.starters);

  // After a failure the service is left alone for a while, and the replies come
  // from the phone (see restFor).
  function rest(code) {
    quietUntil = now() + restFor(code);
  }

  function finish(mine, next, reply) {
    if (mine !== turn) return;
    turn = null;
    // A request that was taken into its form while this was on its way is over. One that still
    // asks for something goes on: its question stands under this reply.
    flow = mine.filled && next?.ask === "done" ? null : next;
    // A step of the request, or the request itself: not part of what a model is told later.
    const local = reply.topic !== "model" && Boolean(flow?.ask || reply.draft);
    store.set((held) => ({ ...held, messages: [...held.messages, { from: "bot", ...reply, local }], busy: false, writing: "" }));
  }

  // The phone's own reply, where a model should have answered. It says why, once, so that
  // the person knows why the answers have changed. It must not claim an answer came from
  // the guides when they had none.
  function instead(mine, step) {
    if (mine !== turn) return;
    const quoted = /^(guide|help):/.test(step.reply.topic || "");
    const note = told ? "" : quoted ? text.offline : text.offlineNone;
    told = true;
    finish(mine, step.flow, { ...step.reply, note });
  }

  // Asks the model. `step` is what the phone would have replied: it is used if
  // the model cannot be reached, and says what follows the model's answer.
  async function answerWithModel(mine, step) {
    try {
      let result;
      try {
        result = await call("/chat", { messages: sent() }, {
          patience: 15000,
          onText: (soFar) => mine === turn && store.set((held) => ({ ...held, writing: tidyReply(soFar) })),
          register: (stop) => (mine.stop = stop),
        });
      } catch (error) {
        // Cut off part-way: what arrived is kept if it reads as an answer, up to its last full sentence.
        const whole = tidyReply(error?.written || "").match(/^[\s\S]*[.!?](?=\s|$)/)?.[0] || "";
        if (whole.length < 80) throw error;
        result = { header: () => "", written: whole };
      }
      if (mine !== turn) return;
      const answer = tidyReply(result.written);
      if (!answer) throw new Problem("empty");
      told = false;
      const reading = result
        .header("x-assistant-sources")
        .split(",")
        .filter(Boolean)
        .map((id) => guides.find((guide) => guide.id === id))
        .filter(Boolean)
        .map((guide) => [text.readGuide(guide.title), links.guide(guide.id)]);
      const { after, choices, links: own = [] } = step.ask;
      const below = own.length ? own : reading;
      // The model may speak of "Get matched" as a button that the page has. Here it stands under the answer.
      const toMatch = /\bget matched\b/i.test(answer) && !below.some(([, target]) => target.startsWith(links.search()));
      const drafted = store.get().messages.some((message) => message.draft);
      finish(mine, step.flow, {
        topic: "model",
        said: answer,
        text: after ? `${answer}\n\n${after}` : answer,
        links: toMatch ? [...below, [copy.nav.match, links.search()]] : below,
        choices: after ? choices || [] : drafted ? [] : [[text.starters[0], "start"]],
      });
    } catch (error) {
      if (mine !== turn) return;
      rest(error?.code);
      instead(mine, step);
    }
  }

  // What the person has already said about the project is read out of the
  // conversation, so the questions that follow are only the ones still open.
  async function draftWithModel(mine, step) {
    let { flow: next, reply } = step;
    try {
      const response = await call("/draft", { messages: sent() }, { patience: 12000, register: (stop) => (mine.stop = stop) });
      const found = JSON.parse(response.body);
      const known = { ...step.flow };
      const noted = [];
      if (!known.service && serviceKeys.includes(found?.service)) {
        known.service = found.service;
        noted.push(copy.services[found.service].toLowerCase());
      }
      const postal = typeof found?.postal === "string" && found.postal ? parsePostal(found.postal) : null;
      if (known.postal === undefined && postal?.fsa) {
        known.postal = postal.value;
        noted.push(text.notedPostal(postal.value));
      }
      const timeline = labelIn(copy.match.timelines, found?.timeline);
      if (!known.timeline && timeline) {
        known.timeline = found.timeline;
        noted.push(text.notedTimeline(timeline));
      }
      const budget = found?.budget ? labelIn(copy.match.budgets, found.budget) : "";
      if (known.budget === undefined && budget) {
        known.budget = found.budget;
        noted.push(text.notedBudget(budget));
      }
      const description = typeof found?.description === "string" ? found.description.replace(/\s+/g, " ").trim().slice(0, 700) : "";
      if ((!known.description || known.description.length < 25) && description.length >= 25) {
        known.description = description;
        noted.push(text.notedDescription);
      }
      if (noted.length) {
        const open = engine.nextStep({ ...known, ask: undefined });
        next = open.flow;
        reply = { ...open.reply, text: open.reply.draft ? text.draftFromTalk : `${text.noted(noted)}\n\n${open.reply.text}` };
      }
    } catch (error) {
      if (mine === turn) rest(error?.code);
    }
    finish(mine, next, reply);
  }

  // Says something, as the person. `choice` is the value of a suggestion that was pressed.
  // While a reply is on its way nothing else is taken.
  function say(message, choice = "") {
    const said = message.trim();
    if (turn || !said) return;
    const open = isOpen(flow);
    // (The engine knows a question by the mark of a Latin keyboard only.)
    const step = engine.reply(said.replace(/？$/, "?"), { flow, choice });
    const asks = Boolean(step.ask) && (!open || MARKED.test(said));
    const mine = (turn = {});
    store.set(({ messages, input }) => ({
      messages: [...messages, { from: "you", text: said, local: open && !asks }],
      busy: true,
      writing: "",
      // A suggestion that was pressed leaves what is being typed alone.
      input: input.trim() === said ? "" : input,
    }));
    if (asks && canCall()) {
      answerWithModel(mine, step);
      return;
    }
    // A request has just been started: see what the conversation already holds of it, if
    // enough has been said that may be sent. "Start over" means what it says.
    const starting = !open && isOpen(step.flow) && choice !== "restart";
    const before = store.get().messages.filter((item) => item.from === "you" && !item.local && !text.starters.includes(item.text));
    if (starting && before.reduce((sum, item) => sum + item.text.length, 0) >= 60 && canCall()) {
      draftWithModel(mine, step);
      return;
    }
    // A short pause so the reply does not appear before the question has been read.
    later(() => (asks ? instead(mine, step) : finish(mine, step.flow, step.reply)), 550);
  }

  return {
    store,
    say,
    // A suggestion was pressed, [its words, its value]. "start" stands for the offer to begin
    // a request, which does nothing while one is under way.
    choose(name, value) {
      if (value !== "start") say(name, value);
      else if (!isOpen(flow)) say(text.starters[0]);
    },
    setInput: (input) => store.set((held) => ({ ...held, input })),
    // Whether the person has said anything yet, or typed it: whether `clear` takes something.
    begun: () => store.get().messages.length > 1 || Boolean(store.get().input.trim()),
    // The request that was put together here is in its form by now. That is said once, also
    // where the button was pressed twice.
    filledIn() {
      flow = null;
      if (turn) turn.filled = true;
      store.set((held) => (held.messages.at(-1).text === text.filled ? held : { ...held, messages: [...held.messages, { from: "bot", text: text.filled }] }));
    },
    // The next person begins a new one, and nothing that is on its way comes into it. (The
    // service goes on resting, if it does.)
    clear() {
      const { stop } = turn || {};
      turn = null;
      flow = null;
      told = false;
      store.set(anew);
      stop?.();
    },
  };
}

// The start of a reply, as VoiceOver and TalkBack say it when it arrives: at
// most its first 200 characters, ended at a whole word, without the dashes
// that start its list items. The rest is read in the conversation.
export function spokenStart(value) {
  const words = String(value || "").replace(/^\s*-\s+/gm, "").replace(/\s+/g, " ").trim();
  if (words.length <= 200) return words;
  const cut = words.slice(0, 200);
  const end = cut.lastIndexOf(" ");
  return end > 0 ? cut.slice(0, end) : cut;
}
