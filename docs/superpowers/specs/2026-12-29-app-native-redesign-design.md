# Native redesign of the mobile app (1.3.0): design

Date: 2026-12-29. The owner said of the app: "手机的UI跟web相似度比较高，不像是专业的mobile app，更像是一个marketing，你的想法是什么" (the phone UI is very close to the website; it does not feel like a professional mobile app, more like marketing; what do you think). I looked at the app, answered with a proposal, and the owner approved it: "按照你的建议去修改" (make the changes you suggested). The approved proposal is repeated under "What the owner approved". Everything else in this document is my call; the ones worth checking are listed under "Calls made without asking".

App 1.2.0 (build 11) has been on the App Store in Canada since Dec 24, so this release starts from the live app. Paths below are relative to `mobile-app/` unless they start with `docs/` or another folder of the repository.

Six readers compared the first draft with the app's code, the libraries and Apple's guidelines. This version contains what they found and I confirmed. Nine more checked the plan made from it, in two rounds; what they corrected about the parts is in here too.

## Intent

The app was built as the website on a phone. Home repeats the website's home page section by section: about 6,000 points long, more than eight screens of selling. Every page starts with a big heading and an introduction. A header with the logo sits on top, titles are part of the page, screens swap without moving, forms are long pages whose button is far below the fold, and links are underlined.

People open an app for a reason: to go on with their renovation. The redesign keeps everything the app can do and changes how it is laid out and how it moves: Home shows the person's own project, screens behave the way iPhone screens do, and the texts are as short as an app's.

## What the owner approved

1. Tabs: Home · Guides · Checklists · Ask · Account. "Get matched" leaves the tab bar and becomes the big button at the top of Home; its form slides up from the bottom. The free place in the tab bar goes to the assistant (Ask).
2. Home becomes "my renovation".
   - Signed out: one sentence about what TopBuilder does, the big button for a request, the checklist last worked on with its progress, a few recommended guides.
   - Signed in: first what needs doing (reviews to write, with their deadlines), then the requests sent and their status, then the checklist's progress.
   - The website's selling sections leave Home: common questions are in the Help centre; "How it works", "About" and the invitation to contractors are under Account.
3. iPhone behaviour.
   - New screens slide in from the right, and a swipe from the left edge goes back.
   - The top bar shows the screen's title; list screens have a large title that shrinks into the bar on scrolling.
   - Log-in, the request, writing a review and Contact slide up from the bottom, with the main button fixed at the bottom of the screen.
   - The search fields of Guides and Help move into the top bar.
   - A light vibration when a checklist item is ticked, a star is chosen, and something has been sent.
4. Look.
   - The brand stays: orange, the logo, the line drawings, Archivo for big titles.
   - Body text and buttons use the iPhone's system font.
   - Gone: the buttons' hard shadow, breadcrumbs, "2 min read", underlined text links, the long introduction at the top of each page.
   - Account becomes a grouped list like the iPhone's Settings.
5. Words: guides, checklists and help answers keep coming from the website; Home, tabs, buttons and screen titles use short texts of the app's own.
6. Unchanged: every function, the data, the staff's tools and the website. No dark mode this time.
7. Version 1.3.0, after 1.2.0. (The condition about 1.1.0 being refused no longer matters: both versions were approved.)

## Goals

1. Someone who opens the app sees their own renovation first: what to do, what they sent, how far their checklist is. Home is at most about two screens long, measured on an iPhone 17: 1.9 for somebody new, who has 2.4 on the smaller iPhone SE.
2. Moving around feels like an iPhone app: real navigation bars, slides, edge swipe, sheets and header search, drawn by iOS and not imitated.
3. Every form is a sheet with its main button always in reach, and nothing typed is lost by closing it.
4. Every function of 1.2.0 is still there and works at least as well. "Where everything goes" lists them.
5. The faults found while preparing this design are fixed where the redesign touches them (listed below).
6. The checks cover the parts that change: today only the reviews part has an automatic check.

## Non-goals (this release)

- Dark mode. Push notifications. Google or Apple sign-in. Links that open the app. Bookmarks or notes. A request's own detail page. An iPad layout of its own (reading pages and forms keep their maximum width of 760 points; the four first screens use the whole width, so that their content lines up with their large titles). An Android release.
- Any change to the website, the assistant service, `firestore.rules`, the indexes, or the staff's tools. Two small gaps therefore stay for a later website release: answers written by the AI model may still speak of the website's chat button at the bottom right, and the website's own assistant sends the same answers to the service that this release keeps on the phone (see "Ask").
- New content: no new guides, checklists or legal text.

## Anti-goals

- Losing a function of 1.2.0, or hiding one so well that nobody finds it.
- The website's home page growing back on Home.
- Imitated iPhone behaviour: a hand-made slide, sheet or title that is almost right.
- A made-up contractor, review or rating in the app, in pictures, or in documents people can see.
- Texts that promise what the app does not do.

## Constraints

- Expo SDK 57 with the versions it asks for (react-native-screens stays at 4.26.x). iOS 16.4 and later. Portrait, light appearance.
- The phone's stored values keep their names and shape, so nobody loses anything with the update: `topbuilder:checks`, `topbuilder:checklist`, `topbuilder:review-drafts:{uid}`, `topbuilder:blocked`, and Firebase's sign-in.
- Documents written to Firestore keep exactly today's fields. The first lines of the messages to staff stay as they are, because the mail script reads them ("Report a review", "Block notice (sent by the app)", "Account deletion request (sent by the app)").
- Paths other texts promise stay true: Account → Profile → Delete account (Help and Privacy Policy, on the website too), Account → Reviews (staff emails), a 3D tour on the How it works page (Help), a Contact page (Privacy Policy, Terms).
- Apple's rules met in 1.2.0 stay met: Report and Block under every review the person did not write, agreement to the Terms before a review is sent, the text check, Delete account.
- That an AI model writes the assistant's answers is always visible on its screen.
- `src/web/` holds copies of the website's files and is never edited by hand. "Get matched" stays the button's name, because How it works, the assistant and its service use it.
- Tests never touch the real Firebase project or the real assistant service.

## Approaches considered

| Approach | What it gives | What it costs |
| --- | --- | --- |
| Restyle the present app: new fonts, colours and Home, same hand-written navigation | Least work, no new packages | The part people feel most stays wrong: no slides, no edge swipe, no real titles, sheets or header search |
| Add gestures and animations to the hand-written navigation | Full control | Imitation that is never quite right, and a lot of code to own: titles, sheets and swipes that iOS gives for free |
| **React Navigation 7 with native stacks (chosen)** | iOS's own bars, slides, edge swipe, large titles, header search and sheets. The widest-used library for this. It adds 16 small packages and changes none of the installed ones; a trial of tabs, large titles, search and sheets was bundled for iOS and passed 38 scripted steps in the web build | One of the 16 is native (vibration), so the first real proof is a build for the simulator, which is the first step of the work. Screens stay alive in the background, so each needs a rule for when it refreshes. The tests' helpers have to be rewritten |
| Expo Router | The same native parts, with screens as files | A restructuring of the whole project and more native modules, for links into the app that we do not have |
| Rewrite in Swift | The most native | Months of work, and the website's shared code (reviews, assistant, drawings) would be written twice |

**The tab bar.** The iPhone's own tab bar, the floating glass one on iOS 26 and later, fits the other native parts best, but the library still marks it unstable. The first build step tries it on simulators. It is used on iOS if all of this works without workarounds: the badge shows and iOS reads it with the tab's name, on iOS 26 and 27 too; pressing the tab again goes to its first screen, then to its top; each tab keeps its place; the last row of every page and Ask's input are not covered; opening and closing a sheet leaves it as it was. Otherwise the library's own plain bar is used on iOS too, as it is in the web build, and the owner is told that the flat bar stays for now. **Tried on December 30: it does not all work, so the plain bar stays** (see "Decided on the simulators").

## Structure

```text
Tabs                                       One sheet (slides up over the tabs)
 Home        "Your renovation"              Get matched: Project → Details → Contact → Request sent
 Guides                                     Log in ⇄ Create your account
 Checklists                                 Write your review
 Ask                                        Contact us, or Report a review → Message sent
 Account     badge: reviews to write        Apply to join → Application sent
```

- Each tab has its own stack of screens. These can be opened in any tab: a type's guides, a guide, a checklist, a contractor's profile, the 3D tour, Your requests, Reviews, Profile, Help centre, How it works, For contractors, How we review contractors, About, Privacy Policy, Terms of Service.
- There is one sheet, with one stack of pages inside. The forms above are its pages. So are the Terms, the Privacy Policy and Ask when they are opened from a form. A second sheet never opens over the first or right after it, which is where the library has its worst faults and what Apple advises against.
- All ways of opening something go through one module of named functions (open the request form, sign in, contact, report, write a review, a guide, a checklist and so on). No screen builds a route by hand: a misspelt route does nothing in a released app, without an error. The module also translates the website's page names that come with shared texts and with the assistant's links (`guides`, `checklists`, `match`, `review`, `guide/…`, `how/…`, `checklist/…`); a unit test sends every such name in the shared texts through it.

### Rules for moving around

1. **A page opens in the tab the person is in**, so Back returns to where they were. A guide opened from an answer in Ask goes back to the conversation.
2. **A link to a tab's own first screen changes the tab**: "See all" next to Guides and "Start a checklist" on Home; "Read the guides", "Open the checklists" and "Ask the assistant" in How it works; the guides, checklist and "See your requests" on a sheet's last page. The tab then shows that page from the top, without an old search, and with only its first screen beneath. Ask shows its newest message. Only pressing the tab itself returns to the place left there.
3. **In a sheet**, a form, a legal page or the assistant opens inside the sheet, and Back returns to the form. "Contact us" in a legal page opens Contact there; inside Contact itself it goes back to the form, as "Get matched" does inside the request. Everything else (a guide, a checklist, Help) closes the sheet and opens in the tab beneath; the draft stays.
4. **Closing a sheet returns to where it was opened**, also after something has been sent.
5. Pressing the tab one is in goes back to its first screen; there, it scrolls to the top (on Ask, to the newest message).
6. Tabs keep their place: scroll position, open guide, typed text.
7. A quick double press opens a screen once.
8. **When a person logs out, deletes the account, or another account signs in**, every tab goes back to its first screen in one step, the app stays on Account, and these are cleared: the request, Contact, reports, the application, the log-in fields, passwords, and the assistant's conversation with its unsent text and any answer still on its way. Half-written reviews (kept on the phone for each account), checklist ticks and the blocked list stay. Signing in from signed out clears nothing.
9. **When a sign-in ends by itself** (a password reset, a disabled account), nobody is moved and nothing typed is lost. Your requests, Reviews, Profile and the review form then show "You are logged out." with "Log in", and a message says so once. What was typed is cleared only if a different account signs in.
10. Home, Guides, Checklists and Account have a large title that shrinks into the bar. Every other screen has a small title.
11. The edge swipe works on every pushed screen. On iOS 26 and later the swipe may start anywhere, as in Apple's apps, except on the 3D tour, where it starts at the edge only, so that turning the model does not leave the screen.

## Home

Large title "Your renovation"; the tab is called Home.

```text
Signed out, first time                  Signed in, two requests sent
┌────────────────────────────────┐      ┌────────────────────────────────┐
│ Your renovation                │      │ Your renovation                │
│ ⌂ house drawing                │      │ To do                          │
│ One sentence about TopBuilder  │      │ ☆ Review {name}                │
│ ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓ │      │   {job} · until Jan 4, 2027    │
│ ┃ Get matched                ┃ │      │ Your requests          See all │
│ ┃ Tell us about your project ┃ │      │  Kitchen remodel    Replied  › │
│ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛ │      │  Sent Dec 23, 2026             │
│ Your checklist                 │      │  Bathroom remodel            › │
│  Start a checklist           › │      │  Sent Dec 20, 2026             │
│ Guides                 See all │      │ [         Get matched        ] │
│  three rows                    │      │ Your checklist                 │
│ 3D tour card                   │      │  Kitchen checklist  5 of 18  › │
│                                │      │  ▓▓▓▓▓░░░░░░░░░░░              │
│                                │      │  Next: …                       │
│                                │      │ Guides                 See all │
│                                │      │ 3D tour card                   │
└────────────────────────────────┘      └────────────────────────────────┘
```

- **The sentence**, only while Home has nothing of the person's own (signed out, no checklist in use, no request started): "TopBuilder helps you plan a renovation in the Greater Toronto Area, with free guides and a checklist for each type of project."
- **The house drawing** stands above it. It is decoration: hidden from VoiceOver, and without the small labels, which are links on the website and too small to read here. Above 1.4 times the normal text size it is left out, because it would push "Get matched" off the first screen.
- **To do** (signed in, only when there is something): one row for each review to write, nearest deadline first, at most three. When there are more, "See all {n}" stands beside the title and opens Reviews. A row opens the review form. While a review is being sent its row says "Sending…"; once it is stored the row is gone. When a review may not have arrived, the row says "It may not have reached us. Check it and send it again by {date}."
- **Get matched**: a full-width orange block: "Get matched", "Tell us about your project. When we have a contractor who fits, we introduce you. It is free." It opens the sheet. A request counts as started when something has been typed or its second step has been reached; then the block says "Continue your request" and "Kitchen remodel · step 2 of 3". While one is being sent, or was not sent, or was sent after the sheet had been closed, the block says that instead (see "Sending"). The block stands above Your requests: for everybody signed out, until it is known who is signed in, for somebody who has sent nothing, and whenever there is something to go on with.
- **Once a request was sent, what was sent comes first.** There is no block then. Your requests stands right below To do, and beneath it the app's ordinary orange button, "Get matched". It is so too as long as the list has not come, be it on its way or failed: for somebody with requests nothing changes its place when it comes. (If neither the requests nor the reviews could be loaded, the button follows the line that says so.) For somebody who has sent nothing the button becomes the block once, as the answer comes.
- **Your requests** (signed in): the two latest, each with the project type and "Sent {date}", and at the right "Replied" or "Quote received", semibold and in green, once there is an answer. (A request without a date has no second line, and says "Sent" at the right.) A row opens Your requests at that request, "See all" opens the list. When there are none, the section is left out.
- **Loading and failing**: while the requests load for the first time their section says so. When the requests, the reviews or both cannot be loaded, one line says which, with "Try again"; for the reviews it stands where To do goes. Home never says or suggests that there is nothing. After a failure it tries again quietly when it comes into view.
- **Your checklist**: the list in use, with "5 of 18 done", a bar, and "Next: {first item not ticked}". It opens that checklist. Once its ticks have been cleared it says "Not started", without a bar. When every item is ticked: "All 18 done". When no list is in use, the row is that of the project they are asking about: the type of the request that is begun, or else of the newest one sent, and of no older one. It then says "Bathroom checklist", "Not started", "Next: …", without a bar, and opens that list. Nothing is stored by that: only a tick makes a list the one in use. Without such a type, or as long as the requests have not come, one row: "Start a checklist", "Kitchen, bathroom, basement, and more", which opens the Checklists tab.
- **Guides**: three rows, the first three guides of the type that the row above them has; otherwise the three general ones (contractor-estimates, whole-home-budget, permit-timeline).
- **3D tour**: a card with the kitchen picture, "Try a 3D tour", "Six example rooms". In a window at least 600 points wide the picture is a small one and stands beside the words: as wide as the page it would fill half an iPad's screen.
- **"See all"** says to VoiceOver what it opens: "See all, Guides".
- **Opening the app**: the logo screen stays until the saved ticks have been read, the sign-in is known and, for someone signed in, the requests and the reviews have come, as the two decide what stands at the top, or could not be loaded; but at most one second after the fonts are there. So on a normal connection Home does not rebuild itself under the finger. If the sign-in is still unknown then, a line at the top says "Loading your account…".
- **Pull to refresh** reloads the requests and the reviews. If that fails, the lists stay and one message says so. The control is there signed out too.
- Names, titles, types and dates that staff type by hand can be missing: Home uses the same replacements as the lists ("the contractor", "the client", "Match request"), leaves out an empty job title, and shows no "Sent" without a date.

## Guides

**First screen.** Large title "Guides", search field in the top bar, always visible. "Start here": the three general guides. "By project": six tiles, two in a line, or three in a window at least 700 points wide, as an iPad's is, each with the type's line drawing, its short name (Whole home, Kitchen, Bathroom, Basement, Addition, Commercial) and "6 guides". A tile is white all over, like a group of rows: the pale ground that the drawing has on the website is left out, or on this page, which has the same colour, only the words would look like a tile. Where they stand in one column (see "Accessibility") a drawing is no taller than 300 points, or on an iPad it would fill half the screen. At the end, in small print: "General information, not advice about your particular building."

**Search.** As in 1.2.0 every word must appear in a guide's title, summary, type or headings. Only if no guide has them all there, those are found that have them anywhere in their text: "sink" stands in no title, and eight guides have something to say about it. Of several words the little ones of a question do not count, so "how much does a kitchen cost" finds what "kitchen cost" finds. Seven words are spelt in two ways in Canada, and either spelling finds the guides: mould, colour, labour, neighbour, vapour, storey and licence. Capitals, commas, accents, and what an iPhone writes by itself (the curved apostrophe, a full stop for two spaces) make no difference. While something is typed, the results replace the page: the count ("4 of 36 guides"), then rows with the title in semibold and beneath it the type ("Kitchen"). The count is spoken half a second after the last letter. Nothing found: in the place of the count and the rows only "No guides match that search.", which is also what is spoken, with "Clear search" beneath it (see "Look", "Nothing to show"). The keyboard closes with its Search key and when the results are dragged, also by a finger put down below them.

**A type's guides.** Title "Kitchen guides". Its six guides, each with the title in semibold and beneath it the first sentence of the summary, and a row "Open the kitchen checklist". (The whole summary is the first thing on the guide itself. Where a list has titles alone, as "Start here" and the ends of guides and checklists, they are regular.) Links such as "More kitchen guides" lead here, so an old search can no longer filter them away.

**A guide.** On white: the guide's title in Archivo, the summary, the picture, the sections, the key points, then in small print "General information, not advice about your particular building. Updated November 2026." After that the button "Get matched" (with the type), a row for the type's checklist, and the other guides of the type. The bar is empty at first and shows the guide's title once the title on the page has scrolled away (every guide is long enough for that, also on the largest iPad). Another guide slides in like any screen, and Back returns to the one before. Gone: the line "Guides > type", the minutes, and the untappable list "In this guide".

## Checklists

**First screen.** Large title "Checklists". Six rows: the type's line drawing, its short name, "5 of 18 done" ("Not started", "All 18 done") and, once something is ticked, a bar. For somebody new there would be six empty bars, one below the other, that say nothing beside "Not started", so the rows may have two heights. In small print: "Your ticks are saved on this device."

**A checklist.** Title "Kitchen checklist". A share button in the top bar (the phone's share sheet, with today's text beneath the list's own name, "Kitchen checklist"; the press that closes that sheet ticks nothing). "5 of 18 done" and beneath it the bar, which stands here also while nothing is ticked, so that the first tick moves no row, and the list's two sentences of advice (website text) in small print, then four groups, Plan, Hire, Build and Finish, each with its own count ("2 of 5"). Each row has a round mark before its words, as the lists of iOS that are ticked off have: an empty circle, and once it is ticked an orange one with a dark tick. Pressing anywhere on a row ticks it, with a light vibration; the words of a ticked row turn grey, without a line through them, so that they can still be read. Below: "Clear ticks" (unavailable while nothing is ticked; it clears this list only, and asks first: "Clear ticks?", beneath it "Kitchen checklist: 5 of 18 done. This cannot be undone.", with "Clear ticks" and "Cancel"), up to four guides of the type, and "Get matched" with the type.

**The list in use** is the one Home shows: the one last ticked in. Opening a list to look at it does not change it. The saved choice of 1.2.0 counts, and without one the list with the most ticks, as today.

Ticks made before the saved ones have been read wait for them, so they can never overwrite them.

## Ask

- Small title "Ask": this is a conversation, not a list. Its first line is the beginning of the website's note: "An AI model writes these answers from our guides." The rest of that, "AI answers can be wrong. Leave out personal details.", stands beneath the field, in small print in the middle of its line, and is always in sight, in the tab and in the sheet. It stands there above the open keyboard as well, because personal details are typed just then, and VoiceOver says it with the field, as its hint. So the messages keep their room at every text size, and nothing is said twice. A new conversation begins with its first line and the greeting in sight, also where large text leaves no room for the suggestions beneath them.
- The guided request with its draft card, the time limits, the phone's own answers with their note when the service cannot be reached, and the rests after a failure stay as they are. A message has corners of 18 all round and no edge, and is at most nine tenths of a line wide. A suggestion is filled as the app's second buttons are. What an answer leads to stands under it as one group of rows, as everywhere in the app. A guide's row is its title, and VoiceOver says "Read: " before it. Every row has a chevron but those that lead to a form ("Get matched", "Contact us"), in the tab as in the sheet.
- The field and the round button to send stand in one white capsule across the page, with the edge of a form's field. The capsule and the line beneath it stay at the bottom, above the tab bar, or above the keyboard while it is open. The field grows line by line, up to a fifth of the screen, and the button stays beside its last line. Dragging the conversation down, a tap on it or opening another page closes the keyboard. Above 1.4 times the normal text size saying something closes it too, typed or by a suggestion, because on an iPhone no line of the answer would be in sight above it; an iPad has the room. "Start over" under a request is unavailable while an answer is on its way, as the button to send is.
- There is one conversation, shown in the Ask tab and in the request's sheet. It lasts while the app is open and is never stored.
- Leaving Ask no longer ends an answer: it goes on being written. VoiceOver announces an answer only while Ask is on the screen. Text that has not been sent stays in the field.
- The view follows a growing answer only while the person is at the end of the conversation, so earlier messages can be read meanwhile. Sending a message or choosing a suggestion always goes to the end; opening the keyboard keeps the end in view; someone who left from the end comes back to the end.
- "Use this request" fills in the project type, description and budget, and the postal code and start time when the conversation has them; name, email and phone stay. It opens the request at Details (inside the request's sheet it goes back there) with a notice at the top: "Filled in from your conversation. Check it, then add how to reach you." If the form already holds a description the person typed there, the app asks first: "Replace the request you started?" (Replace, Keep mine). "Keep mine" changes nothing and stays in the conversation. The conversation says that the form is filled in only once it is.
- **What stays on the phone.** The app says that the answers to the request's questions stay there. Today that is not quite true: the project type goes along with every question, and an answer the phone cannot read ("My house is on Main Street near the station", typed for the postal code) is sent as if it were a question. From now on the type is not sent, and while one of the request's questions is open only a message that ends with a question mark is sent. Anything else gets the phone's own answer, or the question again, and is never sent later either. A question typed without its mark is therefore answered from the guides on the phone: "When our tenants have moved out of the basement" starts like a question and is an answer.
- When an answer from the model mentions "Get matched", a row "Get matched" stands under it, because the button is no longer in the tab bar.

## Account

```text
Signed out                              Signed in
┌────────────────────────────────┐      ┌────────────────────────────────┐
│ Account                        │      │ Account                        │
│ You can send a request without │      │ (A) Name                       │
│ an account. With one, you see  │      │     email                      │
│ the requests you send while    │      │ [Verify your email]  if needed │
│ logged in, and review your     │      │ Your requests                › │
│ contractor after the job.      │      │ Reviews                 (2)  › │
│ [ Log in ]                     │      │ Profile                      › │
│ [ Create an account ]          │      │ [Blocked people]     if any    │
│ [Blocked people]     if any    │      │ Help                           │
│ Help                           │      │  …                             │
│  Help centre                 › │      │ Contractors                    │
│  How it works                › │      │  …                             │
│  Contact us                    │      │ About                          │
│ Contractors                    │      │  …                             │
│  For contractors             › │      │ Log out                        │
│  How we review contractors   › │      │ TopBuilder 1.3.0               │
│ About                          │      └────────────────────────────────┘
│  About TopBuilder            › │
│  Privacy Policy              › │
│  Terms of Service            › │
│ TopBuilder 1.3.0               │
└────────────────────────────────┘
```

- Large title "Account". Until the sign-in is known, a loading line stands where the account goes and the groups below are already there. Pull to refresh reloads the reviews and with them the count.
- The round picture is the account's own, or the first letter of the name. On a phone large text stands beneath it, where it has the whole line. An email address is one long word: a line may end after its "@" and after its dots, and it grows only as far as its longest part fits on a line.
- **Verify your email** keeps its text and its two buttons (Resend email, I have verified).
- **Blocked people** ("Blocked people (2)", "Their reviews are hidden on this device.", Unblock all with its question) is here for everyone, signed in or not. It is no longer repeated in Profile.
- **Log out** is a row of its own near the end; it asks first. What the person has begun and the app keeps nowhere is named there, if there is any: a request, a message or an application that was not sent, and the conversation with the assistant ("Your unsent request and your conversation with the assistant will be lost. This cannot be undone."). Once TopBuilder has been asked to delete the account, a log-out waits until that is over, well or not. "Deleting…" stays that long, and then the person is told which. If the connection is lost during the very last request, nobody knows whether the account is gone, and they are told only that there is no connection.
- **Your requests**: one card per request with the project type, "Sent {date}" and the whole text: what the person wrote as text, and beneath it, as rows with a name and a value, what they chose, "Timeline" and "Budget". (The stored text has these as its last lines, after an empty one. A text that ends in any other way, as staff may have changed it, stays whole.) Once there is an answer "Replied" or "Quote received" stands beside the type, in green, and beneath the date where that answer is: "Replies come by email, to {email}. Nothing there? Check your spam folder.", with the address that the request was sent with, if it has one. The address breaks as those in the legal pages do. (A request without a date has no line for it, and says "Sent" beside the type.) An older request sent to a named contractor also says "Request to {name}". Empty: "Requests you send appear here." with "Get matched". Failed: today's text with "Try again". Pull to refresh.
- **Reviews**: today's five groups, cards, sentences, dates, client rating and "Your public profile", in the new look. Pull to refresh. After a review has been sent from here, the list scrolls to that job's card, every time.
- **Profile**: name with "Save profile", which waits until the name is another one; email and sign-in method, which cannot be changed; "Delete account", in red, with its note and today's steps. The name follows the account until the person has typed in the field. Before it asks whether to delete, the app checks that it can; who has left the page by then is not asked.

## Contractor profile, reading pages and the 3D tour

- **Contractor profile**: opened from a job. On the page the initials badge and the name in Archivo, beneath the badge where the name's longest word has no room beside it, then today's content; the name moves into the bar as a guide's title does. "Send a request" stays fixed at the bottom with its note, and opens the request form. Pull to refresh.
- **Help centre**: search in the top bar, always visible. It takes the words as the search of Guides does, and looks through questions and answers. Questions open in place and stay open until they are pressed again, so an answer never moves away under the finger. A search with no result says so. "Still stuck?" with "Contact us" at the end.
- **How it works**: the five steps, the 3D tour card in step 3, and "Get matched" at the end. What opens a page is a row with a chevron at the end of its step's group: "Ask the assistant", "Read the guides", "Open the checklists"; "How we review contractors"; "What a good contract includes". "Get matched" opens the form, and is a small orange button beneath the words of its step. Of the website's list of what is open only what is not open yet is said, in the size of a second line and without a mark ("Contractor profiles: Not open yet. Opens as contractors join"): to the rest the rows lead. Opened at a step (from a contractor's profile or an answer in Ask), it goes to that step every time and moves VoiceOver's focus there. The row of step buttons at the top goes: it is a web page's table of contents.
- **For contractors**: benefits, steps and questions to read, and "Apply to join" fixed at the bottom, which opens the form as a sheet. The website's step "Tell us about your company below" becomes "Tell us about your company" here.
- **About** and **How we review contractors**: the title moves to the bar; the text and the buttons stay.
- **Privacy Policy** and **Terms of Service**: the title moves to the bar. The opening sentence ("By creating an account or sending a request, you agree to them.") is part of the legal text and stays at the top, above the date. The legal text, "Contact us" and the link to the latest version stay as they are, and in the Privacy Policy the app's own note, which says what the app does and keeps. The Terms have none ("These terms also apply when you use the TopBuilder app."): their opening sentence names the app. An address in them goes to the next line as a whole, like any word. Only in text so large that it is longer than a line it breaks where the one on Account does.
- **3D tour**: title "3D tour". Room buttons, each room's sentence in small print (it is the only place that calls the room an example), the model, the notes below it, and the loading and failure messages as today. The model runs only while the screen is in view and starts again on return, while the page stays where it was. An edge swipe that is given up must leave the page scrollable, and so must a model that fails under a finger.
  - The viewer's buttons ("Before", "After", "Overview", "Inside", "Plan") stand at the foot of the model's box, and a finger on the model turns it, so who does not see them never finds them. So the box ends at least 12 points above the tab bar while the page is at its top, in each of the six rooms. It is never taller than 1.2 times the width of the page or 0.62 times the height of the window, as before. Where fewer than 300 points would be left for it (larger text, most rooms in a window 320 points wide) it is as tall as those two allow, and one scrolls. Its height comes from two measurements: how high the page is between its bars, and where the box begins in it, beneath a sentence of two lines or more. It is never reckoned from what a bar is supposed to measure: the top bar has 64 points on the iPhone SE, 116 on the iPhone 17, and always 64 in the web build, so no check would notice.
  - The page also stays where it is as another room is chosen: the notes of the room before go at once, and their place stays empty, as high as they were, until the new ones are there or the model has failed.
  - The viewer is the website's, and its buttons look like the app's (rules at the end of the styles in `mobile-app/scripts/sync-web.mjs`): the phone's own font, edges of 1 point in `line2`, corners of 12, no shadows, each at least 44 by 44, the chosen one dark all over, and the numbers as they are among the notes, with a white ring to be seen by.

## Sheets

What all of them share:

- They slide up and show a title in their bar. "Close" is always at the top right, the back arrow at the left from the second page on. A swipe down closes too. Closing asks nothing, because what was typed is still there the next time while the app is open. Only passwords go.
- **The main button** is fixed at the bottom of the sheet and stays above the keyboard. The line that belongs to it stands right above it in the same bar and moves with it: the agreement to the Terms and the Privacy Policy for a request, the use of the details for Contact, a report and an application, "Once sent, a review cannot be changed." for a review. So nobody can send without having it in view. With the accessibility text sizes (above 1.4 times), on iPad, and wherever else the sheet is narrower than the window (an iPhone that unfolds), line and button stand at the end of the page instead, and the page makes room for the keyboard.
- **Fields.** Today's fields, hints, limits, autofill and checks stay unless this document says otherwise. In one-line fields Return goes to the next field and at the last one closes the keyboard; only in Log in does it also log in. In the large boxes (description, message, review, about the company) Return makes a new line, as today. A tap beside the field or dragging the page closes the keyboard; a tap on a button or row works at once. Opening another page closes it as well, and it is still closed on the way back. The field with the cursor is always visible above the button.
- **Errors.** The first wrong field gets the focus and comes into view above the button; VoiceOver hears that field's error and how many need attention. For a group of choices (project type, stars, the Terms tick) VoiceOver's focus moves there, and the group carries its error like a text field does. All forms do this; today only Log in, Create account and the application do.
- **The account fills in** name and email once, on reaching the step or right after logging in from it, and only where they are empty; never while the person is editing. In Contact and a report they are filled in from the start. The application is not filled in, as today.
- **A last page** ("Request sent", "Message sent", "Application sent") replaces the form, has "Done" instead of "Close", and VoiceOver's focus moves to its heading. The next time the sheet opens, it starts with an empty form.

### Sending

The request, Contact, a report and an application are sent the way reviews are: one write that either arrives or fails. Today they are handed to Firebase, which waits for a connection by itself. The app then says "Keep this page open and it will be sent", but the request is lost when the app is closed, or set aside when the person logs in meanwhile. From now on:

| | In the form | On Home (request only) | Message |
| --- | --- | --- | --- |
| On its way | "Sending…" on the button, fields locked, also when the form is closed and opened again | "Sending your request…" | none |
| Arrived, form open | The last page | back to normal | none |
| Arrived, form closed | The last page, once, the next time it is opened | "Request sent" until it has been seen | "Request sent.", "Message sent." or "Application sent." |
| Refused, or no connection | "Not sent. Check your connection and try again in a moment." above the button, until the next try or a change | "Your request was not sent. Open it to try again." | the same words, only if the form is closed |
| No answer after 20 seconds | "We could not confirm that this was sent. Check your connection and send it again. It cannot arrive twice." in the same place | as above | as above |

Each text gets the number of its document when it is first sent, and a second try of the same text uses the same number, so it cannot arrive twice. If the first try turns out to have arrived after all, that counts; a failure that is reported so late changes nothing. A change of account that clears the forms (rule 8) also drops what is still on its way, so nobody is told about something another person sent.

Reviews keep their own way of sending and its patience. While one is on its way its form is locked, and the notice for a slow connection stands above the button until the result replaces it. Whenever a job's review is stored, in time, late or from another device, an open form for it closes.

The note to staff that someone was blocked keeps today's way too: nobody waits for it, and it goes out once there is a connection.

### Each form

**Get matched.** Three pages, "Get matched", "Details" and "Contact", with a slim progress line and "Step 1 of 3". The sheet opens at the step where the draft is, with the steps before it behind it. Pages 2 and 3 show the chosen project type at the top. A type passed by a guide, a checklist or an answer in Ask is chosen on page 1. If a request for another type has been started, the app asks: "You have started a request for a kitchen remodel." (Continue it, Start a new one). "Start over" at the end of page 1 empties a started request, after a question.

1. Project: the six types as rows with drawing, name and description, a check mark on the chosen one; when to start; postal code (optional). The start time is no longer preset to "As soon as possible": with the button always in reach, people could send that without having seen it. When nothing is chosen, staff read "Not given".
2. Details: the description; the budget (optional).
3. Contact: the notice for a postal code outside the area; signed out, "Log in or create an account to track this request"; name, email, phone (optional); what happens next, in three lines. The button is "Send request".
4. Request sent: today's text, the offer of an account for signed-out people, the type's checklist and guides, "See your requests" for the account that sent it, "Send another request".

"Not sure how to describe it? Ask the assistant" stands on pages 1 and 2, as today. It opens Ask inside the sheet, and Back returns to the form.

**Log in / Create your account.** The logo at the top of Log in. Today's fields, checks and messages; the reason for a failed sign-in goes when a field changes; the button says "Working…". "Forgot password?" uses the email typed above it, says so under that field when there is none, and otherwise gives the same answer whether or not the account exists. The eye button shows the password, and stays in line with its field at every text size. The note about Google stays. The two pages replace each other; name, email and the Terms tick carry over, passwords do not. The Terms tick works with VoiceOver as in the review form: a double tap ticks it, the links are actions.

Opened from Account they are a sheet of their own, which closes when the sign-in is complete. Opened inside a request, both Back and a completed sign-in return to that page. For a new account the sign-in is complete once its name has been set. The account's record in the database is written once, in the background, with the typed name: nothing waits for it, and if it cannot be written, the next log-in or start of the app does it. If setting the name fails, the account exists all the same, so the sign-in still counts and the name can be corrected in Profile. If someone is already signed in, the two do not open.

**Write your review.** Today's form, checks, notes and draft, with "Send review" fixed at the bottom.

**Contact us.** The team's address, name, email, message. The last page has today's text with the note about the spam folder, the guides, the checklists, and "Send another message", which keeps name and email.

**Report a review** is the same form with that title and today's prepared lines. Each review has its own report draft, because the prepared lines name the review: a report on another review starts with that review's own lines, and a message someone had started in Contact is no longer replaced. Name and email are shared with Contact.

**Apply to join.** The last page has today's text and "Send another application".

## Look

| | Now | 1.3.0 |
| --- | --- | --- |
| Large titles | Archivo 30 in the page | Archivo Display 34 in the bar, shrinking to the small title |
| Small titles in bars | none | The system font, 17 semibold |
| Titles in pages (a guide, a contractor, last pages) | Archivo 30 | Archivo Bold 28 |
| Everything else | Archivo | The system font at iPhone sizes: text and rows 17, second lines 15, small print 13, headings 20 semibold. All follow the phone's text size |
| Background | White, bordered cards | Pale brand blue-grey `sheet` with white groups; guides and legal pages on white |
| Line breaks | Where a line is full | As in iOS's own labels (`lineBreakStrategyIOS`): the second of two lines does not hold a short word alone. In texts of three lines and more the last one may |
| Page margins | 20 points | iOS's own beside a large title, so that a page's lines begin where its title does: 16 points in a window less than 414 points wide, 20 from there on |
| Rows | Bordered list | Grouped rows at least 52 points tall, inset lines between them, corners of 14, a chevron only where a screen slides in. It has the grey of a field's edge (3.6 to 1), calmer than the words beside it, and so have the plus and minus beside a question. Chevrons and the round marks of ticks grow with the text up to 1.6 times |
| Fields | Bordered, label above | The label stays above the field, never inside it. A white field with a thin border; an error takes the hint's place, with an icon and a red border, and is read with the field |
| Choices | Circles, cards | Rows with a check mark on the chosen one |
| Nothing to show | A line or two at the left | One sentence in the middle of its line, 40 points below the bar, in the grey of second lines, and beneath it, also in the middle, a second button for what can be done about it, if anything |
| Main button | Orange with a hard offset shadow | Flat orange, 50 points tall, corners of 12, dark text, slightly deeper orange when pressed |
| Second button | Outlined | Soft grey-blue fill `sheet2`, dark text, or red where it cannot be undone |
| Links in text | Underlined | Semibold in a dark brown-orange `#8a5200`, no line. Orange itself is too pale for text on white (contrast 1.9) |
| Bars, icons, chosen tab | Orange mark above the tab | Dark `ink` for the chosen tab and the bar's buttons, grey for the others |
| Orange is used for | Many things | The main button, ticks, stars and bars. Orange alone is too pale to be seen well. So the stars keep a thin dark edge: nothing but the orange tells how many there are. Ticks and bars have none: a tick is itself dark, and beside every bar stand the words that say the same |
| Drawings | Decoration on many pages | House on a new person's Home; the six types in Guides, Checklists and the request form; the envelope on last pages |

The corners, sizes and spacing above are the target; the builder adjusts them on the simulator where iOS 26's own parts make something look wrong next to them.

## Words

- The app's own short texts live in one file that the tests can read. Texts from the website stay where they are and are used unchanged wherever this document does not name another text.
- Titles: Home "Your renovation"; Guides; "Kitchen guides"; Checklists; "Kitchen checklist"; Ask; Account; "Your requests"; "Reviews"; "Profile"; "Help centre"; "How it works"; "For contractors"; "How we review contractors"; "About TopBuilder"; "Privacy Policy"; "Terms of Service"; "3D tour"; "Get matched", "Details", "Contact"; "Log in"; "Create your account"; "Write your review"; "Contact us"; "Report a review"; "Apply to join". A guide and a contractor carry their own names.
- The Help answer about the assistant changes from "Choose Ask at the top of any screen." to "Open the Ask tab." with its test.
- Three notes from the dropped introductions stay in small print, because they matter: guides are general information, ticks are saved on this device, and each room of the 3D tour is an example.
- What the app runs on is "this device" in the app's own words, not "this phone": it runs on iPads too.

## Messages, questions and vibration

- The short message (toast) stays for small confirmations and for results that arrive after a form is closed. It moves from the bottom to the top, just under the status bar, where there is no keyboard, tab bar or fixed button to cover it. It is drawn in the tabs and in an open sheet alike, lets touches through, is spoken once, and never moves VoiceOver's place.
- Questions use the system's dialogs through the shared `ask()`, now also for Clear ticks and Log out.
- Vibration: a light tick for a checklist item and a star; the "success" pattern for a request, message, application or review that has been stored. Nothing else. If the phone cannot do it, nothing happens.

## Accessibility

- Everything that works with VoiceOver today keeps working: spoken counts on the Account tab, stars as groups of choices, ticks as boxes, bars with values, dates and names in full, the actions on Terms boxes, Report's own label, the start of an answer in Ask.
- The words in the bars keep their size when the phone's text size changes, because the library draws them that way. So nothing is said only in a bar: every page and form can be understood without reading its title.
- Large and small titles are headings. A screen hidden under another or in another tab is not reachable.
- Touch targets are at least 44 points. Above 1.4 times the normal text size, fixed buttons move into the page, tiles go to one column and rows wrap. The sign of a point in a list, such as a tick, then stands in the point's first line instead of beside all of them, so that a long word has the page's whole width: a phone breaks a word in the middle that is longer than its line. The line beneath Ask's field grows up to 1.4 times, because it takes its room from the conversation; the line that begins the conversation grows with the rest. What is typed there grows up to twice: the field stands fixed too, and the words that stand in an empty one would not fit in it beyond that.
- Colours: text at least 4.5 to 1, meaningful marks at least 3 to 1 against their background.

## State and data

- **Requests** get a store at app level like the one for reviews, because Home and Your requests both show them. It loads at sign-in, after a request has arrived, and on "Try again"; quietly on pull, and when Home or Your requests comes into view or the app returns to the foreground and the list is older than 30 seconds or failed. A quiet failure keeps the list; after a pull a message says so. A load that fails is followed by one more, quietly, two seconds later: the connection often comes back a moment after the person. The requests are read with Firestore lite, as the reviews are, and no answer within ten seconds counts as a failure. An answer that comes later still counts, as long as nothing newer has answered: on a very slow connection the list then appears by itself. The full client, which reads them today, lets more and more time pass between its tries while there is no connection, and the list then comes long after it. An answer for an account that is no longer signed in is dropped.
- **Reviews** keep their store and its rules. Home reads the same store, and after a failed load asks it to try again as the Reviews screen does; showing Home never causes a second load of a list that is there. A load waits twenty seconds for its answer, and one that comes later still counts, as for the requests. What need not wait for another answer is asked for at the same time, so that on a slow connection "To do" is there with the rest of Home and does not push it down.
- **Screens stay alive** now when another covers them, which today's screens do not expect. Each one that relied on being rebuilt gets an explicit rule: reviews and requests refresh when they come into view (above); a contractor's profile refreshes quietly when it comes into view, and on return to the foreground only if it is the visible one; a form that is not on the screen never moves the person.
- **Typing in one form does not redraw the screens under it**: the single app context is split by subject (account, forms, checklists, requests, reviews, messages). Four things appear today only because everything is redrawn at once, and become state of their own: the account's version number (after "I have verified" or a saved name the sign-in library changes the same object); which review is being sent, and that it ended; the clock that moves jobs between groups; review drafts, which are kept apart from the list of reviews.
- **Drafts** of the request, Contact, each report, the application and the log-in fields stay in memory at app level while the app is open; review drafts stay on the phone.
- **Deleting an account** sends with Firestore lite, the message to staff and the end of the account's record alike: each arrives now or fails now, and can be tried again. The full client would wait for a connection without a word and send it later, whatever had become of the account by then. The record is read and written with lite as well. What is asked for about it goes one after another, and its end waits for a write that is still on its way: two requests can arrive in either order, and a record written after its end would outlive the account.
- **Passwords** exist only while their page is open, also under the Terms. They are never kept at app level, never passed between Log in and Create account, and gone after a sign-in, a sign-out or closing the sheet.
- **A test build** (the emulator switch) also sends the assistant's questions to a local address instead of the real service.

## Version, store and documents

- `app.json`: version 1.3.0 and build number 12, one above the last one used, so that a build made with Xcode on the owner's Mac, where nothing raises it, is right as it stands. `eas.json` says that the number in `app.json` counts (`appVersionSource: local`). `ios/` and `android/`, which a build on the Mac generates, are ignored by git.
- The only new native part is the vibration module, so a new build is needed (no over-the-air path exists).
- **Which Xcode** is decided in the first build step, by looking: an app built with Xcode 26.6, which SDK 57 gets by default, has a reported fault on iPhones with iOS 27: text shows behind the small title of a screen that has a large one. It is not reported for builds made with Xcode 27. The same app is built with both and looked at on iOS 27; if the fault shows, the release uses Xcode 27.1. **It uses 26.6:** the text shows with either Xcode as long as the bar is left to iOS, and with neither now that the bar has a colour (see "Decided on the simulators"). (A second fault, a large title that vanishes when a swipe back begins, cannot happen here: only the tabs' first screens have large titles.) `eas.json` then names the image, so that it cannot change by itself, and `app-store-checklist.md` names the version for a build on the Mac, with the steps (`npx expo prebuild --clean --platform ios`, check version and number, archive): a folder left from 1.2.0 would build 1.2.0 again. From April 2027 Apple wants Xcode 27 for every upload anyway.
- `app-store-metadata.md`: What's New for 1.3.0, and the review notes: what is new, Ask as a tab, Blocked people on Account's first screen, "Report a review" as a sheet, what the assistant sends. No sign-in details.
- `app-store-checklist.md` gets a section for 1.3.0. It includes what App Review needs again, because the accounts and jobs made for 1.2.0 were removed after the approval: two test accounts, one job to review with a recent completion date, one published pair of reviews. The owner makes them as for 1.2.0 and looks through the review screens on TestFlight with them.
- `README.md`, `docs/reviews-admin.zh-CN.md` and the root `README.md` are corrected where they describe screens. The staff guide gives the way for 1.2.0 and for 1.3.0 while both are in use.
- New App Store pictures, three for iPhone in each of the two sizes Apple's page names (6.3 and 6.9 inches) and three for iPad, come from simulators and replace all six; they show no contractor, review or rating. The script that took them from the web build goes.
- The work stays on its branch until the owner allows the merge. Merging changes nothing on the website.

## Where everything goes

The release is done when every line has been checked against the app.

| In 1.2.0 | In 1.3.0 |
| --- | --- |
| **Everywhere** | |
| Logo in the header, goes Home | The Home tab. The logo stays on the opening screen and in Log in |
| Back in the header; Android's Back button | iOS's back arrow and edge swipe; Android's button as today |
| Ask button on every screen | The Ask tab; inside the request, the link to the assistant |
| Get matched tab | Home's block, or the button beneath the requests sent; the buttons in guides, checklists, a contractor's profile, How it works, Your requests and Ask open the same sheet |
| Badge with the number of reviews to write | Account tab and the Reviews row |
| Messages at the bottom, system questions | Messages at the top, same questions, above sheets too |
| Pull to refresh in Account and a contractor's profile | There, in Reviews and Your requests, and on Home |
| Error screen with "Try again" | Same |
| **Home** | |
| Opening text and "Read the guides" | One sentence on the signed-out Home; the Guides tab |
| House drawing | Home of someone new |
| Six project types that start a request | First page of the request |
| How it works in three steps | Account → How it works; the three lines of what happens next in the request |
| Three things we do differently | How it works (reviews, 3D tour, assistant); the tour card on Home; the Ask tab |
| Recommended guides, "All 36 guides" | Home's three guides; the Guides tab |
| Checklist preview with ticks and type buttons | Home's checklist card (progress and the next item); ticking happens in the checklist |
| For contractors | Account → For contractors |
| Common questions | Account → Help centre |
| **Guides** | |
| Type buttons; the list grouped by type | Six tiles, each leading to the type's guides |
| Search, count, no match, Clear search | Search in the top bar. It finds what it found, and more (see "Guides") |
| Guide: line "Guides > type", minutes, "In this guide" | Gone; Back, and the type's checklist and guides at the end |
| Guide: date, picture, key points, next steps, other guides | Same page |
| **Checklists** | |
| Type buttons | List of six with progress |
| Share, clear, stages with drawing and introduction, related guides, Get matched | The checklist's own screen |
| **Assistant** | |
| Greeting and four suggestions; answers with links; the phone's own answers and their note when the service cannot be reached | Ask |
| Guided request: its questions, Skip, Cancel, what it reads out of the conversation, the draft card, Use this request, Start over | Ask, in the tab and inside the request |
| **Request** | |
| Form in a tab, stepper | Sheet with three pages |
| Link to the assistant, notice for places outside the area, log-in link, line about the Terms, what happens next | Same pages |
| Request sent: account offer, checklist, guides, See your requests, another request | Last page |
| **Log in, Create account** | |
| Fields, eye button, checks, Terms tick, Forgot password, Google note, switch between the two | Pages of the sheet |
| **Contact, Report, application** | |
| Address, fields, line about the details, spam-folder note, guides, checklists, another message | Sheet with a last page |
| Report with prepared lines, under every review the person did not write, signed in or not | The same form as a sheet, one draft per review |
| Application inside For contractors, another application | Sheet opened from that page |
| **Account** | |
| Signed out: picture, text, Log in, Create an account | Same without the picture |
| Picture or initial, name, email, verify banner | Account's first screen |
| Sections Requests, Reviews, Profile | Rows that open their own screens |
| Requests: cards, three statuses, older requests to a named contractor, empty and failed states | Your requests; the two latest on Home |
| Reviews: five groups, deadlines, "may not have reached us", hidden and blocked lines, client rating, Your public profile, the way to the contractor's profile | Reviews; those to write also on Home |
| Report and Block under a review; the question; Unblock all | Same; the list of blocked people on Account's first screen |
| Write a review: stars, text and its check, the name it appears under, Terms tick, notes, draft kept on the phone | Sheet |
| Profile: name, email, sign-in method, Delete account | Account → Profile, unchanged |
| Log out, in Profile | Account's first screen |
| More (three groups), version | Account's groups Help, Contractors, About; the version at the end |
| **Pages** | |
| Contractor profile: scores, services, area, how reviews work, reviews, Send a request, not available | Same content as a pushed screen |
| Help centre: groups, search, nothing found, Still stuck? | Same, search in the bar |
| How it works: five steps, their buttons, opened at a step, tour card, closing card | Same; the row of step buttons at the top goes, the buttons that open a page are rows, and the closing card keeps "Get matched" |
| For contractors, About, How we review contractors, Privacy Policy, Terms | Same content as pushed screens |
| 3D tour: six rooms with their sentences, viewer, notes, loading and failure | Same, opened from Home or How it works |

## Faults fixed on the way

- An old guide search still filters the list when a link opens it.
- A list chosen on Home does not change a Checklists tab opened earlier by a link.
- An assistant answer is lost when the person leaves within about half a second, and in the middle of a guided request the answer to the step with it.
- The assistant's conversation stays after a change of account.
- The assistant's draft and a report replace typed text without asking.
- The project type of a guided request, and answers the phone cannot read, are sent to the assistant service although the text says they stay on the phone.
- A request started for one project type is continued without a word when another type is pressed.
- The request and Contact neither scroll to errors nor announce them; the review form does not move the focus.
- A request handed over without a connection is lost when the app is closed, or when the person logs in before it has gone; one that arrives late is confirmed only when the person comes back to the tab, a message never.
- The Terms box in Create account has no VoiceOver actions for its links, and a double tap may open a link instead of ticking the box.
- The eye button for passwords drifts away from its field at larger text sizes.
- The keyboard covers the message at the bottom.
- In one-line fields the Return key only closes the keyboard.
- Two writers of the account's name right after Create account can leave the wrong one.
- Ticks made before the saved ones are read can overwrite them.

## Calls made without asking

The owner confirms or changes these together with the plan, before anything is built.

What people will notice:

1. On a signed-in Home the to-dos stand above the "Get matched" block. Most people have none, so for them the block is at the top. Once a request has been sent, the requests come first and the block becomes an ordinary button beneath them.
2. Guides and Checklists open with an overview (six tiles, six lists) instead of one long page with filter buttons.
3. "Log out" and "Blocked people" move from Profile to Account's first screen.
4. The 3D tour keeps a card on Home, because Home was one of only two ways to it.
5. The house drawing greets only people who have nothing of their own on Home yet; after that their own things come first.
6. Home has no log-in prompt; logging in is in Account and in the request form.
7. After a review has been sent, the sheet closes and the person is back where they opened it, on Home or in Reviews. Today the app always goes to Reviews.
8. A request no longer waits for a connection by itself: it arrives, or the app says that it did not (see "Sending").
9. The request's start time has no preselected answer any more; staff may read "Not given".
10. Small habits of a web page go: the row of step buttons in How it works, answers in Help that close when another is opened, the photograph on the signed-out Account.
11. An answer in the middle of a guided request may fit the room less well, because the assistant service is no longer told the project type. The promise that these answers stay on the phone matters more.

How it is built and checked:

12. The iPhone's own glass tab bar is used only if it passes the trial described above. It did not; the plain bar stays.
13. The release may have to be built with Xcode 27 instead of 26.6; the first build step decides. It decided for 26.6.
14. For checking on a real iPhone system, the build uses simulators on GitHub's Mac machines: one workflow file in the repository, running only on pushes to the work branch that touch the app, or by hand. It is free for a public repository, uses no secrets and only test data. Its logs and pictures are public like the repository, so it takes no pictures of screens with a contractor or a review.
15. After the navigation and Home are in place, I send pictures from the simulator. That is a message, not a stop: the work goes on, and changes are made when the owner answers. These pictures replace the drawings sent earlier.
16. The trial with two roles in the live database is not repeated: the code that reads and writes reviews does not change, and the new screens are walked through on simulators with test data. The owner sees them on TestFlight with the accounts App Review needs anyway.

## Testing

1. **Unit tests** (`npm run test:app`): today's 90 tests, with the Help answer changed. New ones for the rules that do not need a screen: what Home shows in which state and order, which guides it picks, the next item of a checklist, which list is in use, when the requests reload and what is dropped, sending once or twice against the real rules in the emulator, which answers in Ask are sent, the table of routes and the website's page names, the app's own texts.
2. **Browser check** (`npm --prefix test/rules run check:app`): today's 13 steps prove the same things as before, rewritten where the redesign moves what they look at (the count on the Reviews row, log out, blocked people, the failed send above the button, How it works opened at its reviews step), with helpers that measure the real bar, fixed button and tab bar. New steps for what has never been covered: Home signed out and in, with loading and failing; search; ticking and clearing; the whole request form with a request that arrives in the test database, a failed send and a second try; creating an account from the request form; Contact and reports on two reviews side by side; the application; Ask with a stand-in for the service, which shows what is sent; drafts after closing sheets; what a change of account clears and what stays; that a hidden screen never moves the person.
3. **Simulator run** on GitHub's Macs: builds the app against the test database and walks through the main ways on an iPhone SE with iOS 18.6, an iPhone 17 with 26.5, an iPhone 17 Pro Max with 27.0 and on one iPad. It checks what the browser cannot show: titles that shrink, slides and edge swipe, header search, sheets and swiping them down, the fixed button above the keyboard, the message above a sheet, the clock's colour over a sheet, pulling to refresh, large text. It saves pictures. The test data is the browser check's own, named as test data; screens with a contractor or a review are walked through without pictures, and those pictures come from the web build and stay private.
4. **On the owner's iPhone and iPad, through TestFlight**: vibration, VoiceOver, the feel of the swipes, the review screens with the App Review accounts, one real request marked as a test, the 3D tour, and an update over 1.2.0 with its sign-in, ticks and drafts still there.

Done means: all four levels pass; every line of "Where everything goes" has been checked against the app; and pictures of each screen next to 1.2.0 show no website page left.

## Left to the builder

- File layout, names of routes and stores, and how the shell in `App.js` is divided.
- Whether the bars of opened screens and of the sheet are solid, in the page's colour, or see-through as iOS 26 draws them. Both are compared in the first build step on iOS 18, 26 and 27. What counts: the title is readable at every scroll position, nothing shows through it, and no page starts underneath it. Decided: solid (see "Decided on the simulators").
- Exact spacing, icons, and which existing components are changed or replaced.

## What is known about the parts (for the builder)

Collected from the packages' source, a trial app, the emulator and Expo's and Apple's pages in December 2026. Points marked * are read from source or reports and not yet seen on an iPhone. What the first runs on simulators showed is worked in (iOS 18.6, 26.5 and 27.0 on iPhones, 26.5 on an iPad).

- Install with `npx expo install @react-navigation/native @react-navigation/native-stack @react-navigation/bottom-tabs @react-navigation/elements expo-haptics` (7.x and ~57.0.3). No installed package changes. Do not let react-native-screens move to 4.31, which the current native-stack is developed against; `letterSpacing` in titles and a few newer options do nothing with 4.26.
- A tab and its first screen must not have the same name. The tab navigator needs `headerShown: false`.
- `navigate` to the screen type already on top changes it in place; `push` opens another. Do not use `getId` against double presses: a guide that is already open further back would be pulled to the front, scrolled to where it was left, without a slide. Compare with `navigationRef.getCurrentRoute()` instead; it is right immediately after a push. Parameters are replaced unless `merge: true`.
- One root screen for the sheet, presentation `modal`, with a stack inside. Pushed with `{ state: { routes: [{ name }, …] } }` it opens at a later page with the earlier ones behind it. To leave it use `popTo("Tabs")`; `navigate` would open a second set of tabs above the sheet. A page for the tab beneath is pushed in that tab's own stack after closing: given to `popTo` as `screen` it changes a page of the same kind in place, and the guide the person was reading is gone. To show a tab from the top, give it a new route with `reset`; new pages in its old stack slide in like one more page.* For rule 8, reset the state but keep the key of the Tabs screen, or the whole app slides in like a new screen.*
- `formSheet` stretches the scroll view under a fixed button.* Showing or hiding a sheet's bar while it is open rebuilds the page and loses what was typed. A second sheet opened while the first is closing may never appear and block everything, and removing two open sheets at once leaves a black screen.*
- Large titles need a ScrollView or FlatList as the very first view of the screen, for as long as it is open, with `contentInsetAdjustmentBehavior="automatic"`. With any view around it, even the one that makes room for the keyboard, the title stays large and lies over the text. So a page with its field in the bar stays as tall as it is beneath the keyboard, and can be scrolled by as much further as that covers of it (`contentInset`, from `useKeyboardInset` in `src/keyboard.js`). It needs that although dragging the page closes the keyboard: VoiceOver scrolls without dragging.* It must not get shorter instead, as Guides did at first: once it gets taller again under the finger that closes the keyboard, it jumps up by 70 to 180 points, on all four (run 53234340715). React Native gives it its new middle first and its new height after that. For a moment less of it lies beneath the bar, and iOS moves a page that is at its top along with that, and not back again while the finger is on it. The ScrollView has to be there from the first drawing (loading and empty states go inside it).*
  - Behind the small title the bar needs a colour (`headerStyle`), or on iOS 26 and later the page's words show there. The large title then needs `headerLargeStyle: { backgroundColor: "transparent" }`, or it is not to be seen from iOS 26 on. Both together do on iOS 18.6 as well, without the blur that was planned there.
  - On iOS 26 and later no `headerTransparent: false` (one combination freezes the app), and no `headerBlurEffect` together with `scrollEdgeEffects`.*
  - The resting place is above 0. What scrolls to 0 stops with the title collapsed, 52 points short; going to the top needs `scrollToOverflowEnabled` and the offset seen at rest. Under a see-through bar every other place on the page counts from there too.* Eleven scroll calls in today's screens assume 0 is the top.
  - Where the whole page fits on an iPad, as Home, Guides, Checklists and Account do while it is held upright, somebody may push it up all the same. It then comes to rest half a point below its top: the large title comes back with it, and where the two meet the movement ends. iOS takes that for a page that was scrolled. After a page that was opened from it, it has its small title, and all of it stands 52 points further up (run 53250780720, each time; on the iPhones it is a third of a point at most, and iOS puts that right by itself). So `Screen` sends such a page to its top as soon as it rests (`onMomentumScrollEnd`). To send it there only when it is in front again is no way: it lands 52 points too low then (run 53254584876). And it is done on an iPad alone, once for each time that a finger has pushed the page, and not in a search.
    - React Native tells the end of what the app itself moves in the same way. While a search is open on an iPhone with iOS 26 or 27 the bar is a trace higher than where the page comes to rest: the two went on after each other without an end, and as the search was closed the page was pulled back, 106 points too high (25 of 40 times in run 53266444943, and never without that).
    - In a search the app knows the page's top by the bar's height, and hears only after the page has come to rest that the large title is back. So an iPad's page that somebody had pushed up in a search was put 50 or 100 points too high (run 53271984586). Left alone it is right there, also after a page that was opened from it.
  - iOS cuts off a large title that does not fit on one line. "Your renovation" is 303 points wide at 34; the narrowest iPhone has about 343.
- Search in the bar (`searchOptions` and `useSearch` in `src/nav/header.js`): text arrives as `event.nativeEvent.text`. With `placement: "stacked"` and `hideWhenScrolling: false` the field is in the bar from the start on all four, and its clear button tells the app. Without the first, iOS 26 may move it to the bottom of the screen and iOS 27 may lose the clear button's event;* without the second it starts hidden, and may have no height on the Help centre.* `autoCapitalize: "none"` as well. Whether iOS corrects what is typed there cannot be set, but it does not: it proposes other words above the keys and puts none of them in, neither with a space nor with the Search key nor as the page is dragged. "curbless", "waterproofing" and even "teh" stay on all four, where the field in Ask makes "the" of "teh" (run 52942692427; the test in `test/simulator/swipe/` presses iOS's own keys for it, as what Maestro or `typeText` enters is corrected nowhere). What it does write there by itself is a curved apostrophe, and a full stop for two quick spaces. The field keeps its own text: `cancelSearch()` through its `ref` empties it and tells the app, `blur()` closes its keyboard; `clearText()` tells nobody, and `Keyboard.dismiss()` does not reach it. Its grey hint is in iOS's own colour, which cannot be set: about 3 to 1 on the field's ground.
  - An iPhone ends a search with a button beside the field, "Cancel", from iOS 26 on a cross that VoiceOver calls "Close". An iPad has none: there the search ends by itself, when the keyboard closes with nothing typed, or when the field is emptied while it is closed. The app is told of each as of "Cancel" (run 53234340715). It is told too that the field was left (`onBlur`), just before or just after that, but not always: nothing goes by this one.
  - While a search is open on an iPhone both titles are gone and the bar is about a hundred points lower than at rest: 72 points instead of 168 on the iPhone SE, 122 instead of 228 on the iPhone 17, 116 instead of 222 on the Pro Max. In the Help centre, which has a small title only, it is 44 to 54 points lower. On the iPad it is 198 points high with the large title and 146 with the small one. A page that then goes to the place where it rested leaves that much empty above its first row, as Help did at first. So a page with a search reckons its top from the height the bar has just then (`searchBar` of `Screen`, from `useHeaderHeight`). `Screen` itself must not read that height: in the web build it becomes 0 for a page that another one covers, and every page would be drawn again.
  - An iPad's title stays in the bar while somebody searches (`hideNavigationBar: false`). iOS would take it away and bring it back at the end, and after that the page stood anywhere but at its place, 65 points too high or 52 too low. Most of all that went wrong where the page fits the window, as Home and Guides do on an iPad held upright: there the tab did not always put it right either (runs 53225174931 and 53234340715; the second tried three ways to follow it). With the title left alone two things remain. What is found from further down has to begin beneath the small title: also there the top is reckoned from the bar as it is just then. And once the field is emptied the page goes to its top, where the large title comes back into the bar: iOS lets the bar grow by 52 points then, and moves the page down by as much again, 57 to 93 ms after it has got there. So the page goes there at once, and slides there once more 250 ms later (`useSearch`). Where a search begins beneath the large title, an empty strip stands above the field once the results are scrolled (picture `guides-typed-end` of the iPad): iOS brings no small title there. It is iOS's own, and nothing is built against it.
  - The key with which an iPad's keyboard can be closed leaves the search open. No test presses it: a simulated iPad shows no keyboard any more after it, also in an app that is started anew.
- A phone moves a page, and closes the keyboard, only under a finger that is put down on something in it. Below the last row of a short page, and beside the words of a reading page on an iPad, there is nothing, and there nothing happened: with one guide found the keyboard stayed open (run 52914359372). So an empty view lies behind everything on a page and reaches far beyond its edges with `hitSlop` (`Screen` in `src/ui.js`). Ask's conversation, which is no `Screen`, has it too (`Behind` there).
- Buttons in a bar are iOS's own (`unstable_headerLeftItems`, `unstable_headerRightItems`) and their options never change while the screen is open: a changed option can swallow a press, and on iOS 27 a button drawn by the app also scrolls the page to the top. With VoiceOver on, closing a sheet with a button drawn by the app and then opening a tab for the first time can hang the app.* The browser build needs `headerLeft` and `headerRight` beside them; `barButton` in `src/nav/header.js` gives a button for the right end of a bar with both.
- The phone's page for sharing (`Share` of React Native) opens in the middle of the screen on an iPad, as in 1.2.0, because a bar's own button is no view that it could be hung on. From iOS 26 on a press beside it goes on to what lies there: on 26.5, on 27.0 and on the iPad it ticked a row of the list, on 18.6 it did not (run 53008748347). A quick press beside it closes the page on all four, and from iOS 26 on so does a finger drawn over what lies there. A press of three seconds leaves it open, and the next one closes it. The app is told each time that the page has closed, from iOS 26 on 0.3 to 0.8 seconds after the finger was lifted. It is told nothing when something begun there, such as a reminder or a file, is given up, but then the page is there again, and closing it is told. A second page can open while the first still closes, and only then is the first one's closing told (runs 53037409355, 53043590871 and 53049494243). So a list lets a press on a row count for nothing if the page was open when the finger went down, as far as the phone had told (`sharing` in `src/screens/checklists.js`), and any other page that shares and has something which a press changes at once has to do the same. "Get matched" beside it, on the iPad, opens the app's sheet while iOS still closes its own page, and "Close" closes it as always. The arrow in the bar, on the iPhones with 26.5 and 27.0, does not get the press that closes the page: it is iOS's own button, and leads back with the next one (run 53065321131).
- The keyboard: on an iPhone the sheet ends at the bottom of the screen, so the fixed bar is lifted by the keyboard's height as iOS reports it and by nothing else. `KeyboardAvoidingView` lifts too little in a sheet, by the sheet's distance from the top, unless it is told that distance (`SheetTop` in `src/nav/navigator.js`). In a tab the page ends at the library's tab bar, which stays under the keyboard, so Ask's input is lifted by the height of that bar less. On an iPad held upright the sheet is as wide as the window and goes down to its end, not in the middle as was thought. On its side it does stand in the middle, 936 points wide and from 42 to 768 of 820 high, and stays there while the keyboard is open (iOS 26.5, run 53077356123). In a smaller window, and on an iPhone that unfolds, it may do so too, and move.* So on an iPad and on such an iPhone the button is in the page. Ask's input is fixed there too, and is lifted by what the keyboard covers of the sheet, reckoned from where a sheet in the middle ends (`useFootRoom` in `src/keyboard.js`; `SheetFoot`). That iPad's stands 5 points above the middle, and the input that much farther above the keyboard. Only the page in front is lifted. It goes up together with the keyboard, because the change is announced as an animation that takes as long (`Keyboard.scheduleLayoutAnimation`). That may be announced only if a part of the page will go along with the keyboard (`useKeyboardHeight` sees to it), because what is moved so is whatever the app changes next. Announced for each keyboard, it took hold of Guides as a search was cleared: there the page came to rest 58 to 68 points too low on the iPhone SE (the same run and 53086311299). `automaticallyAdjustKeyboardInsets` has a known fault in React Native 0.86.3 that can leave empty space in another screen.
- iOS closes the keyboard together with the page that is left, and opens it again on the way back: behind a guide as behind the sheet, on all four (run 53093503066). But what stands on the keyboard goes up only once the app knows that page as the one in front, and behind a guide that is when it has come to rest.* And at three of eight tries a key of such a keyboard could not be pressed by XCTest. So the app closes the keyboard itself before it opens a page (`go` in `src/nav/open.js`), and then it stays closed (run 53100054625). That does not reach a search in the bar.
- A field that grows with its text is measured by the text that React Native knew before the app changed it, and not again. What is typed makes it grow; but once its text had been sent, Ask's empty field stayed as tall as that text, on all four (run 53086311299). Any other change of the field has it measured anew, so an unseen one follows each text (`Writing` in `src/screens/ask.js`).
- The message is an ordinary view, drawn over the tabs and again inside the sheet, because a native sheet covers the app's root view; only the one in front shows. react-native-screens' `FullWindowOverlay` is not used: it takes VoiceOver to itself whenever it appears, and one that stays in place lies under any sheet opened later.*
- The clock over an open sheet: today the app sets one colour for everything, which leaves dark text on a dark background. With `UIViewControllerBasedStatusBarAppearance` on in `app.json` and no `StatusBar` component on iOS, react-native-screens answers iOS for each screen, by its source with dark unless a screen says otherwise. iOS 26.5 still turned the clock white by itself over a dark part of a page, white on the white bar, until `Tabs` said "dark" (`statusBarStyle`). While a sheet is open the screen beneath it is asked. Before iOS 26 an iPhone draws that screen back on black, so there `Tabs` says "light" for that time. From iOS 26 on the screen stays where it is and is only dimmed, to a light grey on which a light clock has 1.6 to 1 and a dark one 13 to 1; on an iPad it was never drawn back. So the clock stays dark there.
- The native tab bar (`@react-navigation/bottom-tabs/unstable`) works with react-native-screens 4.26, throws in the web build, wants SF Symbols, passes no test id on, and has no option for a spoken name. iOS reads the badge by itself, as the tab's value; iOS 26.5 leaves it out. It lies over the page, on an iPad at the top, and the library does not tell a page how much it covers. Giving the open tab a new route makes it report a tab that no longer exists. The app uses the JavaScript bar (see "Decided on the simulators"); there `tabBarAccessibilityLabel` has to be set.
- Sending: Firestore lite writes once and keeps no queue (`sendNow` in `src/services.js` and the reviews use it). A document written a second time under the same id is refused by the rules (`permission-denied`) and changes nothing; tried on the emulator with this repository's rules, for requests and messages, signed in and signed out. A refusal after an earlier try without an answer therefore means that the earlier one arrived.
- The web build draws a 64-pixel bar with the title as a heading and a back link named "{title}, back"; sheets are full pages; large titles, haptics and slides have no effect; tabs visited before stay in the page behind the current one, hidden from roles but not from plain text searches.
- Vibration calls reject when the installed build lacks the module, so they are always caught.
- On a 3x screen (every iPhone here but the SE) a text can lose its last line. React Native makes a text's box as high as its lines, in whole pixels, and Yoga, which lays out the page, reckons with 32-bit numbers, which cannot hold a third of a point. On a long page, or for a long text, the box now and then comes out too low, by a ten thousandth of a point or by a whole pixel, and iOS leaves out the line that does not fit. So every text has a hundredth of a point of padding beneath it (`roomBeneath` in `src/theme.js`), with which Yoga rounds the other way. Of 78 texts put where it happens, both iPhones 17 lost the last line of 17 at the ordinary text size and of 48 at an accessibility size without that padding, and of none with it. Texts are drawn by one part (`Text` in `src/ui.js`), never by React Native's own, and none has a height of its own. An icon is a text of one line and gets the same padding; without it none of 30 was lost.
- An icon can stand within a text, but has to be told twice how large it is there. React Native multiplies the size and the height of the lines of each part of a text by the phone's text size, unless the part says that it does not grow. An icon says so with `allowFontScaling`, which React Native does not pass on for a text within a text, only `maxFontSizeMultiplier` (`TextNativeComponent.js`): so every icon is given that too (`Icon` in `src/ui.js`). And iOS gives all lines of a text the height that its first sign asks for (`RCTAttributedTextUtils.mm`). An icon that does not grow would ask for the lines of a small text there, and large ones would lie over each other: so a tick in large text is told the height as it is now (`Point`). With the second and without the first the lines were 115 points high instead of 54 (run 53297257197). The web build shows neither; `fitsAPhone` asks the app for both (`uneven`).
- A line whose parts are to go under each other when they do not fit (`flexWrap`) stays one line on a phone while only one of them can both grow and shrink: Yoga does not measure that one, and its words end up one letter below the other. The web build measures it, and wraps. So another part gets `flexShrink: 1` as well. The browser check asks this of every page it takes a picture of (`linesWrap` in `test/app-check/page.cjs`).
- Twice a phone laid out Home otherwise than the web build, which is what the browser check measures; both come from Yoga and were the same on all four simulators (run 52847627151). In a line that can wrap (`flexWrap`) it forgets the negative margin of a part that stands at the line's start (`alignSelf: "flex-start"`): "See all" stood ten points lower than its title until it was given the line's middle (`titleLink` in `src/ui.js`). And a view with a `maxWidth` and an `aspectRatio` gets its height from the width it had before its `maxWidth`: the drawing took the room of one as wide as the page. So its width is on one view and its shape on another (`HouseDrawing`). `testHomeIsLaidOutAsInTheWebBuild` in `test/simulator/swipe/` measures both on the phone. With a `maxHeight` it is the other way round: there a phone makes a view with an `aspectRatio` narrower, so that it keeps its shape, and the web build does not. So the drawing of a tile stands in the middle of a view that is as wide as the tile (`tileTop`).
- An icon is a sign of a font, and VoiceOver reads it as a part of the row or button it stands in. `aria-hidden` keeps it out of that name, on iOS as on Android and in the web build; so icons are drawn by one part only (`Icon` in `src/ui.js`).
- A phone set to smaller text makes the lines lower too, down to 0.823 of their height, and React Native sets no limit to that. A button that is as tall as its words and the room around them is then too small to be touched, 41 points instead of 44. So all that is pressed says how tall it is at the least (`minHeight`). The web build by itself neither grows nor shrinks a text, so the browser check asks every page it takes a picture of for what a phone needs and such a picture does not show (`fitsAPhone` in `test/app-check/page.cjs`). A test build can be told to draw its texts larger (`withTextSize` there): then the check also sees whether a page follows them, and whether a word breaks or a part is cut off. For that all parts of the app ask one place for the text size, never the window itself (`useTextSize` in `src/text-size.js`).
- A sheet closed from JavaScript sends no `transitionEnd`: its page is gone before the slide ends.* What has to wait for it waits a fixed time. A page name the library does not know shows the first page, or nothing, without a word, and `state.routeNames` does not exist before a stack has been drawn; so names are checked against the app's own table.
- EAS builds SDK 57 with Xcode 26.6 (iOS 26.5 SDK) unless told otherwise; `eas.json` names that image, `macos-tahoe-26.5-xcode-26.6`. The one with Xcode 27.1 is `macos-tahoe-26.6-xcode-27.1`. SDK 57 supports Xcode 27 with `ios.enableSceneSupport`, which the app already has. Apps built with either get iOS 26's new look for sheets, search fields and bar buttons on iOS 26 and later.
- GitHub's standard Mac machines, free for public repositories, at most five at a time: `macos-15` (iOS 18.5 and 18.6), `macos-26` (Xcode 26.6; iOS 26.2 to 26.5) and `xcode-27` (Xcode 27.1; iOS 27.0 and 27.2). An app built on one can be installed on the simulator of another. All have Node 24 and Java 21.
- Maestro 2.14 drives the simulators from a script (press, type, swipe, picture). It is known to fail at typing on iOS 27.2, so the run uses 27.0, where it does not. Starting it takes about two minutes on these machines, so all flows run in one go. It cannot type into a hidden password field where iOS offers to fill it in; the eye button is pressed first. `scrollUntilVisible` takes what lies under a bar for visible, and with `centerElement` it scrolls once more for whatever stands in the last third of the screen, by about six tenths of its height. So a button can end up under the bar, where the press that follows misses it, as "Log in" did three times out of six in run 52867308964. A flow scrolls until what stands below the button is in sight. A condition waits until it is met, also one that something is not there: in run 53139182382 seven seconds for a button to go. So `assertNotVisible` lets a short message pass, and a flow that pulls a page down looks for the message that it could not load (`flows/parts/pull.yaml`). Maestro's finger jumps, and iOS does not take it for one that comes from the edge of the screen; that swipe is tried by a small XCUITest after the flows (`test/simulator/swipe/`). Of several things with one name Maestro takes the first that iOS tells it of. On iOS 26 and 27 that is the page's button and not the one with the same words in the question above it, so a flow says which it means (`rightOf: "Cancel"`). What stands on an iPad's page for sharing it does not see (run 53002203106), only what iOS lays around that page on all four, under the name "dismiss popup" (run 53043590871).

## Decided on the simulators

December 30, 2026. The first build step had to settle three things by looking: the tab bar, the bars at the top of the pages, and the Xcode for the release. It also tried the swipe from the left edge.

A test build held both tab bars and the kinds of bars named below; the later kinds came in a second and a third one. A script walked through them on an iPhone SE (3rd generation) with iOS 18.6, an iPhone 17 with iOS 26.5, another with iOS 27.0, and an iPad Air 11-inch with iOS 26.5, held upright. Below they are called 18.6, 26.5, 27.0 and iPad. Each was built with Xcode 26.6 and again with 27.1, and what came from 27.1 was looked at on all four in the first run and on 27.0 in the later ones. Where nothing else is said, a picture is of the app from 26.6.

The names in code font in the tables, such as `plain-account`, are pictures, and those with `film` short films, from the simulator runs 52661903443 (tab bars; bars `clear`, `hard`, `solid`, `paper`), 52668159315 (`chrome`, `strip`, `edge`) and 52673445638 (`crisp`, `ink`). GitHub keeps them for a week. **Bold** marks what does not hold. "Not seen" means that no picture shows it. Numbers are contrasts, so many to 1; text needs 4.5.

### The decisions

1. **The library's plain tab bar stays, on iPhones and iPads too.** iOS's own had to hold at every point without workarounds, and it does not: on iOS 26.5 the number on the badge is not read out; the open tab pressed again stops short of the top; on iPhones Ask's field lies beneath the bar; a link within the open tab leaves an error; on an iPad the bar takes the place of the small titles. The owner is told, with the pictures of Home, that the flat bar stays for now.
2. **On pages with a large title** nothing lies behind the large title, and the page's colour with a thin line behind the small one (`ink`). Of the nine kinds tried it is the only one that holds at every point on all four. iOS's search field goes with it as it is (December 31, see "The bar with the search field").
3. **On every other page and in the sheet** the bar has the page's colour and a thin line (`solid`), as before. Since January 2 that line is missing while a page that is there to be read rests at its top, as on the first screens, and comes as soon as it is scrolled (`noLineAtTop` in `src/nav/header.js`): on a guide, the guides of a type, a checklist, Your requests, Reviews, How it works, How we review contractors, About, the 3D tour, the Privacy Policy and the Terms, the last two also in the sheet. It is there at all times on Ask, which goes to its end by itself, and on a page with a form, with something fixed at its foot or with a search in its bar.
4. **The clock is dark, and the app says so.** Left to itself, iOS 26.5 turns it white over a dark part of a page, white on the white bar. Only over an iPhone's open sheet before iOS 26 is it light.
5. **Xcode 26.6 builds the release** (`eas.json` names its image) and the simulator run. With the chosen bars nothing shows behind a small title on iOS 27.0; with the bar left to iOS the page's words show there whichever Xcode built the app.

### What follows for the pages

- With the plain bar no page needs an inset: it ends where the bar begins, so neither its last line nor what stands at its foot is ever covered. The bar's height, 49 points and the safe area beneath it, is 49 on the iPhone SE, 83 on the iPhone 17 and 69 on the iPad. A page learns it from the library's `TabBarLayoutContext`, which is empty in the sheet.
- The keyboard covers the bar, and the bar stays where it is. What stands at the foot of a tab's page therefore goes up by the keyboard's height less the whole height of the bar.
- A page with a large title begins with its ScrollView, with no view around it, and keeps `scrollToOverflowEnabled` (see the notes above).
- A button that stays at the foot of a page, with the line that belongs to it, is that page's `bottom` (`BottomBar` and `Screen` in `src/ui.js`). It stands below the ScrollView, so the page's end is never under it; above 1.4 times the normal text size the two are the last part of the page. Such a page has a small title: for a large one the ScrollView would have to be the first view.
- A page that is opened at a part of itself goes there again each time it is asked for, also where it is open already and nothing opens (`openAt` of `Screen`, `onAskedAgain` in `src/nav/open.js`). VoiceOver is led there only once the page has stopped sliding (`SLIDE`).
- A page on the pale ground gives its bar the same colour (`largeTitle(colors.sheet)` in `src/nav/header.js`). It hides what is behind the small title just as the white one does, on all four (run 52766258166, `trial-half`, `trial-scrolled`).
- A page with a search in its bar takes it from `useSearch` and hands what that gives to its `Screen`; what it finds stands in the page's place, inside the same `Screen`. Every run takes these pictures of Guides' search: `search-open`, `search-found`, `search-from-below` (found from a page that was scrolled down; the iPad lies on its side there), `guides-typed-end` (the results scrolled to their end), `search-cancelled`, and on the iPad `search-given-up` (without a word, after the page was pulled down); and of the Help centre's `help-found` and `help-found-from-below`.
- The numbers on the tabs' badges are whole on all four, 1 as well as 12 and 99+, which gets a badge 36 points wide (the same run, `trial-badges`).
- No page with a large title has a button in its bar yet. Over a dark part of a page iOS 26.5 turned clocks and titles white by itself: whoever adds a button there looks at it on that system first.
- No check notices when the options of the bars are changed back, only a picture from a simulator does. Every simulator run takes `home-list-end`, `home-large-clock`, `guides-scrolled`, `guides-end`, `checklists-scrolled`, `account-scrolled`, `request-sheet` and `sheet-closed` for that. For the line under the bar of an opened page it takes `guide-from-home`, `guides-type`, `checklist-new`, `requests`, `reviews-none`, `how-top`, `tour-kitchen`, `how-we-review`, `about`, `privacy`, `terms` and, in the sheet, `terms-sheet`, which rest at their top and have none, and `guide-scrolled`, `guide-end`, `checklist-last-rows`, `how-tour-card`, `tour-notes`, `privacy-end`, `terms-end` and `terms-sheet-scrolled`, which are scrolled and have it. (The first page of Checklists is longer than the screen on the iPhone SE only. On the larger iPhones its small title is to be seen in `checklists-large-end`, at the large text size. On the iPad the whole page fits even then, and has no small one. Account fits there too for somebody who is not signed in; its small title on the iPad is in `account-signed-in-end`, which every run takes as well. Home and Guides fit there too while it is held upright. Theirs are in `turned-home-end` and `turned-guides-tiles`, from an iPad on its side.) The one for the clock is `home-large-clock`: at the large text size the orange block with its dark words lies beneath the bar there. On iOS 26.5 the clock was white on such a picture (it was called `home-large-list` then) in both runs of a build in which nothing kept it dark (52847627151 and 52853853171; in the first on `home-large-checklist` too). In those runs it stayed dark on iOS 18.6, on 27.0 and on the iPad, and on 26.5 at the ordinary text size, over each part of Home and over Account's photo. Whoever changes the block or what stands above it sees to it that a picture goes on showing this.

### The two tab bars

| Point | On | iOS's own bar | The plain bar |
| --- | --- | --- | --- |
| The badge shows the number (2) | 18.6 | yes, `native-account` | yes, `plain-account` |
| | 26.5 | yes, `native-account` | yes, `plain-account` |
| | 27.0 | yes, `native-account` | yes, `plain-account` |
| | iPad | yes, `native-account` | yes, `plain-account` |
| iOS reads the number with the tab's name (printed in the run's log) | 18.6 | "Account", value "2 items" | "Account, 2 reviews to write" |
| | 26.5 | **only "Account"** | "Account, 2 reviews to write" |
| | 27.0 | "Account", value "2 items" | "Account, 2 reviews to write" |
| | iPad | **only "Account"** | "Account, 2 reviews to write" |
| The open tab pressed again goes to its first screen | 18.6 | yes, `native-again-first`, `native-home-again-first` | yes, `plain-again-first`, `plain-home-again-first` |
| | 26.5 | yes, `native-again-first`, `native-home-again-first` | yes, `plain-again-first`, `plain-home-again-first` |
| | 27.0 | yes, `native-again-first`, `native-home-again-first` | yes, `plain-again-first`, `plain-home-again-first` |
| | iPad | yes, `native-again-first`, `native-home-again-first` | yes, `plain-again-first`, `plain-home-again-first` |
| Pressed once more, it goes to the top | 18.6 | **52 points short, the title stays small**, `native-again-top`, `native-home-again-top` | yes, with the large title, `plain-again-top`, `plain-home-again-top` |
| | 26.5 | **52 points short, the title stays small**, `native-again-top`, `native-home-again-top` | yes, with the large title, `plain-again-top`, `plain-home-again-top` |
| | 27.0 | **52 points short, the title stays small**, `native-again-top`, `native-home-again-top` | yes, with the large title, `plain-again-top`, `plain-home-again-top` |
| | iPad | **52 points short, no title to be seen**, `native-again-top`, `native-home-again-top` | yes, with the large title, `plain-again-top`, `plain-home-again-top` |
| Each tab keeps its place (the two pictures of each pair are alike) | 18.6 | yes, `native-home-guide` and `native-home-kept`, `native-place-left` and `native-place-kept` | yes, `plain-home-guide` and `plain-home-kept`, `plain-place-left` and `plain-place-kept` |
| | 26.5 | yes, the same pairs | yes, the same pairs |
| | 27.0 | yes, the same pairs | yes, the same pairs |
| | iPad | yes, the same pairs | yes, the same pairs |
| Account's last line is not covered | 18.6 | 48 points above the bar, `native-account-end` | 48 points above the bar, `plain-account-end` |
| | 26.5 | 48 points above the bar, `native-account-end` | 48 points above the bar, `plain-account-end` |
| | 27.0 | 48 points above the bar, `native-account-end` | 48 points above the bar, `plain-account-end` |
| | iPad | no bar at the foot, `native-account-end` | 48 points above the bar, `plain-account-end` |
| Ask's field is not covered | 18.6 | **beneath the bar**, `native-none-ask`; a press on it opened Checklists | 10 points above the bar, `plain-ask` |
| | 26.5 | **beneath the bar**, `native-none-ask`; a press on it opened Checklists | 10 points above the bar, `plain-ask` |
| | 27.0 | **beneath the bar**, `native-none-ask`; a press on it opened Guides | 10 points above the bar, `plain-ask` |
| | iPad | at the very foot of the screen, `native-none-ask` | 10 points above the bar, `plain-ask` |
| While typing, the field stands on the keyboard | 18.6 | with an inset, `native-ask-typing` | yes, `plain-ask-typing` |
| | 26.5 | with an inset, `native-ask-typing` | yes, `plain-ask-typing` |
| | 27.0 | with an inset, `native-ask-typing` | yes, `plain-ask-typing` |
| | iPad | yes, `native-none-ask-typing` | yes, `plain-ask-typing` |
| A sheet opened and closed leaves the bar as it was | 18.6 | yes, `native-account` and `native-sheet-closed` are alike | yes, `plain-account` and `plain-sheet-closed` are alike |
| | 26.5 | yes, the same pair | yes, the same pair |
| | 27.0 | yes, the same pair | yes, the same pair |
| | iPad | yes, the same pair | yes, the same pair |
| A link shows another tab from the top | 18.6 | yes, `native-link` | yes, `plain-link` |
| | 26.5 | yes, `native-link` | yes, `plain-link` |
| | 27.0 | yes, `native-link` | yes, `plain-link` |
| | iPad | yes, `native-link` | yes, `plain-link` |
| A link shows the tab that is open, from the top | 18.6 | yes, `native-link-open-tab`, **but iOS's bar reports a tab that no longer exists** (the phone's log) | yes, `plain-link-open-tab` |
| | 26.5 | yes, `native-link-open-tab`, **with the same error** | yes, `plain-link-open-tab` |
| | 27.0 | yes, `native-link-open-tab`, **with the same error** | yes, `plain-link-open-tab` |
| | iPad | yes, `native-link-open-tab`, **with the same error** | yes, `plain-link-open-tab` |
| The names are whole at the text size accessibility-large | 18.6 | yes, `native-large`, `native-large-account` | yes, `plain-large`, `plain-large-account` |
| | 26.5 | yes, `native-large`, `native-large-account` | yes, `plain-large`, `plain-large-account` |
| | 27.0 | yes, `native-large`, `native-large-account` | yes, `plain-large`, `plain-large-account` |
| | iPad | yes, but the badge touches the last letter of "Account", `native-large-account` | yes, `plain-large`, `plain-large-account` |
| The small title of a scrolled page with a large one shows | 18.6 | yes, `native-guides-left` | yes, `plain-guides-left` |
| | 26.5 | yes, `native-guides-left` | yes, `plain-guides-left` |
| | 27.0 | yes, `native-guides-left` | yes, `plain-guides-left` |
| | iPad | **no: the bar stands at the top, in its place**, `native-guides-left`; opened pages get a second line for their title, `native-home-guide` | yes, `plain-guides-left` |

Should iOS's own bar be tried again: with the safe area measured inside the tab as padding (`native-ask`, or react-native-screens' own view for it, `native-screens-ask`) Ask's field ends 10 points above the bar on the iPhones; a link within the open tab leaves no error when the stack inside the tab is reset and not the tab (`native-stack-link-open-tab`); and the bar passes no test id on, so a script has to press the tabs by their names.

### Bars of the pages with a large title

| Name | Behind the large title | Behind the small title |
| --- | --- | --- |
| `clear` | nothing | what iOS 26 and later draw by themselves; before that iOS's blur |
| `hard` | nothing | iOS 26's harder edge; before that as `clear` |
| `solid` | nothing; before iOS 26 the page's colour | from iOS 26 on a strip in the page's colour, drawn by the app; before that a bar in that colour |
| `paper` | the page's colour | the page's colour |
| `chrome` | nothing | iOS's blur, on every system |
| `strip` | nothing | as `solid`, over the harder edge; before iOS 26 as `clear` |
| `edge` | nothing | the page's colour, as the colour of the bar itself |
| `crisp` | nothing | as `edge`, over the harder edge |
| `ink` | nothing | as `edge`, and the app tells iOS that the clock is dark |

`paper` was out at once: from iOS 26 on the large title is not to be seen, only a thin line (`paper-home`, `paper-guides`; on 18.6 it is). In the tables "words, 4.0" means that words of the page can be made out behind clock and title, at the most with that contrast, and "nothing" that every point there has one colour. The dark part is the invitation to contractors on Home; on the iPad, where Home ends before that reaches the bar, it is the photo of the first guide.

| Point | On | `clear` | `hard` | `solid` |
| --- | --- | --- | --- | --- |
| At the top the large title can be read, and the page begins below it | 18.6 | yes, `clear-home`, `clear-guides` | yes, `hard-home`, `hard-guides` | yes, with a line beneath, `solid-home`, `solid-guides` |
| | 26.5 | yes, `clear-home`, `clear-guides` | yes, `hard-home`, `hard-guides` | yes, `solid-home`, `solid-guides` |
| | 27.0 | yes, `clear-home`, `clear-guides` | yes, `hard-home`, `hard-guides` | yes, `solid-home`, `solid-guides` |
| | iPad | yes, `clear-home`, `clear-guides` | yes, `hard-home`, `hard-guides` | yes, `solid-home`, `solid-guides` |
| Half way, behind the small title | 18.6 | an even tint, `clear-guides-middle` | an even tint, `hard-guides-middle` | nothing, `solid-guides-middle` |
| | 26.5 | **words, 4.0**, `clear-guides-middle` | **a pale smear, 1.1**, `hard-guides-middle` | nothing, `solid-guides-middle` |
| | 27.0 | **blurred words, 1.2**, `clear-guides-middle` | **blurred words, 1.2**, `hard-guides-middle` | nothing, `solid-guides-middle` |
| | iPad | **words, 1.2**, `clear-guides-middle` | **a pale smear, 1.1**, `hard-guides-middle` | nothing, `solid-guides-middle` |
| At the end, behind the small title | 18.6 | an even tint, `clear-guides-end` | an even tint, `hard-guides-end` | nothing, `solid-guides-end` |
| | 26.5 | **words, 1.2**, `clear-guides-end` | **a pale smear**, `hard-guides-end` | nothing, `solid-guides-end` |
| | 27.0 | **blurred words, 1.1**, `clear-guides-end` | **blurred words, 1.1**, `hard-guides-end` | nothing, `solid-guides-end` |
| | iPad | **words, 3.9**, `clear-guides-end` | **a pale smear, 1.1**, `hard-guides-end` | nothing, `solid-guides-end` |
| Clock and title over a dark part | 18.6 | 13.0 and 12.5, `clear-dark` | 12.4 and 13.2, `hard-dark` | 21 and 16.4, `solid-dark` |
| | 26.5 | both white, 12.6 and 17.5, **among the page's words**, `clear-dark` | 17.6 and 17.3, `hard-dark` | **both white on white, 1.0**, `solid-dark` |
| | 27.0 | 8.2 and 7.6, **among the page's words**, `clear-dark` | 8.3 and 7.8, **among the page's words**, `hard-dark` | both 21, `solid-dark` |
| | iPad | **date white on grey, 1.9**, title white on the photo, `clear-photo-higher` | 20.8 and 17.3, `hard-photo-higher` | both 21, `solid-photo-higher` (built with 27.1) |
| Clock and title over an orange part | 18.6 | not seen | not seen | not seen |
| | 26.5 | 19.0 and 20.8, **among the page's words**, `account-scrolled` | not seen | not seen |
| | 27.0 | 16.7 and 20.4, **among the page's words**, `account-scrolled` | not seen | not seen |
| | iPad | 21 and 17.6, **over Account's picture**, `account-scrolled` | not seen | not seen |

None of the three holds everywhere, so five more were tried.

| Point | On | `chrome` | `strip` | `edge` | `crisp` | `ink` (chosen) |
| --- | --- | --- | --- | --- | --- | --- |
| At the top the large title can be read, and the page begins below it | 18.6 | yes, `chrome-home`, `chrome-guides` | yes, `strip-home`, `strip-guides` | yes, `edge-home`, `edge-guides` | yes, `crisp-home`, `crisp-guides` | yes, `ink-home`, `ink-guides` |
| | 26.5 | yes, the same two | yes, the same two | yes, the same two | yes, the same two | yes, the same two |
| | 27.0 | yes, the same two | yes, the same two | yes, the same two | yes, the same two | yes, the same two |
| | iPad | yes, the same two | yes, the same two | yes, the same two | yes, the same two | yes, the same two |
| Half way, behind the small title | 18.6 | an even tint, `chrome-guides-middle` | an even tint, `strip-guides-middle` | nothing, `edge-guides-middle` | nothing, `crisp-guides-middle` | nothing, `ink-guides-middle` |
| | 26.5 | an even tint, the same | nothing, the same | nothing, the same | nothing, the same | nothing, the same |
| | 27.0 | an even tint, the same | nothing, the same | nothing, the same | nothing, the same | nothing, the same |
| | iPad | an even tint, the same | nothing, the same | nothing, the same | nothing, the same | nothing, the same |
| At the end, behind the small title | 18.6 | an even tint, `chrome-guides-end` | an even tint, `strip-guides-end` | nothing, `edge-guides-end` | nothing, `crisp-guides-end` | nothing, `ink-guides-end` |
| | 26.5 | an even tint, the same | nothing, the same | nothing, the same | nothing, the same | nothing, the same |
| | 27.0 | an even tint, the same | nothing, the same | nothing, the same | nothing, the same | nothing, the same |
| | iPad | an even tint, the same | nothing, the same | nothing, the same | nothing, the same | nothing, the same |
| Clock and title over a dark part | 18.6 | 12.9 and 13.1, `chrome-dark` | 13.0 and 13.2, `strip-dark` | 21 and 16.4, `edge-dark` | 21 and 16.4, `crisp-dark` | 21 and 16.4, `ink-dark` |
| | 26.5 | **both white on grey, 1.7**, `chrome-dark` | both 21, `strip-dark` | **clock white on white, 1.0**, title 16.4, `edge-dark` | 21 and 16.4, `crisp-dark` | 21 and 16.4, `ink-dark` |
| | 27.0 | 20.5 and 20.1, `chrome-dark` | both 21, `strip-dark` | 21 and 16.4, `edge-dark` | 21 and 16.4, `crisp-dark-lower` | 21 and 16.4, `ink-dark` |
| | iPad | not seen | not seen | not seen | 21 and 16.4, `crisp-photo-higher` | 21 and 16.4, `ink-photo-higher` |
| Clock and title over an orange part | 18.6 | both 19.7, `chrome-orange` | both 19.7, `strip-orange` | 21 and 16.4, `edge-orange` | 21 and 16.4, `crisp-orange` | 21 and 16.4, `ink-orange` |
| | 26.5 | 19.9 and 20.2, `chrome-orange` | both 21, `strip-orange` | 21 and 16.4, `edge-orange` | 21 and 16.4, `crisp-orange` | 21 and 16.4, `ink-orange` |
| | 27.0 | 19.9 and 20.3, `chrome-orange` | both 21, `strip-orange` | 21 and 16.4, `edge-orange` | 21 and 16.4, `crisp-orange` | 21 and 16.4, `ink-orange` |
| | iPad | both 19.7, `chrome-home-orange-higher` | both 21, `strip-home-orange-higher` | 21 and 16.4, `edge-home-orange-higher` | 21 and 16.4, `crisp-home-orange-higher` | 21 and 16.4, `ink-home-orange-higher` |
| A slow finger: from the large title to the small one and back | 18.6 | the large one slides under the bar, then the small one comes: iOS's way there, `chrome-film-home` | the same, `strip-film-home` | the same, `edge-film-home` | the same, `crisp-film-home` | the same, `ink-film-home` |
| | 26.5 | whole all the way, `chrome-film-home` | **cut off, and for a moment no title**, `strip-film-home` | whole all the way, `edge-film-home` | **cut off and smeared**, `crisp-film-home` | whole all the way, `ink-film-home` |
| | 27.0 | whole all the way, `chrome-film-home` | **cut off, and for a moment no title**, `strip-film-home` | whole all the way, `edge-film-home` | whole all the way, `crisp-film-home` | whole all the way, `ink-film-home` |
| | iPad | whole all the way, `chrome-film-home` | **cut off**, `strip-film-home` | whole all the way, `edge-film-home` | **cut off**, `crisp-film-home` | whole all the way, `ink-film-home` |
| The tab pressed again brings the large title back | 18.6 | yes, `chrome-guides-again` | yes, `strip-guides-again` | yes, `edge-guides-again` | yes, `crisp-guides-again` | yes, `ink-guides-again` |
| | 26.5 | yes, the same | yes, the same | yes, the same | yes, the same | yes, the same |
| | 27.0 | yes, the same | yes, the same | yes, the same | yes, the same; built with 27.1, a thin line stays above it | yes, the same |
| | iPad | yes, the same | yes, the same | yes, the same | yes, the same | yes, the same |

With `ink` (and `edge`) on 26.5 and the iPad the first few points of the page below the bar are a little paler: iOS's own soft edge. Over a darker part of a page it is a little darker instead: seen on 26.5 under Home's bar, where the orange block goes beneath it, for some 30 points (`home-large-list` of run 52879735460).

### The bar with the search field

Guides is the first page with iOS's own search field in its bar, so the two had never been seen together before run 52923649518. The pictures named here are in every run since; those of 52942692427 were compared with it and show the same. Nothing had to be changed for it.

| Point | 18.6 | 26.5 | 27.0 | iPad |
| --- | --- | --- | --- | --- |
| An edge between bar and page at the top, `guides-top` | none | none | none | none |
| Behind the title and the field half way and at the end, `guides-scrolled`, `guides-end` | nothing | nothing | nothing | nothing |
| The field there | grey, as at the top | paler than the bar, with a soft shadow, which is darker over a dark part of the page | paler than the bar, with a thin edge | as on 26.5 |
| Contrast of the clock and of the small title | 18.8 and 14.7 | 18.8 and 14.7 | 18.8 and 14.7 | 18.8 and 14.7 |
| The field pressed, `search-open` | the title goes; "Cancel" beside the field | the title goes; a round cross beside the field | as on 26.5 | the title stays; nothing beside the field |
| The results begin right beneath the field, `search-found`, also when the page was scrolled down, `search-from-below` | yes | yes | yes | yes |
| Behind the field when the results are scrolled, `guides-typed-end` | nothing | nothing | nothing | nothing |
| After the search the page is as before, `search-cancelled` | yes | yes | yes | yes |

"Nothing" was looked at with every difference from the bar's colour made eight times as strong: no letter and no line of the page shows.

### Bars of opened pages and of the sheet

`hard` looks like `clear` here, probably because these pages do not begin with their ScrollView. At the top the title can be read with every kind on all four, and the page begins below the bar (`clear-guide`, `solid-guide`, `clear-sheet`, `solid-sheet`).

In these pictures `solid` has its thin line at the top of a page too. Today the pages that are there to be read do begin with their ScrollView, so iOS knows when they are at their top and leaves the line out there (decision 3).

| Point | On | `clear` and `hard` | `solid` (chosen) |
| --- | --- | --- | --- |
| An opened page, half way | 18.6 | an even tint, `clear-guide-middle`, `hard-guide-middle` | nothing, `solid-guide-middle` |
| | 26.5 | **the page's words run through the title**, the same two | nothing, `solid-guide-middle` |
| | 27.0 | **blurred words**, the same two | nothing, `solid-guide-middle` |
| | iPad | **the page's words run through the title**, the same two | nothing, `solid-guide-middle` |
| An opened page, at its end | 18.6 | an even tint, `clear-guide-end`, `hard-guide-end` | nothing, `solid-guide-end` |
| | 26.5 | **the page's words run through the title**, the same two | nothing, `solid-guide-end` |
| | 27.0 | **blurred words**, the same two | nothing, `solid-guide-end` |
| | iPad | **the page's words run through the title**, the same two | nothing, `solid-guide-end` |
| The sheet, half way | 18.6 | an even tint, `clear-sheet-middle`, `hard-sheet-middle` | nothing, `solid-sheet-middle` |
| | 26.5 | **the drawings show behind the title**, the same two | nothing, `solid-sheet-middle` |
| | 27.0 | **the drawings show, blurred**, the same two | nothing, `solid-sheet-middle` |
| | iPad | **drawings and words show behind the title**, the same two | nothing, `solid-sheet-middle` |
| The sheet, at its end | 18.6 | an even tint, `clear-sheet-end`, `hard-sheet-end` | nothing, `solid-sheet-end` |
| | 26.5 | **words show behind the title**, the same two | nothing, `solid-sheet-end` |
| | 27.0 | **blurred words**, the same two | nothing, `solid-sheet-end` |
| | iPad | **words show behind the title**, the same two | nothing, `solid-sheet-end` |

### The clock and an open sheet

| On | Over the open sheet, `request-sheet` | After it was closed, `sheet-closed` |
| --- | --- | --- |
| 18.6 | white on black, 21 | black on white, 21 |
| 26.5 | black on light grey, 13.1 | black on white, 21 |
| 27.0 | black on light grey, 13.1 | black on white, 21 |
| iPad | black on light grey, 13.1 | black on white, 21 |

### iOS 27.0 and the two Xcodes

| Behind the small title on 27.0 | Built with 26.6 | Built with 27.1 |
| --- | --- | --- |
| `clear`, the bar left to iOS | **blurred words, 1.2**, `clear-guides-middle` | **blurred words, 1.2**, `clear-guides-middle` |
| `hard` | **blurred words, 1.2**, `hard-guides-middle` | **blurred words, 1.2**, `hard-guides-middle` |
| `ink`, the chosen one | nothing, `ink-guides-middle`, `ink-guides-end` | nothing, `ink-guides-middle`, `ink-guides-end` |

So the text behind small titles that was reported for apps from Xcode 26.6 shows with either Xcode, and with neither once the bar has a colour. Nothing else set the two builds apart: of the 115 pictures that the first run took of both, 78 on 18.6, 80 on 26.5, 80 on 27.0 and 86 on the iPad are the same. That count leaves out the clock, the strip at the right edge where the scroll mark fades, and differences of up to 2 of 255 in how bright a point is. In most of the others the finger had drawn the page a little more or less far; in ten the caret, a word the keyboard proposed or the glass of iOS's own bar differs.

### iOS 16.4, the oldest one

The app runs from iOS 16.4 on, and no Mac of GitHub's has a system older than 18.5. So one run loaded 16.4 from Apple and walked through the app with it on an iPhone 14 (December 31, run 52976903355, `iphone-16`; the app was the one from Xcode 26.6 that the others got, that of `f63d6c5`, before the checklists had pages of their own: the last walk before the release shows those). All nine flows passed, and each of the 57 pictures shows the page as it is on 18.6: the large title, the small one with its thin line and nothing behind it, the search field with "Cancel" beside it, the sheet over a page that iOS draws back on black, with a white clock, the fields above the keyboard, the message over the sheet, and large text. Nothing had to be changed for it.

### The swipe from the left edge

After the flows of every simulator run a small test of Xcode's own (`mobile-app/test/simulator/swipe/`) puts a finger down at the very edge, draws it across, and holds it still before it is lifted. First tried in run 52666181661; the log tells how each test ended.

| The finger is drawn | 18.6 | 26.5 | 27.0 | iPad |
| --- | --- | --- | --- | --- |
| from the edge across a guide, and across the 3D tour | back to Home | back to Home | back to Home | back to Home |
| from the edge only 100 points, on both | the page stays | the page stays | the page stays | the page stays |
| from the middle of the screen across the 3D tour | the page stays | the page stays | the page stays | the page stays |
| from just inside the model across the 3D tour, 18 points from the edge or, on the widest iPhone, 22 | the page stays | the page stays | the page stays | not tried: the model begins far from the edge |
| from the middle of the screen across a guide (tried that once) | the page stays | back to Home | back to Home | back to Home |

An iPhone's model begins at the page's margin, 16 or 20 points from the edge. Two points further in iOS leaves the finger to it (run 53329437134): the model turns, and the page can be moved again once the finger is lifted. So the page does not have to listen for a swipe back that is given up.

In the second row the finger came a quarter of the way until December 31. That is 100 points on a phone, but 205 on the iPad, and there the page went back now and then. A hundred and twenty pulls on the iPad (run 52873174591) showed what decides, namely how far the finger comes: of 60 pulls of 100 or 150 points none went back, of 40 of 205 points three, of 20 of 300 points all. Whether it then stood still for half a second or for a whole one made no difference to speak of.
