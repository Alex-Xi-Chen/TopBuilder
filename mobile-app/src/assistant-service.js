// Calls to the assistant service (assistant-worker/ at the repository root),
// which has a language model write the assistant's replies. It imports nothing
// from React Native, so Node tests run it (test/assistant-service.test.mjs).
import { emulatorHost } from "./test-build.js";
import { ASSISTANT_SERVICE } from "./web/assistant-config.js";

// Where the service is asked. A test build asks a stand-in on the emulators'
// host (test/app-check/assistant-stand-in.cjs), never the real service.
export const serviceAddress = (host) => (host ? `http://${host}:8790` : ASSISTANT_SERVICE);

// How long the service is left alone after a failure, in ms: until the
// minute's limit has passed, or for longer when the day's free allowance is
// used up.
export const restFor = (code) => (code === "quota" ? 30 * 60000 : code === "rate_limited" ? 60000 : 45000);

// Why a call failed: the service's own code, or "timeout", "stalled",
// "network" or "cancelled". `written` is what had arrived of the reply.
export class Problem extends Error {
  constructor(code, written = "") {
    super(code);
    this.code = code;
    this.written = written;
  }
}

/**
 * Sends `body` to the service. With `onText`, the reply is read as it arrives:
 * a stream of "data:" lines of JSON, one per piece of text. Gives up if no
 * answer has begun within `patience` ms, or a reply stops arriving for 15 s.
 * React Native's fetch cannot read a reply as it arrives; XMLHttpRequest can.
 */
export function callService(path, body, { patience, onText, register }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let seen = 0;
    let buffer = "";
    let written = "";
    let timer = setTimeout(() => fail("timeout"), patience);
    let settled = false;
    function fail(code) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      xhr.abort();
      reject(new Problem(code, written));
    }
    const parse = (event) =>
      event.split("\n").forEach((line) => {
        if (!line.startsWith("data:")) return;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") return;
        try {
          const parsed = JSON.parse(data);
          const piece = parsed.choices?.[0]?.delta?.content ?? parsed.response ?? "";
          if (typeof piece === "string" && piece) {
            written += piece;
            onText(written);
          }
        } catch {
          // A line that is not JSON carries no text.
        }
      });
    function consume(final) {
      if (!onText) return;
      buffer += xhr.responseText.slice(seen).replace(/\r\n/g, "\n");
      seen = xhr.responseText.length;
      const events = buffer.split("\n\n");
      buffer = final ? "" : events.pop();
      events.forEach(parse);
    }
    register?.(() => fail("cancelled"));
    xhr.open("POST", `${serviceAddress(emulatorHost)}${path}`);
    xhr.setRequestHeader("content-type", "application/json");
    xhr.setRequestHeader("x-topbuilder-app", "topbuilder-mobile");
    xhr.onprogress = () => {
      if (settled || xhr.status !== 200) return;
      clearTimeout(timer);
      timer = setTimeout(() => fail("stalled"), 15000);
      consume(false);
    };
    xhr.onload = () => {
      if (settled) return;
      clearTimeout(timer);
      if (xhr.status !== 200) {
        settled = true;
        let code = "unavailable";
        try {
          code = JSON.parse(xhr.responseText)?.error || code;
        } catch {
          // Not JSON: the code stays "unavailable".
        }
        reject(new Problem(code));
        return;
      }
      consume(true);
      settled = true;
      resolve({ header: (name) => xhr.getResponseHeader(name) || "", body: xhr.responseText, written });
    };
    xhr.onerror = () => fail("network");
    xhr.send(JSON.stringify(body));
  });
}
