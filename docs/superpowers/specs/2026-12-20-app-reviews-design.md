# Two-way reviews in the mobile app (1.2.0): design

Date: 2026-12-20. The owner approved the direction in conversation ("直接做1.2.0，把评价功能搬进app": go straight to 1.2.0 and bring reviews into the app), after a proposal whose facts were checked against the code. The owner did not answer the open questions; the defaults chosen for them are listed under "Calls made without asking".

Background analysis: 69 findings (WEB-, COPY-, FB-, UI-, POL- ids below) and a 32-item proposal, produced on 2026-12-20 from the website at 1f53639 and the app at 1.1.0 (build 10).

## Intent

Since Dec 18 the public website has live two-way reviews: staff-registered jobs, a Reviews tab in Account, and public profiles for approved contractors (docs/superpowers/specs/2026-12-17-two-way-reviews-design.md). That round left the app out. The app now:

- has no Reviews tab and no contractor profile, while its Help, once synced, says reviews are written "from their account";
- shows the website's pre-launch text, some of it now false. Examples: "Your client rating is shown only to contractors you contact", "A contractor can post one public reply", "Not open yet". It also shows the Nov 29 Privacy Policy and Terms;
- has a Delete account that removes only the sign-in and profile, although the Dec 18 Privacy Policy promises that reviews and project records go too.

1.2.0 gives app users the same reviews as the website, fixes what is now wrong, and meets the store rules that showing user reviews brings.

## Goals

1. Account → Reviews in the app, for homeowners and approved contractors, with the website's stages, rules and wording: write, waiting to be published, published, review period ended, coming up. It also has the review form, the client rating, and "Your public profile" for contractors.
2. A contractor profile screen in the app with the published homeowner reviews, opened from a job card or from "Your public profile".
3. Reviews written in the app are byte-for-byte the documents the website writes. No Firestore rule or index change is needed.
4. Apple guideline 1.2 is met wherever the app shows reviews:
   - a Report action on every review;
   - Block;
   - agreement to the Terms before sending;
   - a text check before sending;
   - a stated response time;
   - published contact details, which already exist.
5. Delete account in the app starts removal of reviews, project records, a contractor profile and requests, and says so.
6. The app shows the website's current wording and legal text, with app-specific lines where the app differs.
7. Fixes that ship regardless, all from the verified audit:
   - text that is typed is no longer lost (UI-01, smaller variant);
   - How it works opens at a section, has step chips and one primary button;
   - the 3D tour card picture;
   - the contractor application scrolls to errors;
   - stand-alone links are tappable;
   - VoiceOver announcements;
   - a pending-review badge;
   - a log-in suggestion in the request form.
8. Store and team documents are updated, and the App Review credentials are removed from the public repository.

## Non-goals (this release)

- A contractor directory or search. The site has none, and the rules allow reading one contractor by id only.
- Replies, edits or deletions of reviews by their authors. The website has none, and the rules forbid them.
- Live listeners, 10-minute checks or polling as on the website. The app reloads on screen focus, on return to the foreground and on pull-to-refresh.
- Push or local notifications, links from email opening the app (universal links), Google or Apple sign-in, a new navigation library, an iPad layout, a Google Play release. All are candidates for 1.3.
- Any change to firestore.rules or firestore.indexes.json.

## Anti-goals

- Any fictional contractor, review or rating where people can see it: the app, the website, store screenshots, or App Review data on the public site.
- A review document from the app that differs from the website's: no `source`, no extra `uid`, no `addDoc`. The rules refuse these (FB-2), and a `source` field would be public.
- A homeowner's full name, email or address on a public screen. A link to, or a profile of, a homeowner.
- Either side seeing the other's hidden review before sending their own.
- Releasing synced text that promises something the app does not do.

## Constraints

- Firebase Spark plan with no server code. Everything a client may do is enforced by the published rules.
- Firebase JS SDK 12.14.0 in React Native (Expo SDK 57, RN 0.86). It has RN builds of every API the website uses. Three browser-only pieces need substitutes (FB-3, FB-4):
  - `firebase/firestore/lite` is imported statically instead of from gstatic;
  - the site clock comes from a HEAD request to the absolute URL `https://topbuilderhome.com/`;
  - AppState replaces `visibilitychange`.
- The full and lite SDKs must not be mixed on one instance.
- JS timers do not run while the app is in the background. Writes still in flight live only in memory (FB-6).
- The website is the source of shared text and logic. The app copies `src/content.js` and, newly, `src/reviews.js` with `npm run sync-web`, one way. App-only wording lives in app code, as the existing overrides in `mobile-app/src/screens/pages.js` do.
- Rules changes after this release must keep accepting documents from app builds already on phones (FB-12). `reviewDocument()` is now a contract with released apps.

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| **A. Native screens, with the website's logic synced and its Firestore code ported (chosen)** | Same documents and rules as the website, and a phone-native experience. The most work: about 350 lines of data code, the UI, and testing on an emulator and devices. |
| B. Read-only reviews in the app, written on the website | 5 to 7 days for a worse experience. The app's sign-in does not carry over to the browser. Showing reviews still brings in Apple 1.2. |
| C. The website's Reviews pages in a WebView | Separate sign-in, website layout on a phone, and the app reviewed as a thin web wrapper (guideline 4.2 risk). |
| D. A 1.1.1 text-and-deletion update first, reviews later | Faster fixes, but two store reviews. The owner chose to go straight to 1.2.0. |

## Design

### Shared logic and data (FB-2, FB-3, FB-4, FB-5, FB-6, WEB-06, WEB-08)

- `reviews.js` joins the sync-web file list. The app imports the website's stages, validation, ids, `reviewDocument`, `publishFields`, `summarize`, `listTime`, `clockOffsetFrom`, `onPublicProfile`, `publishedEarly`, `isDocumentId` and `toMillis` from `mobile-app/src/web/reviews.js`.
- New `mobile-app/src/reviews-data.js`:
  - It ports the website's review data functions from `src/main.js`, keeping their names, comments and query shapes:
    - the Account side: `loadLiveReviews`, `loadJobReviews`, `readOtherReview`, `hiddenSides`, `publishPair`, `finishPublishing`, `sendLiveReview` and `publishReview`;
    - the profile side: `loadLiveProfile`, `publicReviewsQuery`, `loadPublishedReviews`, `siteTime`, `siteClock` and `recheckClock`.
  - Its dependencies are passed in: a Firestore lite instance, the clock and `siteTime`. The app passes production instances; tests pass emulator ones.
  - It imports only `firebase/firestore/lite` and the synced `reviews.js`, with explicit `.js` extensions, so Node tests can import it.
- Documents are built only with `reviewDocument()` and `publishFields()`, and written with `setDoc` to `reviews/{jobId}_{side}`. Keep the 15 s send timeout and the per-review dedupe.
- Every review read and write uses Firestore lite (plan decision). Lite has no cache and no long-lived listen stream, so each read is the server's answer at that moment, under the rules at that time. Offline shows the website's failure text with Try again.
- Clock skew: if the profile's time query is refused, take the offset from the Date header of `HEAD https://topbuilderhome.com/?clock=<ms>` (5 s timeout) and retry once with a lite `getDocs`, as the website does.
- An interrupted send: the draft and a "sending" marker are kept in AsyncStorage, keyed by account and job, until a server read shows the review. Every load of the Reviews tab runs `finishPublishing`, so a half-published pair is repaired.
- Development switch: with `EXPO_PUBLIC_FIREBASE_EMULATOR=<host>` set at build time, `mobile-app/src/firebase.js` uses the project id `demo-topbuilder` and connects Auth, Firestore and lite to the emulators. Release builds never set it.

### Account → Reviews (WEB-03, WEB-04, WEB-05, WEB-11)

- Account gets underlined tabs: Requests, Reviews, Profile. Reviews shows a count of reviews waiting to be written; the Account tab icon shows the same count while signed in.
- Log out moves to the end of Profile, as a small red action with a confirmation. The "More" links get their own heading.
- The groups and their order follow the website:
  - Waiting for your review;
  - Waiting to be published;
  - Published reviews;
  - Review period ended;
  - Coming up.
- Each job card shows:
  - the job title;
  - the other party: the contractor's name opens their profile, the homeowner's display name is plain text;
  - the service and the completion date;
  - the stage line, using the website's `liveReviews` strings;
  - for a published pair, both reviews, or only the "did not write a review" line.
  - People with both roles get a role label on each card: "Your contractor" or "Your client".
- The client rating card (homeowners) and "Your public profile" (active contractors) sit at the top.
- "Write your review" opens a write screen:
  - overall stars, then the 5 or 4 area ratings. The stars are accessible radio groups with targets of at least 44 pt;
  - text with a live count from 20 to 2000;
  - the role's hint. Homeowners also see "Your review will appear on {contractor}'s profile as {homeownerDisplay}.";
  - a required "I agree to the Terms, including the rules for reviews" check;
  - the send note, and the late note when the phone's clock says the period has ended;
  - Send ("Sending…") and Cancel.
  - On success: the toast "Review sent." (announced to VoiceOver), and the card moves to its new stage.

### Contractor profile (WEB-01)

- A new stack screen `contractor`, with `{ uid }`. `review` is taken.
- Its states are:
  - loading;
  - error, with Try again;
  - not found ("This profile is not available");
  - reviews failed (the website's text, with Try again);
  - no reviews;
  - ready.
- In the ready state, from top to bottom:
  - an initials badge, the name, and the rating summary with its count;
  - the area score bars;
  - the intro, services and area;
  - the "How reviews work" box, which opens How it works at the reviews step;
  - the review list: stars, text, first name and last initial, service, month and year.
- A bottom bar holds "Send a request", which opens Get matched, and the request note. Pull-to-refresh reloads.

### Report and Block (POL-02, FB-8; Apple 1.2)

- Every review the app shows that the viewer did not write has a "Report" action. That covers profile reviews, and the other side's review in Account, including a contractor's private review of a homeowner. Report offers three choices:
  - **Report this review**: opens Contact with "Report a review", the review id and "Reason: " filled in.
  - **Block this person**: hides that author's reviews on this phone. When signed in, it also sends staff a short contactMessages notice with both account ids. When signed out, it hides locally only.
  - **Cancel**.
- Hidden reviews are replaced by one line: "A review is hidden because you blocked its author." Profile → "Blocked people (n)" offers "Unblock all".
- Contact accepts a starting message, and keeps a draft at app level so Ask or Back does not wipe it.

### Text check and Terms (POL-03, POL-04, P0-6)

- A new `reviewTextProblem(text)` in `src/reviews.js` returns null, `"contact"` (a phone number or email address), `"link"` (a web address) or `"language"` (a word from a short list of slurs and profanity, matched as whole words). The website's form and the app's form both refuse such text, with messages in `content.js` that point to the Terms.
- `validateReview` is unchanged, because displayed reviews are filtered with it.
- Website Terms:
  - the lead names the TopBuilder app;
  - the Reviews section lists what is not allowed (threats, harassment, hate or discriminatory remarks, sexual content, profanity aimed at a person, personal details, and false, copied or paid reviews) and says abusive content and users are not tolerated;
  - sending a review lets TopBuilder show it on the website and in the app, and remove it;
  - reports come through the contact page or Report in the app, and staff act on them within 24 hours.

### Account deletion (P0-1, POL-01, POL-09)

- Delete account first sends a contactMessages request while signed in. Its message starts "Account deletion request (sent by the app)" and gives the account id, asking to remove the reviews they wrote, the reviews about them, their project records, any contractor profile and their requests. Only then does the app delete the profile and the sign-in. If the request cannot be sent, nothing is deleted and the person is told to try again.
- The note and the confirm dialog say: the sign-in and profile are deleted now; within 30 days TopBuilder removes the reviews they wrote, the reviews about them, their project records, any contractor profile and their requests.
- The app's Help answer about deleting an account says the same.
- On the website, the Privacy Policy:
  - names requests in the deletion sentence;
  - adds "In the TopBuilder app, Account → Profile → Delete account starts this for you." to "Your choices".

### Text and legal sync (COPY-01 to COPY-13)

- Website first:
  - the For contractors benefit at `src/content.js:456` becomes "You review each client after the job, and they review you. Your review of a client is seen only by that client.", and the demo keeps the old line through `demoCopy`;
  - the Terms and Privacy changes above, with the updated date.
- Then sync. In the app:
  - How it works uses `copy.how.livePoints?.[step.id] || step.points`;
  - the Privacy app note mentions reviews and the blocked list kept on the phone;
  - Legal screens add "The latest version is always at topbuilderhome.com" with a link;
  - Help overrides the delete answer.

### Other fixes in this release

- **Typed text is kept**: Contact, the contractor application, log-in, register and review drafts are held at app level. Review drafts are also saved to AsyncStorage (UI-01, smaller variant).
- **How it works** (UI-05, UI-17):
  - honours `params.section` by scrolling to that step after layout;
  - shows the website's "1. Plan … 5. Review" chips;
  - makes only the Get matched step's first action primary.
- **3D tour card** (UI-06): the picture fills the card, using the Photo component's sizing.
- **Contractor application and Create account** (UI-07): scroll to and focus the first invalid field, and say how many need attention.
- **Stand-alone links** (UI-08): 16 pt with at least 44 pt of touch height. Links inside sentences are unchanged.
- **VoiceOver** (UI-10): toasts, error summaries and finished assistant replies are announced with `AccessibilityInfo.announceForAccessibility`, and the stepper is one accessible element.
- **Request form** (UI-14, P2-4): signed-out users see on step 3 "Log in or create an account to track this request", which returns to the same step. The done screen says a free account is needed to review the contractor later.

### Release and documents

- `mobile-app/app.json`: version 1.2.0. Build numbers stay with EAS.
- `mobile-app/app-store-metadata.md`:
  - the review account lines become "see App Store Connect" (the owner changes the password);
  - the description, review notes, App Privacy (Other User Content: reviews), the age rating note (user-generated content) and the deletion answer are updated.
- `mobile-app/app-store-checklist.md`: record 1.1.0 (build 10, Dec 10, Canada), and add a 1.2.0 section.
- READMEs: the mobile-app README and the root README's mobile paragraph.
- `docs/reviews-admin.zh-CN.md`:
  - the app as a second place to review;
  - handling deletion requests within 30 days, and reports within 24 hours;
  - App Review test accounts and jobs, and their clean-up;
  - the release order rule: rules that accept old and new documents first, then the website, then the app.
- `contact-notifications/Code.gs`: subjects by type (account deletion request, review report, block notice) and the account id and source in the email body. The owner pastes it into Apps Script.

## Calls made without asking (to confirm with the owner)

1. Staff remove a deleted account's reviews, project records, contractor profile and requests within 30 days, and requests are included. The Privacy Policy is updated to match.
2. Reports are acted on within 24 hours, by whoever reads the contact inbox.
3. Block hides the author's reviews on that phone and notifies staff, who may stop matching the two and disable an abusive account.
4. The text check refuses phone numbers, email addresses, web links and a short list of slurs and profanity, on the website and in the app.
5. The app asks for Terms agreement on each review. The website shows the same line without a checkbox.
6. The new For contractors wording above.
7. The "Your contractor" / "Your client" labels, and the line on how a homeowner's name appears, are app-only text.
8. App Review data: staff register test jobs against a test contractor that stays inactive (no public profile), and the review notes explain this. Activating a clearly labelled test profile for the review window is the owner's alternative.

## Testing

- Unit: `reviewTextProblem` cases in `test/reviews.test.js`, and the existing 17 review tests.
- Website: `npm run check:browser`, updated for the For contractors wording and the text check.
- App data: Node tests in `mobile-app/test/` against the Firestore and Auth emulators, with the repository's rules and seeded jobs in every stage for both roles. They cover:
  - one-sided sends staying hidden;
  - the second send publishing the pair;
  - a half-published pair repaired on load;
  - the profile list;
  - the clock-skew retry;
  - documents equal to the website's.
- App screens: the web export built against the emulators, driven with Playwright through every stage, the write screen, profile states, Report, Block and Delete account, with screenshots reviewed.
- Builds: `npx expo export` for iOS, Android and web. Root `npm test` passes.
- Before submission (owner): a TestFlight build on a real iPhone and iPad, and the supervised production test in `docs/reviews-admin.zh-CN.md`.

## Left to the builder

- Exact layout within the app's design system.
- Component boundaries.
- Empty and error state details.
- How the stage boundaries are recomputed while a screen is open.
- The profanity list's exact words.
