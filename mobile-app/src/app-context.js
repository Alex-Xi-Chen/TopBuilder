import { createContext, useContext } from "react";
import { useOldNav } from "./nav/old-names";

// Sign-in, checklist ticks, the forms being filled in (the request, the
// Contact message, the contractor application, and log-in and register), the
// signed-in user's reviews and the people blocked on this phone (see
// reviews-store.js), and the toast.
export const AppContext = createContext(null);

// All of it, and the way to other pages for the page that asks (see
// nav/old-names.js).
export function useApp() {
  const app = useContext(AppContext);
  const nav = useOldNav();
  return { ...app, nav };
}

export const WEBSITE = "https://topbuilderhome.com/";
