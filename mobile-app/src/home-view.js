// What Home shows, worked out from what the app knows: which of its parts are there,
// which rows they have, and the words in them. The screen (screens/home.js) only draws
// it. No React in here, so that the tests can run it (test/home-view.test.mjs).
import { texts } from "./app-copy.js";
import { formatDate, howFar, plain, requestWords, serviceLabel } from "./format.js";
import { guidesOf, startHere } from "./guide-search.js";
import { jobsToReview } from "./review-writing.js";
import { listInUse, nextItem, progress } from "./stores/checklists.js";
import { copy } from "./web/content.js";
import { serviceKeys } from "./web/data.js";
import { reviewDeadline } from "./web/reviews.js";

const { home, sending } = texts;

const TO_DO = 3; // rows at most
const REQUESTS = 2;
const GUIDES = 3;

// A review to write. On its way it is nothing to do, whatever happened before.
function toDoRow({ job, role }, { sending: onTheirWay }, unsent) {
  const name = role === "homeowner" ? plain(job.contractorName) || home.contractor : plain(job.homeownerDisplay) || home.client;
  const title = plain(job.title);
  const date = formatDate(reviewDeadline(job));
  const until = title ? `${title} · ${home.until(date)}` : home.untilAlone(date);
  const detail = onTheirWay.includes(job.id) ? copy.liveReviews.sending : unsent.includes(job.id) ? home.unsure(date) : until;
  return { jobId: job.id, title: home.review(name), detail };
}

function requestRow(request) {
  const { title, sent, status, answered } = requestWords(request);
  return { id: request.id, title, detail: sent, status, answered };
}

// The list in use. While there is none, that of the project they ask a contractor about:
// `asked` are types of project in the order in which they count, and can be anything, as
// staff change requests by hand. Null for none, or "loading" while the phone has not said
// yet whether a list is in use.
function checklistOf({ ready = true, saved, checks }, asked) {
  const inUse = listInUse({ saved, checks });
  if (!inUse && !ready) return "loading";
  const service = inUse || asked.find((type) => serviceKeys.includes(type));
  if (!service) return null;
  const { done, total } = progress(checks, service);
  const next = nextItem(checks, service);
  return {
    service,
    title: texts.checklists.title(copy.serviceShort[service]),
    done,
    total,
    state: howFar({ done, total }),
    next: next ? home.next(next) : "",
  };
}

// The words of the orange block, which opens the request's form.
function blockOf({ started, service, step }, send) {
  if (send === "sending") return { title: sending.request, detail: "" };
  if (send === "sent") return { title: copy.match.doneTitle, detail: "" };
  if (send) return { title: home.continue, detail: sending.requestFailed };
  if (!started) return { title: copy.home.primary, detail: home.match };
  const type = serviceLabel(service);
  return { title: home.continue, detail: type ? home.continueAt(type, step) : copy.match.stepOf(step, 3) };
}

/**
 * now: the time. account: { ready, uid }, who is signed in, and whether that is known.
 * requests: { status, items }, those the account has sent, newest first (stores/requests.js).
 * reviews: { status, items, stored, sending } and unsent, the ids of the jobs whose review
 * may not have arrived (reviews-store.js). lists: { ready, saved, checks }, the ticks
 * (stores/checklists.js). request: { started, service, step }, the one being filled in, and
 * send: what became of it, "" for nothing, "sending", "failed", "unconfirmed" or "sent".
 * largeText: whether the phone's text is so large that a drawing would take the words' room.
 *
 * Returns {
 *   account: "in", "out", or "loading" until that is known,
 *   lead: whether it says what TopBuilder is, to somebody of whom Home knows nothing yet,
 *   drawing: whether the house stands over that,
 *   todo: [{ jobId, title, detail }], the next reviews to write,
 *   todoMore: how many there are, if there are more than those, else 0,
 *   problem: which lists could not be loaded, "requests", "reviews", "both", or "",
 *   offer: how Home offers to send a request, as an orange "block" above those that were
 *     sent, or as an ordinary "button" beneath them,
 *   block: { title, detail }, the words of the block; the button has its title,
 *   requests: [{ id, title, detail, status, answered }], the latest, "loading", or null for
 *     none; `status` is "" where it says no more than `detail` does,
 *   checklist: { service, title, done, total, state, next }, "loading", or null for none,
 *   guides: [id],
 * }
 */
export function homeView({ now, account, requests, reviews, unsent, lists, request, send, largeText }) {
  const signedIn = account.ready && account.uid !== null;
  const checklist = checklistOf(lists, [request.started && request.service, signedIn && requests.items[0]?.service]);
  const lead = account.ready && !signedIn && !checklist && !request.started && !send;

  const jobs = signedIn ? jobsToReview(reviews, now).sort((a, b) => reviewDeadline(a.job) - reviewDeadline(b.job)) : [];
  const failed = [signedIn && requests.status === "failed" && "requests", signedIn && reviews.status === "error" && "reviews"].filter(Boolean);

  let sent = null;
  if (signedIn && requests.items.length) sent = requests.items.slice(0, REQUESTS).map(requestRow);
  else if (signedIn && ["idle", "loading"].includes(requests.status)) sent = "loading";

  // What somebody has sent stands above the offer to send more. As long as it is not known
  // whether they have sent anything it stands there too: if they have, nothing changes its
  // place once the list is there. But what there is to go on with comes before all of it.
  const noneSent = requests.status === "ready" && !requests.items.length;
  const offer = signedIn && !noneSent && !request.started && !send ? "button" : "block";

  return {
    account: !account.ready ? "loading" : signedIn ? "in" : "out",
    lead,
    drawing: lead && !largeText,
    todo: jobs.slice(0, TO_DO).map((item) => toDoRow(item, reviews, unsent)),
    todoMore: jobs.length > TO_DO ? jobs.length : 0,
    problem: failed.length === 2 ? "both" : failed[0] || "",
    offer,
    block: blockOf(request, send),
    requests: sent,
    checklist,
    guides: checklist?.service ? guidesOf(checklist.service).slice(0, GUIDES).map(({ id }) => id) : startHere,
  };
}
