# Native redesign of the mobile app (1.3.0): design

Date: 2026-12-29. The owner said of the app: "手机的UI跟web相似度比较高，不像是专业的mobile app，更像是一个marketing，你的想法是什么" (the phone UI is very close to the website; it does not feel like a professional mobile app, more like marketing; what do you think). I looked at the app, answered with a proposal, and the owner approved it: "按照你的建议去修改" (make the changes you suggested). The approved proposal is repeated under "What the owner approved". Everything else in this document is my call; the ones worth checking are listed under "Calls made without asking".

App 1.2.0 (build 11) has been on the App Store in Canada since Dec 24, so this release starts from the live app. Paths below are relative to `mobile-app/` unless they start with `docs/` or another folder of the repository.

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
4. Every function of 1.2.0 is still there and works at least as well. "Where everything goes" lists each one.
5. The faults found while preparing this design are fixed where the redesign touches them (listed below).
6. The checks cover the parts that change: today only the reviews part has an automatic check.

## Non-goals (this release)

- Dark mode. Push notifications. Google or Apple sign-in. Links that open the app. Bookmarks or notes. A request's own detail page. An iPad layout of its own (content keeps its maximum width of 760 points). An Android release.
- Any change to the website, the assistant service, `firestore.rules`, the indexes, or the staff's tools.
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
- Paths other texts promise stay true: Account → Profile → Delete account (Help and Privacy Policy, on the website too), Account → Reviews (staff emails), a 3D tour on the How it works page (Help).
- Apple's rules met in 1.2.0 stay met: Report and Block under every review the person did not write, agreement to the Terms before a review is sent, the text check, Delete account.
- The assistant's note that an AI model writes the answers is always visible on its screen.
- `src/web/` holds copies of the website's files and is never edited by hand. "Get matched" stays the button's name, because guides, help answers and the assistant service use it.
- Tests never touch the real Firebase project.

## Approaches considered

| Approach | What it gives | What it costs |
| --- | --- | --- |
| Restyle the present app: new fonts, colours and Home, same hand-written navigation | Least work, no new packages | The part people feel most stays wrong: no slides, no edge swipe, no real titles, sheets or header search |
| Add gestures and animations to the hand-written navigation | Full control | Imitation that is never quite right, and a lot of code to own: titles, sheets and swipes that iOS gives for free |
| **React Navigation 7 with native stacks (chosen)** | iOS's own bars, slides, edge swipe, large titles, header search and sheets. The widest-used library for this; works with the installed versions; a trial of tabs, large titles, search and sheets built for iOS and passed 38 scripted steps in the web build | 16 small JavaScript packages; screens stay alive in the background, so each needs a rule for when it refreshes; the tests' helpers have to be rewritten |
| Expo Router | The same native parts, with screens as files | A restructuring of the whole project and more native modules, for links into the app that we do not have |
| Rewrite in Swift | The most native | Months of work, and the website's shared code (reviews, assistant, drawings) would be written twice |

The tab bar is the library's own JavaScript bar, styled plainly. The iPhone's own tab bar (the floating glass one on iOS 26 and later) is still marked unstable in the library. It is tried once on a simulator in the first build step, and used on iOS only if the badge, the spoken names, press-again and each tab's history all work without workarounds. Otherwise it waits for a later version.

## Structure

```text
Tabs                                       Sheets (slide up over the tabs)
 Home        "Your renovation"              Get matched: Project → Details → Contact → Request sent
 Guides                                     Log in ⇄ Create your account
 Checklists                                 Write your review
 Ask                                        Contact us (also: Report a review)
 Account     badge: reviews to write        Apply to join
```

- Each tab has its own stack of screens. These can be opened in any tab: a type's guides, a guide, a checklist, a contractor's profile, the 3D tour, Your requests, Reviews, Profile, Help centre, How it works, For contractors, How we review contractors, About, Privacy Policy, Terms of Service.
- Each sheet has its own small stack, so the Terms and the Privacy Policy slide in inside the sheet and Back returns to the form.
- All ways of opening something go through one module of named functions (open the request form, sign in, contact, write a review, reviews at a job, a guide, a checklist and so on). No screen builds a route by hand: a misspelt route does nothing in a released app, without an error.

### Rules for moving around

1. A detail opens in the tab the person is in, so Back returns to where they were. A guide opened from an answer in Ask goes back to the conversation.
2. Only these change the tab: pressing a tab, "See all" next to Guides and Checklists on Home, a review that has been sent (Account → Reviews at that job), and the links of a sheet's last page ("See your requests", a checklist, guides).
3. A link in a sheet that belongs to the form (Terms, Privacy Policy) opens inside the sheet. A link that leads away closes the sheet first and then opens the page; the draft stays.
4. Pressing the tab one is in goes back to its first screen; there, it scrolls to the top.
5. Tabs keep their place: scroll position, open guide, typed text.
6. A quick double press opens a screen once.
7. One sheet over another happens in one case only: Log in or Create account over the request form.
8. When an account signs out, is deleted or is replaced by another: sheets close, every tab goes back to its first screen, the app stays on Account, and drafts, passwords and the assistant's conversation are cleared. Signing in from signed out clears nothing.
9. The edge swipe works on every pushed screen. On iOS 26 and later the swipe may start anywhere, as in Apple's apps, except on the 3D tour, where it starts at the edge only, so that turning the model does not leave the screen.

## Home

Large title "Your renovation"; the tab is called Home.

```text
Signed out                              Signed in
┌────────────────────────────────┐      ┌────────────────────────────────┐
│ Your renovation                │      │ Your renovation                │
│ ⌂ house drawing                │      │ To do                          │
│ One sentence about TopBuilder  │      │ ☆ Review {name}              › │
│ ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓ │      │   {job} · until Jan 4, 2027    │
│ ┃ Get matched              › ┃ │      │ ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓ │
│ ┃ Tell us about your project ┃ │      │ ┃ Get matched              › ┃ │
│ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛ │      │ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛ │
│ Your checklist                 │      │ Your requests          See all │
│  Kitchen remodel   5 of 18   › │      │  Kitchen remodel    Replied  › │
│  ▓▓▓▓▓░░░░░░░░░░░              │      │  Sent Dec 23, 2026             │
│  Next: …                       │      │ Your checklist                 │
│ Guides                 See all │      │  …                             │
│  three rows                    │      │ Guides                 See all │
│ 3D tour card                   │      │ 3D tour card                   │
└────────────────────────────────┘      └────────────────────────────────┘
```

- **To do** (signed in, only when there is something): one row for each review to write, nearest deadline first, at most three, then "See all {n}", which opens Reviews. A row opens the review form. When a review may not have arrived, the row says so instead of the date: "It may not have reached us. Check it and send it again."
- **Get matched**: a full-width orange block, the only orange block on Home. When a request has been started: "Continue your request" with "Kitchen remodel · step 2 of 3". It opens the sheet.
- **Your requests** (signed in): the two latest, each with the project type, "Sent {date}" and its status (Sent, Replied, Quote received). A row and "See all" open Your requests. While the list loads for the first time the section says so. When it cannot be loaded it says that, with "Try again"; it never says or suggests that there are none. When there really are none, the section is left out.
- **Your checklist**: the list in use, with "5 of 18 done", a bar, and "Next: {first item not ticked}". It opens that checklist. When every item is ticked: "All 18 done". When no list is in use, one row: "Start a checklist", "Six lists, from planning to the finishing touches", which opens the Checklists tab.
- **Guides**: three rows. With a list in use, the first three guides of that type; otherwise the three general ones (contractor-estimates, whole-home-budget, permit-timeline). "See all" opens the Guides tab.
- **3D tour**: a card with the kitchen picture, "Try a 3D tour", "Six example rooms".
- The sentence for signed-out people: "Plan with free guides and checklists. When you are ready, we introduce you to a contractor in the Greater Toronto Area." The house drawing above it is decoration: hidden from VoiceOver, and without the small labels, which are links on the website and too small to read here.
- Until the app knows whether someone is signed in (a moment after opening, longer on a bad connection), Home shows the button, the checklist, the guides and the tour, and neither the sentence nor the signed-in sections.
- Pull to refresh reloads the requests and the reviews.

## Guides

**First screen.** Large title "Guides", search field in the top bar. "Start here": the three general guides. "By project": six tiles in two columns, each with the type's line drawing, its name and "6 guides". At the end, in small print: "General information, not advice about your particular building."

**Search.** As today: every word must appear in a guide's title, summary, type or headings. While something is typed, the results replace the page: the count ("4 guides"), then rows with the type under the title. The count is spoken when it changes. Nothing found: "No guides match that search." with "Clear search".

**A type's guides.** Title: the type ("Kitchen remodel"). Its six guides, each with title and summary, and a row "Kitchen remodel checklist". Links such as "Read the kitchen remodel guides" lead here, so an old search can no longer filter them away.

**A guide.** The bar shows the type. On the page, on white: the guide's title in Archivo, the summary, the picture, the sections, the key points, then in small print "General information, not advice about your particular building. Updated November 2026." After that the button "Get matched" (with the type), the row for the type's checklist, and the other guides of the type. Another guide slides in like any screen, and Back returns to the one before. Gone: the line "Guides > type", the minutes, and the untappable list "In this guide".

## Checklists

**First screen.** Large title "Checklists". Six rows: the type's line drawing, its name, a bar and "5 of 18 done" ("Not started", "All 18 done"). In small print: "Your ticks are saved on this phone."

**A checklist.** Title: the type. A share button in the top bar (the phone's share sheet, with today's text). "5 of 18 done" with the bar and the list's two sentences of advice (website text) in small print, then four groups, Plan, Hire, Build and Finish, each with its own count ("2 of 5"). Pressing anywhere on a row ticks it, with a light vibration; ticked rows are grey and struck through. Below: "Clear ticks" (unavailable while nothing is ticked; it asks first and clears this list only), up to four guides of the type, and "Get matched" with the type.

**The list in use** is the one Home shows. A list becomes the one in use when it is opened from the Checklists tab or when something in it is ticked. Opening one from a guide or another link does not change it.

Ticks made before the saved ones have been read wait for them, so they can never overwrite them.

## Ask

- Small title "Ask": this is a conversation, not a list. Right below the bar, always visible: "An AI model writes these answers from our guides. It can be wrong, so check what matters and leave out personal details."
- The conversation, the suggestions, the answers, the guided request with its draft card, the time limits and the rests after a failure stay as they are. The input stays at the bottom, above the tab bar, or above the keyboard while it is open.
- There is one conversation. It lasts while the app is open, is never stored, and is cleared when an account signs out or is replaced.
- Leaving Ask no longer ends an answer: it goes on being written. VoiceOver announces an answer only while Ask is on the screen. Text that has not been sent stays in the field.
- The view follows a growing answer only while the person is at the end of the conversation, so earlier messages can be read meanwhile.
- "Use this request" opens the request form at Details with a notice at the top: "Filled in from your conversation. Check it, then add how to reach you." If the form already holds a description the person typed there, the app asks first: "Replace the request you started?" (Replace, Keep mine).
- The project type chosen for a request is no longer sent to the assistant service, so the sentence that those answers stay on the phone is true in the app. (The website has the same gap; it is not part of this release.)

## Account

```text
Signed out                              Signed in
┌────────────────────────────────┐      ┌────────────────────────────────┐
│ Account                        │      │ Account                        │
│ See the requests you send, and │      │ (A) Name                       │
│ review your contractor after   │      │     email                      │
│ the job.                       │      │ [Verify your email]  if needed │
│ [ Log in ]                     │      │ Your requests                › │
│ [ Create an account ]          │      │ Reviews                 (2)  › │
│                                │      │ Profile                      › │
│ [Blocked people]     if any    │      │ [Blocked people]     if any    │
│ Help                           │      │ Help                           │
│  Help centre                 › │      │  …                             │
│  How it works                › │      │ For contractors                │
│  Contact us                    │      │  …                             │
│ For contractors                │      │ About                          │
│  Apply to join               › │      │  …                             │
│  How we review contractors   › │      │ Log out                        │
│ About                          │      │ TopBuilder 1.3.0               │
│  About TopBuilder            › │      └────────────────────────────────┘
│  Privacy Policy              › │
│  Terms of Service            › │
│ TopBuilder 1.3.0               │
└────────────────────────────────┘
```

- Large title "Account". Until the sign-in is known, a loading line stands where the account goes and the groups below are already there.
- **Verify your email** keeps its text and its two buttons (Resend email, I have verified).
- **Blocked people** ("Blocked people (2)", "Their reviews are hidden on this phone.", Unblock all with its question) is here for everyone, signed in or not. It is no longer repeated in Profile.
- **Log out** is a row of its own near the end; it asks first.
- **Your requests**: one card per request with the project type, status, "Sent {date}" and the text (up to six lines); an older request sent to a named contractor also says "Request to {name}". Empty: "Requests you send appear here." with "Get matched". Failed: today's text with "Try again". Pull to refresh.
- **Reviews**: today's five groups, cards, sentences, dates, client rating and "Your public profile", in the new look. Opened after a send, it scrolls to that job's card, every time.
- **Profile**: name with "Save profile"; email and sign-in method, which cannot be changed; "Delete account" with its note and today's steps.

## Contractor profile, reading pages and the 3D tour

- **Contractor profile**: opened from a job. Bar title "Contractor"; on the page the initials badge and the name in Archivo, then today's content. "Send a request" stays fixed at the bottom with its note, and opens the request form.
- **Help centre**: search in the top bar. Questions open in place, one at a time in each group. A search with no result says so. "Still stuck?" with "Contact us" at the end.
- **How it works**: the five step buttons at the top, the five steps, the 3D tour card in step 3, the closing buttons. Opened at a step (from a contractor's profile or an answer in Ask), it goes to that step every time and moves VoiceOver's focus there.
- **For contractors** (Apply to join): benefits, steps and questions to read, and "Apply to join" fixed at the bottom, which opens the form as a sheet. The website's step "Tell us about your company below" becomes "Tell us about your company" here.
- **About** and **How we review contractors**: the title moves to the bar; the text stays.
- **Privacy Policy** and **Terms of Service**: the title moves to the bar; the legal text, its date, the app's own note, "Contact us" and the link to the latest version stay as they are.
- **3D tour**: title "3D tour". Room buttons, the model and the notes below it as today. The model runs only while the screen is in view and starts again on return. An edge swipe that is given up must leave the page scrollable.

## Sheets

What all of them share:

- They slide up, show a title in their bar, and close with "Cancel" (top left) or a swipe down. Closing asks nothing, because what was typed is still there the next time. Only passwords go.
- The main button is fixed at the bottom of the sheet and stays above the keyboard. With the accessibility text sizes (above 1.4 times) it moves to the end of the page, where it cannot cover the fields.
- While something is being sent the button says "Sending…". The sheet may be closed meanwhile; the result is then told by a short message wherever the person is.
- A failure or a slow connection is told right above the main button, spoken by VoiceOver, and stays until the next try. (Today it is only a message that disappears.)
- A form with errors: the first wrong field gets the focus and comes into view above the button, then VoiceOver says how many fields need attention. All forms do this; today two of them do not.
- The Return key goes to the next field and closes the keyboard at the last one. Only in Log in does it also log in.
- A last page ("Request sent", "Message sent", "Application sent") replaces the form and has "Done" at the top right. The next time the sheet opens, it starts with the form.

**Get matched.** Three screens with a slim progress line and "Step 1 of 3: Project". Steps 2 and 3 have the usual back arrow, with "Cancel" at the right. The sheet opens at the step where the draft is, with the steps before it behind it. A project type passed by a guide or a checklist counts only while the draft is at step 1. A finished request starts over.

1. Project: the six types as rows with drawing, name and one line; when to start; postal code (optional).
2. Details: the description; the budget (optional); "Not sure how to describe it? Ask the assistant", which closes the sheet, opens Ask and says "Your request is kept. Continue it from Home."
3. Contact: the notice for a postal code outside the area; signed out, "Log in or create an account to track this request"; name, email, phone (optional), filled in from the account where empty; what happens next, in three lines; the line about the Terms and the Privacy Policy. The button is "Send request".
4. Request sent: today's text, the offer of an account for signed-out people, the type's checklist and guides, "See your requests" for the account that sent it, "Send another request".

**Log in / Create your account.** The logo at the top of Log in. Today's fields, checks, messages and the note about Google. The two replace each other in the same sheet; name, email and the Terms tick carry over, passwords do not. The sheet closes when the sign-in is complete, which for a new account means after its name has been saved, and the form below then takes the name that was typed. If someone is already signed in when it opens, it closes. The Terms tick works with VoiceOver as in the review form: a double tap ticks it, the links are actions. The eye button stays in line with its field at every text size.

**Write your review.** Today's form, checks, notes and draft. "Send review" is fixed at the bottom. When the review has been stored in time and the sheet is still open, it closes and Account → Reviews opens at that job. When the person has closed it, only the message appears.

**Contact us.** The team's address, name, email, message. A report opens the same sheet with the title "Report a review", today's prepared lines and a draft of its own, so it no longer replaces a message someone had started.

**Apply to join.** Today's fields and checks.

## Look

| | Now | 1.3.0 |
| --- | --- | --- |
| Large titles | Archivo 30 in the page | Archivo Display 34 in the bar, shrinking to the bar's small title |
| Titles in pages (a guide, a contractor, last pages) | Archivo 30 | Archivo Bold 28 |
| Everything else | Archivo | The system font at iPhone sizes: text and rows 17, second lines 15, small print 13, headings 20 semibold. All follow the phone's text size |
| Background | White, bordered cards | Pale brand blue-grey `sheet` with white groups; guides and legal pages on white |
| Rows | Bordered list | Grouped rows at least 52 points tall, inset lines between them, corners of 14, a grey chevron only where a screen follows |
| Main button | Orange with a hard offset shadow | Flat orange, 50 points tall, corners of 12, dark text, slightly deeper orange when pressed |
| Second button | Outlined | Soft grey-blue fill `sheet2`, dark text |
| Links in text | Underlined | Semibold in a dark brown-orange `#8a5200`, no line. Orange itself is too pale for text on white (contrast 1.9) |
| Bars, icons, chosen tab | Orange mark above the tab | Dark `ink` for the chosen tab and the bar's buttons, grey for the others |
| Orange is used for | Many things | The main button, ticks, stars, progress, the count of steps |
| Drawings | Decoration on many pages | House on the signed-out Home; the six types in Guides, Checklists and the request form; the envelope on last pages |

The corners, sizes and spacing above are the target; the builder adjusts them on the simulator where iOS 26's own parts make something look wrong next to them.

## Words

- The app's own short texts live in one file that the tests can read. Texts from the website stay where they are and are used unchanged wherever this document does not name another text.
- Titles and main texts: Home "Your renovation"; Guides; Checklists; Ask; Account; "Your requests"; "Reviews"; "Profile"; "Help centre"; "How it works"; "For contractors"; "How we review contractors"; "About TopBuilder"; "Privacy Policy"; "Terms of Service"; "3D tour"; "Contractor"; "Get matched"; "Log in"; "Create your account"; "Write your review"; "Contact us"; "Report a review"; "Apply to join".
- Home's block: "Get matched", "Tell us about your project. When we have a contractor who fits, we introduce you. It is free."
- The Help answer about the assistant changes from "Choose Ask at the top of any screen." to "Open the Ask tab." with its test.
- Two notes from the dropped introductions stay in small print, because they matter: guides are general information, and ticks are saved on this phone.

## Messages, questions and vibration

- The short message at the bottom (toast) stays for small confirmations and for results that arrive after a form is closed. It appears above everything, an open sheet included, and never under the keyboard, the tab bar or the fixed button. It is spoken once.
- Questions use the system's dialogs through the shared `ask()`, now also for Clear ticks and Log out.
- Vibration: a light tick for a checklist item and a star; the "success" pattern for a request, message, application or review that has been stored. Nothing else. If the phone cannot do it, nothing happens.

## Accessibility

- Everything that works with VoiceOver today keeps working: spoken counts on the Account tab, stars as groups of choices, ticks as boxes, bars with values, dates and names in full, the actions on Terms boxes, Report's own label.
- Large and small titles are headings. A screen hidden under another or in another tab is not reachable.
- Touch targets are at least 44 points. Above 1.4 times the normal text size, fixed buttons move into the page, tiles go to one column and rows wrap.
- Colours: text at least 4.5 to 1, meaningful marks at least 3 to 1 against their background.

## State and data

- **Requests** get a store at app level like the one for reviews, because Home and Your requests both show them. It loads at sign-in, after a request is sent, on pull, on "Try again", and quietly when Home or Your requests comes into view or the app returns to the foreground and the list is older than 30 seconds or failed. A quiet failure keeps the list. An answer for an account that is no longer signed in is dropped. An answer from the phone's local copy counts as a failure, as today.
- **Reviews** keep their store and its rules; Home reads the same store and causes no second load.
- **Screens stay alive** now when another covers them, which today's screens do not expect. Each one that relied on being rebuilt gets an explicit rule: reviews and requests refresh when they come into view (above); a contractor's profile refreshes quietly when it comes into view, and on return to the foreground only if it is the visible one; Profile's name field follows the account; a review form that is not on the screen never moves the person.
- **Typing in one form does not redraw the screens under it**: the single app context is split by subject (account, forms, checklists, requests, reviews, messages).
- **Drafts** of the request, Contact, the report, the application and the log-in fields stay in memory at app level; review drafts stay on the phone.
- **Passwords** exist only while their screen is open, also under the Terms. They are never kept at app level, never passed between Log in and Create account, and gone after a sign-in, a sign-out or closing the sheet.

## Version, store and documents

- `app.json`: version 1.3.0, and build number 11, the last one used; the next build gets a higher number as before. The only new native part is the vibration module, so a new build is needed (no over-the-air path exists).
- `eas.json`: the build image named as the one SDK 57 gives today (Xcode 26.6), so that it cannot change by itself during this release. The app may also be built with Xcode on the owner's Mac, as 1.2.0 was. From April 2027 Apple wants builds made with Xcode 27; that is a later task.
- `app-store-metadata.md`: What's New for 1.3.0, the description where it names places in the app, and the review notes ("the Ask button at the top of every screen", "Account → Profile shows Blocked people"). No sign-in details.
- `app-store-checklist.md` gets a section for 1.3.0. `README.md`, `docs/reviews-admin.zh-CN.md` and the root `README.md` are corrected where they describe screens.
- New App Store pictures come from the iPhone simulator, not from the web build, and show no contractor, review or rating.
- The work stays on its branch until the owner allows the merge. Merging changes nothing on the website.

## Where everything goes

| In 1.2.0 | In 1.3.0 |
| --- | --- |
| Logo in the header, goes Home | The Home tab. The logo stays on the opening screen and in Log in |
| Ask button on every screen | The Ask tab |
| Get matched tab | Home's block; the buttons in guides, checklists, a contractor's profile, How it works, Your requests and Ask open the same sheet |
| Home: opening text and "Read the guides" | One sentence on the signed-out Home; the Guides tab |
| Home: house drawing | Signed-out Home |
| Home: six project types that start a request | First step of the request |
| Home: how it works in three steps | Account → How it works; the three lines of what happens next in the request |
| Home: three things we do differently | How it works (reviews, 3D tour, assistant); the tour card on Home; the Ask tab |
| Home: guides, "All 36 guides" | Home's three guides; the Guides tab |
| Home: checklist preview with ticks and type buttons | Home's checklist card (progress and the next item); ticking happens in the checklist |
| Home: for contractors | Account → Apply to join |
| Home: common questions | Account → Help centre |
| Guides: type buttons | Six tiles, each leading to the type's guides |
| Guides: search, count, no match | Search in the top bar, same rules |
| Guide: line "Guides > type" | Back, and the type in the bar |
| Guide: minutes, "In this guide" | Gone |
| Guide: date, picture, key points, next steps, other guides | Same page |
| Checklists: type buttons | List of six with progress |
| Checklists: share, clear, stages, related guides | The checklist's own screen |
| Request form in a tab, stepper | Sheet with three steps |
| Account: sections Requests, Reviews, Profile | Rows that open their own screens |
| Account: verify banner, count, version | Account's first screen |
| Account: blocked people, in Profile and signed out | Account's first screen, for everyone |
| Account: log out, in Profile | Account's first screen |
| Account: More (three groups) | Account's groups Help, For contractors, About |
| Delete account | Account → Profile, unchanged |
| Log in, Create account, Contact, Report, review form | Sheets |
| Contractor application inside For contractors | Sheet opened from that page |
| Contractor profile, Help, How it works, About, How we review contractors, Privacy, Terms, 3D tour | Same content as pushed screens |
| Messages at the bottom, system questions | Same, above sheets too |
| Badge with the number of reviews to write | Account tab and the Reviews row |
| Error screen with "Try again" | Same |

## Faults fixed on the way

- An old guide search still filters the list when a link opens it.
- A list chosen on Home does not change a Checklists tab opened earlier by a link.
- An assistant answer is lost when the person leaves within about half a second, and in the middle of a guided request the answer to the step with it.
- The assistant's conversation stays after a change of account.
- The assistant's draft and a report replace typed text without asking.
- The project type of a guided request is sent to the assistant service although the text says it stays on the phone.
- The request form and Contact neither scroll to errors nor announce them.
- A request or message that is stored after the person has left the form is never confirmed.
- The Terms box in Create account has no VoiceOver actions for its links, and a double tap may open a link instead of ticking the box.
- The eye button for passwords drifts away from its field at larger text sizes.
- The keyboard covers the message at the bottom.
- The Return key only closes the keyboard.
- Two writers of the account's name right after Create account can leave the wrong one.
- Ticks made before the saved ones are read can overwrite them.

## Calls made without asking (to confirm with the owner)

1. On a signed-in Home the to-dos stand above the "Get matched" block. Most people have none, so for them the block is at the top.
2. Guides and Checklists open with an overview (six tiles, six lists) instead of one long page with filter buttons.
3. "Ask the assistant" in the request form closes the form and opens the Ask tab; the request is kept and continues from Home.
4. "Log out" and "Blocked people" move from Profile to Account's first screen.
5. The 3D tour keeps a card on Home, because Home was one of only two ways to it.
6. Home has no log-in prompt; logging in is in Account and in the request form.
7. The iPhone's own glass tab bar is used only if it passes the trial described above.
8. For checking on a real iPhone system, the build uses simulators on GitHub's Mac machines: one workflow file in the repository, running only on pushes to the work branch that touch the app, or by hand. It is free for a public repository, uses no secrets and only test data. Its logs and pictures are public like the repository, so it takes no pictures of screens with a contractor or a review.
9. After the navigation and Home are in place, I send pictures from the simulator before going on with the rest.

## Testing

1. **Unit tests** (`npm run test:app`): today's 90 tests, with the Help answer changed. New ones for the rules that do not need a screen: what Home shows in which state and order, which guides it picks, the next item of a checklist, when the requests reload and what is dropped, the table of routes, the app's own texts.
2. **Browser check** (`npm --prefix test/rules run check:app`): today's 13 steps with new helpers for tabs, sheets and Back. New steps for what has never been covered: Home signed out and in, search, ticking and clearing, the whole request form with a request that arrives in the test database, creating an account from the request form (the typed name is the one filled in), Contact and a report side by side, the application, Ask with a stand-in for the service, drafts after closing sheets, what a change of account clears, and that a hidden screen never moves the person.
3. **iPhone simulator run**: builds the app for the simulator against the test database and walks through the main ways on iOS 26 and iOS 27, and on iOS 18 if a machine still offers it. It checks what the browser cannot show: titles that shrink, slides and edge swipe, header search, sheets and swiping them down, the fixed button above the keyboard, the message above a sheet, large text. It saves pictures.
4. **On the owner's iPhone and iPad, through TestFlight**: vibration, VoiceOver, the feel of the swipes, one real request marked as a test, the 3D tour, signing in to an account from 1.2.0 with its ticks and drafts still there.

Done means: all four levels pass; every line of "Where everything goes" has been checked against the app; and pictures of each screen next to 1.2.0 show no website page left.

## Left to the builder

- File layout, names of routes and stores, and how the shell in `App.js` is divided.
- How a bar shows content passing beneath it on iOS 18 and on iOS 26 and later, which need different settings. What counts: the title is readable at every scroll position and nothing shows through it.
- How the fixed button and the message find the keyboard's height inside a sheet, given the known weak spots below.
- Exact spacing, icons, and which existing components are changed or replaced.

## What is known about the parts (for the builder)

Collected from the packages' source, a trial app and Expo's and Apple's pages in December 2026. Points marked * are read from source or reports and not yet seen on an iPhone.

- Install with `npx expo install @react-navigation/native @react-navigation/native-stack @react-navigation/bottom-tabs @react-navigation/elements expo-haptics` (7.x and ~57.0.3). No installed package changes. Do not let react-native-screens move to 4.31, which the current native-stack is developed against; `letterSpacing` in titles and a few newer options do nothing with 4.26.
- A tab and its first screen must not have the same name. The tab navigator needs `headerShown: false`.
- `navigate` to the screen type already on top changes it in place; `push` opens another. `push` with `getId` opens a double press only once. From a sheet to a tab use `popTo`; `navigate` would open a second set of tabs above the sheet. A detail in a tab never visited needs `initial: false`, or there is no way back. Parameters are replaced unless `merge: true`.
- Presentation `modal` or `pageSheet`; `formSheet` stretches the scroll view under a fixed button.* Showing or hiding a sheet's bar while it is open rebuilds the screen and loses what was typed. Prevention of closing (`usePreventRemove`) also blocks a reset of the navigation.
- Large titles need a ScrollView or FlatList as the first view of the screen with `contentInsetAdjustmentBehavior="automatic"`. A background colour on the bar hides the large title on iOS 26 and later; without one, content shows through the small title on iOS 18 and earlier.* With automatic insets, `scrollTo({ y: 0 })` and `useScrollToTop` stop with the title collapsed.* Eleven scroll calls in today's screens assume 0 is the top.
- Search in the bar: text arrives as `event.nativeEvent.text`; set `placement: "stacked"` and `allowToolbarIntegration: false`, or iOS 26 may move the field to the bottom of the screen.*
- `KeyboardAvoidingView` in a sheet lifts too little, by the sheet's distance from the top of the screen plus its bar.* `automaticallyAdjustKeyboardInsets` has a known fault in React Native 0.86.3 that can leave empty space in another screen.
- A native sheet covers the app's root view, so the message needs react-native-screens' `FullWindowOverlay` on iOS.* System questions appear above sheets.
- The web build draws a 64-pixel bar with the title as a heading and a back link named "{title}, back"; sheets are full pages; large titles, haptics and slides have no effect; tabs visited before stay in the page behind the current one, hidden from roles but not from plain text searches.
- `tabBarAccessibilityLabel` has to be set, or the number of reviews is not spoken. Vibration calls reject when the installed build lacks the module, so they are always caught.
- EAS builds SDK 57 with Xcode 26.6 (iOS 26.5 SDK) unless told otherwise. Apps built with it get iOS 26's new look for sheets, search fields and bar buttons on iOS 26 and 27.
- GitHub's standard Mac machines, free for public repositories: `macos-26` (Xcode 26.6; simulators with iOS 26.2, 26.4 and 26.5) and `xcode-27` (Xcode 27.1; iOS 27.0 to 27.2). Both have Node 24, CocoaPods and Java 21.
