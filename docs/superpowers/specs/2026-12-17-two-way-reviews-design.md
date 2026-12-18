# Two-way reviews on the public site: design

Date: 2026-12-17. Approved in conversation by the site owner ("按你的方案做": build it the proposed way).

## Intent

After a project, the homeowner and the contractor review each other, and neither review is shown until both are in or 14 days have passed since the job was finished. This is built today only in the demonstration version (`/demo/`), with fictional accounts and data kept in the browser. The owner wants it to work for real people on topbuilderhome.com, so that it is genuinely open (the owner's case study currently has to say "It is not open yet") and ready for the first contractors who join.

## What exists today

- **Demo:** the whole review experience: Account → Reviews (waiting projects with a deadline, the review form, published pairs, the homeowner's client rating) and the Reviews tab of a contractor profile. Components in `src/main.js`: `ReviewsPanel`, `ReviewForm`, `StarInput`, `ScoreList`, `ReviewCard`, `publishedPairs`, `clientRating`. Data shape in `src/demo-data.js` (`demoProjects`: title, service, completed, closes, `yours`, `theirs`, optional reply).
- **Public site:** no contractors, no profiles (`#profile/...` is redirected to `#match`), no directory. Matching is done by hand: requests land in `inquiries` with `contractorId: "topbuilder-match"` and staff introduce a contractor by email. The site never learns that a job happened.
- **Firebase:** Spark plan, so no Cloud Functions; everything has to be guaranteed by security rules. Collections: `users`, `profiles`, `inquiries`, `contactMessages`, `contractorApplications`. The website deploy does not publish `firestore.rules`; the owner publishes them by hand (CLI or console).
- **Wording on the public site:** home feature card "Opens as contractors join"; How it works "Not open yet. Opens as contractors join"; help answers that describe reviews opening "together with contractor profiles", and client ratings shown "to contractors you contact".

## Goals

1. A contractor approved by staff has a public profile page, `#profile/<uid>`, with their business details and their published reviews.
2. Staff register a finished job in the Firebase console: the homeowner's account, the contractor, a short title, the service and the completion date. Only a registered job can be reviewed.
3. Within 14 days of completion, each side writes one review from Account → Reviews: the homeowner rates the contractor (overall and workmanship, communication, schedule, budget, tidiness, plus text); the contractor rates the homeowner (overall and clear scope, communication, site access, payment, plus text).
4. Neither side, and no visitor, can read a review before both are in or the 14 days have passed. After that both are fixed.
5. All of this is enforced by the security rules, not only by the pages, and verified against the Firestore emulator.
6. The public site's wording says reviews are open, and the Privacy Policy and Terms cover reviews.
7. A Chinese guide for the owner: approving a contractor, registering a job, removing a review, publishing the rules.

## Non-goals

- A contractor directory or search on the public site (stays demo-only). Profiles are reached by link: from the homeowner's Reviews tab, and in the staff's introduction email.
- Contractors receiving requests through the site, and showing a homeowner's client rating to contractors before a job.
- Emails or notifications; staff tell both sides by email when a job is registered.
- Contractor replies to reviews (the demo has them), editing or deleting a review by its author, in-app reporting. Staff can delete a review in the console; visitors can use the Contact page.
- The mobile app (`mobile-app/`) and the demo, which stay as they are.

## Anti-goals

- Any fictional contractor, review or rating on the public site.
- A review written without a staff-registered job, by someone who is not a party to it, or more than one per side per job.
- Either side seeing the other's review before sending their own, inside the 14 days.
- A homeowner's full name, email or address on a public page.

## Approaches considered (how the site learns a job is finished)

| Approach | Trade-off |
| --- | --- |
| **A. Staff register finished jobs in the console (chosen)** | Matching is already done by hand; only jobs staff confirmed can be reviewed, so no fake reviews. Costs one console entry per job. |
| B. The homeowner records "I hired X, it is finished", the contractor confirms | Saves staff work, but needs a confirmation flow and a contractor-facing list of requests, and is easier to abuse. |
| C. The contractor marks a job finished | Needs the contractor side of the marketplace (requests through the site), which does not exist. |

The owner chose A.

## Design

### Data

- `contractors/{uid}`: written only by staff. `uid` is the contractor's own account on the site (they sign up like anyone; staff look up the uid in Authentication). Fields: `name`, `services` (service keys), `area`, `intro`, `active` (bool). Anyone can read an active one.
- `jobs/{jobId}`: written only by staff. Fields: `homeownerUid`, `contractorUid`, `contractorName`, `homeownerDisplay` (first name and last initial, for example "Alex C."), `title`, `service`, `completedAt` (timestamp). The two parties can read it.
- `reviews/{jobId}_homeowner` (about the contractor) and `reviews/{jobId}_contractor` (about the homeowner). Fields: `jobId`, `side`, `authorUid`, `aboutUid`, `rating` (whole number 1 to 5), `scores` (5 or 4 whole numbers 1 to 5), `text`, `service`, `authorDisplay`, `completedAt`, `createdAt`, `visibleFrom`. Copied fields must equal the job's.
  - *Note, 2026-12-18:* `title` was dropped from reviews after the final review, for privacy. Rules cannot hide single fields, so anyone can read a published review document whole, and a title typed by staff can name a neighbourhood. The Reviews tab reads the title from the job, which only the two parties can read.
  - *Note, 2026-12-18 (after release):* a homeowner review can also hold `paired: true`. It is written only with `visibleFrom` equal to the time of the write: by the update that publishes a hidden homeowner review once the contractor's is in, or on a homeowner review created second. Nothing else ever changes a review; staff hide one by deleting its document.

### Visibility: one field, `visibleFrom`

- When a review is created, `visibleFrom` is the job's `completedAt` plus 14 days, or the time of writing if the other side's review already exists.
- The second review is sent on its own, then the first review is published with an update setting its `visibleFrom` to the time of writing. That update is the only change ever allowed to a review: either party may make it, only while the review is still hidden, and only when the other side's review was already stored before the update. If the update is lost, the Reviews tab makes it the next time it is opened (before the deadline).
  - *Note, 2026-12-18:* changed after the final review. The first design sent the second review and the update in one batch, checked with `existsAfter`; a party could then add an update to the other's hidden review with guessed values and learn its rating from whether the batch was refused. With the update checked against what was stored before it, nothing hidden can be probed.
- A review can be read by its author at any time; by anyone else only when `visibleFrom` is not later than now. Reviews about a contractor are public; reviews about a homeowner can be read only by that homeowner and the author.
- The contractor profile lists reviews with a query on `visibleFrom <= now minus 5 minutes`. The Reviews tab reads each job's two reviews by id, so a review published a moment ago shows at once; the client rating is computed from those. A spike against the emulator confirmed that rules accept a list filtered by a client time that is not ahead of the server's, refuse one without the filter, and refuse one whose client clock runs ahead; the 5 minutes absorb clock differences.
  - *Note, 2026-12-18 (after release):* the list rule also accepts a homeowner review with `paired == true`, and `paired` is only ever written together with `visibleFrom == request.time`. An open profile keeps a live listener on `aboutUid ==`, `side == 'homeowner'`, `paired == true`, so a pair shows the moment it is published, without reloading the page. The time query (older records, and single reviews at the deadline) now runs one minute behind the device's clock corrected by the server's `Date` header (`LIST_MARGIN_MS`, 60 s) instead of 5 minutes; when it is refused for a fast clock, the page takes the server's time and tries once more. An open profile checks it with a count every 10 minutes and stops after 2 hours unless the tab is shown again or the page is opened again. Hiding a published review means deleting its document: editing `visibleFrom` by hand would leave a paired review on the profile.
- Writing closes 14 days after completion, as in the demo ("the review period ends"), so nobody can write theirs after reading the other.

### Pages (public site; the demo is unchanged)

- **Contractor profile `#profile/<uid>`:** shown when an active `contractors/{uid}` exists, otherwise "not found". Name, services, area, intro, average rating with the five area scores, and the published reviews with the homeowner's display name, the service and the month. With no reviews yet it says so.
- **Account → Reviews** (signed-in users):
  - As a homeowner: projects waiting for your review, with the date the review period ends; the review form; published pairs (what you wrote and what the contractor wrote about you); your client rating from the contractor reviews about you that are visible.
  - As a contractor (an active `contractors/{uid}`): the same for your jobs, with the client form, and a link to your public profile.
- **Wording:** the home feature card and How it works show reviews as open. The help answers about reviews say what is true now: reviews of contractors appear on their profile; a client rating is seen by the homeowner and the contractor who wrote it. The Privacy Policy adds what a review holds, what is public (rating, text, first name and last initial, service, month) and what is not (reviews about homeowners). The Terms add rules for reviews (your own experience, no personal details, staff may remove a review that breaks them).

### For the owner

`docs/reviews-admin.zh-CN.md`, in Chinese: approve a contractor (`contractors/{uid}`), register a finished job (`jobs`), remove a review, publish the new rules. The rules have to be published before the feature works.

## Testing

- Security rules against the Firestore emulator: every allowed and refused case above, and the existing collections' behaviour unchanged (the earlier rules tests are the base).
- Unit tests for the pure parts: visibility, averages, deadlines.
- Browser checks with the Firebase stub used by the existing suites: the profile page, the homeowner flow, the contractor flow, hidden and published states; the demo suites keep passing.
- After the owner publishes the rules: an optional live check with a test contractor and a test job the owner registers, removed afterwards.

## Calls made without asking (to confirm with the owner)

1. A homeowner's client rating is seen only by that homeowner and by the contractor who wrote the review, not by other contractors. In conversation it was described as seen by "contractors the homeowner contacted"; on the public site homeowners do not contact contractors directly, so that waits for contractor-facing requests.
2. Reviews can be written only within the 14 days, as in the demo.
3. No directory; profiles are reached by link.
4. No replies to reviews in this version.

## Left to the builder

Exact wording, layout details within the existing design system, empty and error states, and how the Reviews tab chooses between the homeowner and contractor views for a contractor who is also a homeowner (both may be shown).
