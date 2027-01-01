// Two-way reviews in the app: Account → Reviews and contractor profiles. This
// is the website's Firestore code for reviews (src/main.js: loadLiveReviews,
// loadJobReviews, readOtherReview, hiddenSides, publishPair, finishPublishing,
// sendLiveReview, publishReview, loadLiveProfile, publicReviewsQuery,
// loadPublishedReviews, siteClock and recheckClock) on Firestore lite, with its
// comments. The app reads what the website reads and stores exactly the
// documents it stores: reviewDocument and publishFields, from the website's
// reviews.js through sync-web. The security rules (firestore.rules) decide;
// this follows them.
//
// Every read and write goes to the server at the time it is made: lite has no
// cache and no listen stream. A read without a connection fails, and so does a
// load that stalls (see LOAD_TIMEOUT), so a screen shows the failure, never an
// empty list from a local copy; and a review the rules hide is judged at the
// time of each read, never by an older stream. The website's listeners and
// timed checks have no counterpart here: the screens load again when they are
// shown, when the app comes back to the foreground, and on pull-to-refresh.
//
// What it needs is passed in (a lite Firestore instance, the device's clock,
// and the site's clock), and it imports nothing from React Native, so Node
// tests run it against the emulator (test/reviews-data.test.mjs).
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from "firebase/firestore/lite";
import {
  clockOffsetFrom, isDocumentId, jobStage, listTime, otherSide, publishedEarly, publishFields, reviewDeadline, reviewDocument,
  reviewId, roleIn, summarize, toMillis, validateReview,
} from "./web/reviews.js";

// A request on a poor connection can take a long time to fail. A screen must
// not wait with it, so a review that has not gone through in this time is
// reported as slow; the send goes on, and its result is reported when it comes.
export const SEND_TIMEOUT = 15000;

// Lite gives a request no time limit of its own. On a connection that stalls
// (a weak signal, a captive portal) a read can wait a minute or more before it
// fails, and on Android it may never; the website's SDK answers from its cache
// within seconds, and the page shows the failure. A load that has not finished
// in this time fails the same way (code deadline-exceeded), so its screen shows
// the failure, with Try again. Its requests cannot be stopped: what they bring
// after all is in the error, as `late` (see stores/reviews.js). Long enough for a
// slow connection, and for a profile's reading of the site's clock (which gives up
// after 5 seconds). The end-to-end check (test/app-check/reviews.cjs) lets a held
// load go on within it.
export const LOAD_TIMEOUT = 20000;

// A write whose answer did not come may still have been stored (see
// sendLiveReview). The review is read back at once, then again after each of
// these waits while no reading gets through: a connection that has just
// dropped is often still down a moment later. Five minutes of waits in all,
// counted in readings, so time in the background, where timers do not run,
// does not use them up. A reading that has not answered in READ_BACK_LIMIT
// counts as failed: lite gives a request no time limit (see LOAD_TIMEOUT).
const READ_BACK_WAITS = [1000, 2000, 4000, 8000, 15000, ...Array(9).fill(30000)];
const READ_BACK_LIMIT = 10000;

// Contractors rate a client in four areas (copy.reviews.clientCategories), as
// validateReview checks.
const CLIENT_SCORES = 4;

// Stars and scores can be shown, and averaged, only when they have the shape
// the rules give them; staff could have changed a review by hand.
export function wellFormed(review, side) {
  const errors = validateReview(review || {}, side);
  return !errors.rating && !errors.scores;
}

// jobStage() counts a sent review as published once this device's clock passes
// the deadline. A clock running ahead gets there before the server does, and
// the server still hides the other review: the job is shown as waiting until then.
export function liveStage(item, now) {
  const stage = jobStage({ ...item, now });
  return stage === "published" && item.other.state === "hidden" ? "sent" : stage;
}

// What contractors have said about this user as a client, once it can be read
// (null when nothing has been). Only well-formed reviews count.
export function clientRatingOf(items) {
  const aboutMe = items
    .filter((item) => item.role === "homeowner" && item.other.state === "visible" && wellFormed(item.other.review, "contractor"))
    .map((item) => item.other.review);
  return summarize(aboutMe, CLIENT_SCORES);
}

// Refused by the rules (sendReview has already tried twice), or by lite before
// it sends anything, because the job lacks a field the review copies (staff
// register jobs by hand): trying again will not help, unlike a connection that
// failed. Under lite, invalid-argument comes only from such a check on the
// device: it reports the server's own refusals of a request (HTTP 400) as
// failed-precondition.
export function sendErrorKind(error) {
  return error?.code === "permission-denied" || error?.code === "invalid-argument" ? "refused" : "failed";
}

const newestReview = (a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0);

// `db`: a Firestore lite instance. `now`: this device's clock. `siteTime`: the
// site's clock in milliseconds, from the Date header of a request to the site,
// or null when it cannot be had. A profile load can wait for it, so it has to
// give up rather than stall (the website waits 5 seconds at most).
// `loadTimeout`, `readBackWaits` and `readBackLimit`: see LOAD_TIMEOUT and
// READ_BACK_WAITS (tests make them shorter).
export function createReviewsData({
  db, now = Date.now, siteTime = async () => null,
  loadTimeout = LOAD_TIMEOUT, readBackWaits = READ_BACK_WAITS, readBackLimit = READ_BACK_LIMIT,
}) {
  // How far this device's clock is behind the server's (negative when it runs
  // fast). Set from the site's Date header once a time query has been refused,
  // then measured again at each profile load while in use (see recheckClock).
  let clockOffset = 0;

  // Reviews still on their way, by user and review: { promise, waiting, late }.
  // After "This is taking longer than usual" the review can be sent again; that
  // waits for the same write instead of starting a second one, which the rules
  // would refuse once the first is stored (a review is written once).
  const sendingReviews = new Map();
  const sendKey = (uid, { job, role }) => `${uid}|${reviewId(job.id, role)}`;

  // Account → Reviews: the user's finished jobs (as the homeowner, and as the
  // contractor when staff have approved them as one), each with the user's own
  // review and the other side's, newest first. Staff register jobs by hand, so
  // one without a usable completion date is left out with a warning, and so is
  // one whose review by this user the rules refuse to read: staff changed the
  // job's homeownerUid or contractorUid after the account first entered there
  // had written its review, which the rules keep from the account entered now
  // (and refuse it a review of its own there). A pair left half-published is
  // finished before this resolves (see finishPublishing). Any other read that
  // fails rejects: lite has no local copy to answer from, so no connection is
  // never mistaken for "no jobs". On a slow connection each answer that is waited
  // for before the next question is heard by the person, so the jobs as the
  // homeowner are asked for beside the contractor's record: everybody has those.
  async function loadReviews(uid) {
    const jobsBy = (field) => getDocs(query(collection(db, "jobs"), where(field, "==", uid)));
    const [contractor, asHomeowner] = await Promise.all([getDoc(doc(db, "contractors", uid)), jobsBy("homeownerUid")]);
    const isContractor = contractor.exists() && contractor.data().active === true;
    const snapshots = [asHomeowner, ...(isContractor ? [await jobsBy("contractorUid")] : [])];
    const jobs = new Map();
    snapshots.forEach((snapshot) => snapshot.docs.forEach((item) => jobs.set(item.id, { ...item.data(), id: item.id })));
    // A review copies completedAt as stored, so it has to be a timestamp (not text, or a number typed in the console).
    const usable = [...jobs.values()].filter((job) => {
      const dated = typeof job.completedAt?.toMillis === "function" && reviewDeadline(job) !== null;
      if (!dated) console.warn("Skipped a job without a completion date", job.id);
      return dated;
    });
    // readOtherReview takes a refusal as "hidden", so one from here is of the user's own review.
    const loaded = await Promise.all(usable.map((job) => loadJobReviews(job, roleIn(job, uid)).catch((error) => {
      if (error?.code !== "permission-denied") throw error;
      console.warn("Skipped a job whose review this account cannot read", job.id);
      return null;
    })));
    const items = loaded.filter(Boolean);
    items.sort((a, b) => toMillis(b.job.completedAt) - toMillis(a.job.completedAt));
    return { isContractor, items: await finishPublishing(items, uid) };
  }

  // Pairs where both reviews are in but one is still hidden, before the deadline:
  // the update that publishes the first review after the second did not get
  // through (the connection dropped, or the screen stopped waiting), or both were
  // sent at the same moment and each waits for the deadline. The rules let
  // either party publish either review then, so this finishes it, once per load.
  // Returns the items, with each pair it tried to publish read again.
  async function finishPublishing(items, uid) {
    const changed = await Promise.all(items.map((item) => publishPair(item, uid)));
    return items.map((item, index) => changed[index] || item);
  }

  // The hidden side or sides of a pair that can be published now: both reviews
  // are in, the deadline has not passed, and one is still hidden.
  function hiddenSides({ job, role, own, other }, time) {
    if (!own || other.state === "none" || time >= reviewDeadline(job)) return [];
    const sides = [];
    if (other.state === "hidden") sides.push(otherSide(role));
    if (toMillis(own.visibleFrom) > time) sides.push(role);
    return sides;
  }

  // Publishes them, unless this user's review of the job is still being sent
  // (that send publishes the other itself). Best effort: a refusal is only
  // logged. Returns the pair read again, or null when nothing was tried. It is
  // read again after a refusal too: the other side's update, or another load
  // (the app coming back to the foreground as the tab is shown), may have
  // published it first, and the rules refuse publishing a review twice. The
  // website's watch reads it again then (watchJobReviews); the app has none.
  async function publishPair(item, uid) {
    const sides = hiddenSides(item, now());
    if (!sides.length || sendingReviews.has(sendKey(uid, item))) return null;
    await Promise.all(sides.map((side) => publishReview(item.job, side)));
    return loadJobReviews(item.job, item.role).catch((error) => {
      console.warn("Could not read the reviews again", item.job.id, error);
      return null;
    });
  }

  async function loadJobReviews(job, role) {
    const checkedAt = now();
    // Visibility depends on request.time. On the website an open listen stream
    // can still refuse a just-published review, so it asks the server again; a
    // lite read is a request of its own, judged when it is made: one is enough.
    const [own, other] = await Promise.all([
      getDoc(doc(db, "reviews", reviewId(job.id, role))),
      readOtherReview(job, role),
    ]);
    // Only well-formed reviews count towards the client rating (see clientRatingOf).
    if (role === "homeowner" && other.state === "visible" && !wellFormed(other.review, "contractor")) {
      console.warn("Skipped a malformed review", reviewId(job.id, "contractor"));
    }
    return { job, role, own: own.exists() ? own.data() : null, other, checkedAt };
  }

  // The other side's review of a job: { state: "visible", review }, "none", or
  // "hidden" while the rules keep it from this user (it exists, see firestore.rules).
  async function readOtherReview(job, role) {
    try {
      const snapshot = await getDoc(doc(db, "reviews", reviewId(job.id, otherSide(role))));
      return snapshot.exists() ? { state: "visible", review: snapshot.data() } : { state: "none" };
    } catch (error) {
      if (error?.code === "permission-denied") return { state: "hidden" };
      throw error;
    }
  }

  // Sends the user's review of a job, once: a second call while the first is on
  // its way returns the same send (see sendingReviews). `promise` resolves to
  // true when the review is published straight away; `waiting` and `late` are
  // the screen's, as on the website (submitLiveReview and watchLateReview).
  function sendReview(uid, item, draft) {
    const key = sendKey(uid, item);
    let send = sendingReviews.get(key);
    if (!send) {
      send = { promise: sendLiveReview(item, draft, uid), waiting: 0, late: false };
      sendingReviews.set(key, send);
      const done = () => sendingReviews.delete(key);
      send.promise.then(done, done);
    }
    return send;
  }

  const isSending = (uid, item) => sendingReviews.has(sendKey(uid, item));

  // Stores the user's review of a job (reviewDocument builds it). The first
  // review of a job stays hidden until the end of the review period. The second
  // is visible from the time it is written; then, if the first is still hidden
  // from this user, a separate update publishes it. The rules allow that update
  // only once this review is stored, so nobody can learn anything about the other
  // review before committing their own. If the update does not get through, the
  // review still counts as sent: the next load of the tab finishes it (see
  // finishPublishing). If the other review lands between reading it and writing,
  // the rules refuse the write; it is read again and sent once more. Refused
  // again, it may be because the review is already stored (by a send the screen
  // stopped waiting for, or from another device): read back (see readBack), it
  // counts as sent, and as published when the stored review is public already.
  // Unlike the website's SDK, lite sends a write once and never again: when
  // the answer to a write is lost (the connection dropped, or the app went to
  // the background, after the server had it), the write fails although the
  // review is stored. So after a failure other than a refusal, the review is
  // read back too: at once, and while the connection stays down, again for a
  // few minutes (see READ_BACK_WAITS). Stored, it counts as sent, as above.
  // The send fails, with the write's own error, when a reading finds no review
  // (the write never reached the server), or when no reading gets through in
  // that time; the screen keeps the draft, and the next load shows what the
  // server has. A screen that has stopped waiting (SEND_TIMEOUT) is told the
  // result when it comes, and Send pressed again meanwhile waits for this one.
  // A send that fails before its write (no connection at all) fails at once.
  // Returns true when the review is published straight away.
  async function sendLiveReview({ job, role }, entered, uid) {
    // As it was when it was sent: the screen keeps the draft, which can change meanwhile.
    const draft = { rating: entered.rating, scores: [...entered.scores], text: entered.text };
    const own = doc(db, "reviews", reviewId(job.id, role));
    const time = { server: serverTimestamp, at: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds) };
    for (let attempt = 1; ; attempt += 1) {
      const other = (await readOtherReview(job, role)).state;
      try {
        await setDoc(own, reviewDocument({ job, role, uid, draft, second: other !== "none" }, time));
      } catch (error) {
        if (error?.code !== "permission-denied") {
          const stored = await readBack(own).catch(() => null);
          if (!stored?.exists()) throw error;
          // Sent second, it publishes the first, as when the answer comes (below).
          if (other === "hidden") await publishReview(job, otherSide(role));
          return publishedEarly(stored.data());
        }
        if (attempt === 1) continue;
        const stored = await readBack(own);
        if (!stored.exists()) throw error;
        // Sent as the second review, or sent first and published since, by the
        // other side's update or by this user's own repair (publishPair, from
        // another device, say): either way at a time later than createdAt.
        return publishedEarly(stored.data());
      }
      if (other === "hidden") await publishReview(job, otherSide(role));
      return other !== "none";
    }
  }

  // The user's review, read back for a send (see sendLiveReview): the answer
  // of the first reading that gets through, made at once or after one of
  // readBackWaits. When none gets through, the last failure. A refusal ends it
  // at once: the author may always read their own review, so someone else is
  // signed in by then (or no one), and waiting would not help.
  async function readBack(ref) {
    let failure;
    for (const wait of [0, ...readBackWaits]) {
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      try {
        return await bounded(getDoc(ref), readBackLimit);
      } catch (error) {
        if (error?.code === "permission-denied") throw error;
        failure = error;
      }
    }
    throw failure;
  }

  // Publishes a hidden review of a job once both are in: the only update the
  // rules allow. Returns false, with a warning, when it does not get through.
  async function publishReview(job, side) {
    try {
      await updateDoc(doc(db, "reviews", reviewId(job.id, side)), publishFields(side, serverTimestamp()));
      return true;
    } catch (error) {
      console.warn("Could not publish a review yet", reviewId(job.id, side), error);
      return false;
    }
  }

  // A contractor's profile. Only an active contractors/{uid} with a name is
  // shown; the rules refuse an inactive one to everyone but its owner, so a
  // refusal reads as "missing" too. An id that cannot name a document is not
  // read at all (see isDocumentId). Read anyway, the SDK would throw at a slash
  // (invalid-argument, which also reads as "missing"), and the server would
  // refuse the others: the website's SDK reports that as invalid-argument too,
  // but lite reports every HTTP 400 as failed-precondition, which would reject
  // like any other failure. A list that fails still shows the contractor, with
  // reviewsError. Any other failure rejects.
  async function loadProfile(uid) {
    const missing = { status: "missing", contractor: null, reviews: [], reviewsError: false };
    if (!isDocumentId(uid)) return missing;
    // One reading of the site's clock for the whole load, measured while the
    // contractor is read, so it adds no wait.
    const ask = siteClock();
    const clock = recheckClock(ask);
    let data;
    try {
      const snapshot = await getDoc(doc(db, "contractors", uid));
      data = snapshot.exists() ? snapshot.data() : null;
    } catch (error) {
      if (error?.code === "permission-denied" || error?.code === "invalid-argument") return missing;
      throw error;
    }
    // Typed by staff in the console: anything unexpected is shown as nothing.
    const text = (value) => (typeof value === "string" ? value.trim() : "");
    if (data?.active !== true) return missing;
    if (!text(data.name)) {
      // The heading and the request note need the name, so a profile without
      // one is not shown. Staff see why in the development log.
      console.warn("Skipped a contractor without a name", uid);
      return missing;
    }
    const contractor = {
      name: text(data.name),
      // Only text: the screen shows the keys it knows and leaves out the rest.
      services: Array.isArray(data.services) ? data.services.filter((key) => typeof key === "string") : [],
      area: text(data.area),
      intro: text(data.intro),
    };
    await clock;
    let reviewsError = false;
    const reviews = await loadPublishedReviews(uid, ask).catch((error) => {
      console.warn("Could not load reviews", error);
      reviewsError = true;
      return [];
    });
    return { status: "ready", contractor, reviews, reviewsError };
  }

  // The reviews a contractor's profile lists, as the rules allow the list: the
  // homeowner's side only, visible by `through` (the time query), or paired.
  function publicReviewsQuery(uid, through = null) {
    return query(
      collection(db, "reviews"),
      where("aboutUid", "==", uid),
      where("side", "==", "homeowner"),
      through === null ? where("paired", "==", true) : where("visibleFrom", "<=", Timestamp.fromMillis(through)),
    );
  }

  // The time query covers older website versions and one-sided reviews that
  // reach their deadline without a write. The paired query needs no device
  // time; the website listens to it, and here it is read with the time query,
  // the two merged by id. Either failing fails the list: one alone would
  // misstate the reviews. Only well-formed reviews are listed, newest first.
  async function loadPublishedReviews(uid, ask) {
    let through = listTime(now(), clockOffset);
    const timed = getDocs(publicReviewsQuery(uid, through)).catch(async (error) => {
      if (error?.code !== "permission-denied") throw error;
      // A device clock more than a minute fast puts the cutoff in the future.
      // Correct it by the site's HTTP date for the retry (the load's one reading,
      // see siteClock), by the error as measured, however small, since this
      // cutoff was refused. Firestore is still the authority on visibility.
      const time = await ask();
      if (time !== null) {
        clockOffset = time - now();
        through = listTime(now(), clockOffset);
      }
      return getDocs(publicReviewsQuery(uid, through));
    });
    const snapshots = await Promise.all([timed, getDocs(publicReviewsQuery(uid))]);
    const reviews = new Map();
    // The document id last: Report and Block name a review by it, and a field
    // named id that staff typed by hand must not take its place.
    snapshots.forEach((snapshot) => snapshot.docs.forEach((item) => reviews.set(item.id, { ...item.data(), id: item.id })));
    return [...reviews.values()]
      .filter((review) => {
        if (!wellFormed(review, "homeowner")) console.warn("Skipped a malformed review", review.id);
        return wellFormed(review, "homeowner");
      })
      .sort(newestReview);
  }

  // One reading of the site's clock for a load, a retry it makes included: the
  // first call asks the site, later ones get the same answer, so each load asks
  // at most once. An answer used again a moment later only puts the cutoff that
  // much earlier, never ahead of the server. A reading that fails is null.
  function siteClock() {
    let reading = null;
    return () => (reading ||= Promise.resolve()
      .then(siteTime)
      .then((time) => (Number.isFinite(time) ? time : null), () => null));
  }

  // While an offset is in use, a load measures it again before it sets its
  // cutoff. The device's clock may have been set right since (by a time sync,
  // or by hand), and the old offset would list releases late by the old error
  // until the app is restarted. Once the clock agrees with the site's, the
  // offset goes back to none (see clockOffsetFrom), and these requests stop: a
  // device whose time query was never refused never asks. Without an answer
  // the offset stays, and a refused query still falls back as before.
  async function recheckClock(ask) {
    if (clockOffset === 0) return;
    const time = await ask();
    if (time !== null) clockOffset = clockOffsetFrom(time, now());
  }

  // A load, failed once it has taken longer than loadTimeout (see
  // LOAD_TIMEOUT), or a single request, once it has taken longer than `limit`. The
  // error then has what may still come as `late`, a promise.
  function bounded(load, limit = loadTimeout) {
    let timer;
    const timeUp = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(`No answer in ${limit} ms.`), { code: "deadline-exceeded", late: load })), limit);
    });
    return Promise.race([load, timeUp]).finally(() => clearTimeout(timer));
  }

  return {
    loadReviews: (uid) => bounded(loadReviews(uid)),
    sendReview,
    isSending,
    loadProfile: (uid) => bounded(loadProfile(uid)),
  };
}
