// Report and Block on the reviews the app shows, and deleting an account from
// the app. Apple asks an app that shows what people write to let them report
// it and block its author (guideline 1.2), and one that creates accounts to
// delete them (5.1.1). The website has neither: these are the app's own. Each
// reaches staff as a message in the Contact inbox (contactMessages), the only
// thing the app can write for staff to read; the Terms say reports are looked
// at within 24 hours, and the Privacy Policy that a deleted account's reviews
// and records are removed within 30 days.
//
// It imports nothing, so Node tests cover it (test/moderation.test.mjs); the
// phone's storage and the steps of a deletion are passed in.

// The people blocked on this phone: the account ids of the authors whose
// reviews it hides, whoever is signed in. Blocking is about what this phone
// shows, and works signed out; a person signed in also tells staff (see
// blockNotice).
export const BLOCKED_KEY = "topbuilder:blocked";

// The Contact form's message for a report, with the review's document id
// (reviews/{jobId}_{side}) for staff to find it; the person gives the reason.
export const reportMessage = (reviewId) => `Report a review\nReview: ${reviewId}\nReason: `;

// What staff are told when a signed-in person blocks someone: who, whom, and
// over which review, so they can look into it (stop matching the two, or
// close an abusive account).
export const blockNotice = ({ uid, authorUid, reviewId }) =>
  `Block notice (sent by the app)\nAccount ID: ${uid}\nBlocked account: ${authorUid}\nReview: ${reviewId}`;

// The request that starts the removal of what the app cannot delete itself:
// the rules let nobody delete reviews or jobs, so staff do, as the Privacy
// Policy promises.
export const deletionRequest = (uid) =>
  `Account deletion request (sent by the app)\nAccount ID: ${uid}\nPlease remove the reviews this account wrote, the reviews about it, its project records, any contractor profile, and its requests.`;

// The name a message to staff is sent under: the person's own, as the rules
// take it (at most 100 characters), or "App user" when the account has none.
export function senderName(name) {
  const clean = typeof name === "string" ? name.trim().slice(0, 100) : "";
  return clean || "App user";
}

// The app's own words for Report, Block and deleting an account.
const deleteNote =
  "Deletes your sign-in and profile now. Within 30 days, TopBuilder also removes the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and the requests you sent while logged in.";
export const moderationCopy = {
  report: "Report",
  // What VoiceOver and TalkBack say for Report: a profile lists many reviews.
  reportLabel: (name) => (name ? `Report the review by ${name}` : "Report this review"),
  reportHint: "Report it, or block the person who wrote it.",
  title: "Report or block",
  reportReview: "Report this review",
  blockPerson: "Block this person",
  blockTitle: (name) => (name ? `Block ${name}?` : "Block this person?"),
  blockText: "You will no longer see their reviews on this phone. If you are signed in, we also let TopBuilder know so we can look into it.",
  block: "Block",
  cancel: "Cancel",
  // In place of a review by someone blocked.
  hidden: "A review is hidden because you blocked its author.",
  blockedPeople: (n) => `Blocked people (${n})`,
  blockedNote: "Their reviews are hidden on this phone.",
  unblockAll: "Unblock all",
  unblockTitle: "Unblock everyone?",
  unblockText: "Their reviews will show again on this phone.",
  // Said once it is done: the Report button that opened Block, or the Blocked
  // people card, is gone, so VoiceOver and TalkBack users are told (a toast).
  blockedToast: "Blocked. Their reviews are hidden on this phone.",
  unblockedToast: "Everyone is unblocked.",
  deleteNote,
  deleteTitle: "Delete account?",
  deleteText: `${deleteNote} This cannot be undone.`,
  delete: "Delete",
  deleting: "Deleting…",
  deleted: "Your account has been deleted.",
  notDeleted: "Your account was not deleted.",
  notDeletedText: "Check your connection and try again.",
  signInAgain: "For your security, log out, log in again, then delete the account.",
};

// An account id, as Firebase gives one: text, never empty.
const isAccountId = (value) => typeof value === "string" && value.trim() !== "";

// Who wrote a review: the account id the rules make it carry. Staff can change
// a review by hand, so anything but an id is no one: the author is unknown.
export const authorOf = (review) => (isAccountId(review?.authorUid) ? review.authorUid : "");

// A review by someone blocked on this phone (`blocked`) is not shown: one
// line says so instead (moderationCopy.hidden).
export function blockedAuthor(blocked, review) {
  const author = authorOf(review);
  return author !== "" && blocked.includes(author);
}

// Report is offered on every review the viewer did not write: a homeowner
// signed in sees their own review on their contractor's profile.
// `viewerUid`: the account signed in, or none.
export const reportable = (review, viewerUid) => !viewerUid || authorOf(review) !== viewerUid;

// The blocked list as the phone keeps it: account ids, each once. Anything
// else kept there (by a damaged file, say) is left out; a list that cannot be
// read is empty. `storage` is AsyncStorage.
export async function readBlocked(storage) {
  try {
    const kept = JSON.parse((await storage.getItem(BLOCKED_KEY)) || "[]");
    return Array.isArray(kept) ? [...new Set(kept.filter(isAccountId))] : [];
  } catch {
    return [];
  }
}

// The blocked list, read from `storage` (AsyncStorage) and kept there.
// `onChange(list)` gets the list once it is read, then after each change.
// Changes are made one at a time, in the order asked, each to the list the one
// before left, and only once the list is read: one made at start-up is made to
// what the phone kept, never written over by it. Each change is saved at
// once; a list that cannot be saved (a full phone) holds while the app is
// open. `ready`, and what `block` and `unblockAll` return, resolve once done.
export function keepBlocked(storage, onChange) {
  let list = [];
  const ready = readBlocked(storage).then((kept) => {
    list = kept;
    onChange(list);
  });
  let queue = ready;
  const change = (next) => {
    queue = queue.then(async () => {
      const changed = next(list);
      if (changed === list) return;
      list = changed;
      onChange(list);
      try {
        await storage.setItem(BLOCKED_KEY, JSON.stringify(list));
      } catch {
        // Kept for this session only.
      }
    });
    return queue;
  };
  return {
    ready,
    // An author the review does not name (staff could have changed it by hand) cannot be blocked.
    block: (authorUid) => change((current) => (isAccountId(authorUid) && !current.includes(authorUid) ? [...current, authorUid] : current)),
    unblockAll: () => change((current) => (current.length ? [] : current)),
  };
}

// Firebase deletes an account only within about five minutes of the sign-in
// that began the session (its ID token's auth_time), by the server's clock;
// later, it refuses with auth/requires-recent-login. The app allows four, so
// that the request to staff and the profile, which go first, have the fifth.
export const RECENT_SIGN_IN = 4 * 60000;

// How long ago the session signed in, in ms, on the server's clock alone:
// `claims` are those of an ID token Firebase has just issued for it (a forced
// refresh), with iat, when it was issued, and auth_time, when the person
// signed in to begin the session, both in seconds. The phone's clock, which
// can be minutes off, plays no part; nor does a sign-in on another device (the
// website, say), which the account's last sign-in time (user.metadata) would
// show although this session's token is as old as before. NaN when the token
// lacks either time.
export function sessionAge(claims) {
  const issued = claims?.iat;
  const signedIn = claims?.auth_time;
  return Number.isFinite(issued) && Number.isFinite(signedIn) ? (issued - signedIn) * 1000 : NaN;
}

// Whether a session of that age (see sessionAge) can still delete its
// account. Without a time of sign-in, Firebase would refuse.
export const signedInRecently = (age) => Number.isFinite(age) && age <= RECENT_SIGN_IN;

// Whether the account signed in can be deleted now: "ready"; "sign-in-again"
// when its session is too old (see signedInRecently); or "not-sent" when its
// age cannot be read for want of a connection, so that nothing could be sent
// either. `tokenClaims()` has Firebase issue a token for the session, and
// resolves to its claims (see sessionAge). Another failure rejects with its
// error.
export async function deletionCheck(tokenClaims) {
  let claims;
  try {
    claims = await tokenClaims();
  } catch (error) {
    if (error?.code === "auth/network-request-failed") return "not-sent";
    throw error;
  }
  return signedInRecently(sessionAge(claims)) ? "ready" : "sign-in-again";
}

// Deletes the account signed in (`user`, Firebase's), in this order:
// 1. Unless its session is recent enough, by a token Firebase issues then
//    (`tokenClaims()`, see deletionCheck), nothing: Firebase would refuse the
//    last step, after the request and the profile had gone. Resolves to
//    "sign-in-again", or to "not-sent" without a connection.
// 2. `send(message)` sends staff the deletion request, while still signed in,
//    and resolves to whether it was stored, however long that takes. It is
//    stored then or never (a write that waits in no queue), so a request
//    reported as not sent never reaches staff later, to remove the reviews
//    and records of an account that is still there. When it was not stored,
//    nothing is deleted: "not-sent".
// 3. `deleteProfile(user)`, then `deleteSignIn(user)`. Firebase can still ask
//    for a recent sign-in at the last step: "sign-in-again".
// 4. `forgetDrafts(uid)`: the account's review drafts on the phone can no
//    longer be sent. The blocked list is the phone's, and stays.
// Resolves to "deleted"; a step that fails otherwise rejects with its error.
export async function deleteAccount({ user, tokenClaims, send, deleteProfile, deleteSignIn, forgetDrafts }) {
  const check = await deletionCheck(tokenClaims);
  if (check !== "ready") return check;
  if (!(await send(deletionRequest(user.uid)))) return "not-sent";
  try {
    await deleteProfile(user);
    await deleteSignIn(user);
  } catch (error) {
    if (error?.code === "auth/requires-recent-login") return "sign-in-again";
    throw error;
  }
  await forgetDrafts(user.uid);
  return "deleted";
}
