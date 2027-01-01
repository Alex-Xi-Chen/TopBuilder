// A stand-in for the assistant service, for the app's checks. It is the
// service's own code (assistant-worker/) with the model replaced by the
// answers a check gives, so what it accepts, how it streams, its headers and
// its errors are the service's. It reaches neither the real service nor a
// model.
//
//   const standIn = await startStandIn({ port });  // without `port`, on a free one
//   standIn.received                               // [{ path, body }]: the calls it got, in order
//   standIn.next("/chat", answer)                  // what the next question gets, or the next /draft
//   await standIn.close()
//
// A test build asks for it on port 8790 (src/assistant-service.js). When
// nothing has been set with `next`, a question gets the text below, with the
// guides the service itself finds for it, and a draft comes back empty. An
// `answer` is one of
//
//   { text, sources }   sources: ids of guides, instead of those the service finds
//   { draft }           the fields of a request, which the service then tidies
//   { status, error }   a refusal, such as 429 "quota" or 503 "unavailable"
//   "cut"               the connection breaks after a third of the answer
//   "hold"              no answer until the function that `next` returns is called
//   { half: true, … }   the same, once the first half of the answer has gone out
"use strict";

const http = require("node:http");
const { text: textOf } = require("node:stream/consumers");
const { setTimeout: pause } = require("node:timers/promises");
const service = require("../../../assistant-worker/src/index.js").default;

// Cut off after a third it leaves one whole sentence, just long enough for the
// app to keep what has arrived (80 characters), and the start of another.
const TEXT = [
  "This is a test answer: every question that a check asks gets it from the stand-in.",
  "No model has written it, and it says nothing about renovating.",
  "It goes on for a few sentences, because an answer from the service arrives in pieces while it is being written, and a check may want to see that the text on the screen grows.",
  "It may also be cut off on its way.",
  "This is its last sentence.",
].join(" ");

// An answer goes out so many bytes at a time, with so many ms between.
const PIECE = 300;
const PAUSE = 30;

// The model's part in the service: `text` as a stream with an event for each
// word, in the form the models use, or `draft` in one piece.
const model = ({ text = TEXT, draft = {} }) => ({
  run: async (name, { stream }) => {
    if (!stream) return { response: JSON.stringify(draft) };
    const events = text.split(/(?=\s)/).map((word) => JSON.stringify({ choices: [{ delta: { content: word } }] }));
    return new Blob([...events, "[DONE]"].map((event) => `data: ${event}\n\n`)).stream();
  },
});

// Any page may call it, with the app's headers. (The service lets in the
// website's pages only, and the app on a phone, which is no page.)
const forBrowsers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-topbuilder-app",
  "access-control-expose-headers": "x-assistant-sources",
};

// A body as sent: the text itself when it is no JSON, which the service refuses.
function read(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function startStandIn({ port = 0 } = {}) {
  const received = [];
  const waiting = { "/chat": [], "/draft": [] }; // the answers set with `next`, by path

  function next(path, answer) {
    let letGo;
    const go = (value) => new Promise((resolve) => (letGo = () => resolve(value)));
    if (answer === "hold") waiting[path].push(go({}));
    else if (answer === "cut") waiting[path].push({ cut: true });
    else waiting[path].push(answer.half ? { ...answer, half: go() } : answer);
    return letGo;
  }

  async function handle(request, response) {
    // A browser asks first whether a page may send the app's headers.
    if (request.method === "OPTIONS") {
      response.writeHead(204, forBrowsers).end();
      return;
    }
    const { method, url: path, headers } = request;
    let body;
    let set = {};
    if (method === "POST") {
      body = await textOf(request);
      received.push({ path, body: read(body) });
      set = (await waiting[path]?.shift()) || {};
    }
    const { status, error, cut = false, half, sources, ...said } = set;
    // As the app on a phone calls the service: by its name, and without an Origin.
    const call = new Request(`http://stand-in.test${path}`, { method, headers: { "x-topbuilder-app": headers["x-topbuilder-app"] || "" }, body });
    const answer = status ? Response.json({ error }, { status }) : await service.fetch(call, { AI: model(said), MODELS: "stand-in" });
    response.writeHead(answer.status, { ...Object.fromEntries(answer.headers), ...(sources ? { "x-assistant-sources": sources.join(",") } : {}), ...forBrowsers });
    const whole = Buffer.from(await answer.arrayBuffer());
    const end = cut ? Math.floor(whole.length / 3) : whole.length;
    for (let from = 0; from < end && !response.destroyed; from += PIECE) {
      if (from >= end / 2) await half;
      response.write(whole.subarray(from, Math.min(from + PIECE, end)));
      await pause(PAUSE);
    }
    if (cut) response.destroy();
    else response.end();
  }

  const server = http.createServer((request, response) => {
    handle(request, response).catch((error) => {
      // The app may be gone before it is answered. Anything else is a fault here.
      if (!response.destroyed) throw error;
    });
  });
  const close = () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve({ port: server.address().port, received, next, close }));
  });
}

module.exports = { startStandIn };
