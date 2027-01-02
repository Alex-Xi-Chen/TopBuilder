// A trial for one run on the simulators, and it goes again after that: why Guides once came back
// from a search on an iPhone 106 points too high (run 53260857678). `way` is given at the app's
// start (`-trial 0`), and what the app is told meanwhile stands on the page (trial-view.js).
//
//   0  no page is put at its top as it comes to rest
//   1  one that comes to rest less than a point below its top is (as it is now)
//   2  as 0, and an iPhone's page that is at its top when its search ends goes there once more
import { Platform, Settings } from "react-native";

const given = Platform.OS === "ios" ? Settings.get("trial") : undefined;
export const shown = given != null;
export const way = shown ? Number(given) : 1;

const began = Date.now();
const events = [];
let timer;
export const trial = { tell: () => {} };

// Places that follow each other quickly count as one, the last of them.
export function note(what, place) {
  if (!shown) return;
  const now = Date.now() - began;
  const last = events[events.length - 1];
  if (place !== undefined && last?.what === what && now - last.from < 40) last.place = place;
  else events.push({ from: now, what, place });
  clearTimeout(timer);
  timer = setTimeout(() => trial.tell(events.length), 300);
}

export const noted = () => events.slice(-70).map(({ from, what, place }) => `${from} ${what}${place === undefined ? "" : ` ${Number(place.toFixed(3))}`}`).join(", ");
