// The app's own stores, each made once, over the phone and Firebase. The rest
// of this folder knows neither, so that Node tests can run it.
import { AccessibilityInfo } from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { texts } from "../app-copy";
import { createAsk } from "../ask";
import { callService } from "../assistant-service";
import { auth } from "../firebase";
import { open } from "../nav/open";
import { loadInquiries, loadUserProfile } from "../services";
import { readJson, writeJson } from "../storage";
import { emulatorHost } from "../test-build";
import { createAccount } from "./account";
import { createChecklists } from "./checklists";
import { createMessages } from "./messages";
import { createRequests } from "./requests";

export const account = createAccount({ watch: (listener) => onAuthStateChanged(auth, listener), loadProfile: loadUserProfile });
export const checklists = createChecklists({ read: readJson, write: writeJson });
export const messages = createMessages({ announce: (text) => AccessibilityInfo.announceForAccessibility(text) });
export const requests = createRequests({ load: loadInquiries, now: () => Date.now(), tell: messages.say });
export const conversation = createAsk({ call: callService, now: () => Date.now(), later: (run, ms) => setTimeout(run, ms) });

// What is typed in the forms, until each has a store of its own (Tasks 14 and 15): App.js
// holds it, and hands in here what empties it (`empty`), and what gives the names of the
// forms in which something has been begun and not sent (`begun`).
let oldForms = { empty: () => {}, begun: () => [] };
let cleared = 0;
export const holdForms = (held) => {
  oldForms = held;
};
export function clearForms() {
  cleared += 1;
  oldForms.empty();
}
// Asked by a form as it is sent, for the moment when the answer comes: gives a function that
// says whether the forms are still those of whoever sent it. To anybody else the answer
// says nothing, and the form it would empty or end is theirs by then.
export function theseForms() {
  const now = cleared;
  return () => now === cleared;
}

// What a change of account does (see stores/account.js), in the same moment: no screen is
// drawn in between. Nobody sees another's requests (the reviews do the same, in
// reviews-store.js). Once the person has left, or another one is there, whatever was typed,
// asked or open goes too, and the app is back at its beginning, on Account. What the phone
// keeps stays: ticks and blocked people for whoever holds it, half-written reviews for the
// account they belong to. A sign-in that ends by itself only says so: its person will most
// likely log in again and go on. If somebody else does, that is "switched".
account.onChange((what) => {
  requests.signedIn(account.store.get().uid);
  if (what === "ended") messages.say(texts.account.loggedOut);
  if (what !== "left" && what !== "switched") return;
  conversation.clear();
  clearForms();
  open.startAgain();
});

// What of that somebody who logs out now would lose for good, by its names in
// texts.account.unsent: the question before it says so.
export const unsent = () => [...oldForms.begun(), ...(conversation.begun() ? ["talk"] : [])];

// For the checks (the rest of it is in nav/open.js): what these stores hold, whether or not
// a screen shows it, and what asks Firebase for a new sign-in token, which ends the sign-in
// of an account that has been disabled.
if (emulatorHost) {
  globalThis.__app = {
    ...globalThis.__app,
    requests: requests.store.get,
    messages: messages.store.get,
    renewToken: () => auth.currentUser.getIdToken(true).then(() => {}),
  };
}
