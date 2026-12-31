// What Home shows, worked out from what the app knows: which of its parts are there,
// which rows they have, and the words in them. The screen (screens/home.js) only draws
// it. No React in here, so that the tests can run it (test/home-view.test.mjs).
import { texts } from "./app-copy.js";
import { formatDate, plain, serviceLabel } from "./format.js";
import { jobsToReview } from "./review-writing.js";
import { listInUse, nextItem, progress } from "./stores/checklists.js";
import { copy } from "./web/content.js";
import { guides } from "./web/guides.js";
import { reviewDeadline, toMillis } from "./web/reviews.js";

const { home, sending } = texts;

// For whoever has no list in use.
const GENERAL_GUIDES = ["contractor-estimates", "whole-home-budget", "permit-timeline"];
const TO_DO = 3; // rows at most
const REQUESTS = 2;
const GUIDES = 3;

// Staff type jobs, and change a request, by hand: a status can be any text.
const statuses = new Map(Object.entries(copy.account.status));
const SENT = copy.account.status.new;

// A review to write. On its way it is nothing to do, whatever happened before.
function toDoRow({ job, role }, { sending: onTheirWay }, unsent) {
  const name = role === "homeowner" ? plain(job.contractorName) || home.contractor : plain(job.homeownerDisplay) || home.client;
  const title = plain(job.title);
  const date = formatDate(reviewDeadline(job));
  const until = title ? `${title} · ${home.until(date)}` : home.untilAlone(date);
  const detail = onTheirWay.includes(job.id) ? copy.liveReviews.sending : unsent.includes(job.id) ? home.unsure(date) : until;
  return { jobId: job.id, title: home.review(name), detail };
}

function requestRow({ id, service, status, createdAt }) {
  const date = formatDate(toMillis(createdAt));
  const state = statuses.get(status) || SENT;
  return {
    id,
    title: serviceLabel(service) || copy.account.matchRequest,
    detail: date && home.sent(date),
    status: date && state === SENT ? "" : state, // the line with the date says that already
  };
}

// The list in use, null for none, or "loading" while the phone has not said yet.
function checklistOf({ ready = true, saved, checks }) {
  const service = listInUse({ saved, checks });
  if (!service) return ready ? null : "loading";
  const { done, total } = progress(checks, service);
  const next = nextItem(checks, service);
  return {
    service,
    title: texts.checklists.title(copy.serviceShort[service]),
    done,
    total,
    state: next ? (done ? copy.checklists.progress(done, total) : texts.checklists.none) : texts.checklists.all(total),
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
 *   block: { title, detail }, of the orange block,
 *   requests: [{ id, title, detail, status }], the latest, "loading", or null for none;
 *     `status` is "" where it says no more than `detail` does,
 *   checklist: { service, title, done, total, state, next }, "loading", or null for none,
 *   guides: [id],
 * }
 */
export function homeView({ now, account, requests, reviews, unsent, lists, request, send, largeText }) {
  const signedIn = account.ready && account.uid !== null;
  const checklist = checklistOf(lists);
  const inUse = checklist?.service;
  const lead = account.ready && !signedIn && !checklist && !request.started && !send;

  const jobs = signedIn ? jobsToReview(reviews, now).sort((a, b) => reviewDeadline(a.job) - reviewDeadline(b.job)) : [];
  const failed = [signedIn && requests.status === "failed" && "requests", signedIn && reviews.status === "error" && "reviews"].filter(Boolean);

  let sent = null;
  if (signedIn && requests.items.length) sent = requests.items.slice(0, REQUESTS).map(requestRow);
  else if (signedIn && ["idle", "loading"].includes(requests.status)) sent = "loading";

  return {
    account: !account.ready ? "loading" : signedIn ? "in" : "out",
    lead,
    drawing: lead && !largeText,
    todo: jobs.slice(0, TO_DO).map((item) => toDoRow(item, reviews, unsent)),
    todoMore: jobs.length > TO_DO ? jobs.length : 0,
    problem: failed.length === 2 ? "both" : failed[0] || "",
    block: blockOf(request, send),
    requests: sent,
    checklist,
    guides: inUse ? guides.filter(({ category }) => category === inUse).slice(0, GUIDES).map(({ id }) => id) : GENERAL_GUIDES,
  };
}
