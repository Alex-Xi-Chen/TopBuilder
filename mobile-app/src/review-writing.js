// Writing a review in the app: the draft kept while it is written (on the
// phone, see reviews-store.js), the checks before it is sent, and waiting for
// the send, as the website's review form does (LiveReviewForm,
// submitLiveReview and watchLateReview in src/main.js), with its text. Unlike
// the website, the app asks each time for agreement to the Terms, and keeps a
// draft until the review is stored, so a send cut short by a lost connection
// or by the app being closed loses nothing.
//
// It imports nothing from React Native, so Node tests cover it
// (test/review-writing.test.mjs).
import { plain } from "./format.js";
import { copy } from "./web/content.js";
import { reviewDeadline, reviewTextProblem, validateReview } from "./web/reviews.js";
import { liveStage, SEND_TIMEOUT, sendErrorKind } from "./reviews-data.js";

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
  // VoiceOver and TalkBack offer the link inside the check box as an action of its own (see agreeActions).
  openTerms: "Open the Terms",
  // On a job whose review was sent and is not stored: the connection failed,
  // or the app was closed before the send was through. Not after a refusal,
  // which sending again would not change (see sendReviewDraft).
  unsent: "Your review may not have reached us. Check it and send it again.",
  // Not the website's copy.errors.sendSlow: its SDK sends a write again when
  // the connection returns, but lite sends it once (see sendLiveReview in
  // reviews-data.js). A send that has not gone through is read back while the
  // app is open, and the result is reported: through, or not sent, with the
  // draft kept to send again.
  slow: "This is taking longer than usual. Keep the app open: we will tell you when your review is through, or if you need to send it again.",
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

// The draft of one job among `saved`, as it was saved. A job id is whatever staff
// typed: "constructor" is not a draft because objects have one.
export const draftOf = (saved, jobId) => (Object.prototype.hasOwnProperty.call(saved, jobId) ? saved[jobId] : undefined);

// The jobs among `items` whose review was sent and may not have arrived, by id: the
// connection failed, or the app was closed before the send was through. Not while it is
// on its way (`sending`), which the app has said, and not after a refusal, which takes
// the mark away (see sendReviewDraft in reviews-store.js).
export const unsentJobs = (items, saved, sending) =>
  items.filter(({ job, role }) => !sending.includes(job.id) && readDraft(draftOf(saved, job.id), role).sentAt !== null).map(({ job }) => job.id);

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

// How long the draft of a job whose review period has ended is kept. The
// write screen stays open past the deadline by this device's clock, which
// can be some minutes off, and the server decides (see WriteReviewScreen);
// a day later no review of the job can be stored, by any clock.
export const DRAFT_GRACE = 86400000;

// The jobs whose draft is done with (see reviews-store.js), from what the
// store has (`reviews`): a load shows the user's own review of the job
// stored; or a load that came back (status "ready": the list as the server
// has it now) no longer lists the job, or shows its review period over for
// longer than DRAFT_GRACE. Such a draft can no longer be opened or sent. A
// job listed without a completion time has no review period yet: kept.
// Until a load comes back, or after one fails, the list is an older one, or
// none yet: only a review shown stored counts then.
export function spentDraftJobs(saved, { status, items }, now) {
  const listed = new Map(items.map((item) => [item.job.id, item]));
  return Object.keys(saved).filter((jobId) => {
    const item = listed.get(jobId);
    if (item?.own) return true;
    if (status !== "ready") return false;
    if (!item) return true;
    const deadline = reviewDeadline(item.job);
    return deadline !== null && now >= deadline + DRAFT_GRACE;
  });
}

// A review sent from here, once the server has it, counts as written before
// a load shows it: the store keeps the job's id in `reviews.stored` until the
// next load comes back (see reviews-store.js). Its reload can fail, or take
// longer than a load may, on the poor connection that made the send slow;
// the write screen would still offer to send a review that is stored.
export const markStored = (reviews, jobId) => (reviews.stored.includes(jobId) ? reviews : { ...reviews, stored: [...reviews.stored, jobId] });
export const reviewStored = (reviews, jobId) =>
  reviews.stored.includes(jobId) || reviews.items.some((item) => item.job.id === jobId && !!item.own);

// The items whose review the user can write now, for Home, and how many they are, for
// the count on the Account tab and on its row Reviews.
export const jobsToReview = (reviews, now) => reviews.items.filter((item) => !reviews.stored.includes(item.job.id) && liveStage(item, now) === "write");
export const reviewsToWrite = (reviews, now) => jobsToReview(reviews, now).length;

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

// Waits for a send as the screen does (see waitForSend), and reports how it
// ends, in time or after the screen stopped waiting (see watchLateSend), to
// the same handlers, so a result that comes late is handled as one that
// comes in time: `stored(published, late)` once the review is stored, or
// `failed(error)`. `slow()` when the screen stops waiting first. Each only
// while `stillHere()`: to the account that sent it. Resolves to true when
// the review was stored in time.
export async function reportSend(send, { stillHere, stored, failed, slow }, limit = SEND_TIMEOUT) {
  let result;
  try {
    result = await waitForSend(send, limit);
  } catch (error) {
    if (stillHere()) failed(error);
    return false;
  }
  if (result.stored) {
    if (stillHere()) stored(result.published, false);
    return true;
  }
  if (stillHere()) slow();
  watchLateSend(send, { stillHere, stored: (published) => stored(published, true), failed });
  return false;
}

// The actions of the Terms check box for VoiceOver and TalkBack, which reach
// the box and its label as one element: the link inside the label is one of
// them. TalkBack's double tap is the "activate" action, which ticks the box
// (onAccessibilityAction). VoiceOver's double tap calls onAccessibilityTap
// instead, and it lists every action given in its Actions, by name, so
// "activate" is left out on iOS.
export const agreeActions = (os) => [...(os === "android" ? [{ name: "activate" }] : []), { name: "terms", label: writeCopy.openTerms }];
