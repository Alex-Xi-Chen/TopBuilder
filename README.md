# TopBuilder

TopBuilder is a renovation marketplace for homeowners and contractors in the Greater Toronto Area.

Live site: https://topbuilderhome.com/

Demonstration version: https://topbuilderhome.com/demo/

This repository holds the web app (this folder) and the mobile app (`mobile-app/`, see its own README). The mobile app follows the public site: it uses the same guides, checklists, text, and drawings (copied from `src/` with `npm run sync-web` in `mobile-app/`) and the same Firebase project. Since version 1.2.0 it has the site's two-way reviews too (Account → Reviews and contractor profiles, writing the same review documents with the logic copied from `src/reviews.js`), plus Report and Block on reviews, which only the app has.

## What is on the public site

- A request form ("Get matched") in three steps: project type, details, contact. Requests are stored in Firestore.
- "How it works": the five steps from planning to reviews, with a 3D tour of an example kitchen that anyone can try
- 36 renovation guides in six categories, with search and shareable links (`#guide/<id>`)
- A checklist for each project type, with ticks saved in the browser and a print layout. The list last opened or ticked in is remembered too, so "Checklists" in the menu and the preview on the home page open on it
- A help centre with searchable answers
- An application form for contractors
- Homeowner accounts with Firebase: email/password sign up with email verification, Google sign-in, password reset, and a list of the requests the person has sent
- Contact form, Privacy Policy, and Terms
- Responsive layout, keyboard and screen-reader friendly navigation

The site is English only.

The public site lists no made-up contractors, ratings, or reviews. Contractors approved by staff (see `docs/reviews-admin.zh-CN.md`) get a public profile at `#profile/<uid>` with their published reviews, and homeowners and contractors review each other after a staff-registered job (Account → Reviews). Until staff approve a contractor, nothing about contractors appears. The directory and the assistant's scripted mode are switched on only in the demonstration version (see below). The "How it works" page shows screens from the demo and captions them as demo screens with example data. Keep those captions while the data behind the screens is made up.

## Demonstration version

`/demo/` is the same app with a populated directory: 20 made-up contractors, each with projects and reviews, and a demo account with saved contractors and past requests.

- Every contractor, review, project, and credential in it is invented (`src/demo-data.js`). Do not copy any of it to the public site.
- Two-way reviews: profiles show scores for five areas and the contractor's replies; the demo account has a Reviews tab with one review waiting to be written (the contractor's review of the homeowner stays hidden until it is) and two published pairs.
- 3D tours: six projects, one of each kind of room (kitchen, bathroom, basement, addition, cafe, whole floor), open a 3D model of the finished room. Each has its own notes, written to agree with the project's summary (`tours` in `src/demo-data.js`).
- The assistant: the same panel as on the public site, but scripted. Its replies are put together in the browser by `src/assistant.js` from the guides and help answers, no language model is asked, and the panel says so under its title. See "Assistant" below.
- It never contacts Firebase. `src/demo-backend.js` stands in for it and keeps everything in the browser tab, so nothing typed into the demo is sent or stored. Confirmation messages say so.
- Any email and password log in to the demo account.
- The page is marked `noindex` and its tab title says "TopBuilder demo".

Reviews and profiles are already live on the public site for contractors that staff approve (see "Firestore collections" below and `docs/reviews-admin.zh-CN.md`). Only the contractor directory is demo-only: outside demo mode the `search` route redirects to "Get matched". A public directory would need a real contractor source in the same shape as `src/demo-data.js`, and the `search` route enabled outside demo mode (search for `DEMO` in `src/main.js`).

## Project layout

```text
index.html            Page shell for the public site
demo/index.html       Page shell for the demonstration version
firebase-config.js    Public Firebase web config
firestore.rules       Firestore security rules (deployed separately, see below)
server.mjs            Small static server for local development
src/main.js           App: routing, pages, forms, account
src/content.js        The on-page text (the text inside the 3D viewer is in src/tour.js, next to the rooms it describes)
src/guides.js         The renovation guides
src/checklists.js     The project checklists
src/drawing.js        Line drawings: the house on the home page, project-type drawings, material boards
src/tour.js           The 3D tour viewer, the rooms it can show and their notes (loaded only when a tour is started)
src/vendor/           three.js r170, the 3D library the viewer uses (MIT licence, file included)
src/assistant.js      The assistant panel: asks the assistant service, and answers in the browser when it cannot
src/assistant-config.js  The address of the assistant service
src/retrieval.js      Finds the guide passages that bear on a question (shared with assistant-worker/)
assistant-worker/     The assistant service: a Cloudflare Worker that has a model answer from the guides
src/data.js           Project types, photo list, postal code lookup
src/firebase.js       Firebase SDK setup (loaded in the background when a page opens)
src/demo-data.js      Made-up contractors for the demonstration version
src/demo-backend.js   In-memory stand-in for Firebase in the demonstration version
src/styles.css        Styles
src/assets/           Logo, icons, WebP photos, and the Archivo font
design/               Design review of the request flow and a clickable prototype of a new one: a proposal, not deployed (see its README)
```

The site runs locally without a build step. It loads three.js from `src/vendor/` on demand and the Firebase SDK from Google (`www.gstatic.com`) at run time. Pages are hash routes, for example `#how/reviews`, `#match/kitchen`, `#guides/basement`, `#guide/adu-design`, `#checklists/bathroom`. Addresses from the earlier version of the site (`#community`, `#article/<id>`, `#join`, `#search`, `#team`) lead to the matching new page.

## Local development

```bash
npm run dev
```

Then open:

```text
http://localhost:4173
http://localhost:4173/demo/
```

The server answers this computer only. To reach it from another device on the same network, start it with `HOST=0.0.0.0 npm run dev`.

The assistant service takes calls from the live site (`ALLOWED_ORIGINS` in `assistant-worker/wrangler.jsonc`) and from the mobile app (`APP_CLIENTS`). On a local copy of the public site the assistant therefore answers from the guides in the browser and says that the AI model is not available.

## Tests

```bash
npm test
```

This runs the checks that need no browser: the assistant's replies and the review logic in the browser code (`test/`) and the assistant service (`assistant-worker/test/`).

```bash
npm run test:rules
```

Tests the Firestore security rules against the Firestore emulator (needs Java).

```bash
npm run test:app
```

Runs the mobile app's Node tests (`mobile-app/test/`) with the Firestore emulator and the same rules: its review data, review writing, Report, Block, and account deletion (needs Java).

```bash
npm run dev    # in one terminal
npm run check:browser
```

Checks the public profile and Account → Reviews pages in a browser (Playwright) against a fake Firebase. It needs Playwright with Chromium installed, and the dev server running on port 4173 (pass another address as an argument: `node test/browser/reviews.check.cjs http://localhost:4173/`).

## Firebase

Current Firebase project: `topbuilder-home`

Enabled sign-in providers: Email/Password and Google.

Authorized domains: `localhost`, `topbuilderhome.com`, `www.topbuilderhome.com`.

The website (`firebase-config.js`) and the mobile app (`mobile-app/src/firebase.js`) share a public Firebase API key. In Google Cloud → APIs & Services → Credentials, keep **Application restrictions** set to **None** while the clients share this key. A Websites restriction requires an HTTP referrer, which native app requests lack. Firebase Authentication and Firestore rules control access to user data.

If you set **API restrictions**, allow the Firebase services both clients use, including Identity Toolkit API, Token Service API and Cloud Firestore API. After a change, test email and Google sign-in on the website, email sign-in on the app, and contractor reviews in both clients.

### Firestore collections

| Collection | Written by | Who can read |
| --- | --- | --- |
| `users/{uid}` | The signed-in user, on the website or in the mobile app (`uid`, `name`, `email`, `photoURL`, `provider`, `createdAt`, `updatedAt`, `savedContractors`) | That user only |
| `profiles/{uid}` | The first version of the mobile app (no longer written) | That user only |
| `inquiries` | The "Get matched" form, signed in or not | The signed-in sender; staff in the Firebase console |
| `contractorApplications` | The "For contractors" application form | Staff in the Firebase console |
| `contactMessages` | Contact page form, on the website or in the mobile app; the app also sends block notices and account deletion requests here | Staff in the Firebase console |
| `contractors/{uid}` | Staff in the Firebase console, one per approved contractor (`name`, `services`, `area`, `intro`, `active`) | Anyone, for an active contractor |
| `jobs` | Staff in the Firebase console, one per finished job (`homeownerUid`, `contractorUid`, `contractorName`, `homeownerDisplay`, `title`, `service`, `completedAt`) | The job's homeowner and contractor |
| `reviews/{jobId}_{side}` | The job's homeowner (`homeowner`) or contractor (`contractor`), within 14 days of `completedAt` (`jobId`, `side`, `authorUid`, `aboutUid`, `rating`, `scores`, `text`, `service`, `authorDisplay`, `completedAt`, `createdAt`, `visibleFrom`; no project title). Once both reviews of a job are in, either party sets a hidden one's `visibleFrom` to the time of the write. The homeowner review gets `paired: true` in the same write that makes it public. This lets an open profile listen for publications immediately. A time query covers older records and single submissions at the 14-day deadline | The author; everyone else once `visibleFrom` has passed (reviews about a homeowner are read only by that homeowner). The public profile list (homeowner side only) is allowed when `visibleFrom <= request.time` or `paired == true`; `paired` is only ever written together with `visibleFrom == request.time`, so it never lists a hidden review. The profile's time query runs a minute behind the device's clock, corrected from the server's `Date` header if the rules refuse it. While that correction is in use, each profile load and each 10-minute check reads the header again, so a device clock set right later is followed without a reload. Staff hide a review only by deleting it in the console: editing `visibleFrom` by hand would leave a paired review listed |

Every submission has `source` set to `web` or `app` (the mobile app). Requests from the "Get matched" form have `contractorId` set to `topbuilder-match`. The chosen timeline and budget are added to the end of `message`.

The Contact page links to `contact@topbuilderhome.com`. A private Google Apps Script forwards new `contactMessages` to that inbox, including the visitor's name, email, account ID (or "none"), where it was sent from (`web` or `app`), and message. Account deletion requests, review reports, and block notices get their own subjects, chosen by the message's first line. Staff can reply to the visitor directly. Lark sends the visitor a separate branded acknowledgement from `contact@topbuilderhome.com`, with replies returning to the same address; block notices, which the app sends when someone blocks a person, get none. Identical submissions from the same visitor within five minutes produce one receipt. The script checks Firestore every minute and tracks the two deliveries independently so it can resume after a mail service error. Match requests and contractor applications are reviewed in the Firebase console.

For a first installation, copy both files in `contact-notifications/` into a standalone Apps Script project owned by the Firebase administrator, then run `installContactNotifications`. Each new delivery stream starts at installation time.

For the 1.2.0 update, replace only `Code.gs` in the existing project. Keep its manifest, script properties and trigger, and skip the installer. Under **Triggers**, edit `forwardContactMessages` and set **Failure notification settings** to **Notify me immediately**. Check **Executions** for errors and confirm that the next staff notification starts with `Account ID:` and `Sent from:`.

The Google account that installed the trigger sends the internal staff notification. Lark's email allowlist accepts that exact sender with sender authentication enabled. The company mailbox sends customer receipts through a private Lark app scoped to `mail:user_mailbox.message:send` and `offline_access`. Register `https://script.google.com/macros/d/<SCRIPT_ID>/usercallback` as its redirect URL, and store its app ID and secret in the private Apps Script properties `larkClientId` and `larkClientSecret`. To connect or renew the mailbox, run `authorizeLarkMailbox` in the private editor and open the consent link in its execution log as the company mailbox owner. The script rotates its access and refresh tokens automatically. Lark requires fresh user consent every 365 days.

Direct messages to the company inbox receive a reply through Lark Mail's auto-reply settings. When updating the wording or logo, update both the Apps Script and the Lark reply.

### Deploying the security rules

The website deploy does **not** publish `firestore.rules`. After changing the rules, publish them with the Firebase CLI:

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project topbuilder-home
```

or paste the file into Firebase console → Firestore Database → Rules → Publish. The profile's review list also needs the composite index in `firestore.indexes.json` (`reviews`: `aboutUid`, `side`, `visibleFrom`, all ascending). Create it under Firestore Database → Indexes, or open the link Firebase prints in the browser console the first time the query runs without it. `docs/reviews-admin.zh-CN.md` is the owner's guide.

## Assistant

The assistant is a chat panel on every page (`src/assistant.js`). It answers questions about renovating and about TopBuilder, and helps a visitor describe a project, then fills in the request form for them to check and send.

On the public site its answers are written by a language model. The model never runs in the browser and there is no key in the page: the page sends the conversation to the assistant service in `assistant-worker/`, a Cloudflare Worker on the free plan, which picks the passages of the guides that bear on the question (`src/retrieval.js`), has a model on Workers AI answer from them and from a few lines that are always true of TopBuilder, and passes the reply back as it is written. `assistant-worker/README.md` describes the service and `docs/ai-assistant-setup.zh-CN.md` is the owner's set-up guide.

What stays in the browser:

- Questions about the assistant itself and about reaching people ("Are you a bot?", "Is this conversation private?", "Can I talk to a human?", "Can I cancel my request?"). They are recognised by the shape of the whole question and answered at once in the site's own words.
- The questions of a request (project type, postal code, timing, budget, description) and the answers to them. They are not sent later either, as background to another question: `conversationFor()` leaves them out.
- Everything, whenever the service cannot answer: it is unreachable, too many messages were sent in a minute, or the day's free allowance is used up. The reply is then put together in the browser: the help answer for a question about TopBuilder, a passage quoted from the guide that answers, or a plain "I could not find that". The panel says once that the AI model is not available.
- Everything in the demonstration version, which sends nothing anywhere.

A reply put together in the browser has to be right or absent. A question counts as one about TopBuilder only when its whole shape says so ("Do you check contractors?", not "How do you find a leak?"), and a guide passage is quoted only when the guide's title or the section's heading names what is asked (`fits()` in `src/retrieval.js`); a guide about another kind of room than the one asked about, only when every word of the question is found in it. The everyday words that point the model's search at the guides' own (`pointsTo`) never count here. `test/assistant.test.js` pins about 150 questions to where their answer may come from.

The model can only answer from the passages the service finds for it, so `assistant-worker/test/recall.test.js` checks the other side: that some seventy plainly worded questions ("Can I rent out my basement?", "Should we move out during the renovation?") bring the guide that answers them.

The address of the service is in `src/assistant-config.js`. Emptying it switches the model off and leaves the assistant answering from the guides in the browser.

The panel says under its title that an AI model writes the answers and that they can be wrong. The Privacy Policy says that conversations go to Cloudflare and are not kept. On a phone the open panel covers the page, which is then out of reach of the keyboard and of a screen reader until the panel is closed.

## Design

- One type family, Archivo (variable width and weight), served from `src/assets/fonts/`. It is licensed under the SIL Open Font License; the licence is in `src/assets/fonts/OFL.txt`.
- Colours and sizes are CSS variables at the top of `src/styles.css`.
- The drawings are SVG generated in `src/drawing.js`. Each room in the home page drawing is a link.
- The 3D rooms are built in code in `src/tour.js` from simple solids, in the style of an architect's model: an overview with the nearest walls cut away, a view from inside with a few places to stand, a plan, and a before and after. A project's finish colours come from `finishPalette` in `src/drawing.js`. Each room has named points that notes are pinned to; a project passes its own notes as `{ point: [title, text] }`, and without them the room's general notes are shown, as in the example on the "How it works" page.
- The mobile app shows the same viewer in a WebView, built from `src/tour.js`, `src/vendor/` and the tour styles in `src/styles.css` by `npm run sync-web` in `mobile-app/`. Run it after changing any of them.
- The picture shown before a tour starts (`src/assets/tour-poster-*.webp`) is the first frame of that example. Retake it when the example kitchen changes.
- To upgrade three.js, replace the file in `src/vendor/` and change the `r=` number in the import at the top of `src/tour.js`, so browsers fetch the new file.
- The screens on the "How it works" page (`src/assets/shot-*.webp`) are captures of the demo, except the assistant (`shot-assistant-*.webp`), which is captured on the public site. Retake them when those pages change.
- Photos in `src/assets/` are WebP at two widths (`-640` and `-1280`) and are listed in `images` in `src/data.js` with their original dimensions. To add a photo, export both widths and add an entry there.

## Deployment

GitHub Pages uses **Settings → Pages → Build and deployment → Source → GitHub Actions**. On each push to `main`, [the Pages workflow](.github/workflows/pages.yml) prepares and publishes the website. You can also run it manually from Actions.

The workflow copies `index.html`, `favicon.ico`, `firebase-config.js`, `CNAME`, `.nojekyll`, `src/` and `demo/` into `_site/`. It replaces `__BUILD__` in asset URLs with the first eight characters of the commit ID so browsers fetch matching versions of the files. Locally the placeholder is left as is.

Publish any required Firestore rule and index changes before deploying the website. The notification script and mobile app also have separate release steps.

Repository: https://github.com/Alex-Xi-Chen/TopBuilder
