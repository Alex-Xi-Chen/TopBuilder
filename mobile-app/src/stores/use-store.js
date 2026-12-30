import { useSyncExternalStore } from "react";

const all = (value) => value;

// Reads a store (store.js) in a component, which is drawn again when what it
// reads has changed. `select` picks a part of the value, as it is: what has to
// be worked out from it is worked out in the component. React asks again after
// each draw, so a `select` that put a new object together would never settle.
export const useStore = (store, select = all) => useSyncExternalStore(store.subscribe, () => select(store.get()));
