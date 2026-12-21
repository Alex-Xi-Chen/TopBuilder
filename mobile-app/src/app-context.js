import { createContext, useContext } from "react";

// Navigation, sign-in, checklist ticks, the forms being filled in (the
// request, the Contact message, the contractor application, and log-in and
// register), the signed-in user's reviews and the people blocked on this
// phone (see reviews-store.js), and the toast.
export const AppContext = createContext(null);

export function useApp() {
  return useContext(AppContext);
}

export const WEBSITE = "https://topbuilderhome.com/";
