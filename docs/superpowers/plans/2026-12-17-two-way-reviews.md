# Two-way reviews on the public site: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Real homeowners and contractors on topbuilderhome.com review each other after a staff-registered job, with each review hidden until both are in or 14 days have passed, and approved contractors get a public profile with their published reviews.

**Architecture:** Three new Firestore collections (`contractors`, `jobs`, `reviews`) whose security rules carry every guarantee, since the Spark plan has no server code. Pure review logic lives in a new `src/reviews.js` that node tests cover; the pages are rendered in `src/main.js` by new functions that reuse the demo's components. The demo and the mobile app do not change.

**Tech Stack:** Zero-build static site (ES modules, hash routes, template strings), Firebase JS SDK 10.12.5 loaded from gstatic, Firestore security rules, `node --test`, `@firebase/rules-unit-testing` with the Firestore emulator (Java is installed), Playwright for browser checks.

**Spec:** `docs/superpowers/specs/2026-12-17-two-way-reviews-design.md`

## Global Constraints

- English UI on the site; the owner's guide is in Chinese.
- `mobile-app/` and the demo (`/demo/`, anything shown when `DEMO` is true) render exactly as before. Where shared wording changes for the public site, the demo keeps its current text through `demoCopy` overrides or a public-only field.
- No fictional contractor, review or rating on the public site.
- Review window: 14 days after `completedAt` (`REVIEW_DAYS = 14`). Writing is refused before `completedAt` and from `completedAt + 14 days`.
- Ratings and scores are whole numbers 1 to 5. Homeowner reviews have 5 scores in the order of `copy.reviews.categories` (Workmanship, Communication, Schedule, Budget, Tidiness); contractor reviews have 4 in the order of `copy.reviews.clientCategories` (Clear scope, Communication, Site access, Payment). Text is 20 to 2,000 characters after trimming.
- Public lists filter with `visibleFrom <= now − 5 minutes` (`LIST_MARGIN_MS = 300000`).
- `firestore.rules` changes only by adding the three collections; the existing collections behave exactly as before.
- Commits end with the two trailer lines the session uses (`Co-Authored-By: …`, `Claude-Session: …`).

## Review Focus

1. A visitor whose computer clock runs more than 5 minutes ahead: the profile's review list is refused; the page still shows the contractor and says the reviews could not be loaded (Task 3).
2. Both sides send their reviews within seconds: the later write is refused once; the form checks again, sends the batch, and both reviews end up published (Tasks 1 and 4).
3. A job staff entered with `completedAt` in the future, or as text instead of a timestamp: the Reviews tab shows "upcoming" for the first and skips the second with a console warning, instead of breaking (Tasks 2 and 4).
4. Review text with HTML in it, or over 2,000 characters: shown as plain text everywhere; refused by the form and by the rules when too long (Tasks 1, 3 and 4).
5. A signed-in user with no jobs, or a contractor whose `active` is false: the Reviews tab shows the empty state without a contractor view, and `#profile/<uid>` is "not found" (Tasks 3 and 4).

## File Structure

| File | Responsibility |
| --- | --- |
| `firestore.rules` (modify) | Rules for `contractors`, `jobs`, `reviews` |
| `test/rules/` (create) | Emulator config, its own `package.json`, rules tests for the new and existing collections |
| `src/reviews.js` (create) | Pure review logic: deadlines, stages, validation, averages, ids |
| `test/reviews.test.js` (create) | Node tests for `src/reviews.js` |
| `src/firebase.js` (modify) | Also export `Timestamp` and `writeBatch` |
| `src/main.js` (modify) | Public profile page, Account → Reviews tab, How it works public points |
| `src/content.js` (modify) | `copy.liveReviews` strings, public wording, Privacy Policy, Terms, demo overrides |
| `test/browser/firebase-stub.js`, `test/browser/reviews.check.cjs` (create) | Browser checks of the public pages against a fake Firebase |
| `docs/reviews-admin.zh-CN.md` (create), `README.md` (modify) | Owner's guide; collections table |

---

### Task 1: Security rules for contractors, jobs and reviews

**Files:**
- Modify: `firestore.rules`
- Create: `test/rules/package.json`, `test/rules/firebase.json`, `test/rules/reviews.rules.test.mjs`, `test/rules/existing.rules.test.mjs`
- Modify: `package.json` (script `"test:rules": "npm --prefix test/rules test"`)

**Interfaces:**
- Produces, for every later task:
  - `contractors/{uid}`: `name` (string), `services` (list of service keys), `area` (string), `intro` (string), `active` (bool). Staff only.
  - `jobs/{jobId}`: `homeownerUid`, `contractorUid`, `contractorName`, `homeownerDisplay`, `title`, `service` (strings), `completedAt` (timestamp). Staff only.
  - `reviews/{jobId}_{side}` with `side` in `homeowner` | `contractor`: `jobId`, `side`, `authorUid`, `aboutUid`, `rating` (int), `scores` (list of ints), `text`, `title`, `service`, `authorDisplay` (strings), `completedAt`, `createdAt`, `visibleFrom` (timestamps). `authorDisplay` is `job.homeownerDisplay` for the homeowner side and `job.contractorName` for the contractor side.

- [ ] **Step 1: Set up the test project.** `test/rules/package.json`: `{"private": true, "type": "module", "scripts": {"test": "firebase emulators:exec --only firestore --project demo-topbuilder \"node --test *.rules.test.mjs\""}, "devDependencies": {"@firebase/rules-unit-testing": "^3.0.4", "firebase": "^10.12.5", "firebase-tools": "^13.35.1"}}`. `test/rules/firebase.json`: `{"firestore": {"rules": "../../firestore.rules"}, "emulators": {"firestore": {"host": "127.0.0.1", "port": 8085}, "ui": {"enabled": false}, "singleProjectMode": true}}`. Run `npm --prefix test/rules install`.

- [ ] **Step 2: Port the existing collections' tests.** Copy the 63 cases of `/tmp/claude-0/-home-user-TopBuilder/e68eff61-cbff-57ef-85ba-853d6104840a/scratchpad/rules-test/rules.test.mjs` into `test/rules/existing.rules.test.mjs`, as `node:test` tests (one `test()` per case), reading `../../firestore.rules`. Run `npm run test:rules`. Expected: all pass against the unchanged rules.

- [ ] **Step 3: Write the failing tests in `test/rules/reviews.rules.test.mjs`.** Seed with rules disabled: `contractors/c1` (active true), `contractors/c2` (active false), `jobs/j1` (homeowner `h1`, contractor `c1`, completed 3 days ago), `jobs/old` (completed 20 days ago), `jobs/future` (completes in 2 days). A valid homeowner review helper builds every field from the job with `createdAt: serverTimestamp()` and `visibleFrom: Timestamp.fromMillis(completedAt + 14 days)`. Tests (names are the assertions):
  - contractors: anyone gets `c1`; anyone gets a missing id (not exists); nobody else gets `c2`, but `c2` gets their own; nobody lists `contractors`; nobody writes.
  - jobs: `h1` and `c1` get and list `j1` (`where homeownerUid == uid`, `where contractorUid == uid`); `stranger` and guests cannot; nobody writes.
  - create: `h1` creates `reviews/j1_homeowner`; `c1` creates `reviews/j1_contractor` (4 scores); refused: wrong author for the side, doc id not `{jobId}_{side}`, `aboutUid` not the other party, 4 scores on the homeowner side, a score of 0 or 6 or 4.5, text of 19 or 2,001 characters, `title`/`service`/`completedAt`/`authorDisplay` differing from the job, `createdAt` not server time, an extra field, `jobs/old` (window closed), `jobs/future` (not finished), a second review on the same id.
  - visibility: the first review must carry `visibleFrom == completedAt + 14 days` (server time is refused); once the other exists, a create with that `visibleFrom` is refused and one with server time in a batch that also sets the other's `visibleFrom` to server time succeeds; that update alone, without the author's own review in the batch or already stored, is refused; changing any other field is refused; a guest cannot update; deletes are refused.
  - reads: the author always gets their review; the other party gets a hidden one → refused, a missing one → not exists, a visible one → allowed; guests get a visible homeowner review, never a contractor review; the homeowner gets a visible contractor review about them, `stranger` does not.
  - list: `where aboutUid == "c1"`, `where side == "homeowner"`, `where visibleFrom <= now − 5 min` returns only visible ones; the same without the time filter, or with `side == "contractor"`, is refused; a client time 1 hour ahead is refused.

- [ ] **Step 4: Run them.** `npm run test:rules`. Expected: the new tests fail (default deny), the existing ones pass.

- [ ] **Step 5: Write the rules.** Add the three `match` blocks to `firestore.rules`. The conditions that the tests pin and an implementer might get wrong:
  - `contractors`: `allow get: if resource == null || resource.data.active == true || isOwner(uid);` and nothing else.
  - `reviews` create: read the job with `get(/databases/$(database)/documents/jobs/$(request.resource.data.jobId)).data`; `reviewId == data.jobId + '_' + data.side`; window `request.time >= job.completedAt && request.time < job.completedAt + duration.value(14, 'd')`; scores checked index by index (`scores.size() == 5` or `4`, each `is int && >= 1 && <= 5`); `visibleFrom == (exists(<other review>) ? request.time : job.completedAt + duration.value(14, 'd'))`; `keys().hasOnly([...])` and `hasAll([...])` with the field list above.
  - `reviews` update: `diff(resource.data).affectedKeys().hasOnly(['visibleFrom'])`, new value `== request.time`, old value `> request.time`, `request.auth.uid == resource.data.aboutUid`, and `existsAfter(<the updater's own review>)`.
  - `reviews` get: `resource == null || resource.data.authorUid == request.auth.uid || (resource.data.visibleFrom <= request.time && (resource.data.side == 'homeowner' || resource.data.aboutUid == request.auth.uid))` (guard `request.auth != null` where `request.auth.uid` is read).
  - `reviews` list: `resource.data.side == 'homeowner' && resource.data.visibleFrom <= request.time`. Delete: never.

- [ ] **Step 6: Run all rules tests.** `npm run test:rules`. Expected: every test passes, new and existing.

- [ ] **Step 7: Commit** `firestore.rules`, `test/rules/` (not `node_modules`), `package.json`.

### Task 2: Pure review logic

**Files:**
- Create: `src/reviews.js`, `test/reviews.test.js`

**Interfaces:**
- Produces (all pure, no browser APIs):
  - `REVIEW_DAYS = 14`, `LIST_MARGIN_MS = 300000`
  - `toMillis(value) → number | null` (accepts a Firestore-like `{ toMillis() }`, a `Date` or a finite number; anything else is `null`)
  - `reviewDeadline(job) → number | null` (`completedAt + 14 days`)
  - `reviewId(jobId, side) → string`, `otherSide(side) → "homeowner" | "contractor"`
  - `roleIn(job, uid) → "homeowner" | "contractor" | null`
  - `jobStage({ job, own, other, now }) → "upcoming" | "write" | "sent" | "published" | "closed"`, where `own` is a review or `null` and `other` is `{ state: "none" | "hidden" | "visible", review? }`
  - `validateReview({ rating, scores, text }, side) → { rating?: true, scores?: true, text?: true }` (empty object when valid)
  - `summarize(reviews, size) → { count, rating, scores } | null`
  - `listTime(now) → number` (`now − LIST_MARGIN_MS`)

- [ ] **Step 1: Write the failing tests** in `test/reviews.test.js`, with a fixed `now` and a job completed 3 days before it:
  - `reviewDeadline` is completedAt + 14 × 86,400,000 ms; `null` for `completedAt: "2026-12-01"` (text), missing, or `NaN`.
  - `jobStage`: no own review → `"write"` at completion + 3 days, `"upcoming"` 1 minute before completion, `"closed"` exactly at the deadline; own review + other visible → `"published"`; own review + other none or hidden before the deadline → `"sent"`; own review at or after the deadline → `"published"`.
  - `validateReview`: rating 0 → `{rating}`; homeowner with 4 scores or any 0 → `{scores}`; contractor with 4 scores of 1–5 → no scores error; text of 19 characters after trimming → `{text}`; 2,001 → `{text}`; a valid homeowner review → `{}`.
  - `summarize([], 5)` is `null`; two reviews with ratings 4 and 5 and scores `[4,4,4,4,4]`, `[5,5,5,5,3]` give `{ count: 2, rating: 4.5, scores: [4.5, 4.5, 4.5, 4.5, 3.5] }`.
  - `roleIn` returns each side for its uid and `null` for a stranger; `reviewId("j1", "homeowner")` is `"j1_homeowner"`; `otherSide` swaps.

- [ ] **Step 2: Run them.** `npm test`. Expected: FAIL, `src/reviews.js` not found.

- [ ] **Step 3: Implement `src/reviews.js`** with the signatures above.

- [ ] **Step 4: Run them.** `npm test`. Expected: all pass, including the existing assistant tests.

- [ ] **Step 5: Commit.**

### Task 3: Public contractor profile

**Files:**
- Modify: `src/firebase.js` (add `Timestamp` and `writeBatch` to the imports from `firebase-firestore.js` and to the export list)
- Modify: `src/main.js`, `src/content.js`
- Create: `test/browser/firebase-stub.js`, `test/browser/reviews.check.cjs`

**Interfaces:**
- Consumes: Task 1's field names; `summarize`, `listTime`, `toMillis` from Task 2.
- Produces: `state.liveProfile = { uid, status: "loading" | "ready" | "missing" | "error", contractor, reviews, reviewsError }`; `loadLiveProfile(uid)`; `LiveProfilePage()`; `copy.liveReviews` (new object in `copy`, not in `demoCopy`); the stub's API below, used again by Task 4.

- [ ] **Step 1: Write the stub** `test/browser/firebase-stub.js`, one module served for all three gstatic URLs, driven by `window.__fb`: `user` (or null), `docs` (`{ "path/id": data }`, timestamps as `{ __ms: number }`), `hidden` (paths whose `getDoc` throws `{ code: "permission-denied" }`), `failQueries` (collections whose `getDocs` throws), `failWrites` (number of writes that throw `permission-denied` before writes succeed); it records writes in `window.__fb.log`. Exports everything `src/firebase.js` imports, plus `Timestamp` (`fromMillis`, `now`, instances with `toMillis`, `toDate`), `where(field, op, value)` for `==` and `<=`, `query(collection, ...wheres)`, `writeBatch(db)` returning `{ set, update, commit }`, `serverTimestamp()` (stored as the write time).

- [ ] **Step 2: Write the failing checks** in `test/browser/reviews.check.cjs` (`node test/browser/reviews.check.cjs http://localhost:4173/` with `npm run dev` running; prints `PASS`/`FAIL` lines, exits 1 on any failure). Profile checks:
  - `#profile/c1` with an active `contractors/c1` and two visible homeowner reviews (ratings 4 and 5): shows the name, services, area, intro, `4.5`, two review cards with the homeowner display names, and the page title starts with the contractor's name.
  - a review whose text is `<img src=x onerror="window.__xss=1">`: shown as text, no `img` inside `.review-text`, `window.__xss` undefined.
  - `contractors/c2` with `active: false`, and a missing id: the "not found" page.
  - `failQueries: ["reviews"]`: the contractor's details still show, with the `liveReviews.reviewsFailed` line.
  - an active contractor with no reviews: the `liveReviews.noReviews` line, no average.
  - `/demo/#profile/<a demo contractor id>`: still renders the demo profile (its tabs and demo reviews).

- [ ] **Step 3: Run them.** Expected: FAIL (`#profile` redirects to `#match` on the public site).

- [ ] **Step 4: Implement.** In `applyRoute` on the public site, `#profile/<uid>` stops redirecting and calls `loadLiveProfile(uid)` when `state.liveProfile?.uid !== uid`; `#profile` without an id still goes to `#match`. `loadLiveProfile` gets `contractors/{uid}`: missing or `active !== true` → `"missing"` (render the existing not-found page); otherwise query `reviews` with `where("aboutUid", "==", uid)`, `where("side", "==", "homeowner")`, `where("visibleFrom", "<=", Timestamp.fromMillis(listTime(Date.now())))`, newest `createdAt` first; a failed query sets `reviewsError` and keeps `"ready"`. `LiveProfilePage()` reuses `monogram`, `Stars`, `ScoreList(copy.reviews.categories, summary.scores)` and `ReviewCard` (mapping a review to `{ name: authorDisplay, area: "", service, date: createdAt.toDate(), rating, text }`); change `ReviewCard` to leave out an empty area span, which the demo never has. A "Send a request" link goes to `#match`. No save button, no tabs. Strings go in `copy.liveReviews` (`servicesLabel`, `areaLabel`, `noReviews`, `reviewsFailed`, `reviewCount(n)`, `request`).

- [ ] **Step 5: Run the checks and the demo suites.** `node test/browser/reviews.check.cjs http://localhost:4173/`; expected all PASS. Then the scratchpad suites `verify-next.cjs`, `verify-new.cjs`, `verify-review.cjs` against `http://localhost:4173/`; expected all PASS.

- [ ] **Step 6: Commit.**

### Task 4: Account → Reviews for homeowners and contractors

**Files:**
- Modify: `src/main.js`, `src/content.js`, `test/browser/firebase-stub.js` (if a case needs more), `test/browser/reviews.check.cjs`

**Interfaces:**
- Consumes: Tasks 1–3 (`roleIn`, `jobStage`, `reviewDeadline`, `reviewId`, `otherSide`, `validateReview`, `summarize`; `Timestamp`, `writeBatch`; the stub).
- Produces: `state.live = { status: "idle" | "loading" | "ready" | "error", isContractor, items: [{ job, role, own, other }], draft }`; `loadLiveReviews()`; `LiveReviewsPanel()`; `submitLiveReview(form)`.

- [ ] **Step 1: Write the failing checks** (signed-in user from `window.__fb.user`; jobs and reviews in `docs`):
  - the public account shows a Reviews tab; with no jobs it shows `copy.reviews.empty`, and no profile link.
  - homeowner, job `j1` completed 3 days ago, no reviews: a "Write your review" button and the deadline date; submitting an empty form shows the three errors from `copy.reviews.errors`; a filled form (overall 5, five scores, 30-character text) writes `reviews/j1_homeowner` with `side: "homeowner"`, five scores, `authorDisplay` equal to the job's `homeownerDisplay` and `visibleFrom` equal to the deadline; the card then says the review is in and when it is published.
  - the same with `reviews/j1_contractor` in `hidden`: the card says the contractor has already reviewed you; the submit is one batch that sets `j1_homeowner` and updates `j1_contractor`, both `visibleFrom` at write time; afterwards the pair shows both texts.
  - race: `failWrites: 1` and `j1_contractor` added to `hidden` before the second attempt: the form retries once with the batch and succeeds; with `failWrites: 2` it shows `copy.errors.sendFailed` and keeps the typed text.
  - contractor (`contractors/c1` active, job with `contractorUid` = the user): four `clientCategories`, a link to `#profile/c1`.
  - a job completed 20 days ago without a review: the "closed" line; a job completing in 2 days: the "upcoming" line; a job with `completedAt: "2026-12-01"`: not shown, one console warning.
  - client rating: two visible contractor reviews about the homeowner show the average and four area scores.
  - `failQueries: ["jobs"]`: an error line with a "Try again" button that reloads.
  - `/demo/#account` signed in: the demo Reviews tab is unchanged (its waiting project and published pair).

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** On the public site `accountTabs()` returns `["messages", "reviews", "profile"]`; the demo's list is unchanged. Opening the tab with `state.live.status === "idle"` calls `loadLiveReviews()`: get `contractors/{uid}` (`isContractor` when active); query `jobs` by `homeownerUid`, and by `contractorUid` when a contractor; drop jobs whose `reviewDeadline` is `null` with `console.warn`; for each, get the own review and the other review (`exists` → visible, missing → none, `permission-denied` → hidden). `LiveReviewsPanel()` groups items by `jobStage` (write, sent, published, closed, upcoming) and reuses `StarInput`, `ScoreChips`, `Stars`, `ScoreList`, `fieldError`; the client rating card appears when the user has homeowner jobs. `submitLiveReview(form)` validates with `validateReview`, reads the other review again, then either `setDoc(own, { …fields, createdAt: serverTimestamp(), visibleFrom: Timestamp.fromMillis(deadline) })` or a `writeBatch` with that set (with `visibleFrom: serverTimestamp()`) and `update(other, { visibleFrom: serverTimestamp() })`; on `permission-denied` it reads again and retries once. It uses the existing `setBusy`, `withTimeout(…, SEND_TIMEOUT)`, offline check and `toast` handling, then sets `state.live.status = "idle"` to reload and focuses the card. New strings go in `copy.liveReviews` (`deadline(date)`, `theyWroteHidden(name, date)`, `sent(name, date)`, `closed(date)`, `upcoming(date)`, `didNotReview(name)`, `yourProfile`, `clientRatingNote`, `loadFailed`, `retry`).

- [ ] **Step 4: Run the checks and the demo suites** as in Task 3 Step 5, plus `verify-user.cjs`. Expected: all PASS.

- [ ] **Step 5: Commit.**

### Task 5: Public wording, Privacy Policy and Terms

**Files:**
- Modify: `src/content.js`, `src/main.js` (How it works reads public points)
- Modify: `test/browser/reviews.check.cjs`

- [ ] **Step 1: Write the failing checks:** on the public site the home feature card says `Open for finished projects`; How it works shows "Two-way reviews" as `Open now` and the review step's fourth and fifth points below; Help shows the three answers below; Privacy and Terms contain the new paragraphs. On `/demo/`, How it works and Help show the current text of the review step's points and of `reviewsClient` and `proReviews`, word for word.

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.**
  - `home.featureStatus.reviews` → `["open", "Open for finished projects"]`; the How it works reviews step `status` → `[["Two-way reviews", "open"]]` (both shown only on the public site).
  - Add `how.livePoints.reviews` with the public points, and render `(!DEMO && copy.how.livePoints?.[step.id]) || step.points`. Public points 4 and 5: "Reviews of contractors are public on their profile. A homeowner's rating is seen only by that homeowner and the contractor who wrote it." and "Reviews are written within 14 days of the job being finished. A published review cannot be edited." Points 1–3 as they are.
  - Help, public text: `reviewsHow`: "After a project, the homeowner and the contractor review each other from their account. Neither review is shown until both are in, or 14 days after the job is finished, so nobody writes theirs in reply to the other. Reviews of contractors appear on their profile." `reviewsClient`: "Yes. Contractors rate how clear the scope was, communication, site access, and payment. Only you and the contractor who wrote the review can see it. It is never on a public page." `proReviews`: "Yes. After each project you rate the client on scope, communication, site access, and payment, and they rate you. Both reviews are published together, or 14 days after the job is finished." Copy the current `reviewsClient` and `proReviews` strings into `demoCopy.help.items` first, so the demo keeps them.
  - Privacy Policy, "Information we collect", add: "Reviews: when we register a finished project, the homeowner and the contractor can review each other. A review holds your ratings and text, the project's title and service, and the date." "When we share it", add: "A review of a contractor is public on that contractor's profile, with the homeowner's first name and last initial, the service, the month and the review. A review of a homeowner is seen only by that homeowner and the contractor who wrote it." Terms, new section "Reviews": "Write about your own experience of the project, honestly, and leave out personal details such as phone numbers and addresses." and "A review cannot be edited once it is sent. We may remove a review that breaks these terms or the law. Report one through the contact page." Set both `updated` dates to the release date.

- [ ] **Step 4: Run the checks, `npm test`, and the demo suites.** Expected: all PASS (the assistant's tests read help answers; fix any that pinned the old wording).

- [ ] **Step 5: Commit.**

### Task 6: Owner's guide and README

**Files:**
- Create: `docs/reviews-admin.zh-CN.md`
- Modify: `README.md`

- [ ] **Step 1: Write `docs/reviews-admin.zh-CN.md`** in Chinese, in the style of `docs/assistant-domain.zh-CN.md`: publish the new rules first (Firebase console → Firestore Database → Rules → paste `firestore.rules` → Publish, or `npx firebase-tools deploy --only firestore:rules --project topbuilder-home`); approve a contractor (they sign up on the site; Authentication → copy the uid; Firestore → `contractors` → document ID = uid; a table of the five fields with their console types); register a finished job (`jobs` → Auto-ID; a table of the seven fields, `completedAt` as type timestamp, `homeownerDisplay` as first name and last initial); tell both sides by email (a short English template with the link to Account → Reviews and the deadline); remove a review (delete its document); a test run with two of the owner's own accounts, then delete the test documents.

- [ ] **Step 2: Update `README.md`:** the Firestore collections table gains `contractors`, `jobs`, `reviews` (written by / who can read); the "public site lists no contractors…" paragraph says reviews and profiles are open for approved contractors; the Tests section adds `npm run test:rules` (needs Java) and the browser check command.

- [ ] **Step 3: Check:** every field name in the guide matches Task 1's Interfaces (search both files for each name). Commit.

### Task 7: Release

- [ ] **Step 1: Run everything on a stamped build** (built the way `.github/workflows/pages.yml` builds `_site`, served by `server.mjs`): `npm test`, `npm run test:rules`, `test/browser/reviews.check.cjs`, and the scratchpad suites `verify-next`, `verify-new`, `verify-review`, `verify-user`, `verify-assistant`, `verify-fixes`, `tour-motion`, `axe-new`, `axe-assistant`. Expected: all pass, 0 accessibility findings. Also run `axe-new` over the new profile and Reviews tab states.
- [ ] **Step 2: Ask the owner to publish the rules** with the guide, and wait for their confirmation. The site must not go live before the rules: without them every read of the new collections is refused.
- [ ] **Step 3: Publish:** `git fetch origin main`, check that `main` is an ancestor, push to the branch and to `main`; wait until `main.js?v=<sha8>` is live; run the four live page suites.
- [ ] **Step 4: Live check with the owner's test job** (they register it with the guide): both sides write, both reviews appear, the profile shows the homeowner's; then the owner deletes the test documents. Report the results in Chinese.
