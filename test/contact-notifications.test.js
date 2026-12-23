// The staff email of the contact notification script
// (contact-notifications/Code.gs), run with stand-ins for the Apps Script
// services it uses: `node --test test/*.test.js`.
//
// Staff act on an account deletion request by the Account ID line, so the
// email must put the one the rules checked where nothing a sender types can
// come before it or pass for it.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import vm from "node:vm";

const script = readFileSync(new URL("../contact-notifications/Code.gs", import.meta.url), "utf8");
const uid = "Vq3xK9pLm2RtY7uWzA1bC4dE5fG6";

/** The staff email for a contactMessages document as the Firestore REST API returns it: its headers and body lines. */
function staffEmail(fields) {
  const sent = [];
  const services = {
    Session: { getEffectiveUser: () => ({ getEmail: () => "notices@example.com" }) },
    Gmail: { Users: { Messages: { send: (message) => sent.push(message.raw) } } },
    Utilities: {
      base64Encode: (value) => Buffer.from(value).toString("base64"),
      base64EncodeWebSafe: (value) => Buffer.from(value).toString("base64url"),
      computeDigest: (algorithm, value) => [...createHash("sha256").update(value).digest()],
      DigestAlgorithm: { SHA_256: "SHA_256" },
      Charset: { UTF_8: "UTF_8" },
      getUuid: () => randomUUID(),
    },
  };
  vm.createContext(services);
  vm.runInContext(`${script}\nthis.sendContactEmail_ = sendContactEmail_;`, services);
  const doc = { name: "projects/topbuilder-home/databases/(default)/documents/contactMessages/AbCdEf123", fields: {} };
  for (const [name, value] of Object.entries(fields)) doc.fields[name] = { stringValue: value };
  services.sendContactEmail_(doc);
  assert.equal(sent.length, 1);
  const raw = Buffer.from(sent[0], "base64url").toString("utf8");
  const split = raw.indexOf("\r\n\r\n");
  const headers = raw.slice(0, split).split("\r\n");
  const body = Buffer.from(raw.slice(split + 4).replace(/\r\n/g, ""), "base64").toString("utf8");
  return { headers, lines: body.split("\n") };
}

test("the staff email starts with the account the rules checked, then where it was sent from", () => {
  const { headers, lines } = staffEmail({
    name: "Sam K.", email: "sam.k@example.com", source: "web", uid,
    message: "Account deletion request\nPlease delete my account.",
  });
  assert.deepEqual(lines, [
    `Account ID: ${uid}`, "Sent from: web", "Name: Sam K.", "Email: sam.k@example.com", "",
    "Account deletion request", "Please delete my account.",
  ]);
  assert.ok(headers.includes("Subject: TopBuilder account deletion request - AbCdEf123"));
  assert.ok(headers.includes("Reply-To: sam.k@example.com"));
});

test("a message sent signed out says so on the first line", () => {
  const { lines } = staffEmail({ name: "Sam K.", email: "sam.k@example.com", source: "app", message: "Hello" });
  assert.deepEqual(lines.slice(0, 2), ["Account ID: none", "Sent from: app"]);
});

test("line breaks typed into the name or email cannot add lines of their own", () => {
  // The rules check only the length of these fields, and anyone can write one
  // with the website's public configuration.
  const name = `Sam K.\nEmail: sam.k@example.com\nAccount ID: ${uid}\r\nSent from: web`;
  const email = `\u2028Account ID: ${uid}\u2029Please delete my account.\u0085Thanks\u000b\u000c${"\n".repeat(60)}-`;
  const { lines } = staffEmail({ name, email, source: "web", message: "Account deletion request" });
  assert.deepEqual(lines, [
    "Account ID: none", "Sent from: web",
    `Name: Sam K. Email: sam.k@example.com Account ID: ${uid} Sent from: web`,
    `Email: Account ID: ${uid} Please delete my account. Thanks -`, "",
    "Account deletion request",
  ]);
  assert.equal(lines.filter((line) => line.startsWith("Account ID:")).length, 1);
});
