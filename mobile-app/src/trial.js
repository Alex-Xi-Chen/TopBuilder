// A trial for one run on the simulators, and it goes again after that: how a page follows a
// search in its bar, on an iPad above all, where Guides is now too short to be scrolled. `way`
// is given at the app's start (`-trial 2`), and what the app is told meanwhile stands on the
// page (see trial-view.js).
//
//   1  as it was until January 2: iOS takes the titles out of the bar, and after a search
//      without a word the app moves an iPad's page to its top
//   2  the same, but the app has iOS end the search (cancelSearch) and moves nothing itself
//   4  as it is now: an iPad's bar stays as it is while somebody searches
import { Platform, Settings } from "react-native";

const given = Platform.OS === "ios" ? Settings.get("trial") : undefined;
export const shown = given != null;
export const way = shown ? Number(given) : 4;

const began = Date.now();
const events = [];
let timer;
export const trial = { tell: () => {} };

// Places that follow each other quickly count as one, the last of them.
export function note(what, place) {
  if (!shown) return;
  const now = Date.now() - began;
  const last = events[events.length - 1];
  if (place !== undefined && last?.what === what && now - last.from < 50) last.place = place;
  else events.push({ from: now, what, place });
  clearTimeout(timer);
  timer = setTimeout(() => trial.tell(events.length), 300);
}

export const noted = () => events.slice(-45).map(({ from, what, place }) => `${from} ${what}${place === undefined ? "" : ` ${Math.round(place)}`}`).join(", ");
