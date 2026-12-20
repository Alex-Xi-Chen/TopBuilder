// Account → Reviews, held at app level: the signed-in user's finished jobs,
// each with their own review and the other side's (see reviews-data.js), for
// the Reviews tab and the count on the Account tab. The app has no listeners
// (the website's watch and timed checks): the jobs are loaded when someone
// signs in, again, quietly, when the app comes back to the foreground, when
// the Reviews tab is shown and what it shows is more than STALE_AFTER old, and
// on pull-to-refresh.
//
// Nothing from one account is shown for another. A load that comes back for
// an account no longer signed in, or after a newer load began, is dropped, and
// what this returns always belongs to the user passed in: right after a switch
// of accounts, before the new one's load has begun, it is an empty list.
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { WEBSITE } from "./app-context";
import { liteDb } from "./firebase";
import { createReviewsData, waitingCount } from "./reviews-data";
import { reviewDeadline, toMillis } from "./web/reviews";

// Shown again after this, the Reviews tab loads again (quietly), so a tab left
// open does not go on showing what was true then.
export const STALE_AFTER = 30000;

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
const blank = (uid) => ({ status: "idle", uid, isContractor: false, items: [], loadedAt: 0 });

// `reviews.status`: "idle" or "loading" until a load comes back, then "ready",
// or "error" when the last load failed. `items` are those of the last load
// that came back for this user: kept while a reload is on its way and after
// one fails (the count on the Account tab and a review being written still
// need them), cleared only when the user changes. `loadedAt`: when they came.
export function useReviewsStore(user) {
  const uid = user?.uid || null;
  const [state, setState] = useState(() => blank(uid));
  // Whom loads are for now, and the newest load: the result of any other is dropped.
  const signedIn = useRef(uid);
  const newest = useRef(0);

  // A quiet reload keeps the list on screen until the new one comes; any
  // other shows that it is loading. Resolves once the load is over.
  const reloadReviews = useCallback(async ({ quiet = false } = {}) => {
    const forUid = signedIn.current;
    if (!forUid) return;
    const load = (newest.current += 1);
    const current = () => newest.current === load && signedIn.current === forUid;
    const own = (shown) => (shown.uid === forUid ? shown : blank(forUid));
    setState((shown) => (quiet && shown.uid === forUid && shown.status === "ready" ? shown : { ...own(shown), status: "loading" }));
    try {
      const { isContractor, items } = await reviewsData.loadReviews(forUid);
      if (current()) setState({ status: "ready", uid: forUid, isContractor, items, loadedAt: Date.now() });
    } catch (error) {
      if (!current()) return;
      console.warn("Could not load reviews", error?.code || error);
      setState((shown) => ({ ...own(shown), status: "error" }));
    }
  }, []);

  useEffect(() => {
    signedIn.current = uid;
    newest.current += 1; // whatever was on its way for the account before is dropped
    setState(blank(uid));
    if (uid) reloadReviews();
  }, [uid, reloadReviews]);

  // Back in the foreground: reviews may have been sent, published or released meanwhile.
  useEffect(() => {
    let last = AppState.currentState;
    const subscription = AppState.addEventListener("change", (next) => {
      const back = next === "active" && last !== "active";
      last = next;
      if (back && signedIn.current) reloadReviews({ quiet: true });
    });
    return () => subscription.remove();
  }, [reloadReviews]);

  // A job's stage follows the clock (liveStage): it can be reviewed from its
  // completion until its deadline. The tab and the count are drawn again at
  // the next of those times, without a reload; what the server has by then
  // is read at the next load. A timer waits at most about 24 days.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const now = Date.now();
    const times = state.items.flatMap(({ job }) => [toMillis(job.completedAt), reviewDeadline(job)]).filter((time) => time > now);
    if (!times.length) return undefined;
    const timer = setTimeout(() => setTick((n) => n + 1), Math.min(Math.min(...times) - now + 100, 2147483647));
    return () => clearTimeout(timer);
  }, [state.items, tick]);

  const reviews = state.uid === uid ? state : blank(uid);
  return { reviews, reloadReviews, reviewsWaiting: waitingCount(reviews.items, Date.now()), reviewsData };
}
