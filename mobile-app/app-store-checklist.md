# TopBuilder App Store Submission Checklist

The sections up to "Screenshots" record the first submission, version 1.0.0. Each later version has its own section at the end.

## Completed Locally

- Node.js LTS installed.
- `npm`, `npx`, and `eas` are available.
- Mobile dependencies installed.
- Expo Doctor passes: `21/21 checks passed`.
- iOS export compile passes: `npx expo export --platform ios --output-dir dist-ios-check`.
- App version set to `1.0.0`.
- iOS bundle ID set to `com.topbuilderhome.app`.
- Android package set to `com.topbuilderhome.app`.
- Apple Developer Bundle ID registered: `com.topbuilderhome.app`.
- App Store Connect app record created: `TopBuilder Home`, Apple ID `6777310669`.
- App Store Connect API access enabled.
- EAS project linked: `@xialexchen/topbuilder-mobile`.
- Apple distribution certificate created, serial `782A7360D7396AB62A0CBAF8FC34D528`.
- Apple provisioning profile created, Developer Portal ID `U62N3WHX8Q`.
- iOS production build completed: `1.0.0 (2)`, EAS build `166cbe88-b041-4b2a-9cb6-28ce74446f62`.
- iOS binary uploaded to App Store Connect; Apple finished processing build `1.0.0 (2)`.
- App Review submitted on June 6, 2026 at 10:28 AM. Current status: `Waiting for Review`.
- EAS fake placeholder IDs removed.
- App Store metadata drafted in `app-store-metadata.md`.
- Production dependency audit has no high-severity failure; current warnings are moderate Expo transitive dependency advisories.

## Remaining Before Public Release

These were the remaining steps for the first submission. See the later version sections for the current release history.

1. Watch App Store Connect status for `Waiting for Review`, `In Review`, `Pending Developer Release`, `Ready for Distribution`, or rejection notes.
2. Watch the Apple ID email inbox and App Store Connect Resolution Center for reviewer messages.
3. If approved with manual release selected, release the approved version from App Store Connect.

## Automation Blocker

The local App Store Connect API key tuple in `eas.json` currently returns `401 Unauthorized` for App Store Connect metadata/API calls, and EAS Metadata cannot find a fallback API key in the EAS credentials service.

The Chrome file picker for screenshot upload opens, but the Windows automation layer cannot target the native file picker child window reliably. Upload the files manually from:

- `app-store-screenshots/iphone-65-1.png`
- `app-store-screenshots/iphone-65-2.png`
- `app-store-screenshots/iphone-65-3.png`
- `app-store-screenshots/ipad-129-1.png`
- `app-store-screenshots/ipad-129-2.png`
- `app-store-screenshots/ipad-129-3.png`

## HTTPS Privacy URL

`https://topbuilderhome.com/#privacy` works and validates successfully.

- GitHub Pages custom domain: `topbuilderhome.com`
- Cloudflare DNS:
  - Apex `A` records to GitHub Pages:
    - `185.199.108.153`
    - `185.199.109.153`
    - `185.199.110.153`
    - `185.199.111.153`
  - `www` as `CNAME` to `alex-xi-chen.github.io`

## Screenshots

`app-store-screenshots/` holds the screenshots for version 1.1.0, taken from the app itself (home, a guide, and the Get matched form) by `scripts/app-store-screenshots.mjs`. See the README.

## Version 1.1.0

Version 1.1.0 follows the redesigned website (guides, checklists, Get matched, accounts with requests). Before submitting it:

1. Publish `firestore.rules` (they now accept `source: "app"`); without it the app's forms are refused.
2. Update the description, review notes, and App Privacy answers from `app-store-metadata.md`.
3. Upload the new screenshots.
4. Build and submit as before.

Build 10 was submitted on Dec 10, 2026. App Store Connect marked it Ready for Distribution on Dec 11, 2026. Availability is limited to Canada.

## Version 1.2.0

### Release record — December 23–24, 2026 (Toronto)

- [x] Retired the previous App Review sign-in and its test profiles. Checked for old account deletions and leftover public tests. Keep checking every two weeks while older versions are in use.
- [x] Verified the live Firestore review rules, composite index and shared Firebase key settings. A production trial confirmed that the first review stays private, both accounts update when the second arrives, and the public profile updates with just the homeowner review. Removed the trial data.
- [x] Updated the existing notification script and enabled immediate failure alerts. A website test reached the company inbox with the review report subject, account and source. The receipt came from the company mailbox.
- [x] Built 1.2.0 (11) from `945c64d` with Xcode. App Store Connect processed the upload, assigned it to internal testing and attached it to the 1.2.0 draft. The app dSYM matches. Three prebuilt frameworks lack matching symbols (React, ReactNativeDependencies and hermesvm).
- [x] Saved description, What's New and review notes. Verified Other User Content, set user-generated content to Yes and updated content rights. Kept Canada-only distribution and the standard license. Switched from manual to automatic release after submission.
- [x] Tested the TestFlight build on iPhone 16 Pro. Confirmed two-way reviews with a separate contractor session, including the Terms gate, phone-number filter, private client rating, Report, Block, Unblock and account deletion before and after reauthentication. Verified all three notification subjects and removed the test records. The owner confirmed the offline draft check, iPad smoke tests, VoiceOver and daily coverage.
- [x] Created fresh App Review accounts and two sample jobs. Verified the saved sign-in in a separate session, with one published review pair and one job waiting for the reviewer. Confirmed the contractor profile is unavailable to visitors.
- [x] Submitted iOS 1.2.0 (11) on Dec 23, 2026 at 11:39 p.m. Toronto time. The submission contained one item.
- [x] Apple approved build 11 and marked it Ready for Distribution on Dec 24 at 6:21 a.m. Toronto time. Verified version 1.2.0 on the Canadian App Store and added the iPhone and iPad instructions to the project completion email template.
- [x] Removed the two dedicated sign-ins and their user records, both sample jobs, both reviews and the inactive contractor profile. Verified the cleanup in Authentication and Firestore. No requests belonged to the test accounts.

### Release procedure

Version 1.2.0 brings the website's two-way reviews into the app (Account → Reviews, contractor profiles), with Report, Block, and a Delete account that starts the removal of reviews and records. In this order:

1. Change the password of the App Review account. Its old sign-in was in `app-store-metadata.md` and stays in this repository's history. Reset it with "Forgot password?" on the website's log-in page, or delete that account in Firebase Authentication and make new test accounts in step 6; if you delete it, also delete what it left, as for any deleted account (`docs/reviews-admin.zh-CN.md`, "要删除的文档"), its `users` document included. Enter sign-in details only in App Store Connect, never in the repository.
2. Merge this work to `main`, which publishes the website's new text: the Terms (they now name the app, set out the rules for reviews, and say reports are looked at within 24 hours), the Privacy Policy (what a deletion removes within 30 days, and the app's Delete account), the text check on reviews, and the line under both review forms, "By sending your review you agree to the Terms, including the rules for reviews." No rules publish is needed: 1.2.0 changes neither `firestore.rules` nor `firestore.indexes.json`. Confirm in Firebase console → Firestore Database → Indexes that the `reviews` index (`aboutUid`, `side`, `visibleFrom`) is Enabled. From the day of the merge, the Privacy Policy says that Delete account in the app starts the removal, but 1.1.0's Delete account sends staff nothing: that day, find the accounts deleted with 1.1.0 and remove what they left (`docs/reviews-admin.zh-CN.md`, "找出用旧版 app 删除的账号"), and see step 9.
3. Paste the new `contact-notifications/Code.gs` into the Apps Script project (`appsscript.json` is unchanged). Account deletion requests, review reports and block notices from the app now get their own subjects, every email shows the sender's account ID and where it was sent from, and block notices get no acknowledgement. The trigger and the delivery positions stay as they are.
4. Follow [App Store path](README.md#app-store-path) in `mobile-app/`. Run `eas build --platform ios --profile production` with EAS CLI 16.0.0 or newer (or use `npx eas-cli@latest build --platform ios --profile production`). Let EAS raise the build number via `autoIncrement` in `eas.json`. Confirm the result is 1.2.0 with a build number above 10 before uploading to App Store Connect. Check `git status` and commit only the intended version changes to `app.json` or `eas.json` if EAS wrote them locally.
5. Install it from TestFlight on an iPhone and an iPad. Try reviews in both roles (the trial run in `docs/reviews-admin.zh-CN.md`, "试运行"), Report, Block and Unblock all, Delete account (on a spare account), and the 3D tour. A report sent from Contact, a block made while signed in, and Delete account each reach the contact inbox: check their subjects (step 3).
6. Create the App Review test accounts and jobs (`docs/reviews-admin.zh-CN.md`, "App Review 测试账号"). Enter the review account's sign-in in App Store Connect → App Review Information.
7. Answer App Privacy and the age rating from `app-store-metadata.md`.
8. Paste the description and the What's New text, and fill in the review notes, all from `app-store-metadata.md`, then submit.
9. An account deleted with 1.1.0 sent staff no deletion request, so its reviews, project records and requests are still stored. After the first search on the day of the merge (step 2), find these accounts and remove what they left (`docs/reviews-admin.zh-CN.md`, "找出用旧版 app 删除的账号") every two weeks while people still use 1.1.0, so each one is done within the 30 days the Privacy Policy promises.

The 1.1.0 screenshots still fit: they show no reviews or contractors. Any new screenshot must show no made-up contractor, review, or rating.
