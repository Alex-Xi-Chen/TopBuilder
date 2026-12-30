// A small piece of the app's state that lives beside the screens. A screen reads
// the part it shows (use-store.js) and is drawn again only when that part
// changes. `set` takes the next value, or a function that makes it out of the
// present one. A value is never changed in place: a new object says that
// something is different, the same one that nothing is.
export function createStore(value) {
  const listeners = new Set();
  return {
    get: () => value,
    set(next) {
      const now = typeof next === "function" ? next(value) : next;
      if (Object.is(now, value)) return;
      value = now;
      [...listeners].forEach((listener) => listener());
    },
    // Returns the function that stops it.
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
