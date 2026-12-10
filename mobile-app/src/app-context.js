import { createContext, useContext } from "react";

// Navigation, sign-in, checklist ticks, the request being written, and the toast.
export const AppContext = createContext(null);

export function useApp() {
  return useContext(AppContext);
}

export const WEBSITE = "https://topbuilderhome.com/";
