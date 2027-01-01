// The same Firebase project as the web app (see firebase-config.js at the
// repository root), so one account works on both.
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApps, initializeApp } from "firebase/app";
import * as firebaseAuth from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectFirestoreEmulator as connectLiteEmulator, getFirestore as getLiteFirestore, setLogLevel as setLiteLogLevel } from "firebase/firestore/lite";
import { emulatorHost } from "./test-build";

const firebaseConfig = {
  apiKey: "AIzaSyAhDaoO95tFmXdwjEGVYdj8K-5g8Sw6DOY",
  authDomain: "topbuilder-home.firebaseapp.com",
  projectId: "topbuilder-home",
  storageBucket: "topbuilder-home.firebasestorage.app",
  messagingSenderId: "567819028310",
  appId: "1:567819028310:web:1d5d2f909708b5e8ab78f7",
};

// A test build (see test-build.js) uses the Auth and Firestore emulators, under
// a demo project, and never the real one.
const app = getApps().length ? getApps()[0] : initializeApp(emulatorHost ? { ...firebaseConfig, projectId: "demo-topbuilder" } : firebaseConfig);

// On a phone the sign-in is kept in AsyncStorage, so it survives closing the
// app. (getReactNativePersistence exists only in Firebase's React Native build.)
function createAuth() {
  if (Platform.OS === "web" || typeof firebaseAuth.getReactNativePersistence !== "function") return firebaseAuth.getAuth(app);
  try {
    return firebaseAuth.initializeAuth(app, { persistence: firebaseAuth.getReactNativePersistence(AsyncStorage) });
  } catch {
    // Already initialized (fast refresh during development).
    return firebaseAuth.getAuth(app);
  }
}

export const auth = createAuth();
export const db = getFirestore(app);
// Reviews are read and written with Firestore lite (see reviews-data.js): it
// has no cache and no listen stream, so each read is the server's answer at the
// time it is made. So are the requests a person has sent (loadInquiries in
// services.js): lite never waits before it asks again. An account's record is
// read, written and deleted with it too, and staff are asked with it to delete
// an account (sendNow there): lite keeps no queue of writes to send later. A
// separate instance on the same app, with the same sign-in.
// Never pass it, or anything read with it, to the full SDK, or the other way
// round: the two SDKs refuse each other's references and timestamps.
export const liteDb = getLiteFirestore(app);
// A review the rules hide is read as a refusal (see readOtherReview in
// reviews-data.js), and lite would log each one as a warning. Errors are still
// logged, and every failure also reaches the code that made the request.
setLiteLogLevel("error");

// Connecting again with the same settings (fast refresh) changes nothing.
if (emulatorHost) {
  firebaseAuth.connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8085);
  connectLiteEmulator(liteDb, emulatorHost, 8085);
}
