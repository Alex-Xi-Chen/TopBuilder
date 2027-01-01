// Who is signed in: { ready, user, uid, version, profile }.
//
// `ready` once the sign-in library has said who it is. `user` is its own object,
// which it changes in place ("I have verified", a saved name): `version` goes up
// when it did, so that whoever shows the name or the email is drawn again.
// `profile` is the account's record (users/{uid}), null until it has been read,
// or when it could not be.
import { createStore } from "./store.js";

// `watch(listener)` tells who is signed in, now and at each change, null for
// nobody, and returns the function that stops it. `loadProfile(user)` resolves to
// the account's record, or null.
export function createAccount({ watch, loadProfile }) {
  const store = createStore({ ready: false, user: null, uid: null, version: 0, profile: null });
  const listeners = new Set();
  // How many log-outs and deletions the person has asked for are running.
  let leaving = 0;
  // The last one there, if that sign-in ended by itself.
  let ended = null;
  // The newest time the library told of somebody: an older profile is dropped.
  let newest = 0;
  // Resolves once the deletion that is under way is over (see deleting), to whether the account
  // is known to be still there; null without one.
  let deletion = null;

  // What has happened, now that `uid` takes the place of `before`. The library
  // tells of a log-out, a deletion, a password reset elsewhere and a disabled
  // account all in the same way, as nobody: only `leave` knows which it was.
  function change(before, uid) {
    if (!uid) {
      ended = leaving ? null : before;
      return leaving ? "left" : "ended";
    }
    const last = before || ended;
    return last && last !== uid ? "switched" : "signedIn";
  }

  async function take(user) {
    const { uid: before, profile } = store.get();
    const uid = user?.uid || null;
    const same = uid === before;
    const mine = (newest += 1);
    store.set((now) => ({ ...now, ready: true, user, uid, profile: same ? profile : null }));
    if (!same) {
      const what = change(before, uid);
      [...listeners].forEach((listener) => listener(what));
    }
    if (!uid || (same && profile)) return;
    const read = await loadProfile(user);
    // What was handed in meanwhile (setProfile) is newer than what was read.
    if (mine === newest) store.set((now) => ({ ...now, profile: read || now.profile ? { ...read, ...now.profile } : null }));
  }

  return {
    store,
    start: () => watch(take),
    refresh: () => store.set((now) => ({ ...now, version: now.version + 1 })),
    // What is known of an account by now, { uid, … }; what it does not name stays
    // as it was. Taken only for the account it belongs to: a new account's name is
    // set after it is signed in, and by then it may have logged out and somebody
    // else be there.
    setProfile(profile) {
      if (profile.uid === store.get().uid) store.set((now) => ({ ...now, profile: { ...now.profile, ...profile } }));
    },
    // Runs a log-out or a deletion that the person asked for, and nothing longer
    // than that: a sign-in that ends while it runs was left. If it fails nobody has
    // left, and what ends the sign-in later is something else. (The library tells
    // of the end before its own signOut or deleteUser is over; stores.test.mjs
    // holds it to that.)
    async leave(action) {
      leaving += 1;
      try {
        return await action();
      } finally {
        leaving -= 1;
      }
    },
    // From the moment staff are asked to delete the account until its deletion is over, well
    // or not: that is when whoever began it calls the function that this returns, with whether
    // the account is known to be still there. Who logs out meanwhile waits for it, so that what
    // is begun is done, and is told to the one who asked. For the library's deleteUser ends
    // with a log-out of whoever is signed in by then, and that would be the next person. (Two
    // can be under way, one of them from a Profile that has been left: `deletion` waits for
    // both, and what one of them does not know nobody does.)
    deleting() {
      let over;
      const mine = Promise.all([deletion, new Promise((resolve) => (over = resolve))]).then(([before, stays]) => {
        if (deletion === mine) deletion = null;
        return before !== false && stays;
      });
      deletion = mine;
      return over;
    },
    deletion: () => deletion,
    // Tells of each change of account, once the store shows it, in one word:
    // "signedIn"  somebody is there who was not, or is back after "ended"
    // "left"      the person logged out or deleted the account
    // "ended"     the sign-in ended by itself
    // "switched"  another account is there than the last one that did not leave
    // Whoever was still signed in as the app opened is "signedIn" too; nobody is
    // no change. Returns the function that stops it.
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
