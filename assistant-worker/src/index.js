// The TopBuilder assistant service: a Cloudflare Worker.
//
// The page sends the conversation. The Worker picks the passages of the site's
// own guides and help answers that bear on the question, tells a model on
// Workers AI to answer only from them, and passes the model's reply back as it
// is written. A second route turns a conversation into the fields of a request.
//
// Nothing is stored, and the text of a conversation is never logged.
//
//   POST /chat   { messages: [{ role, content }], service? }  -> text/event-stream
//   POST /draft  { messages: [{ role, content }] }            -> { service, postal, timeline, budget, description }
//   GET  /health                                               -> { ok, guides, models }

import { guides } from "../../src/guides.js";
import { copy } from "../../src/content.js";
import { serviceKeys } from "../../src/data.js";
import { createIndex, detectType, fits, isAddressed, otherNames, placeWords, search, subject, withoutYesNo } from "../../src/retrieval.js";
import { chatPrompt, draftPrompt, draftSchema } from "./prompt.js";

const DEFAULT_MODELS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/zai-org/glm-4.7-flash", "@cf/ibm-granite/granite-4.0-h-micro"];
const DEFAULT_ORIGINS = ["https://topbuilderhome.com", "https://www.topbuilderhome.com"];

// What one request may carry. The page's own input allows 600 characters a message.
const LIMITS = { body: 16000, messages: 12, characters: 800, total: 6000 };

const help = copy.help.items;
const index = createIndex({ guides, help });

// What is always true of TopBuilder, whatever the question: without it the
// model has nothing to say when a visitor asks how the site itself works and
// the search finds only guide passages. An answer's opening "Yes." or "No."
// is left out: the model repeated it to a question worded the other way round.
const facts = ["what", "how", "cost", "choose", "area", "reviewsHow"].map((key) => `- ${help[key][0]} ${withoutYesNo(help[key][1])}`).join("\n");

// The passages that match a search well enough to be worth reading. One that
// matches less than half as well as the best is left out; it costs as much to
// read as a good one and adds little.
function reading(passages) {
  const best = passages[0]?.score || 0;
  return passages.filter((passage) => passage.score >= best * 0.5).slice(0, 4);
}

const sameAs = (passage) => `${passage.kind}:${passage.id}:${passage.position}`;

// What the model is given to read for one question: four passages, and the
// rest of the guide that matched best.
//
// - The visitor's own words come first: the two best matches for them always
//   keep their places.
// - The next places go to the best of a wider search, which also follows the
//   question's wording to the guides' ("fogs up" to moisture, "move out" to
//   living at home). That search finds a guide worded differently from the
//   question, and it must not push out a passage that matches what was
//   actually asked. Places still free go to the remaining matches for the
//   visitor's own words.
// - A search finds the right guide more often than the right section of it:
//   "Should the fan vent up or out?" matches the sections on sizing and on
//   running time, and the answer is in the one on ducting. So one guide is
//   read whole, as far as six passages go: the one whose passages among the
//   four match best taken together. Every guide's summary goes with its
//   first section (see chatPrompt).
function passagesFor(question, options) {
  const own = reading(search(index, question, options));
  const wider = reading(search(index, question, { ...options, wide: true }));
  const picked = new Map();
  const take = (passage, most) => {
    if (picked.size < most && !picked.has(sameAs(passage))) picked.set(sameAs(passage), passage);
  };
  [...own.slice(0, 2), ...wider, ...own].forEach((passage) => take(passage, 4));
  // The guide whose passages among the four match best taken together; the earliest of them when two match alike.
  const chosen = [...picked.values()].filter((passage) => passage.kind === "guide");
  const share = (passage) => chosen.filter((other) => other.id === passage.id).reduce((sum, other) => sum + other.score, 0);
  const first = chosen.reduce((best, passage) => (best && share(best) >= share(passage) ? best : passage), null);
  if (!first) return { passages: [...picked.values()], found: [...picked.values()] };
  index.passages.filter((passage) => passage.kind === "guide" && passage.id === first.id).forEach((passage) => take(passage, 6));
  // To read, the guide that is given whole comes first, in its own order, and
  // the others follow. `found` keeps the order of the search, best first: the
  // guides linked under the answer are chosen in that order.
  const found = [...picked.values()];
  const ofFirst = found.filter((passage) => passage.kind === "guide" && passage.id === first.id).sort((a, b) => a.position - b.position);
  return { passages: [...ofFirst, ...found.filter((passage) => !ofFirst.includes(passage))], found };
}

const summaries = new Map(guides.map((guide) => [guide.id, guide.summary]));

const timelines = copy.match.timelines.map(([value]) => value);
const budgets = copy.match.budgets.map(([value]) => value).filter(Boolean);

class Problem extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const list = (value, fallback) => {
  const items = String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length ? items : fallback;
};

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers },
  });
}

function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-expose-headers": "x-assistant-sources, x-assistant-model",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

// Reads the body up to its limit and no further: a caller that sends no
// length, or a wrong one, does not get megabytes read on its behalf.
async function readText(request) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
    if (raw.length > LIMITS.body) {
      await reader.cancel().catch(() => {});
      throw new Problem(413, "too_large");
    }
  }
  return raw + decoder.decode();
}

async function readBody(request) {
  if (Number(request.headers.get("content-length") || 0) > LIMITS.body) throw new Problem(413, "too_large");
  const raw = await readText(request);
  try {
    const body = JSON.parse(raw);
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    // Falls through to the same answer as any other malformed body.
  }
  throw new Problem(400, "bad_request");
}

// Keeps only what a conversation can contain: turns by the visitor and the
// assistant, as plain text, within the limits. The last turn must be the visitor's.
function readMessages(body) {
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > LIMITS.messages) throw new Problem(400, "bad_request");
  let total = 0;
  const messages = body.messages.map((message) => {
    const role = message?.role;
    const content = typeof message?.content === "string" ? message.content.trim() : "";
    if ((role !== "user" && role !== "assistant") || !content || content.length > LIMITS.characters) throw new Problem(400, "bad_request");
    total += content.length;
    return { role, content };
  });
  if (total > LIMITS.total || messages[messages.length - 1].role !== "user") throw new Problem(400, "bad_request");
  // A conversation starts with the visitor and takes turns. Anything else is
  // not what the page sends: it would let a caller put words in the assistant's mouth.
  if (messages[0].role !== "user" || messages.some((message, at) => at > 0 && message.role === messages[at - 1].role)) throw new Problem(400, "bad_request");
  return messages;
}

// Models of the newer generation take the same parameters as OpenAI's chat
// API; the older ones take Cloudflare's own. Reasoning is switched off: the
// answers are short and it would spend the daily allowance.
const olderStyle = (model) => /granite|llama|mistral/.test(model);

function modelInputs(model, messages, { maxTokens, stream = false, schema = null }) {
  if (olderStyle(model)) {
    return { messages, stream, max_tokens: maxTokens, temperature: 0.3, ...(schema ? { response_format: { type: "json_schema", json_schema: schema } } : {}) };
  }
  return {
    messages,
    stream,
    max_completion_tokens: maxTokens,
    temperature: 0.3,
    chat_template_kwargs: { enable_thinking: false },
    ...(schema ? { response_format: { type: "json_schema", json_schema: { name: "request", strict: true, schema } } } : {}),
  };
}

// If the Cloudflare account routes model calls through an AI Gateway, the
// gateway would keep a log of prompts and replies by default. This asks it not to.
const QUIET = { extraHeaders: { "cf-aig-collect-log": "false" } };

// Why a model call failed: the day's free allowance is used up ("quota"), or
// this model cannot answer now or any more ("next": try the following one).
function failure(error) {
  return /\b3036\b/.test(`${error?.message || error}`) ? "quota" : "next";
}

// How long a model may take to begin a streamed answer before the next one is
// asked, in milliseconds: the first model, then the second. The last model is
// waited for. Gemma mostly begins within two seconds, but now and then takes
// ten or fifty, and the page gives up after fifteen and answers from the
// guides itself. MODEL_PATIENCE changes the two numbers.
const DEFAULT_PATIENCE = [6000, 5000];

const SLOW = Symbol("slow");

/** `promise`, or SLOW if it has not settled within `ms` (0 or none: wait as long as it takes). */
async function within(ms, promise) {
  if (!(ms > 0)) return promise;
  let timer;
  const waited = new Promise((resolve) => {
    timer = setTimeout(() => resolve(SLOW), ms);
  });
  try {
    return await Promise.race([promise, waited]);
  } finally {
    clearTimeout(timer);
  }
}

async function runModel(env, messages, options) {
  const models = list(env.MODELS, DEFAULT_MODELS);
  // An answer is streamed and only has to begin in time. A request is drafted
  // in one piece, which takes as long as writing it: that is not hurried.
  const patience = options.stream ? list(env.MODEL_PATIENCE, DEFAULT_PATIENCE).map(Number) : [];
  for (const [place, model] of models.entries()) {
    try {
      const call = env.AI.run(model, modelInputs(model, messages, options), QUIET);
      const result = await within(place < models.length - 1 ? patience[place] : 0, call);
      if (result === SLOW) {
        // What it sends later is not read.
        call.then(
          (stream) => stream?.cancel?.(),
          () => {},
        );
        console.warn(`assistant: ${model} was slow to begin and was passed over`);
        continue;
      }
      return { result, model };
    } catch (error) {
      const kind = failure(error);
      // The reason and the model are worth knowing; what was asked is not recorded.
      console.warn(`assistant: ${model} failed (${kind}): ${String(error?.message || error).slice(0, 160)}`);
      if (kind === "quota") throw new Problem(429, "quota");
    }
  }
  throw new Problem(503, "unavailable");
}

// The text of a finished (not streamed) reply, whichever shape the model uses.
function replyText(result) {
  const value = result?.choices?.[0]?.message?.content ?? result?.response ?? "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

async function chat(body, env, cors) {
  const messages = readMessages(body);
  const asked = messages.filter((message) => message.role === "user").map((message) => message.content);
  const question = asked[asked.length - 1];
  // A follow-up only makes sense with the question before it: a short one
  // ("and for a condo?"), one that points back ("how long would that take?"),
  // or one that no longer names the room.
  const before = asked[asked.length - 2] || "";
  // A follow-up only makes sense with the question before it when it has no
  // subject of its own ("and how long would that take?"), points back at it
  // ("what about that wall?"), or opens the way such a question does. A new
  // question, however short, is searched on its own: the last one's passages
  // would only get in the way.
  const own = subject(question).filter((word) => !placeWords.has(word));
  const leans = Boolean(before) && (!own.length || /^(and|but|so|also|what about|how about|then)\b/i.test(question.trim()) || /\b(that|this|those|them|these)\b/i.test(question) || question.trim().length < 25);
  const context = leans ? before : "";
  const service = serviceKeys.includes(body.service) ? body.service : detectType(question) || detectType(context);
  const { passages, found } = passagesFor(question, { type: service, limit: 6, context });

  const { result, model } = await runModel(env, [{ role: "system", content: chatPrompt(passages, facts, summaries) }, ...messages.slice(-7)], { maxTokens: 280, stream: true });

  // The guides the page should link to: those with a passage that answers the
  // question. The rest is background reading for the model, not a recommendation.
  // A follow-up that leans on the question before it is answered from the best
  // passage found for the two together, if that passage speaks of what is now asked.
  const about = subject(question);
  const answers = (passage) => fits(index, passage, about, { type: service, addressed: isAddressed(question), query: question, link: true });
  const carried = leans && own.length ? found.find((passage) => passage.kind === "guide" && own.every((word) => passage.body.has(word))) : null;
  const strong = found.filter((passage) => passage.kind === "guide" && (passage === carried || answers(passage)));
  // Two guides at most, in the order the search found them. The second is
  // dropped when it holds much less of what was asked than the first: of the
  // question's words, the ones a passage holds, each counted by how telling
  // it is. "What do I need before opening a coffee shop?" finds "cafe" and
  // "open" in the guide on opening a cafe, and only "open" in the one on
  // renovating while a business stays open.
  const holds = (passage) => about.filter((word) => [word, ...otherNames(word)].some((name) => passage.body.has(name) || passage.head.has(name) || passage.topic.has(name))).reduce((sum, word) => sum + index.weight(word), 0);
  const held = new Map();
  strong.forEach((passage) => held.set(passage.id, Math.max(held.get(passage.id) || 0, passage === carried ? Infinity : holds(passage))));
  const [first, second] = [...held.keys()];
  // A question about one room is not sent to a guide about another for a
  // second opinion: "storage in a small kitchen" shares two words with the
  // guide on small bathrooms.
  const roomOf = new Map(guides.map((guide) => [guide.id, guide.category]));
  const sameRoom = (id) => !service || [service, "home"].includes(roomOf.get(id));
  const sources = [first, second].filter((id, place) => id && (place === 0 || (held.get(second) >= held.get(first) * 0.6 && sameRoom(id))));
  return new Response(result, {
    headers: {
      ...cors,
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-assistant-sources": sources.join(","),
      "x-assistant-model": model,
    },
  });
}

// Only values the request form itself accepts leave this function.
export function tidyDraft(value) {
  const text = (item) => (typeof item === "string" ? item.trim() : "");
  const postal = text(value?.postal)
    .toUpperCase()
    .match(/[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z](\s?\d[ABCEGHJ-NPRSTV-Z]\d)?/);
  return {
    service: serviceKeys.includes(text(value?.service)) ? text(value.service) : "",
    postal: postal ? postal[0].replace(/^(...)\s?(...)$/, "$1 $2") : "",
    timeline: timelines.includes(text(value?.timeline)) ? text(value.timeline) : "",
    budget: budgets.includes(text(value?.budget)) ? text(value.budget) : "",
    description: text(value?.description).replace(/\s+/g, " ").slice(0, 700),
  };
}

async function draft(body, env, cors) {
  const messages = readMessages(body);
  const said = messages.map((message) => `${message.role === "user" ? "Visitor" : "Assistant"}: ${message.content}`).join("\n");
  const prompt = [
    {
      role: "system",
      content: draftPrompt({
        services: copy.services,
        timelines: copy.match.timelines,
        budgets: copy.match.budgets.filter(([value]) => value),
        today: new Date().toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Toronto" }),
      }),
    },
    { role: "user", content: `CONVERSATION:\n${said}\n\nReturn the JSON object now.` },
  ];
  const { result } = await runModel(env, prompt, { maxTokens: 320, schema: draftSchema({ services: serviceKeys, timelines, budgets }) });
  const text = replyText(result);
  // Some models wrap the object in a sentence or a code fence; take the object itself.
  const found = text.match(/\{[\s\S]*\}/);
  let parsed = null;
  try {
    parsed = JSON.parse(found ? found[0] : text);
  } catch {
    throw new Problem(422, "no_draft");
  }
  return json(tidyDraft(parsed), 200, cors);
}

// The TopBuilder mobile app names itself in a header of its own. A browser
// always sends an Origin with such a call, so this lets in the app and no
// other web page; like the Origin check, it keeps out pages, not determined
// scripts, which the per-visitor limit is for. APP_CLIENTS lists the names
// accepted ("none" accepts none).
const DEFAULT_APP_CLIENTS = ["topbuilder-mobile"];

function fromApp(request, env) {
  if (request.headers.get("origin")) return false;
  const name = request.headers.get("x-topbuilder-app") || "";
  return Boolean(name) && list(env.APP_CLIENTS, DEFAULT_APP_CLIENTS).includes(name);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin") || "";
    const allowed = list(env.ALLOWED_ORIGINS, DEFAULT_ORIGINS).includes(origin) || fromApp(request, env);
    const cors = allowed && origin ? corsHeaders(origin) : {};

    if (request.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    if (request.method === "GET" && url.pathname === "/health") return json({ ok: true, guides: guides.length, models: list(env.MODELS, DEFAULT_MODELS) }, 200, cors);
    if (request.method !== "POST" || (url.pathname !== "/chat" && url.pathname !== "/draft")) return json({ error: "not_found" }, 404, cors);
    if (!allowed) return json({ error: "forbidden" }, 403);

    try {
      if (env.CHAT_LIMIT) {
        const { success } = await env.CHAT_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" });
        if (!success) return json({ error: "rate_limited" }, 429, { ...cors, "retry-after": "60" });
      }
      const body = await readBody(request);
      return url.pathname === "/chat" ? await chat(body, env, cors) : await draft(body, env, cors);
    } catch (error) {
      if (error instanceof Problem) return json({ error: error.code }, error.status, cors);
      console.error(`assistant: unexpected failure: ${String(error?.message || error).slice(0, 160)}`);
      return json({ error: "unavailable" }, 503, cors);
    }
  },
};
