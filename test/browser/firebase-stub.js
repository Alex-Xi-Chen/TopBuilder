// A fake Firebase SDK for the browser checks. The checks serve this one module
// for all three gstatic URLs that src/firebase.js imports (app, auth and
// firestore), so it exports everything src/firebase.js needs from each.
//
// It is driven by window.__fb, set by the check before the page loads:
//   user         the signed-in user ({ uid, email, ... }) or null
//   docs         { "collection/id": data }, timestamps written as { __ms: number }, or as
//                { __s, __ns } (seconds and nanoseconds) for a time finer than a millisecond.
//                Writes go back into this object, in the same form.
//   hidden       paths whose getDoc is refused (code: readError, default permission-denied)
//   stale        paths refused on a listen stream but checked afresh by a transaction
//   notify(path) deliver a remote update to document listeners after changing docs
//   failQueries  collections whose getDocs is refused (code: queryError, default permission-denied)
//   failTimeQueries  kinds of `reviews` query with a visibleFrom filter that are refused
//                (code: queryError): "list" (getDocs) and "count" (getCountFromServer), as
//                without the composite index. The paired listener's query has no such filter.
//   counts, lists, gets, listens  filled in by the stub: how many count queries, getDocs
//                calls, getDoc reads and query or document listeners the page started
//   failWrites   how many writes are refused before writes succeed (code: writeError,
//                default permission-denied)
//   failUpdates  how many updateDoc calls are refused with permission-denied (after failWrites)
//   meanwhile    { "collection/id": data } added to docs when a write is refused (once):
//                what landed on the server first, such as the other side's review
//   writeDelay   milliseconds each write takes to reach the server (a slow connection);
//                it is stored, or refused, only then
//   readDelay    milliseconds each getDoc and getDocs takes
//   log          filled in by the stub: one entry per write, refused ones included
//
// Writes to `reviews` are refused as the security rules refuse them, so a check
// fails if the page sends something the rules would not accept:
//   create  only once per review, by its author, with exactly the rules' fields,
//           within 14 days of the job's completedAt by the server's clock;
//           visibleFrom is the server's time when the other side's review is
//           already stored, otherwise the job's completedAt + 14 days, exactly.
//   update  visibleFrom at server time, optionally paired on the homeowner side, while still
//           hidden, by the review's author or the party it is about, and only when
//           the other side's review was stored before this write.
// There is no writeBatch: the page sends no batches.
//
// Like the security rules, a list of `reviews` must ask only for published
// reviews about contractors: side == "homeowner" and paired == true or a
// visibleFrom cutoff approved by the server. A review is refused while it is
// hidden: to anyone but its author before visibleFrom, and a review about a
// homeowner to anyone but that homeowner. The server clock is the page's
// monotonic clock, so a check can move Date.now() ahead to play a visitor
// whose clock runs fast.
//
// Document paths are checked as SDK 10.12.5 and the server check them: doc()
// throws invalid-argument at once for a path with "//" or an odd number of
// parts (an id "a/b"), and a read of an id Firestore reserves ("__x__", "."
// or "..") or of one over 1,500 bytes is refused with invalid-argument.

const cfg = () => (window.__fb ||= {});
const store = () => (cfg().docs ||= {});
const record = (entry) => (cfg().log ||= []).push(entry);
const serverNow = () => performance.timeOrigin + performance.now();
const refused = (code = "permission-denied", message = code) => Object.assign(new Error(message), { code });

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

const isStoredTime = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort().join();
  return (keys === "__ms" && typeof value.__ms === "number") || (keys === "__ns,__s" && Number.isInteger(value.__s) && Number.isInteger(value.__ns));
};
const fromStored = (value) => ("__ms" in value ? Timestamp.fromMillis(value.__ms) : new Timestamp(value.__s, value.__ns));
// Whole milliseconds stay { __ms }; anything finer keeps its exact seconds and nanoseconds.
const toStored = (time) => (time.nanoseconds % 1e6 === 0 ? { __ms: time.toMillis() } : { __s: time.seconds, __ns: time.nanoseconds });

// Stored form -> what the SDK hands the page.
function decode(value) {
  if (isStoredTime(value)) return fromStored(value);
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]));
  return value;
}

// What the page sent -> stored form. `previous` is the field's stored value (for array operations).
function encode(value, writeTime, previous) {
  if (value instanceof Timestamp) return toStored(value);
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
  if (value instanceof Timestamp) return toStored(value);
  if (value instanceof Date) return { __ms: value.getTime() };
  if (value instanceof Sentinel) return value.kind === "serverTimestamp" ? { __serverTimestamp: true } : { [`__${value.kind}`]: value.ids };
  if (Array.isArray(value)) return value.map(describe);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, describe(item)]));
  return value;
}

const millis = (value) => (value instanceof Timestamp ? value.toMillis() : isStoredTime(value) ? fromStored(value).toMillis() : value);

// --------------------------------------------------------------- app and auth

export const initializeApp = (config) => ({ options: config });

const listeners = [];
// Shared through window: each gstatic URL loads its own copy of this module,
// and the firestore copy needs to know who the auth copy has signed in.
const auth = (window.__fbAuth ||= { currentUser: null });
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

const readDelay = () => (cfg().readDelay > 0 ? new Promise((resolve) => setTimeout(resolve, cfg().readDelay)) : null);

// As the SDK's doc(): each argument is split at "/" with empty parts dropped,
// so an id "/c1" names contractors/c1 and an id "a/b" names no document.
export function doc(db, ...segments) {
  if (!segments[0]) throw refused("invalid-argument", "Function doc() cannot be called with an empty path.");
  const parts = [];
  for (const segment of segments) {
    if (segment.includes("//")) throw refused("invalid-argument", `Invalid segment (${segment}). Paths must not contain // in them.`);
    parts.push(...segment.split("/").filter(Boolean));
  }
  const path = parts.join("/");
  if (parts.length % 2) throw refused("invalid-argument", `Invalid document reference. Document references must have an even number of segments, but ${path} has ${parts.length}.`);
  return { path, id: parts[parts.length - 1] };
}

// Ids the server refuses to read: reserved, a dot or two, or over 1,500 bytes.
const serverRefusesId = (id) => /^__.*__$/s.test(id) || id === "." || id === ".." || new TextEncoder().encode(id).length > 1500;

export const collection = (db, name) => ({ path: name });

export function where(field, op, value) {
  if (!["==", "<=", ">"].includes(op)) throw new Error(`firebase-stub: unexpected query operator ${op}`);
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

// The rules' get on reviews: the author always; anyone else once visibleFrom
// has passed, and a review about a homeowner only that homeowner.
function readable(path, data) {
  if (!path.startsWith("reviews/") || data === undefined) return true;
  const uid = auth.currentUser?.uid;
  if (uid && data.authorUid === uid) return true;
  return millis(data.visibleFrom) <= serverNow() && (data.side === "homeowner" || (Boolean(uid) && data.aboutUid === uid));
}

const tally = (name) => (cfg()[name] = (cfg()[name] || 0) + 1);

export async function getDoc(ref) {
  tally("gets");
  if (cfg().stale?.includes(ref.path)) throw refused();
  return serverRead(ref);
}

async function serverRead(ref) {
  await readDelay();
  if (ref.path.split("/").some(serverRefusesId)) throw refused("invalid-argument");
  const data = store()[ref.path];
  if ((cfg().hidden || []).includes(ref.path)) throw refused(cfg().readError);
  if (!readable(ref.path, data)) throw refused();
  return snapshotOf(ref.path, data);
}

export function runTransaction(db, read) {
  cfg().transactions = (cfg().transactions || 0) + 1;
  return read({ get: serverRead });
}

export function onSnapshot(ref, options, next, fail) {
  tally("listens");
  const watches = (cfg().watches ||= new Set());
  const deliver = async (path) => {
    if (path !== ref.path && !(ref.filters && path.startsWith(ref.path + "/"))) return;
    try {
      const snapshot = ref.filters ? await runQuery(ref, "listen") : await getDoc(ref);
      if (watches.has(deliver)) next(snapshot);
    } catch (error) {
      if (watches.delete(deliver)) fail(error);
    }
  };
  watches.add(deliver);
  cfg().notify = (path) => Promise.all([...watches].map((fn) => fn(path)));
  deliver(ref.path);
  return () => watches.delete(deliver);
}

export async function getCountFromServer(target) {
  tally("counts");
  const snapshot = await runQuery(target, "count");
  return { data: () => ({ count: snapshot.size }) };
}

const matches = (data, { field, op, value }) => {
  if (!(field in data)) return false;
  const stored = millis(data[field]);
  const wanted = millis(value);
  return op === "==" ? stored === wanted : op === ">" ? stored > wanted : stored <= wanted;
};

export function getDocs(target) {
  tally("lists");
  return runQuery(target, "list");
}

// `kind`: "list", "count" or "listen", for failTimeQueries.
async function runQuery(target, kind) {
  await readDelay();
  const name = target.path;
  const filters = target.filters || [];
  if ((cfg().failQueries || []).includes(name)) throw refused(cfg().queryError);
  if (name === "reviews" && (cfg().failTimeQueries || []).includes(kind) && filters.some((item) => item.field === "visibleFrom")) throw refused(cfg().queryError);
  if (name === "reviews") {
    const side = filters.find((item) => item.field === "side" && item.op === "==");
    const visible = filters.find((item) => item.field === "visibleFrom" && item.op === "<=");
    const paired = filters.some((item) => item.field === "paired" && item.op === "==" && item.value === true);
    if (side?.value !== "homeowner" || (!paired && (!visible || millis(visible.value) > serverNow()))) throw refused();
  }
  const docs = Object.entries(store())
    .filter(([path]) => path.startsWith(`${name}/`) && !path.slice(name.length + 1).includes("/"))
    .filter(([, data]) => filters.every((filter) => matches(data, filter)))
    .map(([path, data]) => snapshotOf(path, data));
  return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false }, forEach: (callback) => docs.forEach(callback) };
}

// --------------------------------------------------------------- firestore: writes

const REVIEW_FIELDS = ['jobId', 'side', 'authorUid', 'aboutUid', 'rating', 'scores', 'text', 'service', 'authorDisplay', 'completedAt', 'createdAt', 'visibleFrom'];
const otherReviewPath = (path) => (path.endsWith('_homeowner') ? path.replace(/_homeowner$/, '_contractor') : path.replace(/_contractor$/, '_homeowner'));
const isServerTime = (value) => value instanceof Sentinel && value.kind === 'serverTimestamp';

// The rules' create on reviews (see the top of this file). `data` is what the page sent.
function reviewCreateAllowed(path, data) {
  if (store()[path] !== undefined) return false;
  if (Object.keys(data).filter((field) => field !== "paired").sort().join() !== [...REVIEW_FIELDS].sort().join()) return false;
  if (!auth.currentUser || data.authorUid !== auth.currentUser.uid) return false;
  // Open from completion for 14 days, by the server's clock.
  const opened = millis(store()[`jobs/${data.jobId}`]?.completedAt);
  if (typeof opened !== "number" || serverNow() < opened || serverNow() >= opened + 14 * 86400000) return false;
  if (store()[otherReviewPath(path)] !== undefined) return isServerTime(data.visibleFrom)
    && (!("paired" in data) || (data.side === "homeowner" && data.paired === true));
  if ("paired" in data) return false;
  const completed = store()[`jobs/${data.jobId}`]?.completedAt;
  if (!isStoredTime(completed) || !(data.visibleFrom instanceof Timestamp)) return false;
  const { seconds, nanoseconds } = fromStored(completed);
  return data.visibleFrom.isEqual(new Timestamp(seconds + 14 * 86400, nanoseconds));
}

// The rules' update on reviews: publishing a hidden review once both are in.
function reviewUpdateAllowed(path, data) {
  const stored = store()[path];
  const uid = auth.currentUser?.uid;
  return stored !== undefined
    && Object.keys(data).every((k) => k === "visibleFrom" || (k === "paired" && stored.side === "homeowner" && data.paired === true))
    && isServerTime(data.visibleFrom)
    && millis(stored.visibleFrom) > serverNow()
    && Boolean(uid) && (uid === stored.authorUid || uid === stored.aboutUid)
    && store()[otherReviewPath(path)] !== undefined;
}

// Returns the code a write is refused with, or null when it may go ahead. A
// refused write changes nothing. `data` is what the page sent.
function refusal(entry, data) {
  if (cfg().failWrites > 0) {
    cfg().failWrites -= 1;
    const code = cfg().writeError || 'permission-denied';
    record({ ...entry, refused: code });
    Object.assign(store(), cfg().meanwhile);
    delete cfg().meanwhile;
    return code;
  }
  const review = entry.path.startsWith('reviews/');
  let allowed = true;
  if (entry.op === 'update' && cfg().failUpdates > 0) {
    cfg().failUpdates -= 1;
    allowed = false;
  } else if (review && entry.op === 'set') {
    allowed = reviewCreateAllowed(entry.path, data);
  } else if (review && entry.op === 'update') {
    allowed = reviewUpdateAllowed(entry.path, data);
  } else if (entry.op === 'update') {
    allowed = store()[entry.path] !== undefined;
  }
  if (!allowed) {
    record({ ...entry, refused: 'permission-denied' });
    return 'permission-denied';
  }
  record(entry);
  return null;
}

// On a slow connection (writeDelay), a write reaches the server only after a while.
const reachServer = () => new Promise((resolve) => setTimeout(resolve, cfg().writeDelay));

function applySet(path, data, options, writeTime) {
  const before = options?.merge ? store()[path] || {} : {};
  const next = { ...before };
  Object.entries(data).forEach(([key, value]) => {
    next[key] = encode(value, writeTime, before[key]);
  });
  store()[path] = next;
}

export async function setDoc(ref, data, options) {
  if (cfg().writeDelay > 0) await reachServer();
  const code = refusal({ op: 'set', path: ref.path, data: describe(data), merge: Boolean(options?.merge) }, data);
  if (code) throw refused(code);
  applySet(ref.path, data, options, serverNow());
}

export async function updateDoc(ref, data) {
  if (cfg().writeDelay > 0) await reachServer();
  const code = refusal({ op: 'update', path: ref.path, data: describe(data) }, data);
  if (code) throw refused(code);
  applySet(ref.path, data, { merge: true }, serverNow());
}

let nextId = 1;
export async function addDoc(ref, data) {
  const path = `${ref.path}/auto-${nextId++}`;
  const code = refusal({ op: 'add', path, data: describe(data) }, data);
  if (code) throw refused(code);
  applySet(path, data, null, serverNow());
  return doc(null, path);
}
