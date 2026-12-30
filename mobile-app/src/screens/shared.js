import { AccessibilityInfo } from "react-native";
import { needAttention } from "../format";

// Until Task 16 takes this file away, today's screens go on asking it for these.
export { checkId, formatDate, formatMonth, isEmail, needAttention, serviceLabel } from "../format";
export { serviceImage, MATCH_ID, parsePostal, serviceKeys } from "../web/data";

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
  if (y !== undefined) scrollRef.current?.scrollToPlace(y - 12);
  // Said a moment after the field gets the focus and, with VoiceOver, queued
  // behind what it is saying then, so that the field's name, read as it gets
  // the focus, does not cut it off.
  const message = needAttention(invalid.length);
  setTimeout(() => {
    if (typeof AccessibilityInfo.announceForAccessibilityWithOptions === "function") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    else AccessibilityInfo.announceForAccessibility(message);
  }, 400);
}
