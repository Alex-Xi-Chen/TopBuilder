// Pure review logic for the public site: deadlines, stages, validation,
// averages and ids. No browser APIs, so node tests cover it. The security
// rules in firestore.rules are the authority; this mirrors them for the UI.

export const REVIEW_DAYS = 14;
const DAY_MS = 86400000;
const SCORE_COUNT = { homeowner: 5, contractor: 4 };

// Firestore Timestamp-like, Date or finite number -> milliseconds, else null.
export function toMillis(value) {
  if (value && typeof value.toMillis === "function") {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function reviewDeadline(job) {
  const completed = toMillis(job && job.completedAt);
  return completed === null ? null : completed + REVIEW_DAYS * DAY_MS;
}

export const reviewId = (jobId, side) => `${jobId}_${side}`;
export const otherSide = (side) => (side === "homeowner" ? "contractor" : "homeowner");

export function roleIn(job, uid) {
  if (!job || !uid) return null;
  if (job.homeownerUid === uid) return "homeowner";
  if (job.contractorUid === uid) return "contractor";
  return null;
}

// own: the viewer's review or null; other: { state: "none" | "hidden" | "visible" }.
export function jobStage({ job, own, other, now }) {
  const completed = toMillis(job && job.completedAt);
  const deadline = reviewDeadline(job);
  if (own) {
    if (other && other.state === "visible") return "published";
    if (deadline !== null && now >= deadline) return "published";
    return "sent";
  }
  if (completed === null || now < completed) return "upcoming";
  return now >= deadline ? "closed" : "write";
}

const isScore = (n) => Number.isInteger(n) && n >= 1 && n <= 5;

export function validateReview({ rating, scores, text } = {}, side) {
  const errors = {};
  if (!isScore(rating)) errors.rating = true;
  if (!Array.isArray(scores) || scores.length !== SCORE_COUNT[side] || !scores.every(isScore)) {
    errors.scores = true;
  }
  const length = typeof text === "string" ? text.trim().length : 0;
  if (length < 20 || length > 2000) errors.text = true;
  return errors;
}

export function summarize(reviews, size) {
  if (!reviews || !reviews.length) return null;
  const count = reviews.length;
  const mean = (values) => values.reduce((a, b) => a + b, 0) / count;
  return {
    count,
    rating: mean(reviews.map((r) => r.rating)),
    scores: Array.from({ length: size }, (_, i) => mean(reviews.map((r) => r.scores[i]))),
  };
}

// The review the page stores: exactly the fields the rules check, with the
// job's fields copied as staff entered them (the rules compare them). `time`
// gives the SDK's values: server() is the server's clock (serverTimestamp),
// at(seconds, nanoseconds) a Timestamp. A first review is hidden until the end
// of the review period, built from the stored seconds and nanoseconds because
// the rules want exactly 14 days later. A second review (the other side's is
// already stored) is visible from the time it is written.
export function reviewDocument({ job, role, uid, draft, second }, time) {
  const homeowner = role === "homeowner";
  const { seconds, nanoseconds } = job.completedAt;
  return {
    jobId: job.id,
    side: role,
    authorUid: uid,
    aboutUid: homeowner ? job.contractorUid : job.homeownerUid,
    rating: draft.rating,
    scores: [...draft.scores],
    text: draft.text.trim(),
    service: job.service,
    authorDisplay: homeowner ? job.homeownerDisplay : job.contractorName,
    completedAt: job.completedAt,
    createdAt: time.server(),
    visibleFrom: second ? time.server() : time.at(seconds + (REVIEW_DAYS * DAY_MS) / 1000, nanoseconds),
    ...(second && homeowner ? { paired: true } : {}),
  };
}

// Only the homeowner's side belongs on the public profile. The rules accept
// this marker only in the same write that publishes a completed pair.
export function publishFields(side, serverTime) {
  return side === "homeowner" ? { visibleFrom: serverTime, paired: true } : { visibleFrom: serverTime };
}
