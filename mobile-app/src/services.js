// Reading and writing the same Firestore collections as the web app.
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  addDoc as addLiteDoc, collection as liteCollection, deleteDoc as deleteLiteDoc, doc as liteDoc, getDocs as getLiteDocs, query as liteQuery,
  serverTimestamp as liteServerTimestamp, where as liteWhere,
} from "firebase/firestore/lite";
import { auth, db, liteDb } from "./firebase";
import { copy } from "./web/content";

// Without a connection Firestore does not fail: it waits to send. A form must
// not wait with it, so a write that has not gone through in this time is
// reported as slow (it is still sent when the connection returns).
const SEND_TIMEOUT = 15000;

// How long the requests are waited for. Lite gives a request no time limit of
// its own: see LOAD_TIMEOUT in reviews-data.js, where a load is several
// requests, one after another.
const LOAD_TIMEOUT = 10000;

// `late`: what was given up on, which may still come.
class AppError extends Error {
  constructor(code, late) {
    super(code);
    this.code = code;
    this.late = late;
  }
}

function withTimeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new AppError("app/timeout", promise)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// Writes still on their way after a timeout, by content. Sending the same
// content again waits for the same write, so a retry never makes two requests.
const waitingWrites = new Map();

/**
 * Stores one submission. Resolves to { ok: true } or { ok: false, message }, with
 * `arrival` if it is only slow: a promise that ends once it has been stored.
 */
export async function sendDocument(collectionName, fields) {
  const user = auth.currentUser;
  const key = `${collectionName}|${user?.uid || ""}|${JSON.stringify(fields)}`;
  let write = waitingWrites.get(key);
  try {
    if (!write) {
      const payload = { ...fields, source: "app", createdAt: serverTimestamp() };
      if (user) payload.uid = user.uid;
      write = { done: false, promise: addDoc(collection(db, collectionName), payload) };
      write.promise.then(
        () => {
          write.done = true;
        },
        () => waitingWrites.delete(key),
      );
      waitingWrites.set(key, write);
    }
    if (!write.done) await withTimeout(write.promise, SEND_TIMEOUT);
    waitingWrites.delete(key);
    return { ok: true };
  } catch (error) {
    console.warn(`Could not send ${collectionName}`, error?.code || error);
    if (error?.code !== "app/timeout") return { ok: false, message: copy.errors.sendFailed };
    return { ok: false, message: copy.errors.sendSlow.replace("this page", "the app"), arrival: write.promise };
  }
}

/**
 * Stores one submission, as sendDocument does (the same fields), but now or
 * never: with Firestore lite (see firebase.js), which sends a write once and
 * keeps no queue. Without a connection it fails at once, and nothing is sent
 * later. It is waited for as long as it takes, with no time limit, since a
 * write given up on could still arrive. Resolves to whether it was stored; a
 * connection lost after the server stored it, before its answer came, reads
 * as not stored, as for any write. For a message staff act on, such as an
 * account deletion request, which must not reach them after the person has
 * been told it was not sent.
 */
export async function sendNow(collectionName, fields) {
  const user = auth.currentUser;
  const payload = { ...fields, source: "app", createdAt: liteServerTimestamp() };
  if (user) payload.uid = user.uid;
  try {
    await addLiteDoc(liteCollection(liteDb, collectionName), payload);
    return true;
  } catch (error) {
    console.warn(`Could not send ${collectionName}`, error?.code || error);
    return false;
  }
}

/**
 * The requests the signed-in person has sent, newest first. With Firestore lite
 * (see firebase.js), which asks the server at once, every time. The full client
 * lets more time pass before each new try while there is no connection, up to a
 * minute, and a load waits for the next one: the list would come long after the
 * connection. Throws without a connection, and without an answer in time: then the
 * error has the requests that may still come as `late`.
 */
export async function loadInquiries(uid) {
  const sent = liteQuery(liteCollection(liteDb, "inquiries"), liteWhere("uid", "==", uid));
  const requests = getLiteDocs(sent).then(({ docs }) =>
    docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
  );
  return withTimeout(requests, LOAD_TIMEOUT);
}

// Whether the account `uid` is the one signed in now. What a person asks for can take a while,
// and a question can stay open: by then the sign-in may have ended, and somebody else hold the
// phone. So whoever asks for something about an account is remembered by its id (the sign-in
// library's object for the same person is another one after the next log-in), and for anybody
// else nothing is done or said any more.
export const stillSignedIn = (uid) => auth.currentUser?.uid === uid;

export function providerLabel(user) {
  const id = user?.providerData?.[0]?.providerId || "password";
  return id === "google.com" ? "Google" : "Email and password";
}

// The account profile is shared with the web app: users/{uid}, the fields the
// security rules allow there.
// Returns the stored profile, creates one for a first sign-in, or returns null
// when it could not be read.
export async function loadUserProfile(user) {
  try {
    const snapshot = await getDoc(doc(db, "users", user.uid));
    return snapshot.exists() ? snapshot.data() : await saveUserProfile(user);
  } catch {
    return null;
  }
}

// The same fields the web app writes. Throws when the write fails.
export async function saveUserProfile(user, extra = {}) {
  const ref = doc(db, "users", user.uid);
  const payload = {
    uid: user.uid,
    name: extra.name || user.displayName || user.email?.split("@")[0] || "",
    email: user.email || "",
    photoURL: user.photoURL || "",
    provider: providerLabel(user),
    updatedAt: serverTimestamp(),
  };
  const existing = await getDoc(ref);
  if (!existing.exists()) payload.createdAt = serverTimestamp();
  await setDoc(ref, payload, { merge: true });
  return { ...(existing.exists() ? existing.data() : {}), ...payload };
}

// Removes the account's profile (the rules let its owner delete it), and the
// one the first version of the app wrote, if any. Now or never, as in sendNow:
// the full client would wait for a connection without a word, and delete the
// profile later, whatever had become of the account by then.
export async function deleteUserProfile(user) {
  await deleteLiteDoc(liteDoc(liteDb, "users", user.uid));
  await deleteLiteDoc(liteDoc(liteDb, "profiles", user.uid)).catch(() => {});
}

export function displayName(user, profile) {
  return profile?.name || user?.displayName || user?.email?.split("@")[0] || copy.account.noName;
}

export function authErrorMessage(error) {
  return copy.authErrors[error?.code] || copy.errors.generic;
}
