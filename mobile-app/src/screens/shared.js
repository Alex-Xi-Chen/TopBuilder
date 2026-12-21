import { copy } from "../web/content";
import { serviceKeys } from "../web/data";

export { serviceImage, MATCH_ID, parsePostal, serviceKeys } from "../web/data";

export const checkId = (service, stage, index) => `${service}-${stage}-${index}`;

// "" for anything but the app's own keys: a job's service is typed by staff in
// the console and copied into its reviews, so it can be any text, even
// "constructor", which every object has.
export const serviceLabel = (key) => (serviceKeys.includes(key) ? copy.services[key] : "");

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
