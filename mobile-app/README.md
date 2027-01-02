# TopBuilder Mobile

The TopBuilder app for iOS and Android, built with Expo (React Native). It follows the public website, topbuilderhome.com, in content and design:

- Home: the person's own renovation. The reviews they can write, Get matched or the request they have begun, the requests they have sent, the checklist in use with its next item, three guides that go with it, and the 3D tour. For somebody new, the house section drawing and a sentence on what the app is for.
- Guides: the same 36 guides. Three to start with, all of them by type of project, and a search in the top bar that looks in their titles, summaries, types and headings, and in all of their text if nothing has the words there.
- Checklists: one per project type, each on a page of its own, in four stages. A press anywhere on an item ticks it; the list itself, the overview and Home say how far it is. Ticks are kept on the phone (AsyncStorage, under the same keys the website uses in the browser), and a list can be shared as text.
- Ask: the website's assistant, in a tab and, from the request's form, in the sheet that has it (`src/screens/ask.js`). Both show one conversation, which lasts as long as the app is open and is never stored (`src/ask.js`); leaving either ends nothing. It uses the website's own engine (`src/web/assistant.js`), so the scripted answers, the guide look-ups, and the request questions are the same. Its model answers come from the assistant service, which the app calls with the header `x-topbuilder-app: topbuilder-mobile` and no Origin (`APP_CLIENTS` in `assistant-worker/wrangler.jsonc`). React Native's `fetch` cannot read a stream, so the reply is read with `XMLHttpRequest` as it arrives (`src/assistant-service.js`). When the service cannot be reached the assistant answers from the guides on the phone and says so. The answers to the request's questions stay on the phone: while one of them is open, only a text that ends with a question mark goes to the service, and nothing that was said to them goes along later. A finished request fills in the Get matched form for the person to check and send.
- Get matched: the same three-step request as the website. It is written to the `inquiries` collection with `contractorId: "topbuilder-match"`.
- Account: log in or create an account (email and password, with email verification), then three tabs: Requests (the requests you have sent), Reviews (below), and Profile (change your name, unblock the people you blocked, delete the account, and log out). Below them are the help centre, how it works, the contractor application, how contractors are reviewed, about, contact, Privacy Policy, and Terms.
- Reviews: the website's two-way reviews. Account → Reviews (`src/screens/reviews.js`) lists the jobs staff registered for the account, in the website's groups and with its text; a homeowner also sees their client rating, and an approved contractor a link to their public profile. "Write your review" opens a form with the website's checks, plus a box to tick to agree to the Terms; the draft is kept on the phone (`src/review-writing.js`) until the review is stored. A send that takes longer than 15 seconds shows the app's own text, "This is taking longer than usual. Keep the app open: we will tell you when your review is through, or if you need to send it again.", not the website's: the app writes reviews with Firestore lite, which sends a write once instead of waiting for the connection to return. A contractor's name opens their profile (`src/screens/contractor.js`), with the reviews homeowners have published. Every review the person did not write has Report, which reports it through Contact or blocks its author on this device (`src/moderation.js`); the website has neither, and Apple's guideline 1.2 asks for both. Delete account first sends staff a request to remove the reviews the account wrote, the reviews about it, its project records, any contractor profile, and its requests, then deletes the sign-in and the profile.

The app shows the same live reviews as the website and no fictional ones: only reviews of jobs staff registered, and the profiles of contractors staff approved. Like the website, it has no contractor directory. It is English only, as the website is.

- 3D tour: every room the viewer can build, opened from the home page and How it works (`src/screens/tour.js`). The kitchen is the example from the website's How it works page; the bathroom, basement, addition, café, and whole floor are rooms the website shows only on the demo's contractor profiles. In the app they are examples and keep the viewer's own notes from `src/tour.js`, because the demo's notes describe made-up contractors' projects. Buttons at the top switch the room. It is the website's own viewer (`src/tour.js` and three.js) running in a WebView (`react-native-webview`), built into one page by `npm run sync-web` (`src/web/tour-page.js`), so it needs no connection. Rules at the end of that page's styles (`scripts/sync-web.mjs`) give the viewer's buttons the app's look. The app passes the viewer's notes out of the page and lists them under it, as the website does. While a finger is on the model the screen does not scroll, so every drag turns the model. The model is only as tall as leaves the viewer's buttons at its foot in sight.

Google sign-in is not in the app yet; the log-in screen says so.

## Where the content comes from

The guides, checklists, all on-screen text, the postal code check, and the line drawings are the web app's own files, copied into `src/web/`:

```bash
npm run sync-web
```

Run it after changing `../src/guides.js`, `checklists.js`, `content.js`, `data.js`, `drawing.js`, `retrieval.js`, `assistant.js`, `assistant-config.js`, `reviews.js`, `tour.js`, the tour styles in `styles.css`, or three.js in `vendor/`, and commit the copies. If the example kitchen changes (`exampleTour` in `../src/main.js`), change `kitchen` in `src/screens/tour.js` and copy `tour-poster-1280.webp` to `assets/tour-poster.webp`. Do not edit `src/web/` by hand. The drawings are SVG strings styled by CSS classes on the web; `src/svg.js` turns the classes into attributes for `react-native-svg`.

## Design

The colours are the variables at the top of `../src/styles.css` (`src/colors.js`). Titles are in Archivo, as on the web, in static weights made from the web's variable font (`assets/fonts/`, SIL Open Font License); everything else is in the phone's own font (`src/theme.js`). The photos are the web's WebP files.

## Project layout

```text
index.js                   Registers the app
App.js                     Tabs, navigation, sign-in state
src/colors.js              Colours
src/theme.js               Fonts, type sizes, corners
src/text-size.js           How large the phone's text is
src/opening.js             How long the logo stays as the app opens
src/home-view.js           What Home shows, and its words
src/guide-search.js        Which guides the search finds, those of a type, and the three to start with
src/help-answers.js        Where the app's Help answers differ from the website's, and the search in them
src/search.js              How both searches take what is typed
src/ui.js                  Pages and the button fixed at their foot, text, headings, rows, tiles, buttons, links, notices, drawings
src/fields.js              Text fields, rows to choose from, ticks
src/message-bar.js         The short message at the top of the screen
src/haptics.js             The two vibrations
src/app-copy.js            The app's own texts
src/svg.js                 Web drawings to react-native-svg
src/firebase.js            The website's Firebase project; sign-in kept on the phone
src/test-build.js          The emulator switch: whether this is a test build (see Tests)
src/assistant-service.js   Calls to the assistant service
src/ask.js                 The conversation with the assistant, and what of it is sent
src/following.js           Who is taken along as the conversation grows, and who reads further up
src/keyboard.js            How much of a page the phone's keyboard covers
src/services.js            Firestore reads and writes
src/storage.js             Values kept on the phone
src/reviews-data.js        Review reads and writes: the website's code on Firestore lite
src/reviews-store.js       Reviews, review drafts, and blocked people, held at app level
src/review-writing.js      Review drafts, the checks before sending, and waiting for a send
src/review-parts.js        Stars, score bars, one side of a pair of reviews, Report
src/moderation.js          Report, Block, and deleting an account
src/foreground.js          The app coming back to the foreground
src/screens/               Home, guides, checklists, Ask, Get matched, account, reviews, contractor profiles, other pages
src/web/                   Copies of the web app's content (npm run sync-web)
scripts/                   sync-web.mjs, app-store-screenshots.mjs
test/                      Node tests, some against the Firestore emulator (see Tests)
```

## Data

The app uses the same Firebase project and collections as the website (see the root README):

- `users/{uid}`: name, email, photo URL, and sign-in method, shared with the website, so a name changed in one shows in the other.
- `inquiries`, `contractorApplications`, `contactMessages`: what the forms send, with `source: "app"`. Report, block notices, and account deletion requests also reach staff through `contactMessages` (`src/moderation.js`).
- `contractors/{uid}` and `jobs`: written by staff in the Firebase console; the app only reads them, as the website does.
- `reviews/{jobId}_{side}`: written exactly as the website writes them (`reviewDocument` and `publishFields` from `src/web/reviews.js`), with no `source` field, through Firestore lite (`src/reviews-data.js`). Every review read and write goes to the server at the time it is made.

The security rules accept `source` of `web` or `app` (since 1.1.0). 1.2.0 needs no rules or index change, as its reviews are the website's own documents. A later change to the rules must keep accepting what app builds already on phones write (see `docs/reviews-admin.zh-CN.md`). To publish the rules:

```bash
npx firebase-tools deploy --only firestore:rules --project topbuilder-home
```

`profiles/{uid}` was written by the first version of the app and is no longer used.

## Run locally

```bash
cd mobile-app
npm install
npm run start
```

Open the app with Expo Go, or press `i` in the Expo terminal to launch an iOS simulator on macOS. `npm run web` shows it in a browser, which is handy for a quick look; the phone is the real test.

## Tests

From the repository root:

```bash
npm run test:app
```

This runs the Node tests in `test/` with the Firestore emulator and the repository's rules: the review data (`src/reviews-data.js`: stages, sends, published pairs, profiles, the clock retry, and documents equal to the website's), review drafts and checks, Report, Block, account deletion, the return to the foreground, calls to the assistant service and what the conversation sends there, the emulator switch and the Metro cache setting, and how the end-to-end check below runs its steps. It needs Java, and the emulator tools in the root's `test/rules` (install them once from the root with `npm --prefix test/rules ci`).

To see the screens against the emulators, build the web version with the emulator switch (`npm run export:test` sets `EXPO_PUBLIC_FIREBASE_EMULATOR=127.0.0.1`), then run the end-to-end check under the Firestore and Auth emulators. The check (`test/app-check/`, a file for each group of steps) needs Playwright with Chromium, as the App Store screenshots do. With `CHECK=reviews` before the last command, only that group runs (separate several with commas). The check stops at a build older than the app's files, so build again after each change:

```bash
cd mobile-app
npm run export:test
cd ..
npm --prefix test/rules run check:app
```

With `EXPO_PUBLIC_FIREBASE_EMULATOR` set when the app is built (`src/test-build.js`), `src/firebase.js` uses the project `demo-topbuilder` and connects to the emulators on that host (Auth on port 9099, Firestore on 8085), and the assistant's questions go to a stand-in for its service there (port 8790, `test/app-check/assistant-stand-in.cjs`), so nothing reaches the real project or the real service. Such a build also has handles for the check on `globalThis.__app`: among others `textSize(2)`, which makes the web build's text twice as large, as a phone's settings do, `keyboard(300)`, which says that a keyboard of this height is open, and `said()` and `ledTo()`, what the app has had VoiceOver say and where it has led it. Release builds never set it. `dist-test/` and the check's screenshots (`test/shots/`) are not committed.

## App Store screenshots

```bash
npx expo export --platform web --output-dir dist
node scripts/app-store-screenshots.mjs
```

This needs Playwright with Chromium. It writes the iPhone 6.5" and iPad 12.9" pictures to `app-store-screenshots/`. The browser rendering is close to the phone's, not identical: compare with a simulator before uploading.

## App Store path

Current app identifiers:

- App name: `TopBuilder Home`
- Bundle ID: `com.topbuilderhome.app`
- SKU: `topbuilderhome-ios-001`
- Version: `1.2.0`. EAS sets the iOS build number (`autoIncrement` in `eas.json`); 1.1.0 was build 10. Android version code 2.

Run these commands in `mobile-app/` with EAS CLI 16.0.0 or newer. If you have no current global installation, replace `eas` in each command with `npx eas-cli@latest`.

```bash
npm ci
eas --version
eas login
eas whoami
```

Confirm that the account matches `expo.owner` in `app.json`. Check that `EXPO_PUBLIC_FIREBASE_EMULATOR` is unset in the shell, local environment files and EAS production environment. A build with this variable set connects to test data.

```bash
eas build --platform ios --profile production
```

Wait for the build to finish. Check the version and build number. If this is the latest iOS build, upload it to App Store Connect with the command below. Otherwise replace `--latest` with `--id <EAS_BUILD_ID>` using the intended build's ID. The App Store Connect key referenced by `ascApiKeyPath` in `eas.json` must be available locally in `.secrets/`. Keep the `.p8` file out of Git.

```bash
eas submit --platform ios --profile production --latest
```

Before submitting this version, follow the 1.2.0 steps in `app-store-checklist.md`, and update App Store Connect from `app-store-metadata.md`: the description, the review notes, the App Privacy answers, and the age rating all changed, because the app now shows reviews. The App Review sign-in is entered only in App Store Connect, never in this repository.
