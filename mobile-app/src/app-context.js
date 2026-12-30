import { createContext, useContext, useMemo } from "react";
import { useOldNav } from "./nav/old-names";

// Only until every screen is rebuilt (Task 16 takes it away): all that is held
// for today's screens while the app is open, as the one object they know. App.js
// puts it together from the stores (src/stores/), the reviews (reviews-store.js)
// and the forms being filled in, anew each time one of these has changed. A
// rebuilt screen reads the stores themselves, and is drawn again only for what
// it shows.
export const AppContext = createContext(null);

// All of it, and the way to other pages for the page that asks (see
// nav/old-names.js).
export function useApp() {
  const app = useContext(AppContext);
  const nav = useOldNav();
  return useMemo(() => ({ ...app, nav }), [app, nav]);
}

export const WEBSITE = "https://topbuilderhome.com/";
