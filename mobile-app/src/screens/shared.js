import { AccessibilityInfo } from "react-native";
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

// What VoiceOver and TalkBack say when a form is sent with errors.
export const needAttention = (count) => (count === 1 ? "1 field needs attention." : `${count} fields need attention.`);

// A form sent with errors (`errors`, by field). The first field with one, in
// `order` (the order the form shows them in), is focused (`focus(field)`) and
// scrolled to near the top of `scrollRef`'s scroll view (`placeOf(field)` is
// its place in the scroll view's content, if known), in that order, as a
// focus can scroll as well; then VoiceOver and TalkBack say how many fields
// need attention. Each field's error is read with the field.
export function showFieldErrors(errors, order, { scrollRef, placeOf, focus }) {
  const invalid = order.filter((key) => errors[key]);
  if (!invalid.length) return;
  focus(invalid[0]);
  const y = placeOf(invalid[0]);
  if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  // Said a moment after the field gets the focus and, with VoiceOver, queued
  // behind what it is saying then, so that the field's name, read as it gets
  // the focus, does not cut it off.
  const message = needAttention(invalid.length);
  setTimeout(() => {
    if (typeof AccessibilityInfo.announceForAccessibilityWithOptions === "function") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    else AccessibilityInfo.announceForAccessibility(message);
  }, 400);
}
