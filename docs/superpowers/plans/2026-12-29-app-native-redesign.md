# Native redesign of the mobile app (1.3.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship app version 1.3.0. It does everything 1.2.0 does, is laid out and moves like an iPhone app, and shows the person's own renovation on Home.

**Architecture:**
- React Navigation 7 gives the tabs, a stack in each tab, and one sheet over them. Everything is opened through named functions in `src/nav/open.js`. The rules behind them are one pure function (`src/nav/decide.js`), tested in Node.
- The single app context is split into small stores outside React (`src/stores/`), read with `useSyncExternalStore`. Whatever needs no screen (what Home shows, what is sent, what the assistant service may receive) is a plain module that Node can load.
- Today's screens keep running through two temporary façades while they are rebuilt one task at a time. So every task ends with a working app and green checks. The last task removes the façades.

**Tech Stack:** Expo SDK 57, React Native 0.86, React Navigation 7 (native-stack, bottom-tabs, elements), expo-haptics, Firebase 12.14 (`firebase/firestore/lite` for sending). Tests: `node --test`, Firebase emulators, Playwright, Maestro on GitHub's Mac runners.

**Spec:** `docs/superpowers/specs/2026-12-29-app-native-redesign-design.md`. Each task names the sections it implements ("Design: …"). Read them with the task; this plan does not repeat them. Its section "What is known about the parts" is required reading for every task that touches navigation, bars, sheets or the keyboard.

## Global Constraints

Paths are relative to `mobile-app/` unless they start with `docs/`, `test/rules/` or `.github/`.

- The website, the assistant service, `firestore.rules`, `firestore.indexes.json` and the staff's tools do not change. `src/web/` is never edited by hand.
- What the phone has stored keeps its names and shape: `topbuilder:checks` (list of `{service}-{stage}-{index}`), `topbuilder:checklist` (one type), `topbuilder:review-drafts:{uid}`, `topbuilder:blocked`, and Firebase's sign-in.
- Documents keep exactly today's fields. All get `source: "app"`, `createdAt` (server time) and, when someone is signed in, `uid`.
  - `inquiries`: `contractorId`, `contractorName`, `name`, `email`, `phone`, `service`, `postal`, `message`, `status: "new"`
  - `contactMessages`: `name`, `email`, `message`
  - `contractorApplications`: `company`, `contactName`, `email`, `phone`, `city`, `service`, `intro`, `status: "new"`
- The first lines of messages to staff stay: "Report a review", "Block notice (sent by the app)", "Account deletion request (sent by the app)".
- Packages: only the five named in Task 2. `react-native-screens` stays at 4.26.x. No installed package changes its version. iOS 16.4 and later. Do not add `UIDesignRequiresCompatibility`.
- `app.json`: version `1.3.0`, `ios.buildNumber` `"12"`, `android.versionCode` stays 2, light, portrait.
- Tests use only the emulators (project `demo-topbuilder`) and the stand-in for the assistant service. Nothing is submitted on the live site, and nobody signs in there.
- No made-up contractor, review or rating where people can see it. Simulator logs and pictures are public: no picture of a screen with a contractor or a review.
- Never open an earlier version of `mobile-app/app-store-metadata.md`, never commit a `.p8` file, never print the key ids in `eas.json`.
- No AI model names or identifiers in code, comments, documents or commits (the session's trailer lines excepted).
- Texts: website texts come from `src/web/content.js` unchanged; the app's own are in `src/app-copy.js` and nowhere else. "Get matched" stays the button's name.
- A module marked **(Node)** imports nothing from React or React Native and uses `.js` in its import paths, so that `node --test` can load it.
- Touch targets are at least 44 points; text contrast at least 4.5 to 1, meaningful marks 3 to 1.
- Style: plain JS, double quotes, two spaces, `StyleSheet.create` at the end, comments that say why.
- One commit per task at least, subject "App: …" in sentence case, ending with the session's two trailer lines. Push only the work branch. No pull request, no merge: both need the owner's word.

## Review Focus

1. **A second press while something opens or sends.** One screen opens, one document is stored. Tested by: Task 2, `the page on top is not opened twice` and the step "a double press opens a page once"; Task 12, `a second press writes nothing`; Task 13, step "Send pressed twice stores one request".
2. **The update over 1.2.0.** Ticks, the list in use, a half-written review, blocked people and the sign-in are still there. Tested by: Task 4, `what 1.2.0 saved is read as it was`; Task 15, step "opens with what 1.2.0 left on the phone".
3. **A slow or failing start.** Someone who is signed in never sees the signed-out Home, and Home never says there is nothing when it only could not load. Tested by: Task 6, `until the sign-in is known` and `what could not be loaded is named`, and the step "a slow start says so".
4. **Names, titles and types that staff typed long, or left out, on the narrowest phone.** They wrap or are replaced; nothing runs off the screen. Tested by: Task 6, `what staff left out is replaced`; Task 10, step "long names fit a phone 320 points wide".
5. **The window of an iPad made narrow or wide while a form is open.** Nothing typed is lost and the main button can still be reached. Tested by: Task 13, step "the window changes its size".

## Names used by every task

**Routes** (`src/nav/routes.js`):

```text
Root            Tabs, Sheet
Tabs            HomeTab  GuidesTab  ChecklistsTab  AskTab  AccountTab
First screens   Home     Guides     Checklists     Ask     Account
In any tab      GuideType {service}  Guide {id}  Checklist {service}  Contractor {uid}  Tour {scene?}
                Requests {requestId?}  Reviews {jobId?}  Profile  Help  How {section?}  ForContractors
                HowWeReview  About  Privacy  Terms
In the sheet    RequestProject  RequestDetails  RequestContact  RequestSent  LogIn  CreateAccount
                WriteReview {jobId}  Contact  Report {review}  ContactSent  Apply  ApplySent
                and Ask, Privacy, Terms
```

**Opening** (`src/nav/open.js`, object `open`). No screen dispatches a navigation action itself.

| Function | Opens |
| --- | --- |
| `request(service = "")`, `requestAt(name)` | The request form at its draft's page; a page of it by name ("Use this request") |
| `logIn()`, `createAccount()`, `contact()`, `report(reviewId)`, `writeReview(jobId)`, `apply()` | That form, in the sheet. The first two do nothing while someone is signed in |
| `guide(id)`, `guideType(service)`, `checklist(service)`, `contractor(uid)`, `tour(scene)`, `requests(requestId)`, `reviews(jobId)`, `profile()`, `help()`, `how(section)`, `forContractors()`, `howWeReview()`, `about()` | That page in the tab the person is in; from the sheet, in the tab beneath |
| `privacy()`, `terms()` | The same, but inside the sheet when it is open |
| `ask()` | The Ask tab; inside the sheet when it is open |
| `tab(tab, page)` | A tab's first screen from the top, with `page` on it if given |
| `website(target)` | What a page name of the website means (`"guide/permit-timeline"`) |
| `back()`, `last(name, params)`, `close()` | In the sheet: one page back; a last page in the form's place; close (resolves when it is gone) |
| `startAgain()` | Closes the sheet, then every tab at its first screen, Account shown |

**State** (`src/stores/`): a store is `{ get(), set(next | (now) => next), subscribe(listener) }`; `useStore(store, select)` reads it in a component. The app's instances are made in `src/stores/index.js`: `account`, `checklists`, `requests`, `messages`, and from Task 12 `forms` and `sends`. Reviews keep their hook and get `useReviews()` and `useReviewDrafts()`.

**For the checks:** every screen's outermost view has `testID="screen-<route name>"`. A test build has `window.__app` with `view()` (tab, stack, sheet: see Task 2) and `renewToken()`.

## Files

| Files | What they are for |
| --- | --- |
| `src/nav/routes.js` (Node), `decide.js` (Node), `open.js`, `navigator.js`, `header.js` | The table of routes, the opening rules, the functions above, the navigators, the bars' options |
| `src/stores/*.js` | State by subject. All but `use-store.js` and `index.js` are (Node) |
| `src/app-copy.js`, `home-view.js`, `opening.js`, `guide-search.js`, `form-checks.js`, `ask.js` (all Node) | The app's texts; what Home shows; when the logo screen goes; the search; checks and documents of the forms; the assistant's conversation |
| `src/assistant-service.js`, `src/test-build.js` (Node), `src/haptics.js` | Calls to the assistant service; whether this is a test build; vibration |
| `src/colors.js` (Node), `src/theme.js`, `src/ui.js`, `src/fields.js`, `src/form.js`, `src/message-bar.js` | Look: colours, type, parts, fields, the sheet's form with its fixed button, the short message |
| `src/screens/` | `home`, `guides`, `checklists`, `ask`, `account`, `profile`, `requests`, `reviews`, `contractor`, `pages`, `tour`, `request`, `auth`, `contact`, `apply`, `write-review` |
| `test/*.test.mjs` | Unit tests, one file for each (Node) module above |
| `test/app-check/` | The browser check: `run.cjs`, `data.cjs`, `page.cjs`, `assistant-stand-in.cjs` and one file per group of steps |
| `test/simulator/` | `run.cjs`, `pictures.mjs`, `flows/*.yaml` |
| `.github/workflows/app-simulators.yml` | Builds the test app and walks through it on simulators |

## Order and commands

Tasks 1 to 6 follow each other. 7, 8 and 9 need 6 and not each other; 10 needs 9; 11 needs 7. 12, 13 and 14 follow each other and need all before them. 15 is last.

Run from the repository's root. `test:app` and `check:app` use the same emulator ports, so never at the same time; the two exports can run beside `test:app`.

| Command | Passes when |
| --- | --- |
| `npm run test:app` | `# fail 0` (90 tests before this work) |
| `(cd mobile-app && npm run export:test)` | "Exported: dist-test" |
| `npm --prefix test/rules run check:app` | "N/N checks passed". `CHECK=home,ask` before it runs those groups only |
| `(cd mobile-app && npx expo export --platform ios --output-dir dist)` | "Exported: dist": the iPhone bundle builds |

"All checks" below means these four. A task's new tests are written first and seen to fail for the reason they are about. After each push that touches the app, the simulator run (Task 1) must pass too; its pictures are looked at, not only its result.

---

### Task 1: A simulator run with today's app

Proves the only way to see the app on a real iPhone system before anything depends on it.

**Design:** Version, store and documents; Testing, level 3; Calls 13 and 14.

**Files:**
- Create: `.github/workflows/app-simulators.yml`, `test/simulator/run.cjs`, `test/simulator/pictures.mjs`, `test/simulator/flows/open.yaml`, `test/app-check/data.cjs`, `test/app-check/assistant-stand-in.cjs`, `src/test-build.js`, `src/assistant-service.js`, `test/assistant-service.test.mjs`
- Modify: `app.json`, `eas.json`, `.gitignore`, `src/firebase.js`, `src/screens/assistant.js`, `test/app-reviews.check.cjs`

**Interfaces, produces:**
- `src/test-build.js`: `emulatorHost` (`process.env.EXPO_PUBLIC_FIREBASE_EMULATOR || ""`, read in this file only; `firebase.js` uses it). In a test build the version line on Account ends with "(test)".
- `src/assistant-service.js`: `serviceAddress(host)`, `restFor(code)` in ms, `class Problem { code, written }`, `callService(path, body, { patience, onText, register })`. Moved from `screens/assistant.js` unchanged but for the address.
- `test/app-check/data.cjs`: what `app-reviews.check.cjs` has in its data and emulator parts today: `people`, `jobPlan`, `texts`, `drafts`, `titleOf`, `completedOf`, `deadlineOf`, `createPerson(person)`, `seed(uids, plan)`, `stored(collection, id)`, `all(collection)`, `at(ms)`, and the constants. `seed` writes a contractor and the jobs and reviews of `plan` for the accounts given, so that from Task 2 on each group has its own.
- `test/app-check/assistant-stand-in.cjs`: `startStandIn({ port = 8790 })` → `{ received: [{ path, body }], next(path, answer), close() }`. `/chat` answers as the service does: a stream of `data:` lines and the header `x-assistant-sources`; `/draft` answers with JSON. `answer` is `{ text, sources }`, `{ draft }`, `{ status, error }`, `"hold"` (until released) or `"cut"` (stops after a third). Any origin may call it.

- [ ] **Step 1: Move the test data** into `data.cjs`; the check requires it. Run the four commands. Expected: 90 tests, `13/13 checks passed`, as before.
- [ ] **Step 2: Write the failing tests** in `test/assistant-service.test.mjs`:

```js
test("a test build asks the stand-in, any other build the real service", () => {
  assert.equal(serviceAddress(""), ASSISTANT_SERVICE);
  assert.equal(serviceAddress("127.0.0.1"), "http://127.0.0.1:8790");
});
test("how long the service is left alone after a failure", () => {
  assert.deepEqual(["quota", "rate_limited", "network"].map(restFor), [1800000, 60000, 45000]);
});
test("the stand-in records what it is sent and streams its answer", async () => { /* fetch /chat: received[0] is { path: "/chat", body }, the text arrives in more than one piece */ });
```

- [ ] **Step 3: Run** `npm run test:app`. Expected: the new file fails, "Cannot find module".
- [ ] **Step 4: Implement** both modules and the stand-in; the assistant's screen uses the module. `callService` keeps its headers and time limits.
- [ ] **Step 5: Version and build settings.** `app.json` as in Global Constraints. `eas.json`: `cli.appVersionSource` `"local"`, `production.autoIncrement` removed. `.gitignore`: `/ios`, `/android`. Run `(cd mobile-app && npx expo config --type public | grep -E "version|buildNumber")`. Expected: 1.3.0 and 12.
- [ ] **Step 6: The workflow.**
  - Runs on pushes to `claude/upbeat-franklin-bfhcni` that touch `mobile-app/**` or the file itself, and by hand. `permissions: contents: read`, a concurrency group that cancels the run before, actions pinned by commit with `persist-credentials: false` as in the two existing workflows, no secrets, no pull-request trigger.
  - Job `build`, `macos-26` (Xcode 26.6): `npm ci`, `npx expo prebuild --platform ios`, a Release build for the simulator (arm64, `CODE_SIGNING_ALLOWED=NO`) with `EXPO_PUBLIC_FIREBASE_EMULATOR=127.0.0.1`. Keeps the `.app` as an artifact for one day.
  - Job `walk`, after it, four at a time, `fail-fast: false`: `small-18` (`macos-15`, iOS 18.6, iPhone SE 3rd generation), `iphone-26` (`macos-26`, iOS 26.5), `iphone-27` (`xcode-27`, iOS 27.0), `ipad-26` (`macos-26`, iOS 26.5, an 11-inch iPad). It installs `mobile-app` and `test/rules`, starts the emulators with `firebase emulators:exec`, which runs `test/simulator/run.cjs --name <name> --os <version> --device <type>`.
  - Before the app starts, the job points `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `assistant.topbuilderhome.com` and `topbuilderhome.com` at 127.0.0.1 in `/etc/hosts`. So a build that lost its setting reaches nothing real.
  - `run.cjs` seeds the data (`data.cjs`), starts the stand-in, boots a new simulator of that type, installs the app, runs every flow with Maestro 2.14.0 (release `cli-2.14.0`, checked against its published SHA-256; `MAESTRO_CLI_NO_ANALYTICS=1`; Java 21), prints one PASS or FAIL line per flow and exits with 1 on any FAIL. A flow whose name starts with `private-` takes no picture, and what Maestro saves of it by itself is deleted before anything is kept.
  - Pictures: artifact `pictures-<name>` for seven days. In case artifacts cannot be downloaded from this environment, `run.cjs` also prints each picture as a JPEG at most 900 pixels high, base64 between `-----BEGIN PICTURE <name>-----` and `-----END PICTURE-----`; `pictures.mjs <log> <folder>` turns a job's log back into files.
- [ ] **Step 7: The first flow**, `open.yaml`: start with an empty app, wait for Home, picture `home`; Account, read "(test)" at the end of the version line before anything is typed, Log in, type the test homeowner's email and password, wait for the name.
- [ ] **Step 8: Push, wait for the run, get the pictures and look at them.** Read runs with `gh api "repos/alex-xi-chen/topbuilder/actions/runs?branch=claude/upbeat-franklin-bfhcni&per_page=3"`, jobs and logs below it. Expected: four green jobs and four pictures of today's Home. If Maestro's typing is not reliable on one of the systems after two attempts to fix the flow, replace Maestro there with a small XCUITest target that reads the same steps, and say so in the commit.
- [ ] **Step 9: Commit** "App: Version 1.3.0 and a run on iPhone simulators".

### Task 2: Native navigation beneath today's screens

**Design:** Structure, with all rules for moving around but 8 and 9 (Task 10); What is known about the parts.

**Files:**
- Create: `src/nav/routes.js`, `decide.js`, `open.js`, `navigator.js`, `header.js`, `old-names.js` (temporary); `test/routes.test.mjs`, `test/decide.test.mjs`; `test/app-check/run.cjs`, `page.cjs`, `reviews.cjs`, `navigation.cjs`
- Modify: `App.js`, `src/ui.js` (`Screen`), `src/app-context.js`, `package.json`, `package-lock.json`, `app.json`, `test/rules/package.json`, today's screens only where they read `route`/`params` or scroll to 0
- Delete: `test/app-reviews.check.cjs` (its 13 steps move to `test/app-check/reviews.cjs`)

**Interfaces, produces:**
- `routes.js`: `tabs` (`[{ tab, first, label, icon, iconOn, symbol }]` in the order Home, Guides, Checklists, Ask, Account), `pages`, `sheetPages`, `inBoth` (`["Ask", "Privacy", "Terms"]`), `requestPages`, `titles` (the fixed titles of the design's "Words"), `fromWebsite(target)` → `[name of an open function, ...arguments]` or `null`.
- `decide.js`: `viewOf(rootState)` → `{ tab, stack: [{ name, params }], sheet: null | [{ name, params }] }`; `decide(view, target)` → an action. Targets: `{ page }`, `{ sheet: [page, …] }` (the last one is shown), `{ ask: true }`, `{ tab, page? }`. Actions: `{ do: "nothing" }`, `{ do: "push", page }`, `{ do: "openSheet", pages }`, `{ do: "pushInSheet", page }`, `{ do: "backInSheet", name }`, `{ do: "replaceInSheet", page }`, `{ do: "leaveSheet", page }`, `{ do: "showTab", tab, page? }`.
- `open.js`: `navigationRef`, `open` (table above; `request`, `requestAt`, `last` and `report` open what exists today until Tasks 13 and 14).
- `navigator.js`: `<Navigator onReady />`.
- `Screen` in `ui.js`: gives its `scrollRef` the scroll view's methods and `scrollToTop({ animated })`, which goes to the offset seen at rest and not to 0 (large titles rest above 0); sets the `testID`; `contentInsetAdjustmentBehavior="automatic"`. Pressing the open tab again uses `scrollToTop`.

- [ ] **Step 1: Install.** `cd mobile-app && npx expo install @react-navigation/native @react-navigation/native-stack @react-navigation/bottom-tabs @react-navigation/elements expo-haptics`. Then compare the lock file with the one before: only additions; `react-native-screens` 4.26.x; `expo-modules-core` at least 57.0.24, `expo-modules-jsi` 57.1.3, `expo-build-properties` 57.0.20.
- [ ] **Step 2: Write the failing tests.** `decide.test.mjs`, one test for each line (`page = (name, params) => ({ name, params })`):

```js
const guide = page("Guide", { id: "permit-timeline" });
const home = { tab: "HomeTab", stack: [page("Home")], sheet: null };
const on = (...pages) => ({ ...home, stack: [page("Home"), ...pages] });
const sheet = (...pages) => ({ ...home, sheet: pages });
// name, where the person is, what is asked for, what happens
["a page opens in the tab one is in", home, { page: guide }, { do: "push", page: guide }],
["the page on top is not opened twice", on(guide), { page: guide }, { do: "nothing" }],
["a page open further back opens again on top", on(guide, page("Help")), { page: guide }, { do: "push", page: guide }],
["a form opens the sheet, the pages before it behind it", home, { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "openSheet", pages: [page("RequestProject"), page("RequestDetails")] }],
["the form on top is not opened twice", sheet(page("Contact")), { sheet: [page("Contact")] }, { do: "nothing" }],
["from a form, another form opens inside the sheet", sheet(page("RequestContact")), { sheet: [page("LogIn")] }, { do: "pushInSheet", page: page("LogIn") }],
["a form already in the sheet is gone back to", sheet(page("Contact"), page("Privacy")), { sheet: [page("Contact")] }, { do: "backInSheet", name: "Contact" }],
["the next page of the request opens on the one before", sheet(page("RequestProject")), { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "pushInSheet", page: page("RequestDetails") }],
["Get matched in the request's own assistant goes back to the form", sheet(page("RequestProject"), page("RequestDetails"), page("Ask")), { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "backInSheet", name: "RequestDetails" }],
["Use this request on page 1 puts Details in the assistant's place", sheet(page("RequestProject"), page("Ask")), { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "backInSheet", name: "RequestDetails" }],
["Log in and Create your account replace each other", sheet(page("RequestContact"), page("LogIn")), { sheet: [page("CreateAccount")] }, { do: "replaceInSheet", page: page("CreateAccount") }],
["the Terms open inside the sheet", sheet(page("LogIn")), { page: page("Terms") }, { do: "pushInSheet", page: page("Terms") }],
["a guide closes the sheet and opens beneath it", sheet(page("RequestSent")), { page: guide }, { do: "leaveSheet", page: guide }],
["Ask is its tab", home, { ask: true }, { do: "showTab", tab: "AskTab" }],
["Ask opens inside the sheet", sheet(page("RequestDetails")), { ask: true }, { do: "pushInSheet", page: page("Ask") }],
["a tab's first screen, also of the tab one is in", home, { tab: "HomeTab" }, { do: "showTab", tab: "HomeTab" }],
["a tab with one page on it", sheet(page("RequestSent")), { tab: "ChecklistsTab", page: page("Checklist", { service: "kitchen" }) }, { do: "showTab", tab: "ChecklistsTab", page: page("Checklist", { service: "kitchen" }) }],
```

  Also: `no parameters and empty parameters are the same page`; `viewOf reads the open tab's stack`; `viewOf reads a sheet that was just opened from its parameters` (its own state does not exist until it is drawn).

  `routes.test.mjs`: `every page name in the website's shared texts opens something` sends each target of `copy.how.steps`, each link the assistant's engine can build (all 36 guides, all six types, the sections `plan`, `match`, `compare`, `hire`, `reviews`) through `fromWebsite`; `examples`: `"guides"` → `["tab", "GuidesTab"]`, `"match/kitchen"` → `["request", "kitchen"]`, `"match/"` → `["request", ""]`, `"checklist/bathroom"` → `["checklist", "bathroom"]`, `"review"` → `["howWeReview"]`, `"pros"` → `["forContractors"]`, `"how/reviews"` → `["how", "reviews"]`; `an unknown page, guide or type opens nothing`: `"garage"`, `"guide/nope"`, `"checklist/garage"` → `null`; `no tab has the name of its first screen`.
- [ ] **Step 3: Run** `npm run test:app`. Expected: the two new files fail, "Cannot find module".
- [ ] **Step 4: Implement `routes.js` and `decide.js`.** Run again. Expected: `# fail 0`.
- [ ] **Step 5: Implement `navigator.js`, `header.js` and `open.js`.** These dispatches are proven in a trial of the web build (all but `replaceInSheet`) and are to be used as they are:

```js
const root = () => navigationRef.getRootState();
const sheetRoute = () => root()?.routes.find((route) => route.name === "Sheet") || null;
const tabsRoute = () => root()?.routes.find((route) => route.name === "Tabs");
push        StackActions.push(name, params)
openSheet   StackActions.push("Sheet", { state: { routes: pages } })
pushInSheet { ...StackActions.push(name, params), target: sheetRoute().state?.key }
backInSheet { ...StackActions.popTo(name), target: sheetRoute().state.key }        // replaces the page on top if `name` is not in the sheet
replaceInSheet { ...StackActions.replace(name, params), target: sheetRoute().state.key }
closeSheet  { ...StackActions.popTo("Tabs"), target: root().key }
leaveSheet  { ...StackActions.popTo("Tabs", { screen: tabBeneath, params: { screen: name, params, initial: false } }), target: root().key }
showTab     { ...StackActions.popTo("Tabs", { screen: tab, params: { state: { index: routes.length - 1, routes } } }), target: root().key }   // routes: its first screen and `page`; also without a sheet
last        { ...CommonActions.reset({ index: 0, routes: [{ name, params }] }), target: sheetRoute().state.key }
startAgain  { ...CommonActions.reset({ index: 4, routes: tabs.map(({ tab }) => ({ name: tab })) }), target: tabsRoute().state.key }            // keeps the Tabs screen's key: no slide
```

  - `close()` resolves on the sheet's `transitionEnd` with `closing`, after 700 ms at the latest, and at once in the web build, which has no such event.
  - In a test build or during development, opening a route that the target stack does not have (`state.routeNames`) throws; in a release it is written to the console. React Navigation itself says nothing.
  - Root: `Tabs` without a header; `Sheet` with `presentation: "modal"`. Tabs: `headerShown: false`, `tabBarAccessibilityLabel` ("Account, 2 reviews to write"), `tabBarBadge`, `tabBarButtonTestID`. The navigation theme has `dark`, `colors` and `fonts` (`regular`, `medium`, `bold`, `heavy`).
  - Large titles (`headerLargeTitleEnabled`) on Home, Guides, Checklists and Account only, with the options for iOS 26 and for earlier systems from the design. "Close" is an iOS bar button (`unstable_headerRightItems`) and, for the web build, `headerRight`; in the web build the sheet's first page also has `headerLeft: () => null`, or a back link to the tabs shows.
  - `app.json`: `UIViewControllerBasedStatusBarAppearance` true; the `StatusBar` component stays on Android only.
  - The 3D tour gets `fullScreenGestureEnabled: false`. Android's Back button keeps the library's own order, which is today's.
- [ ] **Step 6: The façade.** `old-names.js` gives `useApp().nav` today's functions: `push`, `replace`, `back`, `backTo`, `setParams`, `openTab`. The old names map to routes: guide, contractor, how, help, tour, about, privacy, terms as they are; `pros` ForContractors, `review` HowWeReview, `assistant` `open.ask()`; `login`, `register`, `writeReview`, `contact` in the sheet; `openTab("match")` the sheet with RequestProject, which holds the whole of today's MatchScreen; the other tabs `open.tab`, whose third argument gives the first screen today's parameters until Task 10. `back` on the sheet's first page closes it. The assistant's old screen reads its conversation again when it comes into view, because it now lives in the tab and in the sheet. Old screens in the sheet are wrapped in a `KeyboardAvoidingView` until Task 14. The hand-written header, stacks and tab bar leave `App.js`.
- [ ] **Step 7: Rewrite the check's helpers and move the 13 steps.** `run.cjs` serves `dist-test`, starts the stand-in and one browser, and runs the groups, three at a time, each with its own context, people and network switches, so that one group's lost connection is not another's. `page.cjs` has `shown(name)`: `[data-testid="screen-<name>"]:not([aria-hidden="true"] *)`, because screens beneath stay in the page and plain text searches find them; and `measure()`, which reads the bar's bottom, the tab bar's top and the fixed button's top from the page instead of assuming 60 points. The 13 steps prove the same things as before; where they left a form by "Back" they now use "Close".
- [ ] **Step 8: Write the group `navigation`:** "each tab opens its first screen"; "a page opens in the tab one is in, Back returns"; "a double press opens a page once" (two presses in the same moment, on a guide and on Log in); "a link to a tab's first screen shows it from the top, with nothing on it"; "a form opens in the sheet, the Terms inside it, and what was typed stays"; "a guide from the sheet opens in the tab beneath"; "tabs keep their scroll position and their page"; "the open tab pressed again: its first screen, then its top".
- [ ] **Step 9: All checks.** Expected: `21/21 checks passed`. Add the flow `navigation.yaml` (open a guide, swipe back from the left edge, open and swipe down the request sheet, scroll Guides until the large title is small) and push. Expected: green on all four, titles shrink, the swipe goes back.
- [ ] **Step 10: Commit** "App: Native tabs, stacks and one sheet".

### Task 3: Tab bar, bars and Xcode, decided on real iPhone systems

**Design:** The tab bar (end of Approaches); Which Xcode; Left to the builder, second point; Calls 12 and 13.

**Files:**
- Create, temporary: `src/nav/trial.js`, `test/simulator/flows/trial-bars.yaml`, `trial-tabs.yaml`
- Modify: `src/nav/navigator.js`, `src/nav/header.js`, `eas.json`, `.github/workflows/app-simulators.yml`, `docs/superpowers/specs/2026-12-29-app-native-redesign-design.md` (new last section "Decided on the simulators")

**Interfaces, produces:** the final tab bar and bar options in `navigator.js` and `header.js`. Later tasks use them without asking.

- [ ] **Step 1: One build, all variants.** `trial.js` reads iOS launch arguments with React Native's `Settings`, in a test build only: `TryTabs` `native` (`@react-navigation/bottom-tabs/unstable`) or `plain`; `TryBars` `solid` (page colour) or `clear` (as iOS draws them). Maestro passes them with `launchApp.arguments`.
- [ ] **Step 2: Build with both Xcodes** (`macos-26` with 26.6, `xcode-27` with 27.1) and walk every variant on iOS 18.6, 26.5 and 27.0 and on the iPad, with a picture at each point below.
- [ ] **Step 3: Look at the pictures and fill in the table** in the design's new section, one line per point and system:
  - Tabs, native only if all hold without workarounds: the badge shows and is part of the tab's name in the accessibility tree; the open tab pressed again goes to its first screen, then to its top; each tab keeps its place; the last row of Account and the assistant's input are not covered; a sheet opened and closed leaves it as it was.
  - Bars: the title can be read at the top, half way and at the end; nothing shows through it; no page starts beneath it.
  - iOS 27: does text show behind the small title of a screen with a large one; does a large title vanish when a swipe back begins; with which Xcode.
  - The clock above an open sheet can be read.
- [ ] **Step 4: Decide.** Keep one variant of each, remove `trial.js`, both flows and the second build. `eas.json`, `build.production.ios.image`: `macos-tahoe-26.6-xcode-27.1` if the iOS 27 faults show with 26.6, else `macos-tahoe-26.5-xcode-26.6`; the workflow builds with the same Xcode. If the plain tab bar stays, the owner is told so with the pictures of Task 6.
- [ ] **Step 5: All checks and a simulator run.** Expected: green, and `grep -rn "TryTabs\|TryBars" mobile-app` finds nothing.
- [ ] **Step 6: Commit** "App: Tab bar, bars and Xcode chosen on simulators".

### Task 4: Account, checklists, requests and messages as stores

**Design:** State and data; Checklists, "The list in use" and the paragraph after it; rules 8 and 9 (which change of account is which).

**Files:**
- Create: `src/stores/store.js`, `use-store.js`, `account.js`, `checklists.js`, `requests.js`, `messages.js`, `index.js`, `src/format.js` (Node), `test/stores.test.mjs`, `test/requests.test.mjs`
- Modify: `App.js`, `src/app-context.js`, `src/reviews-store.js`, `src/screens/shared.js`, `src/review-parts.js`

**Interfaces, produces:**
- `format.js`: `checkId`, `serviceLabel`, `formatDate`, `formatMonth`, `isEmail`, `needAttention` (moved from `shared.js`, which passes them on until Task 15) and `plain` (from `review-parts.js`).
- `createAccount({ watch, loadProfile })` → `{ store: { ready, user, uid, version, profile }, start(), refresh(), setProfile(profile), leave(action), onChange(listener) }`. `leave` runs a log-out or a deletion the person asked for. `listener` gets one of `"signedIn"`, `"left"`, `"ended"`, `"switched"`.
- `createChecklists({ read, write })` → `{ store: { ready, saved, checks }, load(), toggle(service, id), clear(service) }`, and `progress(checks, service)` → `{ done, total }`, `nextItem(checks, service)` → text or `null`, `listInUse({ saved, checks })` → type or `""`.
- `createRequests({ load, now, tell })` → `{ store: { uid, status, items, loadedAt }, signedIn(uid), pull(), again(), seen(), arrived() }`; status `idle`, `loading`, `ready`, `failed`; `STALE_AFTER = 30000`. `pull({ tell = true })` resolves to whether it loaded and tells of a failure, `again` shows that it loads, `seen` is called when a screen that shows requests comes into view and when the app returns to the foreground.
- `createMessages({ announce })` → `{ store: { text, id }, say(text) }`: shown for `Math.min(7000, 2200 + text.length * 35)` ms, announced once.
- `reviews-store.js`: the value also has `sending` (job ids on their way) and `now` (changes when a job moves to another group); `reloadReviews` resolves to whether it loaded. Two contexts, `useReviews()` and `useReviewDrafts()`.

- [ ] **Step 1: Write the failing tests.** `stores.test.mjs`:

```js
test("what 1.2.0 saved is read as it was", …)            // checks ["kitchen-0-0", "kitchen-1-2", "bathroom-0-1"], list "bathroom": the same ticks, listInUse "bathroom", nothing written by reading
test("without a saved choice the list with the most ticks is in use", …)   // the same ticks, list "": "kitchen"; no ticks at all: ""
test("ticks made before the saved ones are read are added to them", …)     // toggle("home", "home-0-0") before load() ends: afterwards all four are ticked and written once
test("a tick chooses the list in use, looking and clearing do not", …)
test("progress and the next item", …)                    // {kitchen-0-0}: { done: 1, total: 18 }, checklists.kitchen.stages[0][1]; all ticked: null
test("a log-out the person asked for is left, any other end is ended", …)
test("after an end by itself the same account is signedIn, another is switched", …)
test("one account straight after another is switched", …)
test("a profile that comes for an account no longer signed in is dropped", …)
test("refresh tells of a change in the same user object", …)               // version goes up by one
test("a second message replaces the first and stays its own time", …)
```

  `requests.test.mjs`:

```js
test("nobody signed in: idle, and nothing is loaded", …)
test("loads at sign-in", …)                              // loading, then ready with the items
test("seen loads again after 30 seconds, not before", …) // at 29999: no call; at 30001: one, the list stays meanwhile
test("seen after a failure tries again, and says failed until it has come", …)
test("a pull that fails keeps the list and says so once", …)   // tell called once with copy.account.messagesFailed
test("a quiet failure keeps the list and says nothing", …)
test("the newest load wins", …)
test("an answer for another account is dropped", …)
```

- [ ] **Step 2: Run** `npm run test:app`. Expected: both files fail, "Cannot find module".
- [ ] **Step 3: Implement** the stores. Run again. Expected: `# fail 0`.
- [ ] **Step 4: Put the app on them.** `index.js` makes the instances (`readJson`/`writeJson`, `loadInquiries`, `onAuthStateChanged`, `loadUserProfile`). `useApp()` becomes the second façade: today's value, put together from the stores, the reviews' contexts and the forms' state that `App.js` still holds. `seen()` runs on the screens' focus and on return to the foreground (`foreground.js`).
- [ ] **Step 5: All checks.** Expected: 21 steps pass unchanged.
- [ ] **Step 6: Commit** "App: State split into small stores".

### Task 5: The look

**Design:** Look; Messages, questions and vibration; Accessibility; Words.

**Files:**
- Create: `src/colors.js`, `src/fields.js`, `src/message-bar.js`, `src/haptics.js`, `src/app-copy.js`, `test/look.test.mjs`, `test/app-copy.test.mjs`
- Modify: `src/theme.js`, `src/ui.js`, `src/review-parts.js`, `src/help-answers.js`, `test/help-answers.test.mjs`, `src/nav/navigator.js`, `src/nav/header.js`, `App.js`, `test/app-check/navigation.cjs`

**Interfaces, produces:**
- `colors.js`: today's colours and `link: "#8a5200"`. `theme.js` passes them on; `type` gets the design's sizes: `pageTitle` (Archivo Bold 28), `heading` (system 20 semibold), `row` and `body` 17, `second` 15, `small` 13. The system font is the absence of `fontFamily`. In the bars: large title Archivo Display 34, small title system 17 semibold.
- `ui.js`: `Group({ title, action: [label, onPress], note, children })`; `Row({ title, detail, value, left, badge, onPress, opens = true, danger, label })` (`opens: false` has no chevron: Contact us, Log out); `Tiles`, `Tile({ service, detail, onPress })`; `Heading`, `PageTitle`, `SmallPrint`; `Screen` keeps its 760 points at most unless it is `wide` (Home, Guides, Checklists, Account); `Button`, `LinkText`, `Progress`, `Notice` keep their props and get the new look; `ask()` stays.
- `fields.js`: `Field` (its props as today), `ChoiceRows({ label, options, value, onChange, error })` (a radio group), `CheckRow({ checked, onToggle, children })` (a checkbox).
- `message-bar.js`: `MessageBar({ place })`, `"tabs"` or `"sheet"`; only the one in front draws. `haptics.js`: `tick()`, `success()`, which never reject.
- `app-copy.js`: `texts`, by screen. Every text of the app's own that the design fixes goes in here as it stands there.

- [ ] **Step 1: Write the failing tests.** `look.test.mjs`: `every text can be read on what it stands on` works out the contrast of `ink`, `ink2`, `ink3`, `link`, `danger`, `ok` on `paper` and `sheet`, `ink` on `brand`, `brandDeep` and `sheet2`, `paper` on `ink`: at least 4.5; `marks can be seen`: `field` on `paper` and `sheet`: at least 3. `app-copy.test.mjs`: `no text is empty, speaks of a page or of the bottom right`; `the titles are the design's`. `help-answers.test.mjs`: the assistant's answer now matches `/Open the Ask tab\./`.
- [ ] **Step 2: Run** `npm run test:app`. Expected: three files fail.
- [ ] **Step 3: Implement.** A colour that misses its number is made darker by the smallest step that reaches it, and the design's table is corrected with it. The old parts (`Card`, `Chip`, `Tabs`, `PageHead`, …) stay for the old screens.
- [ ] **Step 4: Questions and messages.** `Clear ticks` and `Log out` ask through `ask()`; the check answers them as the dialog the web build draws. A step for `navigation`: "a message stands at the top, also over a sheet, and lets a press through".
- [ ] **Step 5: All checks**, and look at `test/shots/` for cut-off texts: today's screens now have the new type. The simulator flow `navigation.yaml` also takes `message-over-sheet`. Expected: green; the message is above the sheet.
- [ ] **Step 6: Commit** "App: iPhone type, grouped rows and flat buttons".

### Task 6: Home

**Design:** Home, all of it; Loading and failing; Opening the app; Calls 1, 4, 5, 6.

**Files:**
- Create: `src/home-view.js`, `src/opening.js`, `test/home-view.test.mjs`, `test/opening.test.mjs`, `test/app-check/home.cjs`, `test/simulator/flows/home.yaml`
- Modify: `src/screens/home.js` (rewritten), `src/screens/tour.js` (`TourCard`), `App.js`, `src/app-copy.js`, `test/app-check/data.cjs`

**Interfaces:**
- Consumes: `listInUse`, `progress`, `nextItem`, the requests store, `useReviews()` with `sending` and `now`, `open`.
- Produces: `homeView({ now, account: { ready, uid }, requests: { status, items }, reviews: { status, items, stored, sending }, unsent, lists: { saved, checks }, request: { started, service, step }, send })` → `{ account, drawing, todo, todoMore, problem, block, requests, checklist, guides }`, with finished texts. `unsent`: jobs whose review may not have arrived. `send`: `""`, `"sending"`, `"failed"`, `"unconfirmed"` or `"sent"`; `""` until Task 13. `request` comes from today's form until Task 13.
- Produces: `canOpen({ fonts, ticks, account, uid, reviews, waited })` → boolean.

- [ ] **Step 1: Write the failing tests.** `home-view.test.mjs`, each on the whole result or the part named:

```js
test("someone new", …)   // { account: "out", drawing: true, todo: [], todoMore: 0, problem: "", requests: null, checklist: null,
                         //   block: { title: "Get matched", detail: "Tell us about your project. When we have a contractor who fits, we introduce you. It is free." },
                         //   guides: ["contractor-estimates", "whole-home-budget", "permit-timeline"] }
test("a list in use brings its guides and takes the drawing away", …)   // 5 kitchen ticks: { service: "kitchen", done: 5, total: 18, next }, guides ["kitchen-layout", "kitchen-island-size", "kitchen-storage"]
test("a request that was started continues", …)       // "Continue your request", "Kitchen remodel · step 2 of 3"; without a type "Step 1 of 3"; no drawing
test("what sending does stands in the block", …)      // "Sending your request…"; "Request sent"; failed and unconfirmed: "Your request was not sent. Open it to try again."
test("reviews to write: nearest deadline first, three at most", …)      // five: three rows, todoMore 5; row { jobId, title: "Review Test Contractor Co.", detail: "Kitchen cabinets (test) · until Jan 10, 2027" }
test("a review on its way, and one that may not have arrived", …)       // "Sending…"; "It may not have reached us. Check it and send it again by Jan 10, 2027."
test("the two latest requests", …)                    // { id, title: "Kitchen remodel", detail: "Sent Dec 23, 2026", status: "Replied" }; none sent: null; first load: "loading"
test("what could not be loaded is named", …)          // "requests", "reviews", "both"; the lists that did not come are null or empty, never "none"
test("until the sign-in is known", …)                 // account "loading": no drawing, no sentence, no to-dos, no problem
test("what staff left out is replaced", …)            // "Review the contractor", "Review the client", no title: "Until Jan 10, 2027"; unknown type: "Match request"; no date: ""; unknown status: "Sent"
```

  `opening.test.mjs`: `the app opens when everything is known, or a second after the fonts` (fonts missing: false at any time; signed in and reviews `loading`: false at 999, true at 1000; reviews `error`: true).
- [ ] **Step 2: Run.** Expected: both files fail, "Cannot find module".
- [ ] **Step 3: Implement both modules, then the screen.** On focus Home calls `requests.seen()` and, after a failed load only, `reloadReviews({ quiet: true })`. A pull reloads both without their own messages; if one or both fail it says "Not refreshed. Check your connection and try again." once. The drawing loses its labels and is hidden from VoiceOver.
- [ ] **Step 4: Write the group `home`:** "someone new: sentence, drawing, block, three guides, tour card, at most two screens long"; "the list in use, its next item and the way to it"; "signed in: to-dos, block, requests, checklist, in that order"; "a slow start says so" (the sign-in's request is held: "Loading your account…", no sentence); "requests that could not be loaded are named, and Try again brings them"; "a request row opens Your requests, See all opens the list". `data.cjs` gets a homeowner with two requests and no jobs, for pictures that show no contractor.
- [ ] **Step 5: All checks and a simulator run** with `home.yaml`: pictures `home-new`, `home-list`, `home-signed-in`. Expected: green; "Your renovation" fits the small iPhone; the title shrinks.
- [ ] **Step 6: Commit** "App: Home shows the person's own renovation".
- [ ] **Step 7: Send the pictures to the owner** with two sentences (what they show, that the work goes on). Go on without waiting; a wish that comes back is worked into the next task.

### Task 7: Guides

**Design:** Guides; "Search in the bar" in What is known.

**Files:**
- Create: `src/guide-search.js`, `test/guide-search.test.mjs`, `test/app-check/guides.cjs`, `test/simulator/flows/guides.yaml`
- Modify: `src/screens/guides.js` (rewritten: `GuidesScreen`, `GuideTypeScreen`, `GuideScreen`), `src/nav/header.js`, `src/nav/navigator.js`, `src/app-copy.js`

**Interfaces, produces:** `searchGuides(query)` → guides, `countText(found)` → "4 of 36 guides", `startHere` (the three general ids, also used by `home-view.js`), `guidesOf(service)`; in `header.js`: `searchOptions({ placeholder, onChange })` (Help uses it in Task 11) and `useTitleOnceGone(title)` → `onLayout` for the page's title (contractor profiles use it in Task 11).

- [ ] **Step 1: Write the failing test** `the same guides as 1.2.0 for the same words`: before moving `matchingGuides`, note what it finds for "permit", "permit basement", "KITCHEN cost", "curbless", "waterproofing", "restaurant", "  ", "zzz"; the test holds `searchGuides` to those ids in that order. And `countText`: "4 of 36 guides", "0 of 36 guides", "1 of 36 guides".
- [ ] **Step 2: Run**, see it fail, implement, run again. Expected: `# fail 0`.
- [ ] **Step 3: The three screens.** While something is typed, the results replace the page; the count is announced 500 ms after the last letter; the search is state of the screen, so a link that opens Guides anew has none; the Search key and dragging the results close the keyboard. A guide's next steps: "Get matched" with the type, the type's checklist, its other guides (`open.guide`, no more replacing).
- [ ] **Step 4: Write the group `guides`:** "three to start with, six types with their number"; "a type's guides and the way to its checklist"; "search: all words count, nothing found, Clear search"; "an old search is gone when a link opens Guides"; "a guide's title moves into the bar, another guide slides in, Back returns to the first"; "Get matched from a guide has its type chosen".
- [ ] **Step 5: All checks and a simulator run** with `guides.yaml`: search opened, "curbless" typed, results dragged, a guide opened and scrolled. If the phone changes "curbless" while it is typed, `searchGuides` gives the guides with the most of the words when none has them all, with a test for it.
- [ ] **Step 6: Commit** "App: Guides by type with search in the bar".

### Task 8: Checklists

**Design:** Checklists.

**Files:**
- Create: `test/app-check/checklists.cjs`, `test/simulator/flows/checklists.yaml`
- Modify: `src/screens/checklists.js` (rewritten: `ChecklistsScreen`, `ChecklistScreen`), `src/nav/navigator.js`, `src/app-copy.js`

- [ ] **Step 1: Write the group `checklists`** first and see it fail on today's screen: "six lists with their progress" ("Not started", "5 of 18 done", "All 18 done"); "a press anywhere on a row ticks it, and its group, the list and Home count it"; "looking at a list does not change the one in use"; "Clear ticks asks, clears this list only, and is off while nothing is ticked"; "the text that is shared is 1.2.0's" (`navigator.share` is replaced in the page and what it gets is compared: title, "[x]" and "[ ]" lines, "From the TopBuilder checklists: https://topbuilderhome.com/#checklists/kitchen").
- [ ] **Step 2: Implement** the two screens: rows and boxes from Task 5, `tick()` on every tick, the share button in the bar as an iOS bar button whose options never change.
- [ ] **Step 3: All checks and a simulator run** with `checklists.yaml` (tick three rows, back, picture). Expected: green.
- [ ] **Step 4: Commit** "App: Each checklist on a screen of its own".

### Task 9: Ask

**Design:** Ask, all but "Use this request" (Task 13); Call 11.

**Files:**
- Create: `src/ask.js`, `test/ask.test.mjs`, `test/app-check/ask.cjs`, `test/simulator/flows/ask.yaml`, `src/screens/ask.js`
- Modify: `src/stores/index.js`, `src/nav/navigator.js`, `src/app-copy.js`
- Delete: `src/screens/assistant.js`

**Interfaces, produces:** `createAsk({ chat, draft, now, later })` → `{ store: { messages, busy, writing, input }, say(text, choice), choose(name, value), setInput(text), filledIn(), clear() }`. `filledIn()` ends the guided request and says that the form is filled in (used in Task 13). `chat(messages, { onText, register })` → `{ written, sources }`, `draft(messages, { register })` → what the service found; both throw `Problem`. The logic of today's screen (`answerWithModel`, `draftWithModel`, `finish`, the rests) moves in unchanged but for the rules below. `src/stores/index.js` makes the one instance, `ask`.

- What may be sent: while one of the request's questions is open, only a text that matches `/[?？]\s*$/`. Everything else said then is `local`, so `conversationFor` never sends it later either.
- `/chat` gets `{ messages }` and nothing more.
- `clear()` cancels what is on its way and starts the conversation again. Leaving the screen cancels nothing.
- The website's note is drawn above the list and is not a message: `conversationFor` leaves out only the message at index 0, the greeting.

- [ ] **Step 1: Write the failing tests**, with a fake service that records its calls:

```js
test("a question is sent with the conversation and nothing else", …)        // Object.keys(body) is ["messages"], also while a request is under way
test("what is said to an open question stays on the phone", …)              // no call, and none of the later calls contains it:
  // postal code: "It is on Main Street in Markham near the station", "My house is on Birchmount Road in Scarborough"
  // start: "When our tenants have moved out of the basement"
  // budget: "Whatever the bank lets us borrow against the house", "We have some savings from selling the old condo"
test("a question with its mark is answered, then the open question is asked again", …)   // "Do I need a permit for this?" is sent; the reply ends with the open question
test("an answer that mentions Get matched has the link under it", …)        // ["Get matched", "match/"]
test("an answer goes on without the screen, and a cleared conversation drops it", …)
test("after a failure the phone answers, says why once, and rests", …)      // rate_limited: no call at 59999, one at 60001; the note once
test("a call cut off half way keeps whole sentences", …)
test("what was said before fills in the request's first answers", …)        // /draft once 60 characters were said; its type is taken over
```

- [ ] **Step 2: Run**, see them fail, implement `ask.js`, run again. Expected: `# fail 0`.
- [ ] **Step 3: The screen**, in the tab and in the sheet: the fixed line, the note, the conversation, the input at the bottom (above the keyboard by its reported height). It follows a growing answer only from the end; sending goes to the end; coming back from the end returns to it. Opened by a link, or its tab pressed again, it shows the newest message. Only the instance on the screen announces an answer.
- [ ] **Step 4: Write the group `ask`** with the stand-in: "an answer arrives as it is written, with its guides, and Back returns to it"; "left and opened again, the answer is there and the unsent text too"; "the answers to the request's questions reach nobody" (two of the sentences; `received` stays empty); "without the service the phone answers and says why"; "the last message can be read above the input".
- [ ] **Step 5: All checks and a simulator run** with `ask.yaml` (a question, the answer, the keyboard open, drag to close; pictures `ask-answer`, `ask-keyboard`). Expected: green; neither the bar, the tabs nor the keyboard covers the input.
- [ ] **Step 6: Commit** "App: Ask is a tab, and answers for a request stay on the phone".

### Task 10: Account and its screens; what a change of account clears

**Design:** Account; rules 8 and 9; Calls 3 and 10.

**Files:**
- Create: `src/screens/profile.js`, `src/screens/requests.js`, `test/app-check/account.cjs`, `test/simulator/flows/account.yaml`
- Modify: `src/screens/account.js` (rewritten), `src/screens/reviews.js` (the list; the form stays until Task 14), `src/review-parts.js`, `src/stores/index.js`, `src/nav/navigator.js`, `App.js`, `src/app-copy.js`, `test/app-check/reviews.cjs`

**Interfaces, consumes:** `account.onChange`, `account.leave`, `ask.clear`, `open.startAgain`, `requests`, `useReviews()`. **Produces:** `clearForms()` in `src/stores/index.js`: until Task 13 it empties the forms' state in `App.js`, from then on `forms.clear()` and `sends.dropAll()`.

What each change does: `left`, `switched`: `ask.clear()`, `clearForms()`, `open.startAgain()`. `ended`: the message "You are logged out." and nothing else. `signedIn`: nothing. Ticks, blocked people and review drafts are never touched.

- [ ] **Step 1: Write the group `account`** and see it fail: "signed out: the words, two buttons, three groups"; "signed in: name, email, the rows, the count on Reviews and on the tab"; "an email to verify: its two buttons, and the notice goes once it is verified"; "blocked people are on Account, signed in or not"; "log out asks, then every tab is at its first screen and Account is shown"; "logging out clears the conversation, the request and the message, and keeps ticks and blocked people"; "a sign-in that ends by itself moves nobody and clears nothing" (the account is disabled in the emulator, then `window.__app.renewToken()`; Your requests, Reviews and Profile say "You are logged out." with "Log in"); "another account afterwards finds nothing of the first"; "Your requests: the cards, one to a named contractor, none, and a failed load with Try again"; "long names fit a phone 320 points wide" (a name, a job title, a type and a contractor of 60 characters and one of 40 without a space, on Home, Your requests and Reviews: nothing wider than the screen, nothing cut off); "the name in Profile follows the account until something is typed".
- [ ] **Step 2: Implement** the screens and the changes. Reviews scrolls to the job of `jobId` every time. The 13 review steps change only where the count, log out and blocked people have moved.
- [ ] **Step 3: All checks and a simulator run** with `account.yaml` (pictures signed out, and signed in as the homeowner without jobs) and `private-reviews.yaml` (Reviews and a profile, walked without pictures). Expected: green.
- [ ] **Step 4: Commit** "App: Account as a grouped list with screens of its own".

### Task 11: Contractor profile, reading pages and the 3D tour

**Design:** the section of that name.

**Files:**
- Create: `test/app-check/pages.cjs`, `test/simulator/flows/pages.yaml`
- Modify: `src/screens/contractor.js`, `src/screens/pages.js`, `src/screens/tour.js`, `src/tour-view.js`, `src/tour-view.web.js`, `src/ui.js`, `src/app-copy.js`

**Interfaces, produces:** `BottomBar({ line, children })` in `ui.js`: a button fixed at the bottom with the line that belongs to it, at the end of the page above 1.4 times the text size. The sheet's form (Task 13) builds on it.

- [ ] **Step 1: Write the group `pages`** and see it fail: "Help: search in the bar, nothing found, answers stay open until pressed again"; "How it works opened at reviews goes there, also the second time"; "each button of How it works leads where it says"; "For contractors does not speak of a form below"; "the legal pages keep their first sentence, date, text and note, and Contact us opens the sheet"; "a contractor's name moves into the bar, Send a request opens the form, and a profile that is gone says so"; "the 3D tour runs only while it is on the screen" (the model's frame is there, gone while another tab is open, and there again).
- [ ] **Step 2: Implement.** The profile keeps its cache and its quiet refresh, now on focus, and on return to the foreground only if it is the visible screen; its `scrollY` parameters go. The application form stays at the end of For contractors until Task 14. The tour's `holding` ends with every gesture that ends or is given up.
- [ ] **Step 3: All checks and a simulator run** with `pages.yaml` (Help's search, How it works at a step, a legal page at the largest text size, the tour turned and left by a given-up edge swipe). Expected: green; the tour's page still scrolls.
- [ ] **Step 4: Commit** "App: Reading pages, profiles and the tour in the new layout".

### Task 12: Drafts, checks and sending of the forms

No screens: this is where a request can get lost or arrive twice, so it gets its own review.

**Design:** Sending; Drafts and Passwords in State and data; "Sending" in What is known.

**Files:**
- Create: `src/stores/forms.js`, `src/stores/sends.js`, `src/form-checks.js`, `test/forms.test.mjs`, `test/sends.test.mjs`
- Modify: `src/services.js` (`sendOnce`), `src/stores/index.js`, `src/app-copy.js`

**Interfaces, produces:**
- `services.js`: `sendOnce(collection, id, fields)`: `setDoc` on `liteDb` with `source`, `createdAt` and `uid` as `sendNow` adds them; rejects with the error. `newId(collection)`.
- `createSends({ write, newId, limit = 20000 })` → `{ store, send(kind, collection, fields), state(kind), forget(kind), dropAll() }`. Kinds: `"request"`, `"contact"`, `"apply"`, `report:<reviewId>`. `state(kind)`: `""`, `"sending"`, `"failed"`, `"unconfirmed"`, `"sent"`. `send` resolves to the state it ends in, or `"busy"` or `"dropped"`.
- `createForms()` → `{ store: { request, contact: { name, email, message }, reports: { [reviewId]: message }, apply, auth: { name, email, agreed } }, change(form, patch), clear() }`; `newRequest()`, `requestStarted(request)`: something typed, or `reached` above 1. `request`: `{ step, reached, service, timeline, postal, description, budget, name, email, phone, errors, filledIn }`. `contact.name` and `email` are `null` until typed; reports share them.
- `form-checks.js`: `checkRequest(step, request)`, `checkMessage(form)`, `checkApplication(form)` → `{ errors, values }`; `requestDocument(request)` → the fields of `inquiries`.

- [ ] **Step 1: Write the failing tests.** `sends.test.mjs`, against the emulator with the repository's rules (`reviews-data.test.mjs` shows how), `write` wrapped where an answer has to be lost:

```js
test("a request arrives once, with 1.2.0's fields", …)              // the stored document's keys and values, source "app", uid only when signed in
test("a second press writes nothing", …)                            // the second send: "busy"; one document
test("without a connection: failed, and the same text keeps its number", …)   // write rejects with "unavailable", then works: both calls had one id, one document, "sent"
test("a refusal after a try without an answer means it had arrived", …)       // the first write is stored but its answer lost: "failed"; the second is refused by the rules: "sent"; one document
test("a refusal at the first try is a failure", …)                  // and stays one at the second
test("another text gets another number", …)
test("no answer in time: unconfirmed; an answer that comes later counts", …)  // limit 50 ms; the state goes from "unconfirmed" to "sent"
test("sent again while the first is still on its way: once", …)     // both answers come: one document, "sent"
test("after a change of the text the earlier answer says nothing", …)         // forget(), then the late answer: state stays ""
test("a change of account drops what is on its way", …)             // dropAll(): "dropped", state "", also after the answer
```

  `forms.test.mjs`: `a request has started when something is typed or page 2 was reached` (a chosen type alone: no); `the request as staff read it` (`message` for the description "New cabinets and a sink.": "New cabinets and a sink.\n\nTimeline: Not given" without choices, "New cabinets and a sink.\n\nTimeline: As soon as possible\nBudget: $25,000 to $75,000" with `asap` and `25-75`; the other fields as in 1.2.0, `contractorId` `MATCH_ID`); `what each page asks for` (each error of today's forms with today's text); `Contact and reports share name and email, not the message`; `clear empties all of it`.
- [ ] **Step 2: Run**, see them fail, implement, run again. Expected: `# fail 0`.
- [ ] **Step 3: Commit** "App: Forms are sent once, and say when they were not".

### Task 13: The sheet's form and the request

**Design:** Sheets, "What all of them share", the table under Sending, "Get matched"; "Use this request" in Ask; Calls 8 and 9; "The keyboard" in What is known.

**Files:**
- Create: `src/form.js`, `src/screens/request.js`, `test/app-check/request.cjs`, `test/simulator/flows/request.yaml`
- Modify: `src/nav/open.js`, `src/nav/navigator.js`, `src/screens/ask.js`, `src/screens/home.js`, `src/stores/index.js`, `App.js`, `src/app-copy.js`
- Delete: `src/screens/match.js`

**Interfaces, produces:**
- `form.js`: `SheetForm({ line, button, onPress, busy, problem, last, children })` and `useFormErrors(order)` → `{ errors, show(errors), forget(name), field(name), group(name) }`. The fixed bar is `BottomBar` lifted by the keyboard's height as iOS reports it, and by nothing else; on an iPad and above 1.4 times the text size it stands at the end of the page. Changing between the two places never rebuilds the fields. `show` focuses the first wrong field in `order`, brings it above the button and says how many need attention; `field` and `group` give a field or a group of choices what it needs for that.
- `open.request(service)`: a request that arrived and was not seen → RequestSent, once; a started request for another type → asks (Continue it, Start a new one); else the pages up to the draft's step, with the type chosen. `open.requestAt(name)`.
- `window.__app.sendLimit`, read by `sends` in a test build only.

- [ ] **Step 1: Write the group `request`** and see it fail:
  - "a type from a guide is chosen, and pages 2 and 3 show it"
  - "the first wrong field is focused and stands above the button" (each page)
  - "closed on page 2: Home says so, and the form opens there with page 1 behind it"
  - "a request arrives with 1.2.0's fields, and Home and Your requests show it"
  - "Send pressed twice stores one request"
  - "without a connection it says so above the button; the second try arrives once"
  - "no answer in time says so, and the answer that comes later counts" (`sendLimit` 1500)
  - "closed while it is on its way: Home says so, then the last page once, then an empty form"
  - "another type under way: Continue it, or Start a new one"
  - "Use this request fills in the form and opens Details; over a typed description it asks first; Keep mine changes nothing"
  - "a place outside the area says so; no start time reads Not given"
  - "the window changes its size" (1024×1366 to 375×1366 to 1024×1366 on page 2 with a text typed: the text and the page stay, Next can be pressed each time)
- [ ] **Step 2: Implement** the frame, the four pages, `open.request`, and Ask's part: "Use this request" writes the draft (its `filledIn` shows the notice on Details), then calls `ask.filledIn()` and `open.requestAt("RequestDetails")`. The start time has no preset. Home's block and `homeView`'s `send` and `request` now come from the stores.
- [ ] **Step 3: All checks and a simulator run** with `request.yaml`: the sheet up and swiped down, the keyboard open on Details, the last page, and the same at the size `accessibility-large`. Pictures `request-1`, `request-keyboard`, `request-sent`, `request-large-text`. Expected: green; the button stands right above the keyboard on the iPhones and at the end of the page on the iPad and at the large size.
- [ ] **Step 4: Commit** "App: The request as a sheet with three pages".

### Task 14: Log in, Contact, Report, the application and the review form

**Design:** "Log in / Create your account" to "Apply to join"; the paragraph on reviews under Sending; Call 7.

**Files:**
- Create: `src/screens/auth.js`, `src/screens/contact.js`, `src/screens/apply.js`, `src/screens/write-review.js`, `test/app-check/forms.cjs`, `test/simulator/flows/forms.yaml`
- Modify: `src/screens/account.js`, `src/screens/pages.js`, `src/screens/reviews.js`, `src/review-parts.js`, `src/reviews-store.js`, `src/services.js`, `src/nav/open.js`, `src/nav/navigator.js`, `App.js`, `src/app-copy.js`, `test/app-check/reviews.cjs`

**Interfaces, consumes:** `SheetForm`, `useFormErrors`, `forms`, `sends`, `open.last`, `open.back`, `open.close`.

- [ ] **Step 1: Write the group `forms`** and see it fail:
  - "an account made inside the request returns to it, with name and email filled in, and is stored with the typed name" (`users/{uid}.name`; the name is set before the sign-in counts as complete, the record is written once)
  - "Log in and Create your account keep name, email and the tick, never the password; closed and opened again, the password is gone"
  - "with someone signed in, neither opens"
  - "Forgot password without an email says so under the field"
  - "the Terms' link opens them without ticking the box"
  - "Contact arrives with 1.2.0's fields; its last page; another message keeps name and email"
  - "reports on two reviews keep their own lines, and Contact keeps its message"
  - "the application arrives, its last page, another one"
  - "a failed message is told above the button, and as a message once the form is closed"
  - "a review sent from Home returns to Home, one sent from Reviews to its card"
  - "a review on a slow connection: the form is locked, also when it is opened again, and the notice stands above the button until the result comes"
  - "a review stored elsewhere closes its form; under the Terms only once the form is back"
  - "a form that is not on the screen never moves the person" (closed while signing in is still on its way: the account counts, the person stays where they are)
- [ ] **Step 2: Implement.** Passwords are state of their page only. Every field keeps its hint, limit, autofill and check from today unless the design says otherwise.
- [ ] **Step 3: All checks and a simulator run** with `forms.yaml` (Return from field to field in Create account, the eye button at the largest text size, Contact and its last page) and the review form in `private-reviews.yaml`. Expected: green.
- [ ] **Step 4: Commit** "App: The other forms as pages of the sheet".

### Task 15: The old parts go; documents, store texts and the final walk

**Design:** Version, store and documents; Where everything goes; Faults fixed on the way; Testing, "Done means".

**Files:**
- Create: `test/app-check/update.cjs`, `test/simulator/flows/store.yaml`, `app-store-screenshots/iphone-69-1.png` to `-3.png`, `ipad-13-1.png` to `-3.png`
- Modify: `README.md`, `app-store-checklist.md`, `app-store-metadata.md` (the current file only), `docs/reviews-admin.zh-CN.md`, the repository's `README.md`, `App.js`, `src/ui.js`, `src/theme.js`, `src/services.js`
- Delete: `src/nav/old-names.js`, `src/app-context.js`, `src/screens/shared.js`, `sendDocument`, the parts, fonts and pictures nothing uses any more, `scripts/app-store-screenshots.mjs`, the six old store pictures

- [ ] **Step 1: Remove the façades and what only the old screens used.** Expected: `grep -rnE "useApp|old-names|sendDocument|PageHead|ChipRow" mobile-app/src mobile-app/App.js` finds nothing, and all checks pass.
- [ ] **Step 2: The group `update`:** "opens with what 1.2.0 left on the phone": the storage is filled with 1.2.0's values (ticks, list, blocked people, a review draft with `sentAt`, the sign-in) before the app starts; the ticks, the list on Home, the draft's text and the blocked people are there, and the values are unchanged after opening each tab.
- [ ] **Step 3: Walk through "Where everything goes"** line by line in the test build, with 1.2.0's own web build beside it (made in a scratch folder from `git archive 945c64d mobile-app/App.js mobile-app/index.js mobile-app/app.json mobile-app/src mobile-app/assets` and the config files it needs, and nothing else of that commit). Write down for each line the check step or picture that shows it. A line that cannot be shown is a fault to fix now. Do the same for "Faults fixed on the way".
- [ ] **Step 4: Documents.** `README.md`, the staff guide and the root `README.md` where they describe screens or tests; the staff guide gives both ways while 1.2.0 is in use. `app-store-metadata.md`: What's New, and the review notes the design lists; no sign-in details. `app-store-checklist.md`: a section 1.3.0 with the accounts and jobs App Review needs again, the Xcode version from Task 3, the steps for a build with EAS and on the Mac (`npx expo prebuild --clean --platform ios`, check 1.3.0 and 12, archive), and the owner's list for TestFlight (Testing, level 4).
- [ ] **Step 5: Store pictures** from two more simulators in the workflow, iPhone 17 Pro Max (1320×2868) and the 13-inch iPad (2064×2752), printed as PNG: Home of the homeowner with two requests, a guide, a checklist. No contractor, review or rating. Set the clock to 9:41 (`simctl status_bar`).
- [ ] **Step 6: Everything once more:** all checks, `npm test`, `npm run test:rules`, `(cd mobile-app && npx expo-doctor)` (no failure that main does not have), a simulator run on all systems. `git diff main -- src assistant-worker firestore.rules mobile-app/src/web` is empty.
- [ ] **Step 7: Commit** "App: Documents, store texts and pictures for 1.3.0", push.
- [ ] **Step 8: A review of the whole branch** by a fresh reviewer against the design, the constraints and the five points of Review Focus. Fix what it confirms, with a check for each. Then report to the owner: what was built, what each level of testing showed, what only a phone can show, and the question whether to merge.
