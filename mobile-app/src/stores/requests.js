// The requests the signed-in person has sent, newest first, for every screen
// that shows them: { uid, status, items, loadedAt }.
//
// `status`: "idle" while nobody is signed in, "loading", "ready", or "failed"
// when they could not be loaded. `items` are those of the last load that came
// back for this account, also while the next one is on its way and after it
// failed; `loadedAt` is when they came.
//
// They load when somebody signs in, once a request has arrived, and on "Try
// again". And quietly, with what the screen says staying there until the answer
// has come: when the list is pulled down, and when a screen that shows it comes
// into view, or the app back to the foreground, and the list is old or could not
// be loaded. One lost connection is enough for that (see loadInquiries in
// services.js), and nobody should have to press a button to get over it.
//
// A load that fails is followed by one more a moment later, quietly too, and
// then by none until somebody looks again: the connection often comes back a
// moment after the person, and what their look began has failed by then. A look
// while a load is on its way counts as well: what was asked for before the app
// was left may be lost.
//
// On a very slow connection a load is given up before its answer has come. The
// screen says so, and the answer still counts once it is there.
//
// Of several answers the newest is shown: one that comes after a newer one is
// dropped, as is one for an account no longer signed in, so nothing from one
// account is shown for another.
import { copy } from "../web/content.js";
import { createStore } from "./store.js";

// A list older than this loads again when somebody looks at it, in ms.
export const STALE_AFTER = 30000;
// How long after a load that failed the one more begins, in ms.
const ONCE_MORE_AFTER = 2000;

const nobody = { uid: null, status: "idle", items: [], loadedAt: 0 };

// `load(uid)` resolves to the requests of an account. When it gives up, its error
// has the answer that may come still as `late`, a promise. `now()` is the time, and
// `tell(text)` shows a message.
export function createRequests({ load, now, tell }) {
  const store = createStore(nobody);
  // The loads are numbered. The newest, whether it is still on its way, and
  // whether one more follows if it fails.
  let newest = 0;
  let waiting = false;
  let onceMore = false;
  // Up to this one no answer counts any more: a newer one has come, somebody else
  // is signed in, or a request has arrived that is not in it.
  let past = 0;

  function show(mine, items) {
    if (mine <= past) return;
    past = mine;
    store.set((held) => ({ ...held, status: "ready", items, loadedAt: now() }));
  }

  // One load, for whoever is signed in. Resolves to whether that went well. It
  // counts as well if nobody is signed in, or if something newer has taken its
  // place: then there is nothing to tell of it. `last`: it is the one more.
  async function begin({ last = false } = {}) {
    const { uid } = store.get();
    if (!uid) return true;
    const mine = (newest += 1);
    waiting = true;
    onceMore = !last;
    const items = await load(uid).catch((error) => {
      console.warn("Could not load requests", error?.code || error);
      error?.late?.then((answer) => show(mine, answer), () => {});
      return null;
    });
    if (items) show(mine, items);
    if (mine !== newest) return true;
    waiting = false;
    if (items) return true;
    // A list that is there stays, as old as it was.
    store.set((held) => (held.status === "ready" ? held : { ...held, status: "failed" }));
    if (onceMore) setTimeout(() => mine === newest && mine > past && begin({ last: true }), ONCE_MORE_AFTER);
    return false;
  }

  // Shows that it loads.
  function again() {
    store.set((held) => (held.uid ? { ...held, status: "loading" } : held));
    begin();
  }

  return {
    store,
    // Somebody else is signed in by now, or nobody (null).
    signedIn(uid) {
      newest += 1;
      past = newest;
      waiting = false;
      store.set(uid ? { ...nobody, uid, status: "loading" } : nobody);
      begin();
    },
    // The list was pulled down. Resolves to false if it could not be loaded,
    // which a message says, unless the screen has words of its own for it.
    async pull({ tell: say = true } = {}) {
      const loaded = await begin();
      if (!loaded && say) tell(copy.account.messagesFailed);
      return loaded;
    },
    again,
    // A request has arrived.
    arrived() {
      past = newest;
      again();
    },
    // A screen that shows them has come into view, or the app is back in the
    // foreground.
    seen() {
      const { status, loadedAt } = store.get();
      if (waiting) onceMore = true;
      else if (status === "failed" || (status === "ready" && now() - loadedAt > STALE_AFTER)) begin();
    },
  };
}
