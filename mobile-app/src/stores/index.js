// The app's own stores, each made once, over the phone and Firebase. The rest
// of this folder knows neither, so that Node tests can run it.
import { AccessibilityInfo } from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { loadInquiries, loadUserProfile } from "../services";
import { readJson, writeJson } from "../storage";
import { createAccount } from "./account";
import { createChecklists } from "./checklists";
import { createMessages } from "./messages";
import { createRequests } from "./requests";

export const account = createAccount({ watch: (listener) => onAuthStateChanged(auth, listener), loadProfile: loadUserProfile });
export const checklists = createChecklists({ read: readJson, write: writeJson });
export const messages = createMessages({ announce: (text) => AccessibilityInfo.announceForAccessibility(text) });
export const requests = createRequests({ load: loadInquiries, now: () => Date.now(), tell: messages.say });

// Told in the same moment as the account changes: nobody sees another's requests.
account.onChange(() => requests.signedIn(account.store.get().uid));
