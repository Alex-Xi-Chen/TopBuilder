// Copied from src/reviews.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// Pure logic for the public site's reviews and contractor profiles:
// deadlines, stages, validation, averages, ids and the profile's description.
// No browser APIs, so node tests cover it. The security rules in
// firestore.rules are the authority; this mirrors them for the UI.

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

// What reviewTextProblem looks for. A North American phone number: 10 digits,
// optionally after +1, in groups of 3, 3 and 4 with brackets, spaces, dots,
// hyphens or dashes between them, and not part of a longer run of digits, so
// prices, years and measurements pass. The area code and the exchange code
// start with 2 to 9, as they always do, so a 10-digit store or order number
// with a group that starts with 0 or 1 is not taken for one. Any
// kind of space or dash counts (a number copied from a web page or a contact
// card often has no-break ones, and a minus sign may stand for a dash), and so
// do the full-width digits, brackets, dashes and plus that an input method
// for Chinese or Japanese types, and the prolonged sound mark ("ー", full or
// half width) that a Japanese one types for "-" in kana mode. These count only
// between digits, so words are left alone. The ideographic and full-width full
// stops ("。", "．", "｡") count only when the same one separates both groups,
// as in 416。555。0199, because Chinese and Japanese put no space after a full
// stop: "层高是280。600-1200宽" is a sentence that ends in a number, then a
// range. An ASCII full stop counts when no space follows it (416.555-0199), so
// "Total was 850. 300-1200 is what others quoted." passes, but "280.600-1200"
// does not. A line break does not count, nor does the ideographic comma ("、"),
// which often separates numbers in a list. It does without a lookbehind, which
// Safari before 16.4 cannot parse: the whole site would fail to load there.
const DIGIT = String.raw`[\d\uFF10-\uFF19]`;
const CODE = String.raw`[2-9\uFF12-\uFF19]${DIGIT}{2}`;
const GAP = String.raw`(?:[\t\p{Zs}\p{Pd}\u2212\u30FC\uFF70]|\.(?!\s)){0,3}`;
const STOP = String.raw`[\u3002\uFF0E\uFF61]`;
const PHONE = new RegExp(
  String.raw`(?:^|[^\d\uFF10-\uFF19])(?:[+\uFF0B][1\uFF11]${GAP})?[(\uFF08]?${CODE}[)\uFF09]?(?:${GAP}${CODE}${GAP}|(${STOP})${CODE}\1)${DIGIT}{4}(?!${DIGIT})`,
  "u",
);
const EMAIL = /[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/i;
// A web address: http://, https:// or www. in any case, a common short link
// ("bit.ly/…"), or a word ending in a common domain suffix, such as
// "example.ca". The suffix counts in lower case only: a capitalised word after
// a full stop is the next sentence with its space left out ("on time.Me and my
// husband").
const LINK = /https?:\/\/|\bwww\.|\b(?:bit\.ly|youtu\.be|linktr\.ee|goo\.gl|amzn\.to)\//i;
const DOMAIN = /[A-Za-z0-9-]\.(?:com|ca|net|org|io|co|info|biz|me|app|dev|xyz|online|site|shop)\b/;
// Insults aimed at a person and common slurs, one line each with its usual
// forms, matched as whole words in any case. A word is a run of Latin letters,
// so one written right against Chinese or Japanese text, with no space between,
// is a word of its own ("这个老板就是个asshole"). Mild words (damn, hell, crap) are
// not on it, and neither are words often meant innocently: "retard" is a delay
// in French, and Kike is short for Enrique. A few words on it have a rare
// innocent sense (a bastard file, retarded mortar, a fag for a cigarette in
// Britain); as insults they are far more common, and whoever meant the other
// sense can tell which word it was and put it another way.
const ABUSIVE_WORDS = new Set([
  "arsehole", "arseholes",
  "asshole", "assholes",
  "bastard", "bastards",
  "bitch", "bitches",
  "cocksucker", "cocksuckers",
  "cunt", "cunts",
  "dickhead", "dickheads",
  "douchebag", "douchebags",
  "dumbass", "dumbasses",
  "fuck", "fucks", "fucked", "fucker", "fuckers", "fucking", "fuckin",
  "jackass", "jackasses",
  "motherfucker", "motherfuckers", "motherfucking",
  "scumbag", "scumbags",
  "shithead", "shitheads",
  "slut", "sluts",
  "twat", "twats",
  "wanker", "wankers",
  "whore", "whores",
  "fag", "fags",
  "faggot", "faggots",
  "nigga", "niggas",
  "nigger", "niggers",
  "paki", "pakis",
  "raghead", "ragheads",
  "retarded",
  "towelhead", "towelheads",
  "tranny", "trannies",
  "wetback", "wetbacks",
]);

// What a review's text must leave out under the rules for reviews in the
// Terms, as far as a simple check can tell: "contact" (a phone number or an
// email address), "link" (a web address) or "language" (a word from the list
// above), checked in that order, or null. Apple's guideline 1.2 asks an app
// that shows what its users write to filter it, and the security rules cannot
// check what a text says, so the review forms check it before sending: the
// website's, and the app's, which gets this file through sync-web.
export function reviewTextProblem(text) {
  if (typeof text !== "string") return null;
  if (PHONE.test(text) || EMAIL.test(text)) return "contact";
  if (LINK.test(text) || DOMAIN.test(text)) return "link";
  const words = text.toLowerCase().match(/\p{Script=Latin}+/gu) || [];
  return words.some((word) => ABUSIVE_WORDS.has(word)) ? "language" : null;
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

// The contractor profile's time queries (its list and its checks for reviews
// released since) ask for reviews visible up to a minute before now, by this
// device's clock corrected by `offset` (from the site's Date header, once a
// fast clock has been refused, and measured again while in use, see
// clockOffsetFrom). The rules refuse a cutoff later than the server's time, so
// a clock that runs a little fast is not refused. Paired reviews reach an open
// profile at once through a listener; this margin only delays one-sided
// reviews released at their deadline.
export const LIST_MARGIN_MS = 60000;
export const listTime = (now, offset = 0) => now + (Number.isFinite(offset) ? offset : 0) - LIST_MARGIN_MS;

// The offset in use once the site's clock (`time`) has been read again, at
// `now` by this device's clock: the device's clock may have been set right
// since the offset was taken. Within half a minute of the site's clock it
// needs none, as before any refusal: a cutoff a minute behind its own clock is
// accepted with half a minute to spare, so it is not refused again at once.
// Further off, either way, the error as measured.
export const clockOffsetFrom = (time, now) => (Math.abs(time - now) <= LIST_MARGIN_MS / 2 ? 0 : time - now);

// How many of the times the profile knows (when each listed review became
// visible) a time query up to `through`, and after `after` if given, counts.
export function visibleCount(times, through, after = -Infinity) {
  return times.filter((at) => at !== null && at > after && at <= through).length;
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

// Whether a stored review was made public before the end of the review period.
// A first review is hidden until completedAt + 14 days, the time reviewDeadline
// gives for the completedAt the review copies (see reviewDocument), so an
// earlier visibleFrom means it was published: sent second, visible from the
// time it was written, or published since by the other side's update, or by
// the author's own repair of the pair (publishPair in main.js, from another
// tab, say), which writes the same (publishFields, at that update's server
// time, later than createdAt). The homeowner's side then also carries the
// paired marker, which counts on its own, as in onPublicProfile.
export function publishedEarly(review) {
  if (review?.paired === true) return true;
  const from = toMillis(review?.visibleFrom);
  const until = reviewDeadline(review);
  return from !== null && until !== null && from < until;
}

// Whether a homeowner's review is on the contractor's public profile, as the
// rules' list allows it: paired, or visible by `now`. The marker is written
// only with visibleFrom at the server's time of that same write, so a pair
// just published counts at once, also on a device whose clock is behind the
// server's (by seconds, or by a fraction of a millisecond). A review published
// without it (by an older version of the site) is judged by the clock.
export function onPublicProfile(review, now) {
  if (review?.side !== "homeowner") return false;
  const from = toMillis(review.visibleFrom);
  return review.paired === true || (from !== null && from <= now);
}

// Whether `id` can name a Firestore document, by Firestore's rules for ids:
// not empty, no "/", not "." or "..", not reserved (__…__), at most 1,500
// bytes of UTF-8. A profile link that fails names no contractor. Read anyway,
// the SDK would throw (a slash) or the server refuse it, and a leading slash
// would even read another contractor: "/c1" is contractors/c1 to the SDK.
export function isDocumentId(id) {
  return typeof id === "string" && id !== "" && !id.includes("/") && id !== "." && id !== ".."
    && !/^__.*__$/s.test(id) && new TextEncoder().encode(id).length <= 1500;
}

// A page's meta description from text staff typed (a contractor's intro): its
// first paragraph, split at line breaks as the profile shows it, with spaces
// collapsed, and at most DESCRIPTION_MAX characters (about what search results
// show). A longer one ends at the last whole word that fits, less any
// punctuation left there, with "…" after it; a single word longer than that is
// cut inside it. Characters are counted as code points, so an emoji is never
// split in half.
export const DESCRIPTION_MAX = 160;
export function metaDescription(text, max = DESCRIPTION_MAX) {
  const first = typeof text === "string" ? text.split(/\n+/).find((line) => line.trim()) || "" : "";
  const flat = first.replace(/\s+/g, " ").trim();
  const chars = Array.from(flat);
  if (chars.length <= max) return flat;
  const room = chars.slice(0, max - 1).join("");
  const end = chars[max - 1] === " " ? room.length : room.lastIndexOf(" ");
  return `${(end > 0 ? room.slice(0, end) : room).replace(/[\s,;:.–—-]+$/, "")}…`;
}
