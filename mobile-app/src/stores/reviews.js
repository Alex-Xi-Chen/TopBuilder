// The finished jobs of the signed-in person, each with their own review and the other
// side's (see reviews-data.js), for every screen that shows them:
// { uid, status, isContractor, items, loadedAt, stored }.
//
// `status`: "idle" while nobody is signed in, "loading", "ready", or "error" when they
// could not be loaded. `items` are those of the last load that came back for this
// account, also while the next one is on its way and after it failed: the count on the
// Account tab and a review being written still need them. `loadedAt` is when they came.
// `stored`: the jobs whose review a send from here has stored since then (see
// markStored in review-writing.js); the next load that comes back shows those itself.
//
// Which answer counts is as for the requests (requests.js): a load is given up after a
// while, as its screen must not wait for ever, and its answer still counts once it is
// there; of several the newest is shown, and none for an account no longer signed in, so
// nothing from one account is shown for another.
import { markStored } from "../review-writing.js";
import { copy } from "../web/content.js";
import { createStore } from "./store.js";

const nobody = { uid: null, status: "idle", isContractor: false, items: [], loadedAt: 0, stored: [] };

// `load(uid)` resolves to { isContractor, items }. When it gives up, its error has the
// answer that may come still as `late`, a promise. `now()` is the time, and `tell(text)`
// shows a message.
export function createReviews({ load, now, tell }) {
  const store = createStore(nobody);
  // The loads are numbered. The newest, and the one up to which no answer counts any
  // more: a newer one has come, somebody else is signed in, or a review has been stored
  // that is not in it.
  let newest = 0;
  let past = 0;

  function show(mine, { isContractor, items }) {
    if (mine <= past) return;
    past = mine;
    store.set((held) => ({ ...held, status: "ready", isContractor, items, loadedAt: now(), stored: [] }));
  }

  // Loads them for whoever is signed in. A quiet load keeps what is on the screen, the
  // list or the failure, until the new list comes, and when it fails (the app back in the
  // foreground before its connection is, say). One that the person asked for (`asked`:
  // the page was pulled down) then says so in a message, as nothing on the screen changes.
  // Any other load shows that it is loading, then the list or the failure. Resolves, once
  // it is over, to whether it went well. It counts as well if nobody is signed in, or if
  // something newer has taken its place: then there is nothing to tell of it.
  async function reload({ quiet = false, asked = false } = {}) {
    const { uid, status } = store.get();
    if (!uid) return true;
    const mine = (newest += 1);
    const keeps = quiet && ["ready", "error"].includes(status);
    if (!keeps) store.set((held) => ({ ...held, status: "loading" }));
    try {
      show(mine, await load(uid));
      return true;
    } catch (error) {
      error?.late?.then((answer) => show(mine, answer), () => {});
      if (mine !== newest) return true;
      console.warn("Could not load reviews", error?.code || error);
      // A list that is there stays, as old as it was: shown again once it is, it loads again.
      store.set((held) => (held.status === "ready" ? held : { ...held, status: "error" }));
      if (keeps && asked) tell(copy.liveReviews.loadFailed);
      return false;
    }
  }

  return {
    store,
    reload,
    // Somebody else is signed in by now, or nobody (null).
    signedIn(uid) {
      newest += 1;
      past = newest;
      store.set(uid ? { ...nobody, uid, status: "loading" } : nobody);
      reload();
    },
    // The server has the review of this job that was sent from here.
    stored(jobId) {
      past = newest;
      store.set((held) => markStored(held, jobId));
      reload();
    },
  };
}
