// Stand-in for firebase.js on the demo version. It offers the same functions
// but keeps everything in this browser tab's memory: nothing typed into the
// demo is sent anywhere, and nothing is read from the real project.
import { demoRequests, demoSaved, demoUser } from "./demo-data.js?v=__BUILD__";

const SESSION_KEY = "topbuilder:demo:signed-in";
const wait = (ms = 350) => new Promise((resolve) => window.setTimeout(resolve, ms));
const stamp = (date = new Date()) => ({ toMillis: () => date.getTime(), toDate: () => date });

export const firebaseReady = true;
export const auth = { currentUser: null };
export const db = {};
export const googleProvider = {};

const documents = new Map([
  [`users/${demoUser.uid}`, { uid: demoUser.uid, name: demoUser.name, email: demoUser.email, provider: "Email", savedContractors: [...demoSaved] }],
]);
const collections = {
  inquiries: demoRequests.map((request) => ({
    ...request,
    uid: demoUser.uid,
    name: demoUser.name,
    email: demoUser.email,
    createdAt: stamp(new Date(`${request.date}T10:30:00`)),
  })),
};

const listeners = new Set();

function makeUser(provider = "password") {
  return {
    uid: demoUser.uid,
    email: demoUser.email,
    displayName: documents.get(`users/${demoUser.uid}`).name,
    photoURL: "",
    emailVerified: true,
    providerData: [{ providerId: provider }],
    async reload() {},
  };
}

function setUser(user) {
  auth.currentUser = user;
  try {
    if (user) sessionStorage.setItem(SESSION_KEY, "1");
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Session storage is optional.
  }
  listeners.forEach((listener) => listener(user));
}

function wasSignedIn() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function onAuthStateChanged(_auth, listener) {
  listeners.add(listener);
  window.setTimeout(() => {
    if (wasSignedIn() && !auth.currentUser) auth.currentUser = makeUser();
    listener(auth.currentUser);
  }, 0);
  return () => listeners.delete(listener);
}

// Any email and password signs in to the one demo account.
export async function signInWithEmailAndPassword() {
  await wait();
  const user = makeUser();
  setUser(user);
  return { user };
}

export const createUserWithEmailAndPassword = signInWithEmailAndPassword;

export async function signInWithPopup() {
  await wait();
  const user = makeUser("google.com");
  setUser(user);
  return { user };
}

export async function signOut() {
  await wait(150);
  setUser(null);
}

export async function updateProfile(user, { displayName }) {
  user.displayName = displayName;
}

export async function setRememberMe() {}
export function rememberWithoutWaiting() {}
export async function sendEmailVerification() {}
export async function sendPasswordResetEmail() {
  await wait(200);
}

export const serverTimestamp = () => stamp();
export const arrayUnion = (...values) => ({ union: values });
export const arrayRemove = (...values) => ({ remove: values });
export const doc = (_db, name, id) => ({ path: `${name}/${id}` });
export const collection = (_db, name) => ({ name });
export const where = (field, _operator, value) => ({ field, value });
export const query = (source, filter) => ({ ...source, filter });

export async function getDoc(ref) {
  const data = documents.get(ref.path);
  return { exists: () => Boolean(data), data: () => ({ ...data }) };
}

export async function setDoc(ref, data, options) {
  const previous = options?.merge ? documents.get(ref.path) || {} : {};
  const next = { ...previous };
  Object.entries(data).forEach(([key, value]) => {
    if (value?.union) next[key] = [...new Set([...(previous[key] || []), ...value.union])];
    else if (value?.remove) next[key] = (previous[key] || []).filter((item) => !value.remove.includes(item));
    else next[key] = value;
  });
  documents.set(ref.path, next);
}

export async function addDoc(source, data) {
  await wait(500);
  (collections[source.name] ||= []).push({ ...data });
}

export async function getDocs(source) {
  await wait(250);
  const rows = (collections[source.name] || []).filter((row) => !source.filter || row[source.filter.field] === source.filter.value);
  return { docs: rows.map((row, index) => ({ id: String(index), data: () => ({ ...row }) })) };
}
