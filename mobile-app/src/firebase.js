// The same Firebase project as the web app (see firebase-config.js at the
// repository root), so one account works on both.
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApps, initializeApp } from "firebase/app";
import * as firebaseAuth from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAhDaoO95tFmXdwjEGVYdj8K-5g8Sw6DOY",
  authDomain: "topbuilder-home.firebaseapp.com",
  projectId: "topbuilder-home",
  storageBucket: "topbuilder-home.firebasestorage.app",
  messagingSenderId: "567819028310",
  appId: "1:567819028310:web:1d5d2f909708b5e8ab78f7",
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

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
