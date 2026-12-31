// A trial for one run of the simulators, and it goes again after that: how an iPad's
// search ends when nothing has been typed. `way` is what the app does then, given at its
// start (`-trial 3`), and what it is told meanwhile stands on the page (see trial-view.js).
//
//   0  nothing, as until December 31
//   1  goes to the page's top a moment after the keyboard was closed, as since then
//   2  ends the search itself (cancelSearch)
//   3  goes to the top once the bar is told to be higher again
//   4  has the bar left as it is while a search is open, and does nothing
//   5  as 1, but after more than half a second
import { Platform, Settings } from "react-native";

const given = Platform.isPad ? Settings.get("trial") : undefined;
export const shown = given != null;
export const way = shown ? Number(given) : Platform.isPad ? 4 : 1;

const began = Date.now();
const events = [];
let timer;
export const trial = { tell: () => {}, blur: () => {} };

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

export const noted = () => events.map(({ from, what, place }) => `${from} ${what}${place === undefined ? "" : ` ${Math.round(place)}`}`).join(", ");
