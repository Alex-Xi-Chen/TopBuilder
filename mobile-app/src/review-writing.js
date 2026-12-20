// Writing a review in the app: the draft kept while it is written (on the
// phone, see reviews-store.js), the checks before it is sent, and waiting for
// the send, as the website's review form does (LiveReviewForm,
// submitLiveReview and watchLateReview in src/main.js), with its text. Unlike
// the website, the app asks each time for agreement to the Terms, and keeps a
// draft until a load shows the review stored, so a send cut short by a lost
// connection or by the app being closed loses nothing.
//
// It imports nothing from React Native, so Node tests cover it
// (test/review-writing.test.mjs).
import { copy } from "./web/content.js";
import { reviewTextProblem, validateReview } from "./web/reviews.js";
import { SEND_TIMEOUT, sendErrorKind } from "./reviews-data.js";

// The drafts of one account, as one object by job id, so nobody else who
// signs in on the phone sees them.
export const draftsKey = (uid) => `topbuilder:review-drafts:${uid}`;

// The longest text the rules accept (validateReview).
export const TEXT_MAX = 2000;

// The write screen's text that only the app has: the website has no check box
// for the Terms (sending is agreeing, see copy.reviews.termsNote) and keeps
// no draft. `agreeBefore` and `agreeAfter` go around the link to the Terms.
export const writeCopy = {
  agreeBefore: "I agree to the ",
  agreeAfter: ", including the rules for reviews.",
  agree: `I agree to the ${copy.auth.terms}, including the rules for reviews.`,
  agreeError: "Agree to the Terms to send your review.",
  // VoiceOver and TalkBack offer the link inside the check box as an action of its own.
  openTerms: "Open the Terms",
  // On a job whose review was sent and is not stored: the send failed, or the
  // app was closed before it was through.
  unsent: "Your review may not have reached us. Check it and send it again.",
  // The website's, for a page that can be left open: the app is not a page.
  slow: copy.errors.sendSlow.replace("this page", "the app"),
  count: (n) => `${n}/${TEXT_MAX}`,
  countLabel: (n) => `${n} of ${TEXT_MAX} characters`,
  // Where a homeowner's review is shown, and under which name: those staff
  // entered for the job, which the review copies (reviewDocument). A name
  // left out is done without, and a display name's own full stop ("Alex C.")
  // ends the sentence.
  publicNote: (contractor, display) => {
    const name = plain(contractor);
    const shown = plain(display);
    const sentence = `Your review will appear on ${name ? `${name}'s` : "the contractor's"} profile${shown ? ` as ${shown}` : ""}`;
    return sentence.endsWith(".") ? sentence : `${sentence}.`;
  },
};

// Typed by staff in the console: anything but text is no name.
const plain = (value) => (typeof value === "string" ? value.trim() : "");

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

// Homeowners rate the contractor in five areas, contractors the client in four.
const scoreCount = (role) => (role === "homeowner" ? copy.reviews.categories : copy.reviews.clientCategories).length;

// A draft as it was saved (bit by bit, as it was written), or a new one when
// there is none: { rating, scores, text, agreed, sentAt }, one score for each
// area the user's side of the job (`role`) rates, 0 for none chosen yet.
// `sentAt` is when it was last sent, or null. Anything saved in another
// shape (by an older version of the app, or a damaged file) is left out.
export function readDraft(saved, role) {
  const draft = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  const star = (n) => (Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0);
  const scores = Array.isArray(draft.scores) ? draft.scores : [];
  return {
    rating: star(draft.rating),
    scores: Array.from({ length: scoreCount(role) }, (_, index) => star(scores[index])),
    text: typeof draft.text === "string" ? draft.text.slice(0, TEXT_MAX) : "",
    agreed: draft.agreed === true,
    sentAt: Number.isFinite(draft.sentAt) ? draft.sentAt : null,
  };
}

// What stops a draft from being sent, as messages by field, in the order the
// screen shows the fields: the website's checks and messages
// (submitLiveReview), then agreement to the Terms. Empty when it can be sent.
export function draftErrors(draft, role) {
  const messages = {
    rating: copy.reviews.errors.rating,
    scores: role === "homeowner" ? copy.reviews.errors.scores : copy.liveReviews.clientScoresError,
    text: copy.reviews.errors.text,
  };
  const errors = Object.fromEntries(Object.keys(validateReview(draft, role)).map((key) => [key, messages[key]]));
  // A text of the right length can still break the rules for reviews (phone
  // numbers, links, insults): refused here, as the rules cannot check it.
  if (!errors.text) {
    const problem = reviewTextProblem(draft.text);
    if (problem) errors.text = copy.reviews.errors[problem];
  }
  if (!draft.agreed) errors.agreed = writeCopy.agreeError;
  return errors;
}

// The jobs whose draft is done with: a load (`items`, see loadReviews) shows
// the user's own review of them stored.
export function sentDraftJobs(saved, items) {
  return items.filter((item) => item.own && has(saved, item.job.id)).map((item) => item.job.id);
}

// What a failed send tells the user: whether trying again can help.
export const sendFailedText = (error) => (sendErrorKind(error) === "refused" ? copy.liveReviews.refused : copy.errors.sendFailed);

const SLOW = Symbol("slow");

// Waits for a send (reviewsData.sendReview) as the screen does: at most
// `limit` ms, counted in its `waiting` meanwhile (see watchLateSend). Resolves
// to { stored: true, published } once it is stored, or { stored: false } when
// it is still on its way at the limit: it goes on, and its result comes later.
// Rejects with its error when it fails before then.
export async function waitForSend(send, limit = SEND_TIMEOUT) {
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(SLOW), limit);
  });
  send.waiting += 1;
  try {
    const published = await Promise.race([send.promise, slow]);
    return published === SLOW ? { stored: false } : { stored: true, published };
  } finally {
    send.waiting -= 1;
    clearTimeout(timer);
  }
}

// A send the screen stopped waiting for (see waitForSend), as the website's
// watchLateReview: its result is reported when it comes, by `stored(published)`
// or `failed(error)`. Not when a screen waits for it again by then (Send
// pressed again waits for the same send, and that screen reports it), nor once
// `stillHere()` says the account that sent it is no longer signed in. A send
// is watched once.
export function watchLateSend(send, { stillHere, stored, failed }) {
  if (send.late) return;
  send.late = true;
  const reportHere = () => !send.waiting && stillHere();
  send.promise.then(
    (published) => {
      if (reportHere()) stored(published);
    },
    (error) => {
      if (reportHere()) failed(error);
    },
  );
}
