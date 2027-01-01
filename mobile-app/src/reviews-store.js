// Account → Reviews, held at app level: the signed-in user's finished jobs,
// each with their own review and the other side's (stores/reviews.js, which
// says what a load keeps and whose answer counts), for that page, for Home and
// for the count on the Account tab. The app has no listeners (the website's
// watch and timed checks): the jobs are loaded when someone signs in, again,
// quietly, when the app comes back to the foreground, when the Reviews page is
// shown and what it shows is more than STALE_AFTER old, and on pull-to-refresh.
//
// Reviews being written are held here too, so that a draft outlives its
// screen (Back, the Terms, another tab) and the app itself: each change is
// saved on the phone, under the account (see review-writing.js), and read back
// when that account signs in. A draft is dropped once its review is stored,
// or once it can no longer be sent (see spentDraftJobs). Reviews are sent from
// here, so that a send the screen stopped waiting for is reported when it
// ends, wherever the user is by then, and handled as one that ends in time.
//
// Nothing from one account is shown for another. The list changes hands in the
// same moment as the account does, and right after a switch of accounts, until
// the phone's drafts have been read, there are none. A send is reported only to
// the account that made it.
//
// The people blocked on this phone are kept here too (see moderation.js): the
// reviews they wrote are hidden wherever the app shows reviews. The list is
// the phone's, not an account's: it stays whoever signs in or out.
//
// The screens get it in two parts, useReviews() and useReviewDrafts(), each a
// new object only when something in it has changed: a key pressed in a review
// changes the drafts, and not what the lists show.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { WEBSITE } from "./app-context";
import { liteDb } from "./firebase";
import { onReturnToForeground } from "./foreground";
import { keepBlocked } from "./moderation";
import { createReviewsData, sendErrorKind } from "./reviews-data";
import { draftOf, draftsKey, readDraft, reportSend, reviewsToWrite, sendFailedText, spentDraftJobs, unsentJobs, writeCopy } from "./review-writing";
import { readJson, writeJson } from "./storage";
import { account, messages } from "./stores";
import { createReviews } from "./stores/reviews";
import { useStore } from "./stores/use-store";
import { copy } from "./web/content";
import { reviewDeadline, toMillis } from "./web/reviews";

// Shown again after this, the page Reviews loads again (quietly), so that one left
// open does not go on showing what was true then.
export { STALE_AFTER } from "./stores/requests";

// The site's clock, for a contractor profile's list (see loadPublishedReviews
// in reviews-data.js): the Date header of a request to the website, in whole
// seconds, so never ahead of the server. Null when it cannot be had, or has
// not come within SITE_TIME_LIMIT: while an offset is in use, every profile
// load waits for it, and a request that stalls instead of failing must not
// keep a profile loading. The time in the address keeps a cache on the way
// from answering with an old Date.
const SITE_TIME_LIMIT = 5000;
async function siteTime() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SITE_TIME_LIMIT);
  try {
    const response = await fetch(`${WEBSITE}?clock=${Date.now()}`, { method: "HEAD", signal: controller.signal });
    const time = Date.parse(response.headers.get("date") || "");
    return Number.isFinite(time) ? time : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// The app's one instance, on the signed-in user's Firestore lite connection, and the
// list it brings. That changes hands with the account (the requests do the same, see
// stores/index.js).
export const reviewsData = createReviewsData({ db: liteDb, siteTime });
const list = createReviews({ load: reviewsData.loadReviews, now: () => Date.now(), tell: messages.say });
const signedIn = () => account.store.get().uid;
account.onChange(() => list.signedIn(signedIn()));

// The drafts of `uid` before what the phone keeps for it has been read.
const noDrafts = (uid) => ({ uid, saved: {}, ready: false });

const without = (saved, jobIds) => Object.fromEntries(Object.entries(saved).filter(([jobId]) => !jobIds.includes(jobId)));

const ReviewsContext = createContext(null);
const DraftsContext = createContext(null);
export const useReviews = () => useContext(ReviewsContext);
export const useReviewDrafts = () => useContext(DraftsContext);

// Holds it all for the account signed in, and stands around every screen.
export function ReviewsProvider({ children }) {
  const [reviews, drafts] = useReviewsStore();
  return (
    <ReviewsContext.Provider value={reviews}>
      <DraftsContext.Provider value={drafts}>{children}</DraftsContext.Provider>
    </ReviewsContext.Provider>
  );
}

function useReviewsStore() {
  const uid = useStore(account.store, (now) => now.uid);
  const reviews = useStore(list.store);

  // Back in the foreground (see foreground.js): reviews may have been sent,
  // published or released meanwhile.
  useEffect(() => onReturnToForeground(AppState, () => list.reload({ quiet: true })), []);

  // A job's stage follows the clock (liveStage): it can be reviewed from its
  // completion until its deadline. `now` is the time that the list and the count
  // go by: when the list came, then the last time that the clock changed
  // something in it. That is a job's move to another group, or the moment a
  // review of the user's own is public (past already when it comes, unless the
  // phone's clock is slow). So they are drawn again right then, without a reload;
  // what the server has by then is read at the next load. A timer waits at most
  // about 24 days.
  const [moved, setMoved] = useState(() => Date.now());
  const now = Math.max(reviews.loadedAt, moved);
  useEffect(() => {
    const times = reviews.items
      .flatMap(({ job, own }) => [toMillis(job.completedAt), reviewDeadline(job), toMillis(own?.visibleFrom)])
      .filter((time) => time > now);
    if (!times.length) return undefined;
    const timer = setTimeout(() => setMoved(Date.now()), Math.min(Math.min(...times) - Date.now() + 100, 2147483647));
    return () => clearTimeout(timer);
  }, [reviews.items, moved]);

  // The drafts of the account signed in: { uid, saved, ready }, `saved` being
  // each draft as it was saved, by job id. `ready` once what the phone keeps
  // for the account has been read: until then nothing is written over it, and
  // a change made meanwhile is kept over what is read. `draftsNow` is the
  // latest, for changes made one after the other before a redraw.
  const [drafts, setDrafts] = useState(() => noDrafts(uid));
  const draftsNow = useRef(drafts);
  const showDrafts = useCallback((next) => {
    draftsNow.current = next;
    setDrafts(next);
  }, []);

  // Changes the drafts of the account signed in, and saves them on the phone.
  // Each change is saved at once: a draft has to outlive the app being closed.
  const changeDrafts = useCallback(
    (change) => {
      const current = draftsNow.current;
      if (!current.uid || current.uid !== signedIn()) return;
      const saved = change(current.saved);
      showDrafts({ ...current, saved });
      if (current.ready) writeJson(draftsKey(current.uid), saved);
    },
    [showDrafts],
  );

  useEffect(() => {
    showDrafts(noDrafts(uid));
    if (!uid) return undefined;
    let current = true;
    readJson(draftsKey(uid), {}).then((stored) => {
      const shown = draftsNow.current;
      if (!current || shown.uid !== uid) return;
      const kept = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
      const saved = { ...kept };
      Object.entries(shown.saved).forEach(([jobId, draft]) => {
        saved[jobId] = { ...draftOf(kept, jobId), ...draft };
      });
      showDrafts({ uid, saved, ready: true });
      if (Object.keys(shown.saved).length) writeJson(draftsKey(uid), saved);
    });
    return () => {
      current = false;
    };
  }, [uid, showDrafts]);

  // A draft is done with once a load shows its review stored (sent from
  // another device, say), or no longer lists its job, or shows the job's
  // review period over for a day (see spentDraftJobs): it can no longer be
  // sent, and would stay on the phone for good.
  useEffect(() => {
    if (!drafts.ready || drafts.uid !== reviews.uid) return;
    const spent = spentDraftJobs(drafts.saved, reviews, Date.now());
    if (spent.length) changeDrafts((saved) => without(saved, spent));
  }, [reviews, drafts, changeDrafts]);

  const setReviewDraft = useCallback(
    (jobId, patch) => changeDrafts((saved) => ({ ...saved, [jobId]: { ...draftOf(saved, jobId), ...patch } })),
    [changeDrafts],
  );
  const clearReviewDraft = useCallback((jobId) => changeDrafts((saved) => without(saved, [jobId])), [changeDrafts]);

  // A send begins and ends in reviewsData, where React does not see it: counted,
  // so that what shows it (`sending`, below) is drawn again at both.
  const [sends, countSend] = useReducer((n) => n + 1, 0);

  // Sends the review of `item` (one of `reviews.items`) from its checked draft
  // (`entered`: rating, scores, text), as the website's submitLiveReview: the
  // screen waits for it at most SEND_TIMEOUT, and the result is handled the
  // same whenever it comes, in time or later (see reportSend), and only for
  // the account that sent it. The draft is marked as sent first, so that a
  // send cut short (by the app being closed, say) shows on the job's card as
  // one that may not have arrived.
  // - Stored: the toast says so, the job counts as stored (markStored, so its
  //   write screen gives way to Account → Reviews even when the reload that
  //   follows fails, as it may on the connection that made the send slow), and
  //   the draft is dropped.
  // - Failed: the toast says why, and the draft is kept. A refusal is not a
  //   send that may not have arrived: the server answered, and sending it
  //   again will not help, so the draft loses its mark (see writeCopy.unsent).
  // - Still on its way at SEND_TIMEOUT: the toast says so, and the result is
  //   handled as above when it comes.
  // Resolves to true when the review was stored in time.
  const sendReviewDraft = useCallback(
    async (item, entered) => {
      const forUid = signedIn();
      if (!forUid) return false;
      const jobId = item.job.id;
      setReviewDraft(jobId, { sentAt: Date.now() });
      const send = reviewsData.sendReview(forUid, item, entered);
      countSend();
      send.promise.then(countSend, countSend);
      return reportSend(send, {
        stillHere: () => signedIn() === forUid,
        slow: () => messages.say(writeCopy.slow),
        stored: (published, late) => {
          list.stored(jobId);
          clearReviewDraft(jobId);
          messages.say(published && !late ? copy.reviews.published : copy.liveReviews.sentToast);
        },
        failed: (error) => {
          console.warn("Could not send review", error?.code || error);
          if (sendErrorKind(error) === "refused") setReviewDraft(jobId, { sentAt: null });
          messages.say(sendFailedText(error));
        },
      });
    },
    [setReviewDraft, clearReviewDraft],
  );

  // The people blocked on this phone, as account ids: [] until the list kept
  // on the phone has been read, when the app starts. `block(authorUid)` adds
  // one, `unblockAll()` empties it; each change is saved on the phone at once.
  const [blocked, setBlocked] = useState([]);
  const blockedList = useRef(null);
  useEffect(() => {
    blockedList.current = keepBlocked(AsyncStorage, setBlocked);
  }, []);
  const block = useCallback((authorUid) => blockedList.current?.block(authorUid), []);
  const unblockAll = useCallback(() => blockedList.current?.unblockAll(), []);

  const ownDrafts = useMemo(() => (drafts.uid === uid ? drafts.saved : {}), [drafts, uid]);
  // The draft of the review of `jobId`, or a new one (see readDraft).
  const reviewDraft = useCallback(
    (jobId) => {
      const item = reviews.items.find((entry) => entry.job.id === jobId);
      return readDraft(draftOf(ownDrafts, jobId), item?.role);
    },
    [reviews.items, ownDrafts],
  );
  // The jobs whose review is on its way, by id, also once the screen has stopped
  // waiting for it.
  const sending = useMemo(
    () => reviews.items.filter((item) => reviewsData.isSending(uid, item)).map(({ job }) => job.id),
    [reviews.items, uid, sends],
  );
  // Those whose review may not have arrived. The drafts change with each key pressed
  // in one, and this list hardly ever: it is a new one only when it has changed, as
  // whatever shows it is drawn again then. (No id of a document has a slash.)
  const unsentIds = unsentJobs(reviews.items, ownDrafts, sending).join("/");
  const unsent = useMemo(() => (unsentIds ? unsentIds.split("/") : []), [unsentIds]);
  return [
    useMemo(
      () => ({ reviews, reloadReviews: list.reload, reviewsWaiting: reviewsToWrite(reviews, now), reviewsData, sending, unsent, now, blocked, block, unblockAll }),
      [reviews, sending, unsent, now, blocked, block, unblockAll],
    ),
    useMemo(
      () => ({ reviewDraft, setReviewDraft, clearReviewDraft, sendReviewDraft }),
      [reviewDraft, setReviewDraft, clearReviewDraft, sendReviewDraft],
    ),
  ];
}
