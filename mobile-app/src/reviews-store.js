// Account → Reviews, held at app level: the signed-in user's finished jobs,
// each with their own review and the other side's (see reviews-data.js), for
// the Reviews tab and the count on the Account tab. The app has no listeners
// (the website's watch and timed checks): the jobs are loaded when someone
// signs in, again, quietly, when the app comes back to the foreground, when
// the Reviews tab is shown and what it shows is more than STALE_AFTER old, and
// on pull-to-refresh.
//
// Reviews being written are held here too, so that a draft outlives its
// screen (Back, the Terms, another tab) and the app itself: each change is
// saved on the phone, under the account (see review-writing.js), and read back
// when that account signs in. A draft is dropped once its review is stored,
// or once it can no longer be sent (see spentDraftJobs). Reviews are sent from
// here, so that a send the screen stopped waiting for is reported when it
// ends, wherever the user is by then, and handled as one that ends in time.
//
// Nothing from one account is shown for another. A load that comes back for
// an account no longer signed in, or after a newer load began, is dropped, and
// what this returns always belongs to the user passed in: right after a switch
// of accounts, before the new one's load has begun, it is an empty list, with
// no drafts. A send is reported only to the account that made it.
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
import { draftOf, draftsKey, markStored, readDraft, reportSend, reviewsToWrite, sendFailedText, spentDraftJobs, unsentJobs, writeCopy } from "./review-writing";
import { readJson, writeJson } from "./storage";
import { account, messages } from "./stores";
import { useStore } from "./stores/use-store";
import { copy } from "./web/content";
import { reviewDeadline, toMillis } from "./web/reviews";

// Shown again after this, the Reviews tab loads again (quietly), so a tab left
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

// The app's one instance, on the signed-in user's Firestore lite connection.
export const reviewsData = createReviewsData({ db: liteDb, siteTime });

// What the Reviews tab shows for `uid` before anything has been loaded.
const blank = (uid) => ({ status: "idle", uid, isContractor: false, items: [], loadedAt: 0, stored: [] });

// The drafts of `uid` before what the phone keeps for it has been read.
const noDrafts = (uid) => ({ uid, saved: {}, ready: false });

const without = (saved, jobIds) => Object.fromEntries(Object.entries(saved).filter(([jobId]) => !jobIds.includes(jobId)));

const ReviewsContext = createContext(null);
const DraftsContext = createContext(null);
export const useReviews = () => useContext(ReviewsContext);
export const useReviewDrafts = () => useContext(DraftsContext);

// Holds it all for the account signed in, and stands around every screen.
export function ReviewsProvider({ children }) {
  const uid = useStore(account.store, (now) => now.uid);
  const [reviews, drafts] = useReviewsStore(uid, messages.say);
  return (
    <ReviewsContext.Provider value={reviews}>
      <DraftsContext.Provider value={drafts}>{children}</DraftsContext.Provider>
    </ReviewsContext.Provider>
  );
}

// `reviews.status`: "idle" or "loading" until a load comes back, then "ready",
// or "error" when the last load failed, unless it was a quiet one, which
// keeps the list (see reloadReviews). `items` are those of the last load
// that came back for this user: kept while a reload is on its way and after
// one fails (the count on the Account tab and a review being written still
// need them), cleared only when the user changes. `loadedAt`: when they came.
// `stored`: the jobs whose review a send from here has stored since then (see
// markStored), kept the same way; the next load that comes back shows them.
// `toast` shows the result of a send, and a reload that failed when asked for.
function useReviewsStore(uid, toast) {
  const [state, setState] = useState(() => blank(uid));
  // The latest state, for changes made one after the other before a redraw
  // (as draftsNow, below).
  const stateNow = useRef(state);
  const show = useCallback((next) => {
    stateNow.current = next;
    setState(next);
  }, []);
  // Whom loads are for now, and the newest load: the result of any other is dropped.
  const signedIn = useRef(uid);
  const newest = useRef(0);

  // A quiet reload keeps what is on the screen, the list or the error, until
  // the new list comes, and when the load fails (the app back in the
  // foreground before its connection is, say), as a contractor's profile does
  // (ContractorScreen). A load the person asked for (`asked`: pull-to-refresh
  // on the Reviews tab) then says so in a toast, as nothing on screen changes.
  // Any other load shows that it is loading, then the list or the error.
  // Resolves, once the load is over, to whether it went well. It counts as well
  // if nobody is signed in, or if something newer has taken its place: then
  // there is nothing to tell of it.
  const reloadReviews = useCallback(
    async ({ quiet = false, asked = false } = {}) => {
      const forUid = signedIn.current;
      if (!forUid) return true;
      const load = (newest.current += 1);
      const current = () => newest.current === load && signedIn.current === forUid;
      const own = () => (stateNow.current.uid === forUid ? stateNow.current : blank(forUid));
      const keep = quiet && ["ready", "error"].includes(own().status);
      if (!keep) show({ ...own(), status: "loading" });
      try {
        const { isContractor, items } = await reviewsData.loadReviews(forUid);
        // The newest load, so begun with or after each mark of `stored` (each
        // comes with a reload, see sendReviewDraft): it shows those reviews itself.
        if (current()) show({ status: "ready", uid: forUid, isContractor, items, loadedAt: Date.now(), stored: [] });
        return true;
      } catch (error) {
        if (!current()) return true;
        console.warn("Could not load reviews", error?.code || error);
        // Kept, the list is still the newest load's (none began since), and
        // its `loadedAt` unchanged: shown again once old, the tab loads again.
        if (!keep) show({ ...own(), status: "error" });
        else if (asked) toast(copy.liveReviews.loadFailed);
        return false;
      }
    },
    [show, toast],
  );

  useEffect(() => {
    signedIn.current = uid;
    newest.current += 1; // whatever was on its way for the account before is dropped
    show(blank(uid));
    if (uid) reloadReviews();
  }, [uid, reloadReviews, show]);

  // Back in the foreground (see foreground.js): reviews may have been sent,
  // published or released meanwhile.
  useEffect(
    () =>
      onReturnToForeground(AppState, () => {
        if (signedIn.current) reloadReviews({ quiet: true });
      }),
    [reloadReviews],
  );

  // A job's stage follows the clock (liveStage): it can be reviewed from its
  // completion until its deadline. `now` is the time that the list and the count
  // go by: when the list came, then the last time that the clock changed
  // something in it. That is a job's move to another group, or the moment a
  // review of the user's own is public (past already when it comes, unless the
  // phone's clock is slow). So they are drawn again right then, without a reload;
  // what the server has by then is read at the next load. A timer waits at most
  // about 24 days.
  const [moved, setMoved] = useState(() => Date.now());
  const now = Math.max(state.loadedAt, moved);
  useEffect(() => {
    const times = state.items
      .flatMap(({ job, own }) => [toMillis(job.completedAt), reviewDeadline(job), toMillis(own?.visibleFrom)])
      .filter((time) => time > now);
    if (!times.length) return undefined;
    const timer = setTimeout(() => setMoved(Date.now()), Math.min(Math.min(...times) - Date.now() + 100, 2147483647));
    return () => clearTimeout(timer);
  }, [state.items, moved]);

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
      if (!current.uid || current.uid !== signedIn.current) return;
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
    if (!drafts.ready || drafts.uid !== state.uid) return;
    const spent = spentDraftJobs(drafts.saved, state, Date.now());
    if (spent.length) changeDrafts((saved) => without(saved, spent));
  }, [state, drafts, changeDrafts]);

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
  //   follows fails, as it may on the connection that made the send slow),
  //   the draft is dropped, and the reviews are loaded again.
  // - Failed: the toast says why, and the draft is kept. A refusal is not a
  //   send that may not have arrived: the server answered, and sending it
  //   again will not help, so the draft loses its mark (see writeCopy.unsent).
  // - Still on its way at SEND_TIMEOUT: the toast says so, and the result is
  //   handled as above when it comes.
  // Resolves to true when the review was stored in time.
  const sendReviewDraft = useCallback(
    async (item, entered) => {
      const forUid = signedIn.current;
      if (!forUid) return false;
      const jobId = item.job.id;
      setReviewDraft(jobId, { sentAt: Date.now() });
      const send = reviewsData.sendReview(forUid, item, entered);
      countSend();
      send.promise.then(countSend, countSend);
      return reportSend(send, {
        stillHere: () => signedIn.current === forUid,
        slow: () => toast(writeCopy.slow),
        stored: (published, late) => {
          if (stateNow.current.uid === forUid) show(markStored(stateNow.current, jobId));
          clearReviewDraft(jobId);
          reloadReviews();
          toast(published && !late ? copy.reviews.published : copy.liveReviews.sentToast);
        },
        failed: (error) => {
          console.warn("Could not send review", error?.code || error);
          if (sendErrorKind(error) === "refused") setReviewDraft(jobId, { sentAt: null });
          toast(sendFailedText(error));
        },
      });
    },
    [setReviewDraft, clearReviewDraft, reloadReviews, show, toast],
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

  const reviews = useMemo(() => (state.uid === uid ? state : blank(uid)), [state, uid]);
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
      () => ({ reviews, reloadReviews, reviewsWaiting: reviewsToWrite(reviews, now), reviewsData, sending, unsent, now, blocked, block, unblockAll }),
      [reviews, reloadReviews, sending, unsent, now, blocked, block, unblockAll],
    ),
    useMemo(
      () => ({ reviewDraft, setReviewDraft, clearReviewDraft, sendReviewDraft }),
      [reviewDraft, setReviewDraft, clearReviewDraft, sendReviewDraft],
    ),
  ];
}
