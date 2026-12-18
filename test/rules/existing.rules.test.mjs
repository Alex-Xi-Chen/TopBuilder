// Rules for the collections that existed before reviews: these cases pin
// their behaviour so that adding new collections cannot change it.
// The emulator boots with the site's rules through test/rules/firestore.rules,
// a symlink to ../../firestore.rules (firebase-tools refuses a rules path
// outside this folder); initializeTestEnvironment installs the same file.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, query,
  serverTimestamp, setDoc, setLogLevel, updateDoc, where,
} from "firebase/firestore";

setLogLevel("error"); // refusals are expected here; the SDK would log each one
const env = await initializeTestEnvironment({
  projectId: "demo-topbuilder",
  firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8") },
});
after(() => env.cleanup());

const alice = env.authenticatedContext("alice").firestore();
const bob = env.authenticatedContext("bob").firestore();
const guest = env.unauthenticatedContext().firestore();

// ---- users: exactly what src/main.js writes ----
const profile = (uid) => ({ uid, name: "Alice", email: "a@example.com", photoURL: "", provider: "Email", updatedAt: serverTimestamp() });
test("users: owner creates profile (saveUserProfile payload)", () => assertSucceeds(setDoc(doc(alice, "users/alice"), { ...profile("alice"), createdAt: serverTimestamp() }, { merge: true })));
test("users: owner reads own profile", () => assertSucceeds(getDoc(doc(alice, "users/alice"))));
test("users: owner updates name (merge)", () => assertSucceeds(setDoc(doc(alice, "users/alice"), { ...profile("alice"), name: "Alice B" }, { merge: true })));
test("users: owner saves contractor with arrayUnion", () => assertSucceeds(setDoc(doc(alice, "users/alice"), { uid: "alice", savedContractors: arrayUnion("m2-tile", "northline"), updatedAt: serverTimestamp() }, { merge: true })));
test("users: owner unsaves contractor with arrayRemove", () => assertSucceeds(setDoc(doc(alice, "users/alice"), { uid: "alice", savedContractors: arrayRemove("m2-tile"), updatedAt: serverTimestamp() }, { merge: true })));
test("users: merge kept name and applied array ops", async () => {
  const afterSaves = (await getDoc(doc(alice, "users/alice"))).data();
  assert.equal(afterSaves.name, "Alice B");
  assert.deepEqual(afterSaves.savedContractors, ["northline"]);
});
test("users: save creates doc when none exists yet", () => assertSucceeds(setDoc(doc(bob, "users/bob"), { uid: "bob", savedContractors: arrayUnion("oakridge"), updatedAt: serverTimestamp() }, { merge: true })));
test("users: cannot add an unknown field (role)", () => assertFails(setDoc(doc(alice, "users/alice"), { role: "admin" }, { merge: true })));
test("users: cannot add verified flag", () => assertFails(updateDoc(doc(alice, "users/alice"), { verified: true })));
test("users: cannot change uid", () => assertFails(updateDoc(doc(alice, "users/alice"), { uid: "bob" })));
test("users: name over 100 chars rejected", () => assertFails(updateDoc(doc(alice, "users/alice"), { name: "x".repeat(101) })));
test("users: savedContractors must be a list", () => assertFails(updateDoc(doc(alice, "users/alice"), { savedContractors: "m2-tile" })));
test("users: savedContractors capped at 100", () => assertFails(updateDoc(doc(alice, "users/alice"), { savedContractors: Array.from({ length: 101 }, (_, i) => `c${i}`) })));
test("users: other user cannot read", () => assertFails(getDoc(doc(bob, "users/alice"))));
test("users: other user cannot write", () => assertFails(setDoc(doc(bob, "users/alice"), profile("alice"), { merge: true })));
test("users: guest cannot read", () => assertFails(getDoc(doc(guest, "users/alice"))));
test("users: guest cannot write", () => assertFails(setDoc(doc(guest, "users/eve"), profile("eve"))));
test("users: cannot list all users", () => assertFails(getDocs(collection(alice, "users"))));

// ---- profiles: mobile app, unchanged behaviour ----
test("profiles: owner writes any fields (mobile app)", () => assertSucceeds(setDoc(doc(alice, "profiles/alice"), { name: "Alice", role: "homeowner", anything: 1 }, { merge: true })));
test("profiles: owner reads", () => assertSucceeds(getDoc(doc(alice, "profiles/alice"))));
test("profiles: other user cannot read", () => assertFails(getDoc(doc(bob, "profiles/alice"))));
test("profiles: guest cannot write", () => assertFails(setDoc(doc(guest, "profiles/alice"), { name: "x" })));

// ---- inquiries ----
const inquiry = (extra = {}) => ({
  contractorId: "northline", contractorName: "Northline Build Co.", name: "Pat Lee", email: "pat@example.com",
  phone: "", service: "basement", postal: "L4C 3G5", message: "Finish 800 sq ft basement", status: "new",
  source: "web", createdAt: serverTimestamp(), ...extra,
});
test("inquiries: guest can send (web payload)", () => assertSucceeds(addDoc(collection(guest, "inquiries"), inquiry())));
test("inquiries: signed-in user sends with own uid", () => assertSucceeds(setDoc(doc(alice, "inquiries/a1"), inquiry({ uid: "alice" }))));
test("inquiries: second user sends with own uid", () => assertSucceeds(setDoc(doc(bob, "inquiries/b1"), inquiry({ uid: "bob" }))));
test("inquiries: signed-in user may omit uid", () => assertSucceeds(addDoc(collection(alice, "inquiries"), inquiry())));
test("inquiries: empty optional fields accepted", () => assertSucceeds(addDoc(collection(guest, "inquiries"), inquiry({ service: "", postal: "", phone: "" }))));
test("inquiries: cannot spoof another uid", () => assertFails(addDoc(collection(alice, "inquiries"), inquiry({ uid: "bob" }))));
test("inquiries: guest cannot attach a uid", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ uid: "alice" }))));
test("inquiries: client-chosen timestamp rejected", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ createdAt: new Date("2020-01-01") }))));
test("inquiries: empty message rejected", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ message: "" }))));
test("inquiries: oversized message rejected", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ message: "x".repeat(4001) }))));
test("inquiries: unknown field rejected", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ admin: true }))));
test("inquiries: status other than new rejected", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ status: "done" }))));
test("inquiries: wrong source rejected", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ source: "bot" }))));
test("inquiries: missing email rejected", () => {
  const { email, ...rest } = inquiry();
  return assertFails(addDoc(collection(guest, "inquiries"), rest));
});
test("inquiries: non-string name rejected", () => assertFails(addDoc(collection(guest, "inquiries"), inquiry({ name: 42 }))));
let mine;
test("inquiries: owner lists own requests (app query)", async () => {
  const snap = await assertSucceeds(getDocs(query(collection(alice, "inquiries"), where("uid", "==", "alice"))));
  mine = snap.docs.map((d) => d.id);
});
test("inquiries: query returned only own requests", () => assert.deepEqual(mine, ["a1"]));
test("inquiries: cannot query someone else's requests", () => assertFails(getDocs(query(collection(alice, "inquiries"), where("uid", "==", "bob")))));
test("inquiries: cannot list everything", () => assertFails(getDocs(collection(alice, "inquiries"))));
test("inquiries: guest cannot list", () => assertFails(getDocs(collection(guest, "inquiries"))));
test("inquiries: owner reads own doc", () => assertSucceeds(getDoc(doc(alice, "inquiries/a1"))));
test("inquiries: cannot read another user's doc", () => assertFails(getDoc(doc(alice, "inquiries/b1"))));
test("inquiries: cannot edit after sending", () => assertFails(updateDoc(doc(alice, "inquiries/a1"), { message: "changed" })));
test("inquiries: cannot delete", () => assertFails(deleteDoc(doc(alice, "inquiries/a1"))));

// ---- contactMessages ----
const contact = (extra = {}) => ({ name: "Kim", email: "kim@example.com", message: "Hello there", source: "web", createdAt: serverTimestamp(), ...extra });
test("contact: guest can send (web payload)", () => assertSucceeds(addDoc(collection(guest, "contactMessages"), contact())));
test("contact: signed-in sends with own uid", () => assertSucceeds(setDoc(doc(alice, "contactMessages/c1"), contact({ uid: "alice" }))));
test("contact: spoofed uid rejected", () => assertFails(addDoc(collection(alice, "contactMessages"), contact({ uid: "bob" }))));
test("contact: empty message rejected", () => assertFails(addDoc(collection(guest, "contactMessages"), contact({ message: "" }))));
test("contact: unknown field rejected", () => assertFails(addDoc(collection(guest, "contactMessages"), contact({ x: 1 }))));
test("contact: nobody can read (even sender)", () => assertFails(getDoc(doc(alice, "contactMessages/c1"))));
test("contact: cannot list", () => assertFails(getDocs(collection(guest, "contactMessages"))));
test("contact: cannot overwrite", () => assertFails(setDoc(doc(alice, "contactMessages/c1"), contact({ uid: "alice", message: "again" }))));

// ---- contractorApplications ----
const application = (extra = {}) => ({
  company: "Acme Reno", contactName: "Jo", email: "jo@acme.ca", phone: "416-555-0100", city: "Toronto",
  service: "basement", intro: "", status: "new", source: "web", createdAt: serverTimestamp(), ...extra,
});
test("applications: guest can apply (web payload)", () => assertSucceeds(addDoc(collection(guest, "contractorApplications"), application())));
test("applications: signed-in applies with own uid", () => assertSucceeds(setDoc(doc(bob, "contractorApplications/p1"), application({ uid: "bob", intro: "Ten years of basements." }))));
test("applications: missing phone rejected", () => assertFails(addDoc(collection(guest, "contractorApplications"), application({ phone: "" }))));
test("applications: pre-approved status rejected", () => assertFails(addDoc(collection(guest, "contractorApplications"), application({ status: "approved" }))));
test("applications: unknown field rejected", () => assertFails(addDoc(collection(guest, "contractorApplications"), application({ verified: true }))));
test("applications: oversized intro rejected", () => assertFails(addDoc(collection(guest, "contractorApplications"), application({ intro: "x".repeat(2001) }))));
test("applications: nobody can read", () => assertFails(getDoc(doc(bob, "contractorApplications/p1"))));
test("applications: cannot edit", () => assertFails(updateDoc(doc(bob, "contractorApplications/p1"), { status: "approved" })));

// ---- everything else is closed ----
test("other collections: read denied", () => assertFails(getDoc(doc(alice, "admin/settings"))));
test("other collections: write denied", () => assertFails(setDoc(doc(alice, "contractors/x"), { name: "x" })));
// contractors/ has rules since the reviews; a path no rule matches is still closed.
test("other collections: write to a path no rule matches denied", () => assertFails(setDoc(doc(alice, "admin/x"), { name: "x" })));
