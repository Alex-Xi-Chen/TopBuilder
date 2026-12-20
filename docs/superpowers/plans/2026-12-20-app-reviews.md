# Two-way reviews in the mobile app (1.2.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship app version 1.2.0. It has the website's live two-way reviews (Account → Reviews, writing a review, contractor profiles), Report and Block, account deletion that starts removal of reviews and records, the website's current wording, and the audit's app fixes.

**Architecture:**
- The website stays the source of shared logic and text. `src/reviews.js` and `src/content.js` reach the app through `npm run sync-web`.
- A new dependency-injected data module, `mobile-app/src/reviews-data.js`, ports the website's Firestore review code onto `firebase/firestore/lite`. Every review read and write goes to the server at the time it is made, so no cache or stale listen stream is involved. Node tests run it against the Firestore emulator with the repository's rules.
- A React store, `mobile-app/src/reviews-store.js`, holds the review state at app level. Screens render from it.

**Tech Stack:**
- Expo SDK 57, React Native 0.86, Firebase JS SDK 12.14.0 (`firebase/firestore/lite` for reviews), AsyncStorage.
- Website: vanilla JS.
- Tests: `node --test`, firebase-tools emulators (in `test/rules`), and Playwright (preinstalled; required as CommonJS).

**Spec:** `docs/superpowers/specs/2026-12-20-app-reviews-design.md`

## Global Constraints

- No change to `firestore.rules` or `firestore.indexes.json`.
- A review document from the app is exactly what `reviewDocument()` builds (and `publishFields()` for the publishing update), written with `setDoc`/`updateDoc` to `reviews/{jobId}_{side}`.
  - No `source` and no extra `uid`.
  - Never `addDoc`.
  - Never `sendDocument` (it adds both fields).
- No fictional contractor, review or rating where people can see it. That covers the app, the website, store screenshots, and App Review data on the public site.
- A homeowner's full name, email or address never appears on a public screen. There is no link to a homeowner and no homeowner profile.
- Neither side sees the other's hidden review before sending their own. The rules enforce this; the app shows such a review as hidden.
- Shared text and logic come from `src/` through `cd mobile-app && npm run sync-web`. Never edit `mobile-app/src/web/` by hand. App-only wording lives in app code.
- App version `1.2.0` (`mobile-app/app.json` `expo.version`). Build numbers stay with EAS: do not edit `ios.buildNumber` or `android.versionCode`.
- Tests never write to production Firestore and never submit forms on topbuilderhome.com. Use the emulator with project `demo-topbuilder`.
- The App Review sign-in email and password in `mobile-app/app-store-metadata.md` are never copied, quoted or moved anywhere. Task 8 deletes them.
- No AI model names or identifiers in code, comments, docs or commit messages.
- Commit locally on the current branch. Do not push. Every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Gx6KjryYNyqwxwFmy4PKgV
  ```
- Keep the existing code style. The app files use plain JS, `StyleSheet.create`, and the existing `colors`, `type`, `space` and `radius` from `src/theme.js`. The website has comments that explain why.

## Review Focus

1. **A send interrupted by a dropped connection, the app going to the background, or the app being closed.** The draft must survive. The person must not be told a stored review failed, or that a lost review was sent. Tested by: Task 4, the "offline send keeps the draft" step of the e2e check in Task 9.
2. **A device clock that is minutes fast or slow.** Profiles must still list their reviews. The late note must follow the device clock, and the server decides. Tested by: Task 2 test `loadProfile retries with the site's clock when the device clock is fast`.
3. **Staff-typed job or contractor data that is malformed.** Examples: `completedAt` missing or a string, an unknown service, an empty name, and `services` that is not an array. The job or the field is skipped, never a crash. Tested by: Task 2 tests `jobs without a timestamp completedAt are skipped` and `loadProfile treats a contractor without a name as missing`.
4. **Ordinary review text that looks like contact details.** Examples: prices, years, measurements, "3/4 inch", "Dr. Smith". It must not be refused. Tested by: Task 1 test `reviewTextProblem leaves ordinary text alone`.
5. **Signing out, or switching accounts, while a load or a send is in flight.** Nothing from the old account may show for the new one. Tested by: the e2e check in Task 9, the step "switch accounts during a load".

---

### Task 1: Website text check, wording and legal text

**Files:**
- Modify: `src/reviews.js` (add `reviewTextProblem`)
- Modify: `test/reviews.test.js`
- Modify: `src/content.js`
- Modify: `src/main.js` (`submitLiveReview` near line 2226, and the demo review form's submit near line 2040)
- Modify: `test/browser/reviews.check.cjs` (and `test/browser/firebase-stub.js` only if needed)

**Interfaces:**
- Produces: `export function reviewTextProblem(text: string): null | "contact" | "link" | "language"`, from `src/reviews.js`. It is pure and checks in this order: contact, link, language.
  - `"contact"`: an email address, or a North American phone number. That means 10 digits, optionally `+1`, with optional `(`, `)`, spaces, dots or hyphens between the groups, and not part of a longer run of digits.
  - `"link"`: `http://`, `https://`, `www.`, or a word ending in a common domain suffix (`.com .ca .net .org .io .co .info .biz .me .app .dev .xyz .online .site .shop`) followed by a word boundary.
  - `"language"`: a word from a short list (about 20 to 30 entries) of English profanity aimed at people and common slurs. Matching is whole-word and case-insensitive. List common inflections explicitly; do not match inside other words. Mild words (damn, hell, crap) are not on it.
- Produces: `copy.reviews.errors.contact`, `copy.reviews.errors.link`, `copy.reviews.errors.language` in `src/content.js`.
- `validateReview` is unchanged. Displayed reviews are filtered with it (`wellFormed`).

- [ ] **Step 1: Write the failing tests** in `test/reviews.test.js`. Add tests for `reviewTextProblem`, with each assertion written out:
  - `reviewTextProblem leaves ordinary text alone`: `null` for each of these:
    - "Great work on our kitchen. They finished in 3 weeks and stayed within the $12,000 budget."
    - "We renovated in 2025 2026 and 2027 in stages."
    - "The 10x12 ft deck used 3/4 inch boards; Dr. Smith next door liked it too."
    - "The class assessment went well and the crew was classic old-school." (no matches inside words)
    - "e.g. the trim, i.e. the baseboards."
    - a 2000-character text with emoji and line breaks.
  - `reviewTextProblem finds contact details`: `"contact"` for each of these:
    - "Call me at 416-555-0199."
    - "(416) 555 0199"
    - "+1 416 555 0199"
    - "4165550199"
    - "write to jane.doe@example.com"
  - `reviewTextProblem finds links`: `"link"` for each of these:
    - "See https://example.com/photos"
    - "www.example.com"
    - "photos at example.ca"
    - "topbuilderhome.com"
  - `reviewTextProblem finds abusive words`: `"language"` for an uppercase list word inside a sentence, and for one of its inflections.
  - `reviewTextProblem checks contact first`: a text with a phone number and a list word gives `"contact"`.
- [ ] **Step 2: Run the tests to confirm they fail.** Run `npm test`. Expected: the new tests FAIL (`reviewTextProblem` is not exported). The existing tests pass.
- [ ] **Step 3: Implement `reviewTextProblem`** in `src/reviews.js`. Add a short comment on why it exists: Apple guideline 1.2 asks for filtering, the rules cannot check content, and both forms use it.
- [ ] **Step 4: Run the tests to confirm they pass.** Run `npm test`. Expected: all pass.
- [ ] **Step 5: Use it in both website review forms.**
  - In `submitLiveReview`, after the `validateReview` errors: if there is no text error, `const problem = reviewTextProblem(draft.text)`. If there is a problem, set `draft.errors.text = copy.reviews.errors[problem]`.
  - Do the same in the demo form's submit.
  - The error copy is exactly:
    - `contact`: "Leave out phone numbers and email addresses. See the rules for reviews in the Terms."
    - `link`: "Leave out links and web addresses. See the rules for reviews in the Terms."
    - `language`: "Leave out insults and offensive words. See the rules for reviews in the Terms."
- [ ] **Step 6: Wording and legal text in `src/content.js`.**
  - For contractors benefit (line 456): `["Reviews that go both ways", "You review each client after the job, and they review you. Only you and that client see your review of them."]`. `demoCopy` keeps the old line for the demo. `merge()` replaces arrays, so give `demoCopy` the whole list with the old line.
  - Terms lead (line 739): "topbuilderhome.com" becomes "topbuilderhome.com or the TopBuilder app".
  - Terms → Reviews section: add these three paragraphs. Change the "Report one through the contact page" sentence so it does not repeat them.
    > "Do not post threats, harassment, hateful or discriminatory remarks, sexual content, insults aimed at a person, personal details such as phone numbers or email or home addresses, or reviews that are false, copied or paid for. We do not tolerate abusive content or abusive users: we remove such reviews and may close the accounts that post them."
    >
    > "By sending a review, you allow TopBuilder to show it on the website and in the app, and to remove it."
    >
    > "Report a review through the contact page, or with Report in the app. We look at every report within 24 hours. In the app you can also block a person, which hides their reviews on your phone."
  - Privacy, the deletion sentence (line 726): "When you ask us to delete your account, we also remove the reviews you wrote, the reviews about you, the records of your projects, and your requests, within 30 days."
  - Privacy → "Your choices" (line 730): add "In the TopBuilder app, Account → Profile → Delete account starts this for you."
  - Both legal pages: the updated date becomes "December 20, 2026".
- [ ] **Step 7: Browser checks.**
  - In `test/browser/reviews.check.cjs`, update the expectations quoting the changed texts (around lines 1607 and 1616, and the For contractors benefit if checked).
  - Add a check: typing a phone number in the live review form and sending shows `copy.reviews.errors.contact` and writes nothing to the stub.
  - Run `npm run check:browser`. Expected: all checks pass, with a count of one more than before.
- [ ] **Step 8: Commit.**
  ```bash
  git add src/reviews.js src/content.js src/main.js test/reviews.test.js test/browser
  git commit -m "Reviews: refuse contact details, links and abusive words; Terms and Privacy cover the app"
  ```

### Task 2: App review data module, tested on the emulator

**Files:**
- Modify: `mobile-app/scripts/sync-web.mjs`. Add `"reviews.js"` to `files`, then run `npm run sync-web`. That writes `mobile-app/src/web/reviews.js` and refreshes `content.js`.
- Modify: `mobile-app/src/firebase.js`
- Create: `mobile-app/src/reviews-data.js`
- Create: `mobile-app/test/reviews-data.test.mjs`
- Modify: `test/rules/package.json`, `test/rules/firebase.json`, root `package.json`

**Interfaces:**
- Consumes: `mobile-app/src/web/reviews.js`, the synced `src/reviews.js` (`jobStage`, `validateReview`, `reviewDocument`, `publishFields`, `reviewId`, `otherSide`, `roleIn`, `reviewDeadline`, `toMillis`, `summarize`, `listTime`, `clockOffsetFrom`, `publishedEarly`, `isDocumentId`).
- Produces, from `mobile-app/src/firebase.js`:
  - `export const liteDb`: a `firebase/firestore/lite` instance on the same app.
  - The emulator switch. When `process.env.EXPO_PUBLIC_FIREBASE_EMULATOR` is set to a host, the app uses `projectId: "demo-topbuilder"` and connects to Auth at `http://<host>:9099` (with `disableWarnings: true`), Firestore at `<host>:8085`, and lite at `<host>:8085`. Without the variable, nothing changes.
- Produces, from `mobile-app/src/reviews-data.js`. It imports only `firebase/firestore/lite` and `./web/reviews.js`, written with the `.js` extension. No React Native imports.
  ```
  export const SEND_TIMEOUT = 15000
  export function wellFormed(review, side): boolean            // as main.js: no rating or scores error
  export function liveStage(item, now): "upcoming"|"write"|"sent"|"published"|"closed"   // as main.js liveStage
  export function waitingCount(items, now): number              // items whose liveStage is "write"
  export function clientRatingOf(items): summary                // summarize() of the visible, well-formed contractor reviews in homeowner items (as LiveReviewsPanel)
  export function sendErrorKind(error): "refused"|"failed"      // "refused" when error.code === "permission-denied"
  export function createReviewsData({ db, now = Date.now, siteTime = async () => null }) => {
    loadReviews(uid): Promise<{ isContractor: boolean, items: Item[] }>,
    sendReview(uid, item, draft): Send,
    isSending(uid, item): boolean,
    loadProfile(uid): Promise<Profile>,
  }
  Item    = { job: { ...jobFields, id }, role: "homeowner"|"contractor", own: Review|null,
              other: { state: "visible", review } | { state: "none" } | { state: "hidden" }, checkedAt: number }
  Send    = { promise: Promise<boolean /* published straight away */>, waiting: number, late: boolean }
  Profile = { status: "ready"|"missing", contractor: { name, services: string[], area, intro } | null,
              reviews: Array<Review & { id }>, reviewsError: boolean }
  draft   = { rating: number, scores: number[], text: string }
  ```
- How the functions behave:
  - `db` is a lite Firestore instance.
  - These are ports of the website's functions of the same names in `src/main.js` (lines 2772–2914 and 3179–3330), with their comments: `loadReviews`, `loadJobReviews`, `readOtherReview`, `hiddenSides`, `publishPair`, `finishPublishing`, `sendLiveReview`, `publishReview`, `loadLiveProfile`, `publicReviewsQuery`, `loadPublishedReviews`, `siteClock` and `recheckClock`.
  - The differences from the website:
    - No `state` or `render`.
    - `uid` is passed in.
    - The clock comes from `now()`, and the clock offset is kept in the instance.
    - Lite has no cache, so there is no `fromCache` check. A failed read throws, and the screen shows the failure.
    - `readOtherReview` needs no transaction for a fresh read.
  - `loadReviews` runs the `finishPublishing` repair before it resolves. It returns the items read again where something was published.
  - `loadProfile` returns `status: "missing"` in these cases:
    - the id fails `isDocumentId`, without any request;
    - the contractor is not active, or has no name after trimming;
    - the read fails with `permission-denied` or `invalid-argument`.
  - Other read failures reject.
  - `loadProfile` reviews come from two lite queries, run together and merged by id:
    - the time query, `visibleFrom <= listTime(now(), offset)`;
    - the `paired == true` query.
  - Both queries also have `aboutUid == uid` and `side == "homeowner"`. The result keeps only `wellFormed(…, "homeowner")` reviews, newest `createdAt` first.
  - The time query refused with `permission-denied` → measure the site clock once, set the offset (`clockOffsetFrom`), and retry once.
  - Any query failing → `reviews: []`, `reviewsError: true`.
  - `services` keeps only strings. The screen maps known service keys to labels and drops the rest.
  - `sendReview` deduplicates by `` `${uid}|${reviewId(job.id, role)}` ``: a second call while one is on its way returns the same `Send`.
  - In `loadReviews`, a job whose `completedAt` is not a timestamp is skipped with `console.warn`.

- [ ] **Step 1: Test plumbing.**
  - `test/rules/firebase.json`: add `"auth": { "host": "127.0.0.1", "port": 9099 }` to `emulators`.
  - `test/rules/package.json`: add two scripts.
    - `"test:app": "firebase emulators:exec --only firestore --project demo-topbuilder \"node --test ../../mobile-app/test/*.test.mjs\""`
    - `"check:app": "firebase emulators:exec --only firestore,auth --project demo-topbuilder \"node ../../mobile-app/test/app-reviews.check.cjs\""` (the check itself comes in Task 9).
  - Root `package.json`: add `"test:app": "npm --prefix test/rules run test:app"`.
- [ ] **Step 2: Write the failing tests** in `mobile-app/test/reviews-data.test.mjs`.
  - **Harness:**
    - One lite instance per user: `initializeApp({ projectId: "demo-topbuilder", apiKey: "test" }, name)`, then `getFirestore`, then `connectFirestoreEmulator(db, host, port, { mockUserToken: { sub: uid } })`.
    - An owner instance with `mockUserToken: "owner"` seeds contractors, jobs and reviews.
    - The host comes from `FIRESTORE_EMULATOR_HOST`.
    - Before each test, `DELETE http://${host}/emulator/v1/projects/demo-topbuilder/databases/(default)/documents`.
    - Jobs are seeded relative to `Date.now()` as `Timestamp`s.
  - **Tests:**
    - `a first review is stored hidden, exactly as the website builds it`. The promise resolves `false`. The stored document's keys equal `reviewDocument`'s output keys, and contain neither `source` nor `uid`. `visibleFrom` equals `completedAt` plus 14 days.
    - `the second review publishes the pair`. The contractor sends after the homeowner, and the promise resolves `true`. The homeowner's review now has `paired: true` and `visibleFrom` no later than now. The homeowner's `loadReviews` shows `other.state === "visible"`, and `liveStage` is `"published"`.
    - `a half-published pair is repaired on load`. Seed both reviews, the first still hidden. After the homeowner's `loadReviews`, the first is visible and `paired`.
    - `the other side's review reads as hidden or none`.
    - `stages follow the job's dates`. Jobs completed in 3 days give `upcoming`. Two days ago gives `write`. Two days ago with the user's own review gives `sent`. Twenty days ago gives `closed`.
    - `an active contractor gets both sides; an inactive one only their homeowner jobs`.
    - `jobs without a timestamp completedAt are skipped`.
    - `sending twice at once writes once`. Both calls return the same object, and there is one stored review.
    - `a send after the review period is refused`. The promise rejects, and `sendErrorKind(error) === "refused"`.
    - `loadProfile lists paired and released homeowner reviews, newest first`. It excludes contractor-side reviews and reviews still hidden, and includes a one-sided review past its deadline.
    - `loadProfile treats a contractor without a name as missing`. The same goes for an inactive contractor, an unknown id, and `"a/b"`, for which no request is made.
    - `loadProfile retries with the site's clock when the device clock is fast`. Use `now = () => Date.now() + 5 * 60000` and `siteTime = async () => Date.now()`: the reviews are listed and `reviewsError` is false. The same clock with `siteTime` returning `null` gives `reviewsError: true`.
    - `clientRatingOf and waitingCount summarize items` (pure).
- [ ] **Step 3: Run the tests to confirm they fail.**
  - If `test/rules/node_modules` is missing, run `npm --prefix test/rules ci` first.
  - Then run `npm run test:app`. Expected: FAIL, because `reviews-data.js` does not exist.
- [ ] **Step 4: Implement** `mobile-app/src/reviews-data.js`, the `firebase.js` changes, and the sync-web change. Run `cd mobile-app && npm run sync-web`.
- [ ] **Step 5: Run the tests to confirm they pass.**
  - Run `npm run test:app`. Expected: all pass.
  - Also run `npm test` and `npm run test:rules`. Both still pass.
- [ ] **Step 6: Confirm the app still bundles.** Run `cd mobile-app && npx expo export --platform ios --output-dir /tmp/export-ios`. Expected: a bundle is written with no errors. Delete the output afterwards.
- [ ] **Step 7: Commit** with `git add` on the files above, including `mobile-app/src/web/`. Message: "App: review data module on Firestore lite, tested against the emulator".

### Task 3: Account → Reviews list, account tabs and badge

**Files:**
- Create: `mobile-app/src/reviews-store.js`
- Create: `mobile-app/src/review-parts.js`
- Create: `mobile-app/src/screens/reviews.js`
- Modify: `mobile-app/src/ui.js`, `mobile-app/src/screens/account.js`, `mobile-app/App.js`

**Interfaces:**
- Consumes: Task 2's `createReviewsData`, `liveStage`, `waitingCount`, `clientRatingOf`, `wellFormed` and `liteDb`.
- Produces, from `reviews-store.js`: `export function useReviewsStore(user)`. App.js spreads its result into the `AppContext` value. It returns:
  - `reviews: { status: "idle"|"loading"|"ready"|"error", uid, isContractor, items, loadedAt }`
  - `reloadReviews({ quiet = false } = {}): Promise<void>`. A quiet reload keeps the shown items until the new ones arrive. A result for a different uid than the current user is dropped.
  - `reviewsWaiting: number`, which is `waitingCount(items, Date.now())`.
  - `reviewsData`: the production instance. Its `siteTime` does a `HEAD` to `https://topbuilderhome.com/?clock=<ms>` with a 5 s abort, and returns the `Date` header's time or `null`.
- When reviews load:
  - when the signed-in uid changes (cleared on sign-out);
  - on `AppState` `"active"`, quietly, when signed in;
  - when the Reviews tab is shown and `loadedAt` is older than 30 s;
  - on pull-to-refresh.
- Produces, from `ui.js`:
  - `Tabs({ items: [{ key, label, badge? }], value, onChange })`: underlined tabs, `accessibilityRole="tab"` with the selected state, at least 44 pt tall.
  - `Badge({ count })`: renders nothing for 0.
- Produces, from `review-parts.js`:
  - `Stars({ value, size? })`: read-only, with the label `copy.reviews.stars(n)`.
  - `ScoreBars({ labels, scores })`
  - `ReviewSide({ label, review, side, theirs = false, onMore? })`: the stars and score bars only when `wellFormed`, then the text.
  - `ClientRatingCard({ rating, note, none })`
- Produces, from `screens/reviews.js`: `ReviewsPanel()`, rendered by `AccountScreen` for the Reviews tab.
- `AccountScreen` accepts `params.tab` (`"requests"|"reviews"|"profile"`).

- [ ] **Step 1: Tabs and Badge** in `ui.js`. In `account.js`:
  - Replace the chips with `Tabs`: `copy.account.messages`, `copy.account.reviews` (badge `reviewsWaiting`), and `copy.account.profile`.
  - Move Log out to the end of Profile as a small red text action. It asks first: `Alert` "Log out?" with "Cancel" and "Log out".
  - Give the More links the heading "More".
- [ ] **Step 2: The store** (`reviews-store.js`), wired into `App.js`. The Account tab icon shows `Badge` with `reviewsWaiting` while signed in.
- [ ] **Step 3: `ReviewsPanel` and its parts.** Follow `LiveReviewsPanel` and `LiveReviewCard` in `src/main.js` (lines 2141–2207), with the website's `copy.liveReviews` and `copy.reviews` strings.
  - **Panel states:**
    - Loading: `reviewsLoading`.
    - Error: `loadFailed`, with a "Try again" button (`retry`).
    - Empty: `copy.reviews.empty`.
  - **The top of the panel:**
    - Active contractors get the link `yourProfile`. It opens the `contractor` screen with their own uid; the screen comes in Task 5, so until then the link may push a route that falls back to Home.
    - Homeowners get `ClientRatingCard` with `clientRatingOf(items)`, `clientRatingNote` and `clientRatingNone`.
  - **Groups,** in this order: write (`copy.reviews.waitingTitle`), sent (`sentTitle`), published (`copy.reviews.publishedTitle`), closed (`closedTitle`), upcoming (`upcomingTitle`).
  - **Each card shows:**
    - The title.
    - The other party. For a homeowner, the contractor's name is a link to `contractor` with `job.contractorUid`. For a contractor, `homeownerDisplay` is plain text.
    - The service label (left out when unknown), and "Completed {date}" except when upcoming.
    - The stage text, exactly as the website: `deadline` or `theyWroteHidden`, `sent`, `didNotReview`, `closed`, `upcoming`, and `onProfile` when `onPublicProfile(own, now)`.
    - The write stage has the button `copy.reviews.write`. It pushes `writeReview` with `{ jobId }`; that screen comes in Task 4.
  - When `isContractor` and the items have both roles, each card gets the label "Your contractor" (role homeowner) or "Your client" (role contractor).
  - Pull-to-refresh calls `reloadReviews()`.
- [ ] **Step 4: Verify.**
  - Run `cd mobile-app && npx expo export --platform web --output-dir /tmp/export-web`. Expected: no errors.
  - Then run the web export against the emulator:
    - Set `EXPO_PUBLIC_FIREBASE_EMULATOR=127.0.0.1` and run under `firebase emulators:exec --only firestore,auth`.
    - Seed a homeowner and a contractor with jobs in every stage.
    - Use Playwright at 390×844 to screenshot Account → Reviews for both, and the Profile tab.
  - Look at the screenshots. Every group, the client rating card, the both-roles labels and the badge render, and no text is cut off.
- [ ] **Step 5: Commit.** Message: "App: Account → Reviews with stages, client rating and badge; tabs; Log out asks first".

### Task 4: Writing a review

**Files:**
- Modify: `mobile-app/src/screens/reviews.js` (add `WriteReviewScreen`)
- Modify: `mobile-app/src/review-parts.js` (add `StarInput`)
- Modify: `mobile-app/src/reviews-store.js` (drafts and sending)
- Modify: `mobile-app/App.js` (the route `writeReview`)

**Interfaces:**
- Consumes: `reviewsData.sendReview`, `SEND_TIMEOUT`, `sendErrorKind`, `validateReview`, `reviewTextProblem`, `reviewDeadline`, and the store from Task 3.
- Produces, from `reviews-store.js`, added to the context:
  - `reviewDraft(jobId): Draft`
  - `setReviewDraft(jobId, patch)`
  - `clearReviewDraft(jobId)`
  - `Draft = { rating, scores, text, agreed: boolean, sentAt: number|null }`.
- Drafts are saved in AsyncStorage under `topbuilder:review-drafts:{uid}`, as an object keyed by jobId, and read back when that user signs in.
- A draft is cleared once a load shows the user's own review of that job.
- Produces, from `review-parts.js`: `StarInput({ label, value, onChange, error })`. It is a row of 5 stars with `accessibilityRole="radiogroup"`. Each star is a `radio` with the label `copy.reviews.stars(n)` and a target of at least 44×44 pt.
- Produces, from `screens/reviews.js`: `WriteReviewScreen({ params: { jobId } })`. When the item is not found or not in the write stage, it shows `copy.liveReviews.loadFailed` and a Back button.

- [ ] **Step 1: `StarInput`, and the screen layout.** Use the website's `LiveReviewForm` (`src/main.js` 2111–2139) and the same strings.
  - At the top, the job title and the other party.
  - The overall `StarInput`, then one per area: `copy.reviews.categories` for homeowners, `copy.reviews.clientCategories` for contractors.
  - The text field (`copy.reviews.text`/`textHint`, or `clientText`/`clientTextHint`, `maxLength` 2000) with a live count "{n}/2000".
  - For homeowners only, the line `` `Your review will appear on ${job.contractorName}'s profile as ${job.homeownerDisplay}.` ``
  - The `Check` "I agree to the Terms, including the rules for reviews." Its "Terms" link pushes `terms`.
  - `lateNote` when `Date.now() >= reviewDeadline(job)`.
  - `sendNote`.
  - Cancel (back) and `send`, which shows `sending` while busy.
  - Every change goes to `setReviewDraft`.
- [ ] **Step 2: Validation.**
  - Error messages:
    - `copy.reviews.errors.rating`;
    - scores: `copy.reviews.errors.scores` for homeowners, `copy.liveReviews.clientScoresError` for contractors;
    - text: `copy.reviews.errors.text`, or `copy.reviews.errors[reviewTextProblem(text)]`;
    - not agreed: "Agree to the Terms to send your review."
  - Show each error under its field, scroll to the first one, and announce it with `AccessibilityInfo.announceForAccessibility`.
- [ ] **Step 3: Sending.** Follow `submitLiveReview` and `watchLateReview` (`src/main.js` 2209–2323).
  1. Set `sentAt = Date.now()` on the draft. Then `send = reviewsData.sendReview(uid, item, draft)`, `send.waiting += 1`, and race `send.promise` against `SEND_TIMEOUT`.
  2. On success: toast `copy.reviews.published` if published, else `copy.liveReviews.sentToast`. Clear the draft, `reloadReviews()`, and go back to Account → Reviews.
  3. On timeout: toast `copy.errors.sendSlow` with "this page" replaced by "the app", and stay on the screen. When the send settles later:
     - on success, clear the draft, reload, and toast `sentToast`;
     - on failure, toast the error. Toast it only when the same uid is still signed in and no screen is waiting on that send.
  4. On error: toast `copy.liveReviews.refused` when `sendErrorKind` is `"refused"`, else `copy.errors.sendFailed`. Keep the draft.
- [ ] **Step 4: The unsent marker.** In the write stage, when the draft has `sentAt` and the item has no `own` review, the card shows a `Notice`: "Your review may not have reached us. Check it and send it again." The write button opens the saved draft.
- [ ] **Step 5: Verify** with the emulator web export and Playwright:
  - the errors show for an empty form and for a phone number in the text;
  - a homeowner's first review goes to "Waiting to be published";
  - the contractor's review publishes the pair, and both sides show "Published";
  - with the browser offline, Send shows `sendFailed` and the draft is kept after reload;
  - screenshots of the form, with and without errors.
- [ ] **Step 6: Commit.** Message: "App: write and send a review, with saved drafts, the Terms check and the text check".

### Task 5: Contractor profile screen

**Files:**
- Create: `mobile-app/src/screens/contractor.js`
- Modify: `mobile-app/App.js` (route `contractor`)
- Modify: `mobile-app/src/screens/reviews.js` (links already pushing `contractor`)

**Interfaces:**
- Consumes: `reviewsData.loadProfile`, `summarize`, `copy.reviews.categories`, `Stars`, `ScoreBars`, `ReviewSide`, and `serviceKeys` with the service labels.
- Produces: `ContractorScreen({ params: { uid } })`.

- [ ] **Step 1: The states.**
  - Loading: `copy.liveReviews.loading`.
  - Error: `failed`, with "Try again".
  - Missing: "This profile is not available." (app-only text).
  - Ready.
- [ ] **Step 2: The ready layout,** following `LiveProfilePage` (`src/main.js` 2541–2597). From top to bottom:
  - an initials badge;
  - the name;
  - `Stars` with the average, and `reviewCount(n)`;
  - `ScoreBars` with `copy.reviews.categories` and the summary scores;
  - the intro, with paragraphs split at line breaks;
  - `servicesLabel` with known service labels, and `areaLabel`;
  - a box with `copy.reviews.howTitle` and `howText`, and the link `howLink`. The link pushes `how` with `{ section: "reviews" }`;
  - `reviewsTitle`, then either `reviewsFailed` with "Try again", or `noReviews`, or the list.
  - Each review in the list shows its stars, its text, `authorDisplay`, the service label, and the month and year of `createdAt`.
  - A bottom bar holds the `request` button, which runs `nav.openTab("match")`, and `requestNote(name)`.
  - Pull-to-refresh reloads.
- [ ] **Step 3: Verify** with the emulator web export and Playwright. Take screenshots of all states: ready with reviews, ready with none, reviews failed, missing, and error (emulator stopped or offline). Check that the "How reviews work" link opens How it works.
- [ ] **Step 4: Commit.** Message: "App: contractor profile with published reviews".

### Task 6: Report, Block, Contact prefill, and account deletion

**Files:**
- Create: `mobile-app/src/moderation.js`
- Create: `mobile-app/test/moderation.test.mjs`
- Modify: `mobile-app/src/review-parts.js`, `mobile-app/src/screens/reviews.js`, `mobile-app/src/screens/contractor.js`
- Modify: `mobile-app/src/screens/pages.js` (`ContactScreen`, `HelpScreen`)
- Modify: `mobile-app/src/screens/account.js`, `mobile-app/App.js`, `mobile-app/src/reviews-store.js`

**Interfaces:**
- Produces, from `moderation.js`. These are pure, apart from the AsyncStorage helpers, which take the storage as a parameter:
  ```
  export const BLOCKED_KEY = "topbuilder:blocked"
  export function reportMessage(reviewId): string   // "Report a review\nReview: {reviewId}\nReason: "
  export function blockNotice({ uid, authorUid, reviewId }): string
      // "Block notice (sent by the app)\nAccount ID: {uid}\nBlocked account: {authorUid}\nReview: {reviewId}"
  export function deletionRequest(uid): string
      // "Account deletion request (sent by the app)\nAccount ID: {uid}\nPlease remove the reviews this account wrote, the reviews about it, its project records, any contractor profile, and its requests."
  ```
- Produces, from the store: `blocked: string[]`, `block(authorUid)`, `unblockAll()`, persisted under `BLOCKED_KEY`.
- Produces, from App.js context: `contactDraft` and `setContactDraft`, the Contact form's fields at app level.
- `ContactScreen` accepts `params.message`, which replaces the draft's message when the screen is opened with it.
- `ReviewSide` gets `onMore`. It shows a "Report" text button with at least 44 pt of touch height, on every review the viewer did not write.

- [ ] **Step 1: Tests** in `mobile-app/test/moderation.test.mjs`. The three builders return exactly the strings above. Run `npm run test:app`. Expected: FAIL, then PASS after Step 2.
- [ ] **Step 2: `moderation.js`, and Report and Block on reviews.** `onMore` opens an `Alert` titled "Report or block", with three buttons:
  - **"Report this review"** pushes `contact` with `{ message: reportMessage(id) }`.
  - **"Block this person"** asks first: "Block {authorDisplay}?", "You will no longer see their reviews on this phone. If you are signed in, we also let TopBuilder know so we can look into it.", with "Cancel" and "Block".
    - Then it calls `block(authorUid)`.
    - When signed in, it also sends `sendDocument("contactMessages", …)` with the user's name (or "App user", at most 100 characters), their email, and `blockNotice(…)`. A failure here is only logged.
  - **"Cancel"**.
  - Review ids: profile reviews use `review.id`. In Account, the other side's review uses `reviewId(job.id, otherSide(role))`.
  - A review by a blocked author shows only "A review is hidden because you blocked its author."
- [ ] **Step 3: The Contact draft at app level,** with `params.message` prefill. Going to Ask or Back and returning keeps what was typed.
- [ ] **Step 4: Blocked people in Profile.** "Blocked people ({n})", shown when n > 0. It has "Unblock all", which asks "Unblock everyone?" / "Their reviews will show again on this phone."
- [ ] **Step 5: Delete account.**
  - The note under "Delete account" is exactly: "Deletes your sign-in and profile now. Within 30 days, TopBuilder also removes the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and your requests."
  - The confirm `Alert` "Delete account?" shows the same text plus " This cannot be undone."
  - On confirm:
    1. Send `sendDocument("contactMessages", { name, email, message: deletionRequest(uid) })`.
    2. If it fails, show the `Alert` "Your account was not deleted. Check your connection and try again." and stop.
    3. Otherwise run the existing `deleteUserProfile` and `deleteUser`. The existing recent-login handling stays.
- [ ] **Step 6: The Help override in `HelpScreen`** for key `delete`: "In the app, go to Account → Profile → Delete account. Your sign-in and profile are deleted at once, and within 30 days we remove the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and your requests. You can also ask through the Contact page."
- [ ] **Step 7: Verify** with the emulator web export and Playwright:
  - Report opens Contact prefilled.
  - Block hides the review on the profile and in Account, a block notice is stored in `contactMessages`, and Unblock all brings the review back.
  - Delete account stores the deletion request before the user is gone. With Firestore unreachable, nothing is deleted.
- [ ] **Step 8: Commit.** Message: "App: report and block on reviews; deletion starts removal of reviews and records".

### Task 7: The other app fixes

**Files:** `mobile-app/src/screens/pages.js`, `mobile-app/src/screens/tour.js`, `mobile-app/src/screens/account.js`, `mobile-app/src/screens/match.js`, `mobile-app/src/ui.js`, `mobile-app/App.js`, `mobile-app/src/screens/assistant.js`

- [ ] **Step 1: How it works.**
  - Use `const points = copy.how.livePoints?.[step.id] || step.points`.
  - Add a row of step chips: "1. Plan" … "5. Review", using each step's short title from content. A chip scrolls to its step.
  - `params.section` scrolls to that step once the layout is known.
  - Only the `match` step's first action is primary; the other step actions are secondary. The closing Get matched button stays primary.
- [ ] **Step 2: The tour card picture** fills its card. In `tour.js` (lines 35 and 91), use the Photo component's sizing (`width: "100%", height: "100%"`, cover).
- [ ] **Step 3: Contractor application and Create account.** On a failed submit, scroll to the first invalid field, focus it, and announce "{n} fields need attention." (or "1 field needs attention.").
- [ ] **Step 4: Keep what was typed.**
  - Lift the Pros and Auth (log in and register) form fields to app level, as `match` already is.
  - Clear Auth's password fields after a successful sign-in.
- [ ] **Step 5: Stand-alone links.**
  - `LinkText` used on its own: 16 pt, with at least 44 pt of touch height through `minHeight` or `hitSlop`.
  - Links nested inside `Text` are unchanged.
- [ ] **Step 6: VoiceOver.**
  - The app's `toast` also calls `AccessibilityInfo.announceForAccessibility(message)`.
  - A finished assistant reply is announced: its first 200 characters.
  - The match stepper is one accessible element labelled "Step {n} of {total}: {title}".
- [ ] **Step 7: The request form, signed out.**
  - Step 3 shows "Log in or create an account to track this request". It pushes `login`; after login, `nav.back()` returns to the same step.
  - The done screen shows "With a free account you can follow this request and review your contractor after the job." with a "Create an account" button.
- [ ] **Step 8: Legal screens.**
  - The Privacy app note adds "In the app, review drafts and the people you block are kept only on this phone."
  - Both legal screens end with "The latest version is always at topbuilderhome.com." It links to the page's website URL.
- [ ] **Step 9: Verify.**
  - Run the web export with Playwright, and take screenshots: How it works, both from `params.section` and from the top; the tour card; the Pros errors; the match step 3, signed out; and the legal pages.
  - Run `npx expo export --platform ios` and `--platform android`. Both must finish without errors.
- [ ] **Step 10: Commit.** Message: "App: How it works sections and live text, tour picture, form errors, kept drafts, links and VoiceOver".

### Task 8: Documents, store metadata, version, notification script

**Files:**
- `mobile-app/app.json`
- `mobile-app/app-store-metadata.md`
- `mobile-app/app-store-checklist.md`
- `mobile-app/README.md`
- `README.md` (the mobile app paragraph)
- `docs/reviews-admin.zh-CN.md`
- `contact-notifications/Code.gs`
- `mobile-app/.gitignore`

- [ ] **Step 1: Version and ignores.**
  - `app.json`: `"version": "1.2.0"`.
  - `.gitignore`: add `dist-test/` and `test/shots/`.
- [ ] **Step 2: Store metadata** (`app-store-metadata.md`).
  - Replace the review account lines (around lines 60–63) with "Review account: entered in App Store Connect → App Review Information (not kept in this repository)." Do not copy the old lines anywhere.
  - Description: mention two-way reviews and contractor profiles.
  - Review notes, replacing "The app lists no contractors yet":
    - where reviews are;
    - that App Review gets a homeowner and a contractor test account with test jobs registered by staff;
    - that the test contractor is inactive, so it has no public profile;
    - where Report, Block and Delete account are;
    - the 24-hour report promise.
  - App Privacy: add Other User Content (reviews): linked to the user, used for app functionality, not for tracking.
  - Age rating: user-generated content: Yes.
  - The account deletion answer: the new flow, with the 30 days.
- [ ] **Step 3: The checklist** (`app-store-checklist.md`).
  - Record 1.1.0: build 10, submitted Dec 10, 2026, Canada only.
  - Add a 1.2.0 section, in order:
    1. Change the App Review account password.
    2. Merge to main (website text). No rules publish is needed; confirm the reviews index is Enabled.
    3. Paste the new Code.gs into Apps Script.
    4. Run the EAS build.
    5. TestFlight on an iPhone and an iPad: reviews in both roles, Report, Block, Delete account, and the tour.
    6. Create the App Review test accounts and jobs.
    7. Answer App Privacy and the age rating.
    8. Fill in the review notes, then submit.
- [ ] **Step 4: READMEs.**
  - `mobile-app/README.md`:
    - line 11 now says the app shows the same live reviews as the website and no fictional ones;
    - the collections list adds `contractors`, `jobs` and `reviews`;
    - testing: `npm run test:app`, and the emulator web export `EXPO_PUBLIC_FIREBASE_EMULATOR=127.0.0.1 npx expo export --platform web --output-dir dist-test` with `npm --prefix test/rules run check:app`;
    - the version line.
  - The root `README.md` mobile paragraph: one line on reviews.
- [ ] **Step 5: `docs/reviews-admin.zh-CN.md`, in Chinese.** Add sections on:
  - the app as a second place to write reviews;
  - **账户删除请求**: within 30 days, delete:
    - `reviews` where `authorUid` or `aboutUid` is the account;
    - `jobs` where either uid is the account;
    - `contractors/{uid}`;
    - `inquiries` where `uid` is the account;
    - and reply when done;
  - **举报**: look within 24 hours, and delete the review if it breaks the Terms (link the existing deletion section);
  - **屏蔽通知**: look at both accounts, and stop matching them if needed;
  - **App Review 测试账号**: two accounts, test jobs completed 2 days ago against an inactive test contractor; clean them up after approval;
  - **发布顺序**: rules that accept both old and new documents first, then the website, then the app. Documents from app builds already on phones must keep being accepted.
- [ ] **Step 6: `Code.gs`.**
  - The subject follows the message's first line:
    - "Account deletion request" → `'TopBuilder account deletion request - '`;
    - "Report a review" → `'TopBuilder review report - '`;
    - "Block notice" → `'TopBuilder block notice - '`;
    - otherwise unchanged.
  - The body adds "Account ID: " + the uid (or "none") and "Sent from: " + the source.
  - Block notices get no acknowledgement. Deletion requests and reports keep it.
  - Keep the existing helpers and limits.
  - Check: `node --check` on a copy renamed `.js`. Expected: no syntax errors.
- [ ] **Step 7: Commit.** Message: "1.2.0: store metadata without the review account's password, checklist, READMEs, admin guide, notification subjects".

### Task 9: End-to-end check and builds

**Files:**
- Create: `mobile-app/test/app-reviews.check.cjs`
- Modify: `mobile-app/package.json` (script `"export:test": "EXPO_PUBLIC_FIREBASE_EMULATOR=127.0.0.1 expo export --platform web --output-dir dist-test"`)

**What the check does:** it runs under `npm --prefix test/rules run check:app`, after `cd mobile-app && npm run export:test`.

1. It serves `mobile-app/dist-test` from a small `node:http` server that falls back to `index.html`.
2. It creates Auth emulator users through `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=test`.
3. It seeds contractors, jobs and reviews with a lite owner instance.
4. It drives Chromium with Playwright at 390×844. Its steps are named.
5. It saves screenshots to `mobile-app/test/shots/`, and prints `N/N checks passed` and exits non-zero on any failure.

- [ ] **Step 1: Write the check.** Its steps:
  - `homeowner sees every stage`
  - `client rating shows published contractor reviews`
  - `write: errors for empty form and for a phone number`
  - `homeowner first review waits`
  - `contractor second review publishes the pair`
  - `profile lists the published review`
  - `report opens Contact prefilled`
  - `block hides and unblock restores`
  - `offline send keeps the draft`
  - `switch accounts during a load`: sign out while Reviews is loading, sign in as the other user, and see only that user's jobs.
  - `delete account sends the request first`
  - `How it works opens at reviews`
- [ ] **Step 2: Run it.** Run `cd mobile-app && npm run export:test && cd .. && npm --prefix test/rules run check:app`. Expected: all steps pass. Look at every screenshot for clipped text, overlaps and wrong states. Fix and re-run until it is clean.
- [ ] **Step 3: Full verification.** Each command must finish clean:
  - `npm test`
  - `npm run test:rules`
  - `npm run test:app`
  - `npm run check:browser`
  - `cd mobile-app && npx expo export --platform ios --output-dir /tmp/v-ios`, then the same for `--platform android` and `--platform web`
  - `cd mobile-app && npx expo-doctor` (report any failures)
  - `git diff main -- firestore.rules firestore.indexes.json`, which must be empty
  - `git grep -n "source: \"app\"" mobile-app/src/reviews-data.js`, which must be empty
- [ ] **Step 4: Commit.** Message: "App: end-to-end check of reviews against the emulator".
