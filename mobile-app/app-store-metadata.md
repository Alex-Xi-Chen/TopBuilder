# TopBuilder App Store Metadata

For version 1.2.0, which adds the website's two-way reviews. Copy these into App Store Connect before submitting it: the description, the review notes, the App Privacy answers, and the age rating all differ from 1.1.0, and the update needs its What's New text. `app-store-checklist.md` has the order of the release.

## App Information

- App name: TopBuilder Home
- Apple ID: `6777310669`
- Bundle ID: `com.topbuilderhome.app`
- SKU: `topbuilderhome-ios-001`
- Primary language: English (U.S.)
- Category: Lifestyle
- Secondary category: Utilities
- Content rights: The app displays third-party content. TopBuilder has rights to the photos and drawings it uses. Reviewers authorize TopBuilder to display and remove submitted reviews under the Terms.
- Encryption: Uses standard platform encryption only; `ITSAppUsesNonExemptEncryption` is set to `false`.

## Privacy Policy URL

`https://topbuilderhome.com/#privacy`

The policy covers the website and the app: it names the app's Delete account (under "Your choices"). The app shows it with a short note on how the app differs (`appNote` in `src/screens/pages.js`), such as the review drafts and blocked people it keeps on the phone.

## App Description

TopBuilder helps homeowners and small businesses in the Greater Toronto Area plan a renovation and find the right contractor.

- Read 36 short, practical guides on budgets, permits, layouts, and the questions worth asking before anyone quotes.
- Work through a checklist for your project type, from planning and hiring to building and finishing. Your ticks are saved on your phone.
- Tell us about your project in three short steps. We read every request and introduce you by email to a local contractor who does that kind of work. Sending a request is free and commits you to nothing.
- Review each other after the job. Once we have registered a finished project, the homeowner and the contractor each review the other. Both reviews stay hidden until both are written, or until the 14 days for reviews are over, so neither sees the other's first. A homeowner's review appears on the contractor's public profile; a contractor's review of a client is seen only by that client.
- See the profile of a contractor we have approved: the services and area they cover, and the reviews their clients have published.
- Try 3D tours of six example rooms, from a kitchen and a bathroom to a basement, an addition, a café, and a whole floor: turn the model, step inside, and switch between before and after.
- Ask the assistant about permits, budgets, or hiring. It answers from our guides, and can help you describe your project and fill in your request for you to check.
- With an account, see the requests you have sent and review your finished projects.

TopBuilder is new and starting in the GTA. We are signing up our first contractors now, so a match can take a while, and we tell you if we do not have one in your area yet.

## Promotional Text

Plan your renovation with free guides and checklists, then ask TopBuilder to introduce you to a local contractor.

## Keywords

renovation, contractor, home improvement, remodel, kitchen, bathroom, basement, checklist, permit, Toronto

## Support URL

`https://topbuilderhome.com/#contact`

## Marketing URL

`https://topbuilderhome.com/`

## What's New in This Version

Paste into the version's "What's New in This Version" field.

```
Two-way reviews, the same as on topbuilderhome.com:
- Once TopBuilder has registered a finished project, its homeowner and its contractor review each other in Account → Reviews. Each review stays hidden until both are in, or until 14 days after the project's completion.
- Contractor profiles show their published reviews.
- Report a review, or block its author, with the Report button under it.
- Delete account (Account → Profile) also starts the removal of your reviews and project records within 30 days.

Also: How it works opens at the step you need, forms keep what you typed, and VoiceOver reads out more of the app.
```

## Review Notes

Paste the paragraphs below, up to the "Review account" line, into App Review Information → Notes.

TopBuilder is a renovation planning app for the Greater Toronto Area. Guides and checklists work without an account. The "Get matched" form sends a real request to the TopBuilder team, who reply by email; reviewers are welcome to send one and say in it that it is a test. An account is optional; it shows the requests sent while logged in, and the person's reviews.

New in this version: two-way reviews, the same as on topbuilderhome.com. Once TopBuilder staff have registered a finished project, its homeowner and its contractor review each other in Account → Reviews, within 14 days of the project's completion. Each review stays hidden until both have written theirs, or until those 14 days are over. A homeowner's review of the contractor is then public on the contractor's profile; a contractor's review of a homeowner is seen only by that homeowner. To send a review, the person ticks "I agree to the Terms, including the rules for reviews", and the app refuses text with a phone number, an email address, a link, or an offensive word.

Test accounts: for this review, TopBuilder staff made two test accounts, a homeowner and a contractor, and registered test projects between them. Please sign in as the homeowner (App Review Information). In Account → Reviews it has a project under "Waiting for your review", with "Write your review", and one under "Published reviews" that shows both reviews. The test contractor is inactive, so it has no public profile: tapping its name on a project shows "This profile is not available." For the same reason, the lines saying a review is, or will be, on the contractor's profile describe what happens with a real contractor, whose profile is public; the test contractor's is not. A contractor sees their own projects in Reviews only once their profile is public, so staff use the test contractor's account only to write its side of the test reviews. This keeps test data off public profiles.

Report and Block (guideline 1.2): every review the person did not write has a Report button. Under "Published reviews", tap Report under the contractor's review, which opens "Report or block":
- "Report this review" opens Contact with the review named in the message; add a reason and send it. TopBuilder looks at every report within 24 hours, as the Terms say.
- "Block this person" asks first, then hides that person's reviews on this phone: in place of the review, the app shows "A review is hidden because you blocked its author." When signed in, the app also lets TopBuilder know.
- After a block, Account → Profile shows "Blocked people (1)" with "Unblock all", which shows their reviews again.

Delete account (guideline 5.1.1(v)): Account → Profile → Delete account. It first sends TopBuilder a request to remove, within 30 days, the reviews the person wrote, the reviews about them, their project records, any contractor profile, and the requests they sent while logged in; then it deletes the sign-in and the profile at once. Firebase deletes an account only shortly after a sign-in, so after a few minutes signed in the app asks the person to log out and log in again first. A deleted review account can no longer sign in: to try Delete account and keep the review account, log out, create a new account (Account → Create an account), and delete that one.

The Ask button at the top of every screen opens an assistant. Its answers are written by an AI model (on Cloudflare Workers AI) from TopBuilder's own guides, and the screen says so. When the model cannot be reached it answers from the guides on the phone. It does not send anything itself: a request it helps write is filled into the Get matched form for the person to check and send.

Review account: entered in App Store Connect → App Review Information (not kept in this repository).

Before submitting, the owner sets up the review account's test data, as `docs/reviews-admin.zh-CN.md` describes ("App Review 测试账号"): at least one project in the write stage ("Waiting for your review") and one published pair, with the test contractor inactive. The notes above describe that data. No sign-in details for either test account are kept in this repository; they are entered only in App Store Connect.

## App Privacy

Suggested answers for this version. Confirm them before submitting; they depend on how the data is handled behind the app.

- Tracking: No. The app has no analytics, advertising, or tracking.
- Data collected, all for App Functionality, none used for tracking:
  - Contact Info: name, email address, and phone number. A phone number is optional for a project request and required for a contractor application.
  - Coarse Location: the project postal code or its first three characters, and the city on a contractor application.
  - Customer Support: contact messages, review reports, and account deletion requests.
  - User Content: the project description, budget range, timeline, and application text. Free-text questions and conversation context can reach the assistant service. The guided request answers stay on the device until submission. Check the provider’s logging settings when reviewing retention.
  - Other User Content: reviews (new in 1.2.0), with their star ratings and text. Linked to the user: each review is stored with the account that wrote it and the account it is about. Used for App Functionality; not used for tracking. Reviews of contractors are public on the contractor's profile. Review drafts and the list of people someone blocks stay on the phone and are not collected; a block made while signed in is sent to TopBuilder as a message with both account IDs.
  - Identifiers: User ID (the Firebase account ID), for people who create an account.
- Linked to the user: Yes for people who are signed in (their requests and reviews carry their account ID); a request sent without an account still contains the name and email typed into it.
- Account deletion: in the app, Account → Profile → Delete account. It sends TopBuilder a deletion request, then deletes the sign-in and the profile at once. Within 30 days TopBuilder removes the reviews the person wrote, the reviews about them, the records of their projects, any contractor profile, and the requests they sent while logged in, as the Privacy Policy says.

## Age Rating

- User-generated content: Yes. Homeowners and contractors write reviews that other people see in the app and on the website. The app checks review text before it is sent, asks for agreement to the Terms, offers Report and Block on other people’s reviews, and TopBuilder looks at every report within 24 hours.

The other answers stay as they are in App Store Connect.
