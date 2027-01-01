// Reading and writing the same Firestore collections as the web app.
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import {
  addDoc as addLiteDoc, collection as liteCollection, deleteDoc as deleteLiteDoc, doc as liteDoc, getDoc as getLiteDoc, getDocs as getLiteDocs,
  query as liteQuery, serverTimestamp as liteServerTimestamp, setDoc as setLiteDoc, where as liteWhere,
} from "firebase/firestore/lite";
import { auth, db, liteDb } from "./firebase";
import { copy } from "./web/content";

// Without a connection Firestore does not fail: it waits to send. A form must
// not wait with it, so a write that has not gone through in this time is
// reported as slow (it is still sent when the connection returns).
const SEND_TIMEOUT = 15000;

// How long the requests, and an account's record, are waited for. Lite gives a
// request no time limit of its own: see LOAD_TIMEOUT in reviews-data.js, where a
// load is several requests, one after another.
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

// The account's record, users/{uid}, is shared with the web app: the fields the security rules
// allow there. It is read, written and deleted with Firestore lite, each time by a request of
// its own, and of two that are on their way either can arrive first: a deletion before a write,
// say, and the record would outlive the account. So what is asked for about one account's
// record is done one after another, in that order. A write is waited for as long as it takes,
// as in sendNow.
const lastAsked = new Map(); // what the next has to wait for, by the account's id
function inTurn(uid, work) {
  const turn = (lastAsked.get(uid) ?? Promise.resolve()).then(work);
  lastAsked.set(uid, turn.catch(() => {}));
  return turn;
}

// Undefined where there is none.
const readRecord = async (uid) => (await withTimeout(getLiteDoc(liteDoc(liteDb, "users", uid)), LOAD_TIMEOUT)).data();

// The same fields the web app writes. `before` is the record that there was, if any.
async function writeRecord(user, { name } = {}, before) {
  const payload = {
    uid: user.uid,
    name: name || user.displayName || user.email?.split("@")[0] || "",
    email: user.email || "",
    photoURL: user.photoURL || "",
    provider: providerLabel(user),
    updatedAt: liteServerTimestamp(),
  };
  if (!before) payload.createdAt = liteServerTimestamp();
  await setLiteDoc(liteDoc(liteDb, "users", user.uid), payload, { merge: true });
  return { ...before, ...payload };
}

// Returns the stored record, makes one for a first sign-in, or returns null when it could
// not be read: the next sign-in or start of the app tries again.
export async function loadUserProfile(user) {
  try {
    return await inTurn(user.uid, async () => (await readRecord(user.uid)) || writeRecord(user));
  } catch {
    return null;
  }
}

// Throws when the write fails.
export const saveUserProfile = (user, extra) => inTurn(user.uid, async () => writeRecord(user, extra, await readRecord(user.uid)));

// Removes the account's record (the rules let its owner delete it), and the one the first
// version of the app wrote, if any. Now or never, as in sendNow. It is part of the account's
// `deletion`, a promise, and until that is over nothing else is done with the record: a name
// saved in that time would be written after its end.
export function deleteUserProfile(user, deletion) {
  const deleted = inTurn(user.uid, async () => {
    await deleteLiteDoc(liteDoc(liteDb, "users", user.uid));
    await deleteLiteDoc(liteDoc(liteDb, "profiles", user.uid)).catch(() => {});
  });
  inTurn(user.uid, () => deletion);
  return deleted;
}

export function displayName(user, profile) {
  return profile?.name || user?.displayName || user?.email?.split("@")[0] || copy.account.noName;
}

export function authErrorMessage(error) {
  return copy.authErrors[error?.code] || copy.errors.generic;
}
