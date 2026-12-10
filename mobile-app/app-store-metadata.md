# TopBuilder App Store Metadata

For version 1.1.0, which follows the redesigned website. Copy these into App Store Connect before submitting it: the description, the review notes, and the App Privacy answers all differ from 1.0.0.

## App Information

- App name: TopBuilder Home
- Apple ID: `6777310669`
- Bundle ID: `com.topbuilderhome.app`
- SKU: `topbuilderhome-ios-001`
- Primary language: English (U.S.)
- Category: Lifestyle
- Secondary category: Utilities
- Content rights: TopBuilder wrote the guides, checklists, and text, and owns or has rights to the photos and drawings in the app.
- Encryption: Uses standard platform encryption only; `ITSAppUsesNonExemptEncryption` is set to `false`.

## Privacy Policy URL

`https://topbuilderhome.com/#privacy`

The policy describes the website. The app shows it with a short note saying that it covers the app too and how the app differs (`appNote` in `src/screens/pages.js`). Consider adding a sentence about the app to the policy on the website itself.

## App Description

TopBuilder helps homeowners and small businesses in the Greater Toronto Area plan a renovation and find the right contractor.

- Read 36 short, practical guides on budgets, permits, layouts, and the questions worth asking before anyone quotes.
- Work through a checklist for your project type, from planning and hiring to building and finishing. Your ticks are saved on your phone.
- Tell us about your project in three short steps. We read every request and introduce you by email to a local contractor who does that kind of work. Sending a request is free and commits you to nothing.
- With an account, see the requests you have sent.

TopBuilder is new and starting in the GTA. We are signing up our first contractors now, so a match can take a while, and we tell you if we do not have one in your area yet.

## Promotional Text

Plan your renovation with free guides and checklists, then ask TopBuilder to introduce you to a local contractor.

## Keywords

renovation, contractor, home improvement, remodel, kitchen, bathroom, basement, checklist, permit, Toronto

## Support URL

`https://topbuilderhome.com/#contact`

## Marketing URL

`https://topbuilderhome.com/`

## Review Notes

TopBuilder is a renovation planning app for the Greater Toronto Area. Guides and checklists work without an account. The "Get matched" form sends a real request to the TopBuilder team, who reply by email; reviewers are welcome to send one and say in it that it is a test. An account is optional and shows the requests sent while logged in.

The app lists no contractors yet: they are being signed up, and the app says so.

Review account (check that it exists in Firebase Authentication before submitting, or create one):

- Email: `topbuilder@gmail.com`
- Password: `topbuilder`

## App Privacy

Suggested answers for this version. Confirm them before submitting; they depend on how the data is handled behind the app.

- Tracking: No. The app has no analytics, advertising, or tracking.
- Data collected, all for App Functionality, none used for tracking:
  - Contact Info: name, email address, phone number (optional), from the request, contact, and contractor application forms, and the account.
  - User Content: the project description, messages, and application text.
  - Identifiers: User ID (the Firebase account ID), for people who create an account.
- Linked to the user: Yes for people who are signed in (their requests carry their account ID); a request sent without an account still contains the name and email typed into it.
- Account deletion: Account → Profile → Delete account deletes the sign-in and the profile from inside the app. Requests already sent are kept for the team to follow up; people can ask for them to be removed through Contact.
