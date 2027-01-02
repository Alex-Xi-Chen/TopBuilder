// How the app writes dates, names and counts, and the small checks that more
// than one screen makes. No React Native in here, so that Node tests can run it.
import { texts } from "./app-copy.js";
import { copy } from "./web/content.js";
import { serviceKeys } from "./web/data.js";
import { toMillis } from "./web/reviews.js";

export const checkId = (service, stage, index) => `${service}-${stage}-${index}`;

// How far a checklist is: "Not started", "5 of 18 done" or "All 18 done".
export function howFar({ done, total }) {
  if (!done) return texts.checklists.none;
  return done === total ? texts.checklists.all(total) : copy.checklists.progress(done, total);
}

// "" for anything but the app's own keys: a job's service is typed by staff in
// the console and copied into its reviews, so it can be any text, even
// "constructor", which every object has.
export const serviceLabel = (key) => (serviceKeys.includes(key) ? copy.services[key] : "");

// The words for a value of the request's lists, such as copy.match.budgets, where each is
// [value, words]. "" for a value that is not in the list.
export const labelIn = (list, value) => list.find(([key]) => key === value)?.[1] || "";

const dayFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric" });
const monthFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "long" });

export function formatDate(value, format = dayFormat) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : format.format(date);
}

// What a request that was sent says of itself, on Home and in Your requests: the type of
// project; `sent`, the line with its date; its `status`, "" where that line says as much
// already; and whether somebody has `answered`. Staff change requests by hand, so each of
// these can be missing or be anything.
const statuses = new Map(Object.entries(copy.account.status));
const SENT = copy.account.status.new;
export function requestWords({ service, status, createdAt }) {
  const date = formatDate(toMillis(createdAt));
  const state = statuses.get(status) || SENT;
  return {
    title: serviceLabel(service) || copy.account.matchRequest,
    sent: date && texts.home.sent(date),
    status: date && state === SENT ? "" : state,
    answered: state !== SENT,
  };
}

// A request's text as Your requests shows it: the `words` that somebody wrote, and the `facts`
// that they chose, each its name and its value. Every version of the app and the website stores
// these as the text's last lines, after an empty one. Staff can change the text: one that ends
// in any other way is words from its beginning to its end.
const FACT = /^(Timeline|Budget): (.+)$/;
export function requestParts(message) {
  const text = plain(message);
  const end = text.lastIndexOf("\n\n");
  const facts = end < 0 ? [] : text.slice(end + 2).split("\n").map((line) => FACT.exec(line)?.slice(1));
  return facts.length && facts.every(Boolean) ? { words: text.slice(0, end).trimEnd(), facts } : { words: text, facts: [] };
}

// What the question before a log-out says beneath its title: what nobody could bring back,
// by the names that texts.account.unsent has for it. Nothing (undefined) if there is none.
export function lostByLogOut(names) {
  if (!names.length) return undefined;
  const all = names.map((name) => texts.account.unsent[name]);
  const last = all.pop();
  const listed = all.length ? `${all.join(", ")} and ${last}` : last;
  return texts.account.lost(listed.charAt(0).toUpperCase() + listed.slice(1));
}

// What stands for somebody without a picture: the first letter of their name, or the app's
// own. It can be two characters to JavaScript, as an emoji is and many a Chinese sign.
export const initialOf = (name) => ([...name.trim()][0] || "T").toUpperCase();

// An email or web address, or a text with some in it, as it is drawn: each is one long word, in
// which a line may end after the "@" and after each dot, where a sign without a width stands.
// It is for the eye alone: what is spoken, sent or put in a field has no such signs.
export const addressToShow = (text) => text.replace(/[@.](?=[\p{L}\p{N}])/gu, "$&\u200B");

// The month and year, as the website dates a review on a profile: "December 2026".
export const formatMonth = (value) => formatDate(value, monthFormat);

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// What VoiceOver and TalkBack say when a form is sent with errors.
export const needAttention = (count) => (count === 1 ? "1 field needs attention." : `${count} fields need attention.`);

// Staff type jobs, and can change a review, in the console: a value meant as
// text that is anything else is shown as nothing, never handed to React.
export const plain = (value) => (typeof value === "string" ? value.trim() : "");
