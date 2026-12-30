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

1. Someone who opens the app sees their own renovation first: what to do, what they sent, how far their checklist is. Home is at most about two screens long.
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

**The tab bar.** The iPhone's own tab bar, the floating glass one on iOS 26 and later, fits the other native parts best, but the library still marks it unstable. The first build step tries it on simulators. It is used on iOS if all of this works without workarounds: the badge shows and iOS reads it with the tab's name, on iOS 26 and 27 too; pressing the tab again goes to its first screen, then to its top; each tab keeps its place; the last row of every page and Ask's input are not covered; opening and closing a sheet leaves it as it was. Otherwise the library's own plain bar is used on iOS too, as it is in the web build, and the owner is told that the flat bar stays for now.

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
Signed out, first time                  Signed in
┌────────────────────────────────┐      ┌────────────────────────────────┐
│ Your renovation                │      │ Your renovation                │
│ ⌂ house drawing                │      │ To do                          │
│ One sentence about TopBuilder  │      │ ☆ Review {name}                │
│ ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓ │      │   {job} · until Jan 4, 2027    │
│ ┃ Get matched                ┃ │      │ ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓ │
│ ┃ Tell us about your project ┃ │      │ ┃ Get matched                ┃ │
│ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛ │      │ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛ │
│ Your checklist                 │      │ Your requests          See all │
│  Start a checklist           › │      │  Kitchen remodel    Replied  › │
│ Guides                 See all │      │  Sent Dec 23, 2026             │
│  three rows                    │      │ Your checklist                 │
│ 3D tour card                   │      │  Kitchen checklist  5 of 18  › │
│                                │      │  ▓▓▓▓▓░░░░░░░░░░░              │
│                                │      │  Next: …                       │
│                                │      │ Guides                 See all │
│                                │      │ 3D tour card                   │
└────────────────────────────────┘      └────────────────────────────────┘
```

- **The sentence** (signed out): "TopBuilder helps you plan a renovation in the Greater Toronto Area, with free guides and a checklist for each type of project."
- **The house drawing** stands above it only while Home has nothing of the person's own: signed out, no checklist in use, no request started. It is decoration: hidden from VoiceOver, and without the small labels, which are links on the website and too small to read here.
- **To do** (signed in, only when there is something): one row for each review to write, nearest deadline first, at most three, then "See all {n}", which opens Reviews. A row opens the review form. While a review is being sent its row says "Sending…"; once it is stored the row is gone. When a review may not have arrived, the row says "It may not have reached us. Check it and send it again by {date}."
- **Get matched**: a full-width orange block, the only orange block on Home: "Get matched", "Tell us about your project. When we have a contractor who fits, we introduce you. It is free." It opens the sheet. A request counts as started when something has been typed or its second step has been reached; then the block says "Continue your request" and "Kitchen remodel · step 2 of 3". While one is being sent, or was not sent, or was sent after the sheet had been closed, the block says that instead (see "Sending").
- **Your requests** (signed in): the two latest, each with the project type, "Sent {date}" and its status (Sent, Replied, Quote received). A row opens Your requests at that request, "See all" opens the list. When there are none, the section is left out.
- **Loading and failing**: while the requests load for the first time their section says so. When the requests, the reviews or both cannot be loaded, one line says which, with "Try again"; for the reviews it stands where To do goes. Home never says or suggests that there is nothing. After a failure it tries again quietly when it comes into view.
- **Your checklist**: the list in use, with "5 of 18 done", a bar, and "Next: {first item not ticked}". It opens that checklist. When every item is ticked: "All 18 done". When no list is in use, one row: "Start a checklist", "Six lists, from planning to the finishing touches", which opens the Checklists tab.
- **Guides**: three rows. With a list in use, the first three guides of that type; otherwise the three general ones (contractor-estimates, whole-home-budget, permit-timeline).
- **3D tour**: a card with the kitchen picture, "Try a 3D tour", "Six example rooms".
- **Opening the app**: the logo screen stays until the saved ticks have been read, the sign-in is known and, for someone signed in, the reviews have come, but at most one second after the fonts are there. So on a normal connection Home does not rebuild itself under the finger. If the sign-in is still unknown then, a line at the top says "Loading your account…".
- **Pull to refresh** reloads the requests and the reviews. If that fails, the lists stay and one message says so. The control is there signed out too.
- Names, titles, types and dates that staff type by hand can be missing: Home uses the same replacements as the lists ("the contractor", "the client", "Match request"), leaves out an empty job title, and shows no "Sent" without a date.

## Guides

**First screen.** Large title "Guides", search field in the top bar, always visible. "Start here": the three general guides. "By project": six tiles in two columns, each with the type's line drawing, its short name (Whole home, Kitchen, Bathroom, Basement, Addition, Commercial) and "6 guides". At the end, in small print: "General information, not advice about your particular building."

**Search.** As today: every word must appear in a guide's title, summary, type or headings. While something is typed, the results replace the page: the count ("4 of 36 guides"), then rows with title, summary and type. The count is spoken half a second after the last letter. Nothing found: "No guides match that search." with "Clear search". The keyboard closes with its Search key and when the results are dragged.

**A type's guides.** Title "Kitchen guides". Its six guides, each with title and summary, and a row "Open the kitchen checklist". Links such as "More kitchen guides" lead here, so an old search can no longer filter them away.

**A guide.** On white: the guide's title in Archivo, the summary, the picture, the sections, the key points, then in small print "General information, not advice about your particular building. Updated November 2026." After that the button "Get matched" (with the type), a row for the type's checklist, and the other guides of the type. The bar is empty at first and shows the guide's title once the title on the page has scrolled away. Another guide slides in like any screen, and Back returns to the one before. Gone: the line "Guides > type", the minutes, and the untappable list "In this guide".

## Checklists

**First screen.** Large title "Checklists". Six rows: the type's line drawing, its short name, a bar and "5 of 18 done" ("Not started", "All 18 done"). In small print: "Your ticks are saved on this device."

**A checklist.** Title "Kitchen checklist". A share button in the top bar (the phone's share sheet, with today's text). "5 of 18 done" with the bar and the list's two sentences of advice (website text) in small print, then four groups, Plan, Hire, Build and Finish, each with its own count ("2 of 5"). Pressing anywhere on a row ticks it, with a light vibration; ticked rows are grey and struck through. Below: "Clear ticks" (unavailable while nothing is ticked; it asks first and clears this list only), up to four guides of the type, and "Get matched" with the type.

**The list in use** is the one Home shows: the one last ticked in. Opening a list to look at it does not change it. The saved choice of 1.2.0 counts, and without one the list with the most ticks, as today.

Ticks made before the saved ones have been read wait for them, so they can never overwrite them.

## Ask

- Small title "Ask": this is a conversation, not a list. Right below the bar, always visible, one line: "AI answers can be wrong. Leave out personal details." The website's whole note ("An AI model writes these answers from our guides. It can be wrong, so check what matters and leave out personal details.") is the first thing in the conversation. So the messages keep their room at every text size.
- The conversation, the suggestions, the answers with their links, the guided request with its draft card, the time limits, the phone's own answers with their note when the service cannot be reached, and the rests after a failure stay as they are. The input stays at the bottom, above the tab bar, or above the keyboard while it is open. Dragging the conversation down or a tap on it closes the keyboard.
- There is one conversation, shown in the Ask tab and in the request's sheet. It lasts while the app is open and is never stored.
- Leaving Ask no longer ends an answer: it goes on being written. VoiceOver announces an answer only while Ask is on the screen. Text that has not been sent stays in the field.
- The view follows a growing answer only while the person is at the end of the conversation, so earlier messages can be read meanwhile. Sending a message or choosing a suggestion always goes to the end; opening the keyboard keeps the end in view; someone who left from the end comes back to the end.
- "Use this request" fills in the project type, description and budget, and the postal code and start time when the conversation has them; name, email and phone stay. It opens the request at Details (inside the request's sheet it goes back there) with a notice at the top: "Filled in from your conversation. Check it, then add how to reach you." If the form already holds a description the person typed there, the app asks first: "Replace the request you started?" (Replace, Keep mine). "Keep mine" changes nothing and stays in the conversation. The conversation says that the form is filled in only once it is.
- **What stays on the phone.** The app says that the answers to the request's questions stay there. Today that is not quite true: the project type goes along with every question, and an answer the phone cannot read ("My house is on Main Street near the station", typed for the postal code) is sent as if it were a question. From now on the type is not sent, and while one of the request's questions is open only a message that ends with a question mark is sent. Anything else gets the phone's own answer, or the question again, and is never sent later either. A question typed without its mark is therefore answered from the guides on the phone: "When our tenants have moved out of the basement" starts like a question and is an answer.
- When an answer from the model mentions "Get matched", a "Get matched" link stands under it, because the button is no longer in the tab bar.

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
- The round picture is the account's own, or the first letter of the name.
- **Verify your email** keeps its text and its two buttons (Resend email, I have verified).
- **Blocked people** ("Blocked people (2)", "Their reviews are hidden on this phone.", Unblock all with its question) is here for everyone, signed in or not. It is no longer repeated in Profile.
- **Log out** is a row of its own near the end; it asks first.
- **Your requests**: one card per request with the project type, status, "Sent {date}" and the text (up to six lines); an older request sent to a named contractor also says "Request to {name}". Empty: "Requests you send appear here." with "Get matched". Failed: today's text with "Try again". Pull to refresh.
- **Reviews**: today's five groups, cards, sentences, dates, client rating and "Your public profile", in the new look. Pull to refresh. After a review has been sent from here, the list scrolls to that job's card, every time.
- **Profile**: name with "Save profile"; email and sign-in method, which cannot be changed; "Delete account" with its note and today's steps. The name follows the account until the person has typed in the field.

## Contractor profile, reading pages and the 3D tour

- **Contractor profile**: opened from a job. On the page the initials badge and the name in Archivo, then today's content; the name moves into the bar as a guide's title does. "Send a request" stays fixed at the bottom with its note, and opens the request form. Pull to refresh.
- **Help centre**: search in the top bar, always visible. Questions open in place and stay open until they are pressed again, so an answer never moves away under the finger. A search with no result says so. "Still stuck?" with "Contact us" at the end.
- **How it works**: the five steps with their buttons (Ask the assistant, Read the guides, Open the checklists, Get matched, How we review contractors, What a good contract includes), the 3D tour card in step 3, and "Get matched" at the end. Opened at a step (from a contractor's profile or an answer in Ask), it goes to that step every time and moves VoiceOver's focus there. The row of step buttons at the top goes: it is a web page's table of contents.
- **For contractors**: benefits, steps and questions to read, and "Apply to join" fixed at the bottom, which opens the form as a sheet. The website's step "Tell us about your company below" becomes "Tell us about your company" here.
- **About** and **How we review contractors**: the title moves to the bar; the text and the buttons stay.
- **Privacy Policy** and **Terms of Service**: the title moves to the bar. The opening sentence ("By creating an account or sending a request, you agree to them.") is part of the legal text and stays at the top, above the date. The legal text, the app's own note, "Contact us" and the link to the latest version stay as they are.
- **3D tour**: title "3D tour". Room buttons, each room's sentence in small print (it is the only place that calls the room an example), the model, the notes below it, and the loading and failure messages as today. The model runs only while the screen is in view and starts again on return. An edge swipe that is given up must leave the page scrollable.

## Sheets

What all of them share:

- They slide up and show a title in their bar. "Close" is always at the top right, the back arrow at the left from the second page on. A swipe down closes too. Closing asks nothing, because what was typed is still there the next time while the app is open. Only passwords go.
- **The main button** is fixed at the bottom of the sheet and stays above the keyboard. The line that belongs to it stands right above it in the same bar and moves with it: the agreement to the Terms and the Privacy Policy for a request, the use of the details for Contact, a report and an application, "Once sent, a review cannot be changed." for a review. So nobody can send without having it in view. With the accessibility text sizes (above 1.4 times), on iPad, and wherever else the sheet is narrower than the window (an iPhone that unfolds), line and button stand at the end of the page instead, and the page makes room for the keyboard.
- **Fields.** Today's fields, hints, limits, autofill and checks stay unless this document says otherwise. In one-line fields Return goes to the next field and at the last one closes the keyboard; only in Log in does it also log in. In the large boxes (description, message, review, about the company) Return makes a new line, as today. A tap beside the field or dragging the page closes the keyboard; a tap on a button or row works at once. The field with the cursor is always visible above the button.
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

Opened from Account they are a sheet of their own, which closes when the sign-in is complete. Opened inside a request, both Back and a completed sign-in return to that page. For a new account the sign-in is complete once its name has been set. The account's record in the database is written once, in the background, with the typed name, because without a connection that write waits. If setting the name fails, the account exists all the same, so the sign-in still counts and the name can be corrected in Profile. If someone is already signed in, the two do not open.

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
| Rows | Bordered list | Grouped rows at least 52 points tall, inset lines between them, corners of 14, a grey chevron only where a screen slides in |
| Fields | Bordered, label above | The label stays above the field, never inside it. A white field with a thin border; an error takes the hint's place, with an icon and a red border, and is read with the field |
| Choices | Circles, cards | Rows with a check mark on the chosen one |
| Main button | Orange with a hard offset shadow | Flat orange, 50 points tall, corners of 12, dark text, slightly deeper orange when pressed |
| Second button | Outlined | Soft grey-blue fill `sheet2`, dark text |
| Links in text | Underlined | Semibold in a dark brown-orange `#8a5200`, no line. Orange itself is too pale for text on white (contrast 1.9) |
| Bars, icons, chosen tab | Orange mark above the tab | Dark `ink` for the chosen tab and the bar's buttons, grey for the others |
| Orange is used for | Many things | The main button, ticks, stars and progress, which keep a thin dark edge, because orange alone is too pale to be seen well |
| Drawings | Decoration on many pages | House on a new person's Home; the six types in Guides, Checklists and the request form; the envelope on last pages |

The corners, sizes and spacing above are the target; the builder adjusts them on the simulator where iOS 26's own parts make something look wrong next to them.

## Words

- The app's own short texts live in one file that the tests can read. Texts from the website stay where they are and are used unchanged wherever this document does not name another text.
- Titles: Home "Your renovation"; Guides; "Kitchen guides"; Checklists; "Kitchen checklist"; Ask; Account; "Your requests"; "Reviews"; "Profile"; "Help centre"; "How it works"; "For contractors"; "How we review contractors"; "About TopBuilder"; "Privacy Policy"; "Terms of Service"; "3D tour"; "Get matched", "Details", "Contact"; "Log in"; "Create your account"; "Write your review"; "Contact us"; "Report a review"; "Apply to join". A guide and a contractor carry their own names.
- The Help answer about the assistant changes from "Choose Ask at the top of any screen." to "Open the Ask tab." with its test.
- Three notes from the dropped introductions stay in small print, because they matter: guides are general information, ticks are saved on this device, and each room of the 3D tour is an example.

## Messages, questions and vibration

- The short message (toast) stays for small confirmations and for results that arrive after a form is closed. It moves from the bottom to the top, just under the status bar, where there is no keyboard, tab bar or fixed button to cover it. It is drawn in the tabs and in an open sheet alike, lets touches through, is spoken once, and never moves VoiceOver's place.
- Questions use the system's dialogs through the shared `ask()`, now also for Clear ticks and Log out.
- Vibration: a light tick for a checklist item and a star; the "success" pattern for a request, message, application or review that has been stored. Nothing else. If the phone cannot do it, nothing happens.

## Accessibility

- Everything that works with VoiceOver today keeps working: spoken counts on the Account tab, stars as groups of choices, ticks as boxes, bars with values, dates and names in full, the actions on Terms boxes, Report's own label, the start of an answer in Ask.
- The words in the bars keep their size when the phone's text size changes, because the library draws them that way. So nothing is said only in a bar: every page and form can be understood without reading its title.
- Large and small titles are headings. A screen hidden under another or in another tab is not reachable.
- Touch targets are at least 44 points. Above 1.4 times the normal text size, fixed buttons move into the page, tiles go to one column and rows wrap. Ask's fixed line grows up to 1.4 times; the whole note in the conversation grows with the rest.
- Colours: text at least 4.5 to 1, meaningful marks at least 3 to 1 against their background.

## State and data

- **Requests** get a store at app level like the one for reviews, because Home and Your requests both show them. It loads at sign-in, after a request has arrived, and on "Try again"; quietly on pull, and when Home or Your requests comes into view or the app returns to the foreground and the list is older than 30 seconds or failed. A quiet failure keeps the list; after a pull a message says so. An answer for an account that is no longer signed in is dropped. An answer from the phone's local copy counts as a failure, as today.
- **Reviews** keep their store and its rules. Home reads the same store, and after a failed load asks it to try again as the Reviews screen does; showing Home never causes a second load of a list that is there.
- **Screens stay alive** now when another covers them, which today's screens do not expect. Each one that relied on being rebuilt gets an explicit rule: reviews and requests refresh when they come into view (above); a contractor's profile refreshes quietly when it comes into view, and on return to the foreground only if it is the visible one; a form that is not on the screen never moves the person.
- **Typing in one form does not redraw the screens under it**: the single app context is split by subject (account, forms, checklists, requests, reviews, messages). Four things appear today only because everything is redrawn at once, and become state of their own: the account's version number (after "I have verified" or a saved name the sign-in library changes the same object); which review is being sent, and that it ended; the clock that moves jobs between groups; review drafts, which are kept apart from the list of reviews.
- **Drafts** of the request, Contact, each report, the application and the log-in fields stay in memory at app level while the app is open; review drafts stay on the phone.
- **Passwords** exist only while their page is open, also under the Terms. They are never kept at app level, never passed between Log in and Create account, and gone after a sign-in, a sign-out or closing the sheet.
- **A test build** (the emulator switch) also sends the assistant's questions to a local address instead of the real service.

## Version, store and documents

- `app.json`: version 1.3.0 and build number 12, one above the last one used, so that a build made with Xcode on the owner's Mac, where nothing raises it, is right as it stands. `eas.json` says that the number in `app.json` counts (`appVersionSource: local`). `ios/` and `android/`, which a build on the Mac generates, are ignored by git.
- The only new native part is the vibration module, so a new build is needed (no over-the-air path exists).
- **Which Xcode** is decided in the first build step, by looking: an app built with Xcode 26.6, which SDK 57 gets by default, has a reported fault on iPhones with iOS 27: text shows behind the small title of a screen that has a large one. It is not reported for builds made with Xcode 27. The same app is built with both and looked at on iOS 27; if the fault shows, the release uses Xcode 27.1. (A second fault, a large title that vanishes when a swipe back begins, cannot happen here: only the tabs' first screens have large titles.) `eas.json` then names the image, so that it cannot change by itself, and `app-store-checklist.md` names the version for a build on the Mac, with the steps (`npx expo prebuild --clean --platform ios`, check version and number, archive): a folder left from 1.2.0 would build 1.2.0 again. From April 2027 Apple wants Xcode 27 for every upload anyway.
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
| Get matched tab | Home's block; the buttons in guides, checklists, a contractor's profile, How it works, Your requests and Ask open the same sheet |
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
| Search, count, no match, Clear search | Search in the top bar, same rules |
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
| How it works: five steps, their buttons, opened at a step, tour card, closing card | Same; the row of step buttons at the top goes, and the closing card keeps "Get matched" |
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

1. On a signed-in Home the to-dos stand above the "Get matched" block. Most people have none, so for them the block is at the top.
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

12. The iPhone's own glass tab bar is used only if it passes the trial described above.
13. The release may have to be built with Xcode 27 instead of 26.6; the first build step decides.
14. For checking on a real iPhone system, the build uses simulators on GitHub's Mac machines: one workflow file in the repository, running only on pushes to the work branch that touch the app, or by hand. It is free for a public repository, uses no secrets and only test data. Its logs and pictures are public like the repository, so it takes no pictures of screens with a contractor or a review.
15. After the navigation and Home are in place, I send pictures from the simulator. That is a message, not a stop: the work goes on, and changes are made when the owner answers. These pictures replace the drawings sent earlier.
16. The trial with two roles in the live database is not repeated: the code that reads and writes reviews does not change, and the new screens are walked through on simulators with test data. The owner sees them on TestFlight with the accounts App Review needs anyway.

## Testing

1. **Unit tests** (`npm run test:app`): today's 90 tests, with the Help answer changed. New ones for the rules that do not need a screen: what Home shows in which state and order, which guides it picks, the next item of a checklist, which list is in use, when the requests reload and what is dropped, sending once or twice against the real rules in the emulator, which answers in Ask are sent, the table of routes and the website's page names, the app's own texts.
2. **Browser check** (`npm --prefix test/rules run check:app`): today's 13 steps prove the same things as before, rewritten where the redesign moves what they look at (the count on the Reviews row, log out, blocked people, the failed send above the button, How it works opened at its reviews step), with helpers that measure the real bar, fixed button and tab bar. New steps for what has never been covered: Home signed out and in, with loading and failing; search; ticking and clearing; the whole request form with a request that arrives in the test database, a failed send and a second try; creating an account from the request form; Contact and reports on two reviews side by side; the application; Ask with a stand-in for the service, which shows what is sent; drafts after closing sheets; what a change of account clears and what stays; that a hidden screen never moves the person.
3. **Simulator run** on GitHub's Macs: builds the app against the test database and walks through the main ways on iPhones with iOS 18.6, 26.5 and 27.0 and on one iPad. It checks what the browser cannot show: titles that shrink, slides and edge swipe, header search, sheets and swiping them down, the fixed button above the keyboard, the message above a sheet, the clock's colour over a sheet, pulling to refresh, large text. It saves pictures. The test data is the browser check's own, named as test data; screens with a contractor or a review are walked through without pictures, and those pictures come from the web build and stay private.
4. **On the owner's iPhone and iPad, through TestFlight**: vibration, VoiceOver, the feel of the swipes, the review screens with the App Review accounts, one real request marked as a test, the 3D tour, and an update over 1.2.0 with its sign-in, ticks and drafts still there.

Done means: all four levels pass; every line of "Where everything goes" has been checked against the app; and pictures of each screen next to 1.2.0 show no website page left.

## Left to the builder

- File layout, names of routes and stores, and how the shell in `App.js` is divided.
- Whether the bars of opened screens and of the sheet are solid, in the page's colour, or see-through as iOS 26 draws them. Both are compared in the first build step on iOS 18, 26 and 27. What counts: the title is readable at every scroll position, nothing shows through it, and no page starts underneath it.
- Exact spacing, icons, and which existing components are changed or replaced.

## What is known about the parts (for the builder)

Collected from the packages' source, a trial app, the emulator and Expo's and Apple's pages in December 2026. Points marked * are read from source or reports and not yet seen on an iPhone.

- Install with `npx expo install @react-navigation/native @react-navigation/native-stack @react-navigation/bottom-tabs @react-navigation/elements expo-haptics` (7.x and ~57.0.3). No installed package changes. Do not let react-native-screens move to 4.31, which the current native-stack is developed against; `letterSpacing` in titles and a few newer options do nothing with 4.26.
- A tab and its first screen must not have the same name. The tab navigator needs `headerShown: false`.
- `navigate` to the screen type already on top changes it in place; `push` opens another. Do not use `getId` against double presses: a guide that is already open further back would be pulled to the front, scrolled to where it was left, without a slide. Compare with `navigationRef.getCurrentRoute()` instead; it is right immediately after a push. Parameters are replaced unless `merge: true`.
- One root screen for the sheet, presentation `modal`, with a stack inside. Pushed with `{ state: { routes: [{ name }, …] } }` it opens at a later page with the earlier ones behind it. To leave it use `popTo("Tabs")`; `navigate` would open a second set of tabs above the sheet. A page for the tab beneath is pushed in that tab's own stack after closing: given to `popTo` as `screen` it changes a page of the same kind in place, and the guide the person was reading is gone. To show a tab from the top, give it a new route with `reset`; new pages in its old stack slide in like one more page.* For rule 8, reset the state but keep the key of the Tabs screen, or the whole app slides in like a new screen.*
- `formSheet` stretches the scroll view under a fixed button.* Showing or hiding a sheet's bar while it is open rebuilds the page and loses what was typed. A second sheet opened while the first is closing may never appear and block everything, and removing two open sheets at once leaves a black screen.*
- Large titles need a ScrollView or FlatList as the first view of the screen, there from the first drawing (loading and empty states go inside it), with `contentInsetAdjustmentBehavior="automatic"`.*
  - On iOS 26 and later: no background colour on the bar, no `headerTransparent: false` (either hides the title, and one combination freezes the app), and no `headerBlurEffect` together with `scrollEdgeEffects`.*
  - Below iOS 26, on these screens only: `headerTransparent: true`, `headerBlurEffect: "systemChromeMaterial"`, `headerLargeStyle: { backgroundColor: "transparent" }`, or text shows through the small title.*
  - The resting place is above 0. `scrollTo({ y: 0 })` and `useScrollToTop` stop with the title collapsed; going to the top needs `scrollToOverflowEnabled` and the offset seen at rest.* Under a see-through bar every other place on the page counts from there too.* Eleven scroll calls in today's screens assume 0 is the top.
  - iOS cuts off a large title that does not fit on one line. "Your renovation" is 303 points wide at 34; the narrowest iPhone has about 343.
- Search in the bar: text arrives as `event.nativeEvent.text`. Set `placement: "stacked"`, or iOS 26 may move the field to the bottom of the screen and iOS 27 may lose the clear button's event;* `hideWhenScrolling: false`, or the field starts hidden and may have no height on the Help centre;* `autoCapitalize: "none"`. Autocorrect, which is off today, cannot be switched off there. Try words such as "curbless"; if the phone changes them, show the guides with most of the words when none has them all.* The field keeps its own text: `cancelSearch()` through its `ref` empties it and tells the app, `blur()` closes its keyboard; `clearText()` tells nobody, and `Keyboard.dismiss()` does not reach it.
- Buttons in a bar are iOS's own (`unstable_headerLeftItems`, `unstable_headerRightItems`) and their options never change while the screen is open: a changed option can swallow a press, and on iOS 27 a button drawn by the app also scrolls the page to the top. With VoiceOver on, closing a sheet with a button drawn by the app and then opening a tab for the first time can hang the app.* The browser build needs `headerLeft` and `headerRight` beside them.
- The keyboard: on an iPhone the sheet ends at the bottom of the screen, so the fixed bar is lifted by the keyboard's height as iOS reports it and by nothing else. `KeyboardAvoidingView` lifts too little there, by the sheet's distance from the top.* In a tab the page ends at the library's tab bar, which stays under the keyboard, so Ask's input is lifted by the height of that bar less. On an iPad, and on an iPhone that unfolds, the sheet stands in the middle and moves, so the button is in the page.* `automaticallyAdjustKeyboardInsets` has a known fault in React Native 0.86.3 that can leave empty space in another screen.
- The message is an ordinary view, drawn over the tabs and again inside the sheet, because a native sheet covers the app's root view; only the one in front shows. react-native-screens' `FullWindowOverlay` is not used: it takes VoiceOver to itself whenever it appears, and one that stays in place lies under any sheet opened later.*
- The clock over an open sheet: today the app sets one colour for everything, which leaves dark text on a dark background. With `UIViewControllerBasedStatusBarAppearance` on in `app.json` and no `StatusBar` component on iOS, react-native-screens answers iOS for each screen: always dark unless a screen says otherwise, never "choose yourself". While a sheet is open the screen beneath it is asked. Before iOS 26 an iPhone draws that screen back on black, so there `Tabs` has `statusBarStyle` "light" for that time. From iOS 26 on the screen stays where it is and is only dimmed, to a light grey on which a light clock has 1.6 to 1 and a dark one 13 to 1; on an iPad it was never drawn back. So the clock stays dark there.
- The native tab bar (`@react-navigation/bottom-tabs/unstable`) works with react-native-screens 4.26 by its imports, throws in the web build, wants SF Symbols, and has no option for a spoken name. iOS reads the badge by itself, as the tab's value; on iOS 26 it is reported to leave it out.* It lies over the page, and the library does not tell a page how much it covers. Giving the open tab a new route makes it report a tab that no longer exists.* With the JavaScript bar `tabBarAccessibilityLabel` has to be set.
- Sending: Firestore lite writes once and keeps no queue (`sendNow` in `src/services.js` and the reviews use it). A document written a second time under the same id is refused by the rules (`permission-denied`) and changes nothing; tried on the emulator with this repository's rules, for requests and messages, signed in and signed out. A refusal after an earlier try without an answer therefore means that the earlier one arrived.
- The web build draws a 64-pixel bar with the title as a heading and a back link named "{title}, back"; sheets are full pages; large titles, haptics and slides have no effect; tabs visited before stay in the page behind the current one, hidden from roles but not from plain text searches.
- Vibration calls reject when the installed build lacks the module, so they are always caught.
- A sheet closed from JavaScript sends no `transitionEnd`: its page is gone before the slide ends.* What has to wait for it waits a fixed time. A page name the library does not know shows the first page, or nothing, without a word, and `state.routeNames` does not exist before a stack has been drawn; so names are checked against the app's own table.
- EAS builds SDK 57 with Xcode 26.6 (iOS 26.5 SDK) unless told otherwise; the image with Xcode 27.1 is `macos-tahoe-26.6-xcode-27.1`. SDK 57 supports Xcode 27 with `ios.enableSceneSupport`, which the app already has. Apps built with either get iOS 26's new look for sheets, search fields and bar buttons on iOS 26 and later.
- GitHub's standard Mac machines, free for public repositories, at most five at a time: `macos-15` (iOS 18.5 and 18.6), `macos-26` (Xcode 26.6; iOS 26.2 to 26.5) and `xcode-27` (Xcode 27.1; iOS 27.0 and 27.2). An app built on one can be installed on the simulator of another. All have Node 24 and Java 21.
- Maestro 2.14 drives the simulators from a script (press, type, swipe, picture). It is known to fail at typing on iOS 27.2, so the run uses 27.0. If it is not reliable there, a small XCUITest project takes its place. Starting it takes about two minutes on these machines, so all flows run in one go. It cannot type into a hidden password field where iOS offers to fill it in; the eye button is pressed first.
