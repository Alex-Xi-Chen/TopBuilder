# TopBuilder Mobile

The TopBuilder app for iOS and Android, built with Expo (React Native). It follows the public website, topbuilderhome.com, in content and design:

- Home: the house section drawing, the six project types, how it works, the three features, featured guides, a checklist preview, the contractor band, and common questions.
- Guides: the same 36 guides, with search and the six categories.
- Checklists: one per project type, in four stages. Ticks are kept on the phone (AsyncStorage, under the same keys the website uses in the browser), and a list can be shared as text.
- Get matched: the same three-step request as the website. It is written to the `inquiries` collection with `contractorId: "topbuilder-match"`.
- Account: log in or create an account (email and password, with email verification), see the requests you have sent, change your name, and delete the account. Below it are the help centre, how it works, the contractor application, how contractors are reviewed, about, contact, Privacy Policy, and Terms.

Like the public website, the app lists no contractors, ratings, or reviews, because there are no real ones yet. It is English only, as the website is.

- Assistant: the Ask button at the top of every screen opens the same assistant as the website's chat panel (`src/screens/assistant.js`). It uses the website's own engine (`src/web/assistant.js`), so the scripted answers, the guide look-ups, and the request questions are the same; the screen only draws it natively. Its model answers come from the assistant service, which the app calls with the header `x-topbuilder-app: topbuilder-mobile` and no Origin (`APP_CLIENTS` in `assistant-worker/wrangler.jsonc`). When the service cannot be reached the assistant answers from the guides on the phone and says so. A finished request fills in the Get matched form for the person to check and send. React Native's `fetch` cannot read a stream, so the screen reads the reply with `XMLHttpRequest` as it arrives.

- 3D tour: every room the viewer can build, opened from the home page and How it works (`src/screens/tour.js`). The kitchen is the example from the website's How it works page; the bathroom, basement, addition, café, and whole floor are rooms the website shows only on the demo's contractor profiles. In the app they are examples and keep the viewer's own notes from `src/tour.js`, because the demo's notes describe made-up contractors' projects. Chips at the top switch the room. It is the website's own viewer (`src/tour.js` and three.js) running in a WebView (`react-native-webview`), built into one page by `npm run sync-web` (`src/web/tour-page.js`), so it needs no connection. The app passes the viewer's notes out of the page and lists them under it, as the website does. While a finger is on the model the screen does not scroll, so every drag turns the model.

Google sign-in is not in the app yet; the log-in screen says so.

## Where the content comes from

The guides, checklists, all on-screen text, the postal code check, and the line drawings are the web app's own files, copied into `src/web/`:

```bash
npm run sync-web
```

Run it after changing `../src/guides.js`, `checklists.js`, `content.js`, `data.js`, `drawing.js`, `retrieval.js`, `assistant.js`, `assistant-config.js`, `tour.js`, the tour styles in `styles.css`, or three.js in `vendor/`, and commit the copies. If the example kitchen changes (`exampleTour` in `../src/main.js`), change `exampleTour` in `src/screens/tour.js` and copy `tour-poster-1280.webp` to `assets/tour-poster.webp`. Do not edit `src/web/` by hand. The drawings are SVG strings styled by CSS classes on the web; `src/svg.js` turns the classes into attributes for `react-native-svg`.

## Design

The colours, radii, and type follow the variables at the top of `../src/styles.css` (`src/theme.js`). The font is Archivo, as on the web, in five static weights made from the web's variable font (`assets/fonts/`, SIL Open Font License). The photos are the web's WebP files.

## Project layout

```text
index.js                   Registers the app
App.js                     Tabs, navigation, sign-in state, checklist ticks
src/theme.js               Colours, fonts, type sizes
src/ui.js                  Buttons, chips, fields, checkboxes, cards, drawings
src/svg.js                 Web drawings to react-native-svg
src/firebase.js            The website's Firebase project; sign-in kept on the phone
src/services.js            Firestore reads and writes
src/storage.js             Values kept on the phone
src/screens/               Home, guides, checklists, Get matched, account, other pages
src/web/                   Copies of the web app's content (npm run sync-web)
scripts/                   sync-web.mjs, app-store-screenshots.mjs
```

## Data

The app uses the same Firebase project and collections as the website (see the root README):

- `users/{uid}`: name, email, photo URL, and sign-in method, shared with the website, so a name changed in one shows in the other.
- `inquiries`, `contractorApplications`, `contactMessages`: what the forms send, with `source: "app"`.

The security rules accept `source` of `web` or `app`. **Publish `firestore.rules` before releasing this version**, or the app's forms are refused:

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
- Version: `1.1.0` (iOS build 10, Android version code 2)

```bash
npx eas login
npx eas build --platform ios --profile production
npx eas submit --platform ios --profile production
```

Before submitting this version, update App Store Connect from `app-store-metadata.md`: the description, the review notes, and the App Privacy answers all changed, because the app now sends real requests and has real accounts.
