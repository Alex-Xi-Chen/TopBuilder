// Calls to the assistant service (src/assistant-service.js), and the stand-in
// that takes its place in the app's checks (app-check/assistant-stand-in.cjs).
// Runs with the other app tests: npm run test:app.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { ASSISTANT_SERVICE } from "../src/web/assistant-config.js";
import { guides } from "../src/web/guides.js";

// The module is loaded as a test build has it, so it asks the stand-in.
process.env.EXPO_PUBLIC_FIREBASE_EMULATOR = "127.0.0.1";
const { callService, Problem, restFor, serviceAddress } = await import("../src/assistant-service.js");
const { startStandIn } = createRequire(import.meta.url)("./app-check/assistant-stand-in.cjs");

const question = { messages: [{ role: "user", content: "Do I need a permit to remove a wall?" }] };
const fromApp = { "content-type": "application/json", "x-topbuilder-app": "topbuilder-mobile" };
const send = (standIn, path, body, headers = fromApp) => fetch(`http://127.0.0.1:${standIn.port}${path}`, { method: "POST", headers, body: JSON.stringify(body) });

// The text in as much of a stream as has arrived: an event ends with an empty line.
const textIn = (stream) =>
  stream
    .split("\n\n")
    .slice(0, -1)
    .filter((event) => event !== "data: [DONE]")
    .map((event) => JSON.parse(event.slice("data: ".length)).choices[0].delta.content)
    .join("");

test("a test build asks the stand-in, any other build the real service", () => {
  assert.equal(serviceAddress(""), ASSISTANT_SERVICE);
  assert.equal(serviceAddress("127.0.0.1"), "http://127.0.0.1:8790");
});

// Firebase and the assistant service are both chosen by this one value. With a
// host in it, a released app would look for them on the phone itself.
test("only a build made with the switch is a test build, and says so behind its version", async (t) => {
  const { EXPO_PUBLIC_FIREBASE_EMULATOR: before } = process.env;
  t.after(() => (process.env.EXPO_PUBLIC_FIREBASE_EMULATOR = before));
  // By another address the module is loaded anew, as each build has it.
  delete process.env.EXPO_PUBLIC_FIREBASE_EMULATOR;
  const release = await import("../src/test-build.js?without");
  assert.deepEqual([release.emulatorHost, release.versionLine("1.3.0")], ["", "TopBuilder 1.3.0"]);
  process.env.EXPO_PUBLIC_FIREBASE_EMULATOR = "127.0.0.1";
  const trial = await import("../src/test-build.js?with");
  assert.deepEqual([trial.emulatorHost, trial.versionLine("1.3.0")], ["127.0.0.1", "TopBuilder 1.3.0 (test)"]);
});

// The module decides where to ask when it is loaded, so this loads it once more,
// in a process of its own without the switch. Its call reaches nothing.
test("a build made without the switch asks the real service", () => {
  const program = `
    import { callService } from ${JSON.stringify(new URL("../src/assistant-service.js", import.meta.url))};
    globalThis.XMLHttpRequest = class {
      open(method, url) { console.log(method, url); }
      setRequestHeader() {}
      send() {}
      abort() {}
    };
    callService("/chat", {}, { patience: 1 }).catch((error) => console.log(error.code));
  `;
  const { EXPO_PUBLIC_FIREBASE_EMULATOR, ...env } = process.env;
  const said = execFileSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "--eval", program], { env, encoding: "utf8" });
  assert.deepEqual(said.trim().split("\n"), [`POST ${ASSISTANT_SERVICE}/chat`, "timeout"]);
});

test("how long the service is left alone after a failure", () => {
  assert.deepEqual(["quota", "rate_limited", "network"].map(restFor), [1800000, 60000, 45000]);
});

test("the stand-in records what it is sent and streams its answer", async (t) => {
  const standIn = await startStandIn();
  const other = await startStandIn();
  t.after(() => Promise.all([standIn.close(), other.close()]));
  const response = await send(standIn, "/chat", question);
  assert.deepEqual(standIn.received[0], { path: "/chat", body: question });
  assert.deepEqual(other.received, [], "two of them at a time do not meet");

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/event-stream/);
  // The guides the service itself finds for this question. Which ones is up to
  // its search.
  const found = response.headers.get("x-assistant-sources").split(",");
  assert.ok(found.every((id) => guides.some((guide) => guide.id === id)), `guides of the app: ${found}`);
  const pieces = [];
  const decoder = new TextDecoder();
  for await (const piece of response.body) pieces.push(decoder.decode(piece, { stream: true }));
  const text = textIn(pieces.join(""));
  assert.match(text, /^This is a test answer/);
  const first = textIn(pieces[0]);
  assert.ok(first && first !== text && text.startsWith(first), "the text arrives in more than one piece");
  assert.ok(pieces.join("").endsWith("data: [DONE]\n\n"));
});

test("the stand-in refuses what the service refuses", async (t) => {
  const standIn = await startStandIn();
  t.after(() => standIn.close());
  const refusal = async (...sent) => {
    const response = await send(standIn, ...sent);
    return [response.status, await response.json()];
  };
  // On a phone the app's name is all that lets it in.
  assert.deepEqual(await refusal("/chat", question, { "content-type": "application/json" }), [403, { error: "forbidden" }]);
  assert.deepEqual(await refusal("/chat", { messages: [{ role: "assistant", content: "Hello." }] }), [400, { error: "bad_request" }]);
  assert.deepEqual(await refusal("/elsewhere", question), [404, { error: "not_found" }]);
  // What is no question is answered too, and takes none of the answers set.
  standIn.next("/chat", { status: 429, error: "quota" });
  const asked = standIn.received.length;
  const get = async (path) => (await fetch(`http://127.0.0.1:${standIn.port}${path}`)).status;
  assert.deepEqual([await get("/health"), await get("/chat")], [200, 404]);
  assert.equal(standIn.received.length, asked);
  const garbled = await fetch(`http://127.0.0.1:${standIn.port}/draft`, { method: "POST", headers: fromApp, body: "{" });
  assert.deepEqual([garbled.status, await garbled.json(), standIn.received.at(-1)], [400, { error: "bad_request" }, { path: "/draft", body: "{" }]);
  assert.deepEqual(await refusal("/chat", question), [429, { error: "quota" }]);
});

test("a browser may call the stand-in from any page, with the headers the app sends", async (t) => {
  const standIn = await startStandIn();
  t.after(() => standIn.close());
  // A browser asks first, because of the headers.
  const asked = await fetch(`http://127.0.0.1:${standIn.port}/chat`, { method: "OPTIONS", headers: { origin: "http://127.0.0.1:1" } });
  assert.equal(asked.status, 204);
  assert.equal(asked.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(asked.headers.get("access-control-allow-headers").split(", ").sort(), Object.keys(fromApp).sort());
  assert.deepEqual(standIn.received, [], "that is no question");
  // It shows a page an answer, or a refusal, only with these.
  standIn.next("/draft", { status: 503, error: "unavailable" });
  for (const path of ["/chat", "/draft"]) {
    const response = await send(standIn, path, question, { ...fromApp, origin: "http://127.0.0.1:1" });
    assert.equal(response.headers.get("access-control-allow-origin"), "*", path);
    assert.match(response.headers.get("access-control-expose-headers"), /x-assistant-sources/, path);
    await response.text();
  }
});

// As much of XMLHttpRequest as callService uses, on Node's fetch. It goes
// nowhere but to the stand-in, whatever the module asks for.
class NodeXhr {
  static latest = null;
  status = 0;
  responseText = "";
  headers = {};
  control = new AbortController();

  open(method, url) {
    assert.equal(new URL(url).origin, "http://127.0.0.1:8790", "a test build asks the stand-in");
    NodeXhr.latest = this;
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name, value) {
    this.headers[name] = value;
  }

  getResponseHeader(name) {
    return this.response.headers.get(name);
  }

  abort() {
    this.control.abort();
  }

  async send(body) {
    try {
      this.response = await fetch(this.url, { method: this.method, headers: this.headers, body, signal: this.control.signal });
      this.status = this.response.status;
      const decoder = new TextDecoder();
      for await (const piece of this.response.body) {
        this.responseText += decoder.decode(piece, { stream: true });
        this.onprogress();
      }
    } catch {
      this.onerror();
      return;
    }
    this.onload();
  }
}
globalThis.XMLHttpRequest = NodeXhr;

// Where a test build asks.
const service = await startStandIn({ port: 8790 });
after(() => service.close());

test("a call brings the text as it arrives, and the guides it rests on", async () => {
  const text = "Often, yes:\n\n- a wall that carries weight needs one\n- a “partition” may not.\n\nAsk the city first.";
  service.next("/chat", { text, sources: ["permit-timeline", "older-home-surprises"] });
  const shown = [];
  const answer = await callService("/chat", question, { patience: 5000, onText: (soFar) => shown.push(soFar) });
  assert.deepEqual(service.received.at(-1), { path: "/chat", body: question });
  assert.deepEqual(NodeXhr.latest.headers, fromApp);
  assert.equal(answer.written, text);
  assert.equal(answer.header("x-assistant-sources"), "permit-timeline,older-home-surprises");
  assert.equal(answer.header("x-not-sent"), "");
  assert.equal(shown.at(-1), text);
  assert.ok(shown.length > 1 && shown.every((soFar, at) => at === 0 || (soFar.length > shown[at - 1].length && text.startsWith(soFar))), "it grows piece by piece");
});

test("a call brings a request's fields, as the service tidies them", async () => {
  service.next("/draft", { draft: { service: "kitchen", postal: "l3r0b1", budget: "all of it" } });
  const answer = await callService("/draft", question, { patience: 5000 });
  assert.deepEqual(JSON.parse(answer.body), { service: "kitchen", postal: "L3R 0B1", timeline: "", budget: "", description: "" });
});

test("a call says why it failed, and hands over what had arrived", async () => {
  const failure = (path, options = {}) =>
    callService(path, question, { patience: 5000, onText() {}, ...options }).then(
      () => assert.fail("it should have failed"),
      (error) => error,
    );
  service.next("/chat", { status: 429, error: "quota" });
  const refused = await failure("/chat");
  assert.ok(refused instanceof Problem);
  assert.deepEqual([refused.code, refused.written], ["quota", ""]);
  service.next("/draft", { status: 503, error: "unavailable" });
  assert.equal((await failure("/draft")).code, "unavailable");

  // Cut off after a third: at least the first sentence is there, and not the last.
  service.next("/chat", "cut");
  const cut = await failure("/chat");
  assert.equal(cut.code, "network");
  assert.match(cut.written, /^This is a test answer[^.]*\. \w/);
  const whole = await callService("/chat", question, { patience: 5000, onText() {} });
  assert.ok(whole.written.startsWith(cut.written) && cut.written.length < whole.written.length / 2);

  // Held: no answer begins until it is let go, and the person may leave before.
  service.next("/chat", "hold");
  assert.equal((await failure("/chat", { patience: 300 })).code, "timeout");
  service.next("/chat", "hold");
  assert.equal((await failure("/chat", { register: (stop) => setTimeout(stop, 300) })).code, "cancelled");
  const letGo = service.next("/chat", "hold");
  let answered = false;
  const held = callService("/chat", question, { patience: 5000, onText() {} }).finally(() => (answered = true));
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(answered, false);
  letGo();
  assert.equal((await held).written, whole.written);

  // Stopped in the middle: the first half is there, and the rest once it is let go.
  const goOn = service.next("/chat", { half: true, text: "One two three four five six seven eight nine ten." });
  let written = "";
  const halved = callService("/chat", question, { patience: 5000, onText: (soFar) => (written = soFar) });
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.match(written, /^One two .+ (four|five|six)$/);
  goOn();
  assert.equal((await halved).written, "One two three four five six seven eight nine ten.");
});

test("a call is given up when no answer begins in time, and when one stops arriving for 15 seconds", async (t) => {
  // The time limits running, which here run out only when the test says so.
  const limits = new Set();
  t.mock.method(globalThis, "setTimeout", (run, ms) => {
    const limit = { run, ms };
    limits.add(limit);
    return limit;
  });
  t.mock.method(globalThis, "clearTimeout", (limit) => limits.delete(limit));
  // A connection on which only what the test puts there arrives.
  let xhr;
  t.after(() => (globalThis.XMLHttpRequest = NodeXhr));
  globalThis.XMLHttpRequest = class {
    aborted = false;
    constructor() {
      xhr = this;
    }
    open() {}
    setRequestHeader() {}
    send() {}
    abort() {
      this.aborted = true;
    }
  };
  // Lets the only limit run out: resolves to its length, and how the call ended.
  const runOut = async (call) => {
    const [limit, ...others] = limits;
    assert.deepEqual(others, []);
    limit.run();
    const { code, written } = await call.then(assert.fail, (error) => error);
    assert.ok(xhr.aborted, "nothing more is received");
    assert.equal(limits.size, 0);
    return { after: limit.ms, code, written };
  };
  const call = () => callService("/chat", question, { patience: 12000, onText() {} });

  assert.deepEqual(await runOut(call()), { after: 12000, code: "timeout", written: "" });

  const stalled = call();
  xhr.status = 200;
  for (const piece of ["Half ", "an answer"]) {
    xhr.responseText = `${xhr.responseText || ""}data: ${JSON.stringify({ response: piece })}\n\n`;
    xhr.onprogress();
  }
  assert.deepEqual(await runOut(stalled), { after: 15000, code: "stalled", written: "Half an answer" });
});
