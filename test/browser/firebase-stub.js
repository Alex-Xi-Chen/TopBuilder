// A fake Firebase SDK for the browser checks. The checks serve this one module
// for all three gstatic URLs that src/firebase.js imports (app, auth and
// firestore), so it exports everything src/firebase.js needs from each.
//
// It is driven by window.__fb, set by the check before the page loads:
//   user         the signed-in user ({ uid, email, ... }) or null
//   docs         { "collection/id": data }, timestamps written as { __ms: number }.
//                Writes go back into this object, in the same form.
//   hidden       paths whose getDoc is refused with permission-denied
//   failQueries  collections whose getDocs is refused (code: queryError, default permission-denied)
//   failWrites   how many writes are refused with permission-denied before writes succeed
//   log          filled in by the stub: one entry per write, refused ones included
//
// Like the security rules, a list of `reviews` must ask only for published
// reviews about contractors: side == "homeowner" and visibleFrom <= a time
// that has passed on the server. The server clock is the page's monotonic
// clock, so a check can move Date.now() ahead to play a visitor whose clock runs fast.

const cfg = () => (window.__fb ||= {});
const store = () => (cfg().docs ||= {});
const record = (entry) => (cfg().log ||= []).push(entry);
const serverNow = () => performance.timeOrigin + performance.now();
const refused = (code = "permission-denied") => Object.assign(new Error(code), { code });

// --------------------------------------------------------------- values

export class Timestamp {
  constructor(seconds, nanoseconds) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  static fromMillis(ms) {
    const seconds = Math.floor(ms / 1000);
    return new Timestamp(seconds, Math.round((ms - seconds * 1000) * 1e6));
  }
  static fromDate(date) {
    return Timestamp.fromMillis(date.getTime());
  }
  static now() {
    return Timestamp.fromMillis(Date.now());
  }
  toMillis() {
    return this.seconds * 1000 + this.nanoseconds / 1e6;
  }
  toDate() {
    return new Date(this.toMillis());
  }
  isEqual(other) {
    return other instanceof Timestamp && other.seconds === this.seconds && other.nanoseconds === this.nanoseconds;
  }
}

class Sentinel {
  constructor(kind, ids = []) {
    this.kind = kind;
    this.ids = ids;
  }
}

export const serverTimestamp = () => new Sentinel("serverTimestamp");
export const arrayUnion = (...ids) => new Sentinel("arrayUnion", ids);
export const arrayRemove = (...ids) => new Sentinel("arrayRemove", ids);

const isStoredTime = (value) => value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 1 && typeof value.__ms === "number";

// Stored form -> what the SDK hands the page.
function decode(value) {
  if (isStoredTime(value)) return Timestamp.fromMillis(value.__ms);
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]));
  return value;
}

// What the page sent -> stored form. `previous` is the field's stored value (for array operations).
function encode(value, writeTime, previous) {
  if (value instanceof Timestamp) return { __ms: value.toMillis() };
  if (value instanceof Date) return { __ms: value.getTime() };
  if (value instanceof Sentinel) {
    if (value.kind === "serverTimestamp") return { __ms: writeTime };
    const before = Array.isArray(previous) ? previous : [];
    return value.kind === "arrayUnion" ? [...new Set([...before, ...value.ids])] : before.filter((id) => !value.ids.includes(id));
  }
  if (Array.isArray(value)) return value.map((item) => encode(item, writeTime));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item, writeTime)]));
  return value;
}

// What the page sent, as JSON for the log: a server timestamp stays recognisable.
function describe(value) {
  if (value instanceof Timestamp) return { __ms: value.toMillis() };
  if (value instanceof Date) return { __ms: value.getTime() };
  if (value instanceof Sentinel) return value.kind === "serverTimestamp" ? { __serverTimestamp: true } : { [`__${value.kind}`]: value.ids };
  if (Array.isArray(value)) return value.map(describe);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, describe(item)]));
  return value;
}

const millis = (value) => (value instanceof Timestamp ? value.toMillis() : isStoredTime(value) ? value.__ms : value);

// --------------------------------------------------------------- app and auth

export const initializeApp = (config) => ({ options: config });

const listeners = [];
const auth = { currentUser: null };
let authStarted = false;

function makeUser(fields) {
  return {
    uid: "u1",
    email: `${fields.uid || "u1"}@example.com`,
    displayName: "",
    photoURL: "",
    emailVerified: true,
    providerData: [{ providerId: "password" }],
    async reload() {},
    async getIdToken() {
      return "stub-token";
    },
    ...fields,
  };
}

function setUser(user) {
  auth.currentUser = user;
  listeners.forEach((callback) => callback(user));
}

export function getAuth() {
  if (!authStarted) {
    authStarted = true;
    auth.currentUser = cfg().user ? makeUser(cfg().user) : null;
  }
  return auth;
}

export class GoogleAuthProvider {}
export const browserLocalPersistence = "LOCAL";
export const browserSessionPersistence = "SESSION";
export const indexedDBLocalPersistence = "INDEXED_DB";
export async function setPersistence() {}

export function onAuthStateChanged(target, callback) {
  listeners.push(callback);
  setTimeout(() => callback(auth.currentUser), 0);
  return () => listeners.splice(listeners.indexOf(callback), 1);
}

export async function signInWithEmailAndPassword(target, email) {
  const user = makeUser({ uid: email.split("@")[0], email });
  setUser(user);
  return { user };
}

export async function createUserWithEmailAndPassword(target, email) {
  const user = makeUser({ uid: email.split("@")[0], email, emailVerified: false });
  setUser(user);
  return { user };
}

export async function signInWithPopup() {
  const user = makeUser({ uid: "google-user", email: "google-user@example.com", providerData: [{ providerId: "google.com" }] });
  setUser(user);
  return { user };
}

export async function signOut() {
  setUser(null);
}

export async function updateProfile(user, fields) {
  Object.assign(user, fields);
}

export async function sendEmailVerification() {}
export async function sendPasswordResetEmail() {}

// --------------------------------------------------------------- firestore: reads

export const getFirestore = () => ({});

export function doc(db, ...segments) {
  const path = segments.join("/");
  return { path, id: path.split("/").pop() };
}

export const collection = (db, name) => ({ path: name });

export function where(field, op, value) {
  if (op !== "==" && op !== "<=") throw new Error(`firebase-stub: where() supports == and <=, not ${op}`);
  return { field, op, value };
}

export const query = (ref, ...filters) => ({ path: ref.path, filters });

const snapshotOf = (path, data) => ({
  id: path.split("/").pop(),
  ref: doc(null, path),
  exists: () => data !== undefined,
  data: () => (data === undefined ? undefined : decode(data)),
  metadata: { fromCache: false },
});

export async function getDoc(ref) {
  if ((cfg().hidden || []).includes(ref.path)) throw refused();
  return snapshotOf(ref.path, store()[ref.path]);
}

const matches = (data, { field, op, value }) => {
  if (!(field in data)) return false;
  const stored = millis(data[field]);
  const wanted = millis(value);
  return op === "==" ? stored === wanted : stored <= wanted;
};

export async function getDocs(target) {
  const name = target.path;
  const filters = target.filters || [];
  if ((cfg().failQueries || []).includes(name)) throw refused(cfg().queryError);
  if (name === "reviews") {
    const side = filters.find((item) => item.field === "side" && item.op === "==");
    const visible = filters.find((item) => item.field === "visibleFrom" && item.op === "<=");
    if (side?.value !== "homeowner" || !visible || millis(visible.value) > serverNow()) throw refused();
  }
  const docs = Object.entries(store())
    .filter(([path]) => path.startsWith(`${name}/`) && !path.slice(name.length + 1).includes("/"))
    .filter(([, data]) => filters.every((filter) => matches(data, filter)))
    .map(([path, data]) => snapshotOf(path, data));
  return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false }, forEach: (callback) => docs.forEach(callback) };
}

// --------------------------------------------------------------- firestore: writes

// A refused write changes nothing. Returns true when the write may go ahead.
function allowWrite(entry) {
  if (cfg().failWrites > 0) {
    cfg().failWrites -= 1;
    record({ ...entry, refused: "permission-denied" });
    return false;
  }
  record(entry);
  return true;
}

function applySet(path, data, options, writeTime) {
  const before = options?.merge ? store()[path] || {} : {};
  const next = { ...before };
  Object.entries(data).forEach(([key, value]) => {
    next[key] = encode(value, writeTime, before[key]);
  });
  store()[path] = next;
}

function applyUpdate(path, data, writeTime) {
  if (!store()[path]) throw refused("not-found");
  applySet(path, data, { merge: true }, writeTime);
}

export async function setDoc(ref, data, options) {
  if (!allowWrite({ op: "set", path: ref.path, data: describe(data), merge: Boolean(options?.merge) })) throw refused();
  applySet(ref.path, data, options, serverNow());
}

let nextId = 1;
export async function addDoc(ref, data) {
  const path = `${ref.path}/auto-${nextId++}`;
  if (!allowWrite({ op: "add", path, data: describe(data) })) throw refused();
  applySet(path, data, null, serverNow());
  return doc(null, path);
}

export function writeBatch() {
  const writes = [];
  const batch = {
    set(ref, data, options) {
      writes.push({ op: "set", path: ref.path, data, merge: Boolean(options?.merge) });
      return batch;
    },
    update(ref, data) {
      writes.push({ op: "update", path: ref.path, data });
      return batch;
    },
    async commit() {
      const entry = { op: "batch", writes: writes.map((write) => ({ ...write, data: describe(write.data) })) };
      if (!allowWrite(entry)) throw refused();
      // All or nothing, like the real batch.
      const writeTime = serverNow();
      const before = JSON.stringify(store());
      try {
        writes.forEach((write) => (write.op === "set" ? applySet(write.path, write.data, { merge: write.merge }, writeTime) : applyUpdate(write.path, write.data, writeTime)));
      } catch (error) {
        cfg().docs = JSON.parse(before);
        throw error;
      }
    },
  };
  return batch;
}
