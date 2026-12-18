// Firebase setup. Loaded lazily by main.js so the site still renders if the
// Firebase SDK cannot be reached.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { firebaseConfig } from "../firebase-config.js?v=__BUILD__";

export const firebaseReady = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId,
);

const app = firebaseReady ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const googleProvider = app ? new GoogleAuthProvider() : null;

// A long-lived listen stream can evaluate a time-bound list against its
// opening time. Only on a refusal, retry that public query as a fresh RPC.
export async function freshReader() {
  const lite = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-lite.js");
  return { ...lite, db: lite.getFirestore(app) };
}

// How long a sign-in lasts. A remembered sign-in has to live in the same store
// the SDK chooses for itself (IndexedDB when it works, otherwise localStorage).
// Forcing localStorage while IndexedDB works makes the next tab that loads the
// site move the session over and sign the original tab out.
let durablePersistence = null;
const durableReady = indexedDbWorks().then((works) => {
  durablePersistence = works ? indexedDBLocalPersistence : browserLocalPersistence;
});

function indexedDbWorks() {
  const name = "topbuilder-storage-check";
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        request.result.close();
        indexedDB.deleteDatabase(name);
        resolve(true);
      };
      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

// "Remember me" on: stay signed in on this browser. Off: this tab only.
export async function setRememberMe(remember) {
  await durableReady;
  await setPersistence(auth, remember ? durablePersistence : browserSessionPersistence);
}

// For Google sign-in, which must open its popup without waiting on anything.
export function rememberWithoutWaiting() {
  if (durablePersistence) setPersistence(auth, durablePersistence).catch(() => {});
}

export {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  createUserWithEmailAndPassword,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  onAuthStateChanged,
  onSnapshot,
  query,
  runTransaction,
  sendEmailVerification,
  sendPasswordResetEmail,
  serverTimestamp,
  setDoc,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  Timestamp,
  updateDoc,
  updateProfile,
  where,
};
