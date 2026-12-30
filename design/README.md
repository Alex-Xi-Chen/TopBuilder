# TopBuilder request flow: design review and prototype

[中文说明](README.zh-CN.md)

TopBuilder ([topbuilderhome.com](https://topbuilderhome.com/)) introduces homeowners in the Greater Toronto Area to renovation contractors, and staff make each introduction by hand. A homeowner sends a request, and then the website goes quiet: no receipt, no date, no progress to look at. This folder shows how that was found, why it happens and one way to fix it. In the new design every request gets its own page, which opens from an email and needs no account.

This is a proposal from December 29, 2026. It is not built into the live site, and no homeowner has tried the prototype yet.

## Open the pages

GitHub shows web pages as code, so open them on your own computer:

1. Click the blue **TopBuilder** at the top of this page, then the green **Code** button and **Download ZIP**. Unpack the file.
2. Open `design/prototype/index.html` in a browser. This is the clickable prototype.
3. Open `design/review/index.html`. This is the design review, with four tabs: Audit, Workflow, Drafts and Test.

In the prototype, fill in the form with invented details and send it. After that, **Go to a later day** (at the top right, on a phone at the bottom) lets you choose what happens next. The emails arrive under **Email** at the top, and **All screens** in the menu with the three dots lists every screen. Nothing you type leaves your browser.

For developers: in a cloned repository, `npm run dev` serves both pages at `http://localhost:4173/design/prototype/` and `http://localhost:4173/design/review/`.

## What a homeowner would see

| 1. Check before sending | 2. Right after sending | 3. A contractor, by email |
| :---: | :---: | :---: |
| <img src="img/screen-check.png" width="250" alt="Last step of the form: Check your request, with an Edit link next to every line."> | <img src="img/screen-sent.png" width="250" alt="Request page with the status Received. An answer is promised by Monday, January 11, and the link to the page is on its way by email."> | <img src="img/screen-email.png" width="250" alt="Email with the contractor's company name, phone number and email address. A note says that the company is invented."> |
| **4. The request page that day** | **5. Nobody fits yet** | **6. The promised date has passed** |
| <img src="img/screen-found.png" width="250" alt="Request page with the status Contractor found. It points to the email and does not show the contractor's details."> | <img src="img/screen-none.png" width="250" alt="Request page with the status No contractor yet, the date of the next look, and the choices to change or close the request."> | <img src="img/screen-late.png" width="250" alt="Request page that says Our answer is late, with an apology and the note that the request is still open."> |

Picture 4 leaves out the contractor's name and number on purpose: anyone who has the link can open that page. The tabs at the top and the dark bar at the bottom belong to the prototype, not to the website. The company, the request and the dates are invented. Press a picture to see it larger.

## How the design came about

### 1. Audit: what goes wrong?

The website was compared with Jakob Nielsen's [ten usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), general rules for usable interfaces. The audit found 20 problems, 7 of them major. Four of those 7 come after a homeowner presses "Send request".

![The path of one request on a phone, from the home page to the silence after sending, with the problems found at each step. Major problems are marked in red.](img/path-today.png)

The numbers are those of the audit, and red marks a major problem. Problems 10, 17 and 18 are in other parts of the site.

### 2. Workflow: why does it go wrong?

Up to "Send request" the path runs by itself. From there on the work is done by hand, and only part of it is written down. Dashed red boxes are where a homeowner gets stuck or hears nothing.

![Flow chart of one request today. The dead ends: a reload empties the form, a slow send is never confirmed, the card only ever says Sent, without an account there is nothing to open, nobody may write when no contractor fits, and no review opens for a job that is not registered.](img/workflow-today.png)

The next picture is a service blueprint: the homeowner's path on top and the work behind it underneath. Four things happen only if somebody remembers them: checking for new requests, writing the answer, looking again when a new contractor joins, and finding out whether a job is finished. In this picture, dashed red boxes mark work that is done by hand without written instructions.

![Service blueprint with seven moments, from planning to review, and rows for the homeowner, the website and email, staff, systems, the contractor and the gaps.](img/blueprint.png)

### 3. Drafts: where should the answer live?

Three drafts answer the same question, "what is happening with my request?", in three places. They were drawn roughly on purpose, so that the choice was about the idea and not the look.

| | A. Email only | B. A page with its own link | C. Follow it in an account |
| --- | --- | --- | --- |
| Checking progress without an account | Not possible | Yes, with the link from the email | Not possible |
| Changing or closing the request | By replying to an email | Ask on the page, confirm by email | In the account |
| Staff work for each new status | Write an email | Set the status. The page and a short email follow by themselves. The introduction is still written by hand | Set the status. The account and a short email follow by themselves. The introduction is still written by hand, and the contractor's details are typed in as well |
| What is likely to go wrong first | An email lands in spam, or staff forget to write | Staff forget to set the status, or the email with the link gets lost | People skip the account |

B was recommended, because it is the only draft that shows progress without an account. The site owner picked it.

### 4. Prototype: what is it like to use?

The prototype plays the website and the homeowner's inbox, from the empty form to the last email. What you type comes back in the emails. Several rounds of AI reviewers changed the draft on the way. For example, a mistyped email address can now be corrected, and when a promised date passes, the page and an email say so.

![Flow chart of the new design with six statuses: Received, Looking for a contractor, Waiting for your answer, Contractor found, No contractor yet, and Closed. A dashed box marks the dead end that is left: whoever loses the email has no way back to the page yet.](img/request-flow.png)

The square boxes are the six statuses of a request. Every arrow between two of them also sends an email. When a promised date passes without an answer, the page shows "Our answer is late" in place of the status.

### 5. Test: does it work for people?

The script for five homeowners is ready: three stories, about an hour for each person, and a sheet for the notes. It asks whether people know what happens next and when, whether they find the contractor's phone number, and whether confirming by email is too much work. The test has not taken place yet.

## Nine problems and what the prototype does about them

The numbers are those of the audit, and bold marks a major problem.

| No. | Problem today | Principle | In the prototype |
| --- | --- | --- | --- |
| **1** | The status never moves past "Sent" | Visibility of system status | Six statuses in plain words, from "Received" to "Closed" |
| **2** | No copy reaches the homeowner's inbox | Visibility of system status | An email within a few minutes, with a copy of the request and the link to its page |
| **3** | Nobody says how long it takes | Visibility of system status | "Within five business days" above the send button, then a date |
| **4** | Without an account, the request cannot be found again | Recognition rather than recall | A page for each request, opened from the email |
| 5 | A sent request cannot be opened or changed on the site | User control and freedom | Change it, close it or ask for another contractor on its page |
| **6** | A reload empties the form, and the browser's Back closes it | User control and freedom | The answers stay, and Back goes to the step before |
| 7 | The last step does not show what will be sent | Recognition rather than recall | "Check your request", with Edit on every line |
| 8 | The out-of-area notice comes two steps late | Visibility of system status | The notice stands under the postal code in the first step |
| 9 | The start time is chosen in advance | Error prevention | The question is asked, and nothing is chosen in advance |

The other eleven problems need no new design. The audit names a direct fix for each of them.

## Main decisions and what they cost

| Decision | Reason | Cost |
| --- | --- | --- |
| Redesign what comes after "Send request", and fix the form on the way | Four of the seven major problems are there | The other eleven problems wait for a fix on the site |
| A page with its own link, not only emails and not an account | A homeowner can check on a request without an account | More work to build than emails alone. Whoever loses the email has no way back to the page yet |
| On the page, other people see only the progress, the project and the first three characters of the postal code. The copy of the request and the contractor's details are only in the emails | Anyone who has the link can open it | For the phone number, or for their own words, homeowners go to the email |
| Ask on the page, confirm from the email | Someone who only has the link cannot change or close the request | One more step. The test will show whether it is too much |
| Promise a date, and admit it when the date is missed | Today nobody says how long it takes, and a date that passes in silence would bring the old problem back | Staff have to keep the date. The design gives them a list every business day, which the prototype does not show |
| When nobody fits, say so and name the day of the next look | Today "nobody yet" leads nowhere | Staff have to look again by that day |

## What is not known yet

- Nobody has tried the prototype, and it has not been opened on a real phone, only in a browser, at phone and at computer size. The reviewers were AI, and they do not replace people.
- Five business days for an answer and four weeks until the next look are placeholders. The owner has to set them.
- Whoever loses the email cannot find the request page again. The test asks how people would look for it.
- The severity of each problem is a first estimate: one AI model rated it three times, and the owner has not confirmed it.
- The staff's work was read from the code and the staff guide. Nobody watched it being done.

## Next steps

1. The site owner answers five questions on the Workflow tab, such as how many requests arrive in a month and how many business days the site can promise.
2. Five homeowners try the prototype. Then the design changes once, where it has to.
3. The site owner writes down the reasons for the main decisions.
4. After that, the design can be built. The email with a copy of the request does not have to wait, because all three drafts need it.

## Who did what

The site owner asked for this work, chose to do the website first and the app later, approved the plan and picked draft B. Claude, an AI model, did the audit, drew the workflow and the drafts, built the prototype and wrote the test script and this text. The reasons above are therefore Claude's. The owner's own reasons are not written down yet.

## What is in this folder

```text
README.md, README.zh-CN.md   This text in English and in Chinese
img/                         The pictures in it
review/index.html            The design review: audit, workflow, drafts, test script
review/style.css, img/       Its styles and pictures
prototype/index.html         The prototype
prototype/flow.js            The rules: what happens to a request, its dates and its emails
prototype/words.js           The sentences of the form, the request page and the emails
prototype/screens.js         The screens that open with example data
prototype/app.js             Draws the pages and reacts to clicks
prototype/prototype.css      The styles of the new parts
prototype/site-parts.js      Drawings, icons and links of the live site
prototype/site.css           Copy of src/styles.css, as of December 29, 2026
prototype/logo*.png          The logo of the live site
prototype/package.json       Starts the test of the rules
prototype/test/              Checks, see below
archivo-var.woff2, OFL.txt   The typeface Archivo and its licence, in both folders
```

The deployment copies only the files of the live site, so nothing in this folder appears on topbuilderhome.com. The folder `prototype/` works on its own and can be put on any web host for the test.

## Checks

Run these from the root of the repository.

```bash
npm --prefix design/prototype test
```

Tests the rules in `flow.js`: dates, emails and confirmations. Needs only Node.

The other three open the prototype in a browser. They need Playwright with Chromium, but no dev server. This installs it without changing `package.json`:

```bash
npm install --no-save playwright && npx playwright install chromium
```

```bash
node design/prototype/test/walk.check.cjs
```

Walks through the prototype, at phone and at computer size, and takes about a minute.

```bash
node design/prototype/test/random-use.check.cjs
```

```bash
node design/prototype/test/random-asks.check.cjs
```

Use the prototype at random for 45 seconds each. The first presses anything that can be pressed and looks for errors. The second asks for changes, confirms and refuses them, and looks for sentences that contradict each other.

## More detail

- [Design of the review](../docs/superpowers/specs/2026-12-29-web-design-pages-design.md) and its [plan](../docs/superpowers/plans/2026-12-29-web-design-pages.md)
- [Design of the prototype](../docs/superpowers/specs/2026-12-29-request-page-prototype-design.md), with all rules and what has to be settled before it is built, and its [plan](../docs/superpowers/plans/2026-12-29-request-page-prototype.md)
