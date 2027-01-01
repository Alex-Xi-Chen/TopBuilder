// How the app writes dates, names and counts, and the small checks that more
// than one screen makes. No React Native in here, so that Node tests can run it.
import { texts } from "./app-copy.js";
import { copy } from "./web/content.js";
import { serviceKeys } from "./web/data.js";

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

// The month and year, as the website dates a review on a profile: "December 2026".
export const formatMonth = (value) => formatDate(value, monthFormat);

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// What VoiceOver and TalkBack say when a form is sent with errors.
export const needAttention = (count) => (count === 1 ? "1 field needs attention." : `${count} fields need attention.`);

// Staff type jobs, and can change a review, in the console: a value meant as
// text that is anything else is shown as nothing, never handed to React.
export const plain = (value) => (typeof value === "string" ? value.trim() : "");
