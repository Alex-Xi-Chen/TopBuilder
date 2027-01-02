// A trial for one run on the simulators, and it goes again after that: whether a page that was
// left at its top, with its large title, has it again when one comes back. `way` is given at the
// app's start (`-trial 0`), and what the app is told meanwhile stands on the page (trial-view.js).
//
//   0  as it is: the app leaves it to iOS
//   1  a page that comes to rest less than a point below its top is put there at once
//   2  the page goes to its top once more as it comes to the front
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
  if (place !== undefined && last?.what === what && now - last.from < 50) last.place = place;
  else events.push({ from: now, what, place });
  clearTimeout(timer);
  timer = setTimeout(() => trial.tell(events.length), 300);
}

export const noted = () => events.slice(-60).map(({ from, what, place }) => `${from} ${what}${place === undefined ? "" : ` ${Math.round(place)}`}`).join(", ");
