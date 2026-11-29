# TopBuilder

TopBuilder is a contractor marketplace prototype for homeowners and renovation professionals in the Greater Toronto Area.

Live site: https://topbuilderhome.com/

This repository holds the web app (this folder) and the mobile app (`mobile-app/`, see its own README).

## Features

- Contractor search by project type and postal code, with nearby teams listed first
- Contractor profile pages with shareable links (`#profile/<id>`)
- Renovation guides with categories, sorting, and shareable links (`#article/<id>`)
- Homeowner accounts with Firebase: email/password sign up with email verification, Google sign-in, password reset
- Saved contractors (kept in the browser while signed out, moved into the account on sign-in)
- Requests to contractors, contractor applications, and contact messages stored in Firestore
- Privacy Policy and Terms pages
- Responsive layout, keyboard and screen-reader friendly navigation

The site is English only.

Contractor profiles, ratings, and project photos are sample data (`src/data.js`) and are labelled as examples on the site. Remove the notice (`sampleNotice` in `src/content.js`) once real contractors are listed.

## Project layout

```text
index.html            Page shell, meta tags, icons
firebase-config.js    Public Firebase web config
firestore.rules       Firestore security rules (deployed separately, see below)
server.mjs            Small static server for local development
src/main.js           App: routing, pages, forms, account
src/content.js        All on-page text
src/data.js           Sample contractors, guides, image list
src/firebase.js       Firebase SDK setup (loaded on demand)
src/styles.css        Styles
src/assets/           Logos, icons, WebP photos
```

There is no build step and no dependencies. Pages are hash routes, for example `#search/kitchen`, `#profile/northline`, `#article/adu-design`.

## Local development

```bash
npm run dev
```

Then open:

```text
http://localhost:4173
```

## Firebase

Current Firebase project: `topbuilder-home`

Enabled sign-in providers: Email/Password and Google.

Authorized domains: `localhost`, `topbuilderhome.com`, `www.topbuilderhome.com`.

`firebase-config.js` contains the public Firebase web app config. It is safe to publish, but the API key should be restricted to the site's domains in the Google Cloud console.

### Firestore collections

| Collection | Written by | Who can read |
| --- | --- | --- |
| `users/{uid}` | The signed-in user (name, email, saved contractors) | That user only |
| `profiles/{uid}` | The mobile app | That user only |
| `inquiries` | "Contact contractor" form, signed in or not | The signed-in sender; staff in the Firebase console |
| `contractorApplications` | "For pros" application form | Staff in the Firebase console |
| `contactMessages` | Contact page form | Staff in the Firebase console |

New requests, applications, and messages do not send a notification on their own. Check the collections in the Firebase console, or add an email notification (for example the "Trigger Email" extension) later.

### Deploying the security rules

The website deploy does **not** publish `firestore.rules`. After changing the rules, publish them with the Firebase CLI:

```bash
npx firebase-tools deploy --only firestore:rules --project topbuilder-home
```

or paste the file into Firebase console → Firestore Database → Rules → Publish.

The three forms and the account's "Requests" tab only work once these rules are live. Until then visitors see a "couldn't send" message instead of a false confirmation.

## Images

Photos in `src/assets/` are WebP at two widths (`-640` and `-1280`) and are listed in `images` in `src/data.js` with their original dimensions. To add a photo, export both widths and add an entry there.

## Deployment

The site is published with GitHub Pages by the workflow in `.github/workflows/pages.yml` on every push to `main`.

The workflow replaces the `__BUILD__` placeholder in asset URLs with the commit ID, so browsers never mix files from two different releases. Locally the placeholder is left as is.

The repository's Pages setting is still "Deploy from a branch", so GitHub also publishes the whole repository on every push. The workflow waits for that deployment to finish and then publishes over it, which keeps the workflow's build as the one that stays live. Setting Settings → Pages → Build and deployment → Source to "GitHub Actions" removes the duplicate deployment; the "Wait for GitHub's own branch deployment" step can then be deleted.

Repository: https://github.com/Alex-Xi-Chen/TopBuilder
