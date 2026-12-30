# Web design pages (audit, blueprint, redesign of the request flow): design

Date: 2026-12-29. The site owner approved this plan in conversation and asked for the website to come first, the app later.

## Intent

The owner wants a prototype, workflows and related pieces that follow UI/UX principles and show the design thinking behind TopBuilder. The site is already live and `/demo/` is already clickable, so redrawing it would show nothing new. The pieces therefore examine the site as it is, find a problem it has not solved, and redesign that part.

## What gets made, in order

1. **Audit** of the website against Nielsen's ten heuristics. Its findings are the list of what the prototype has to fix.
2. **Workflow and service blueprint**: the homeowner's path from planning to review, with the staff's and the systems' work drawn underneath.
3. **Redesign of what happens after a homeowner sends a request**: two or three low-fidelity drafts, one picked by the owner, then a clickable prototype of that one.
4. **Usability test** of the prototype with about five people who have renovated or plan to. The owner finds the people; the tasks and script are written for them. One round of changes follows.
5. **Decision log**: three to five key decisions, each with the problem, the alternatives, the principle and the cost. The owner answers questions; nobody writes the reasons for them.
6. **Case page** last. It says what the owner decided, what AI made and what is not yet tested.

This round delivers 1, 2 and the drafts of 3, and stops for the owner to pick a draft.

## Goals

1. Every finding in the audit was reproduced in a browser on this version of the site or confirmed in its code, and says what was done to see it.
2. Every step in the blueprint comes from the code, the rules or the staff guide. A step nobody wrote down is drawn as unknown.
3. The drafts differ in approach (where a homeowner learns what is happening), not in styling, and each states its cost for staff and for the build.
4. The redesign shows what was entered before it is sent, real progress afterwards, and an answer when no contractor fits yet.

## Non-goals

- The mobile app. It comes later; its own redesign is in progress on another branch.
- Changes to the live site, `/demo/`, the security rules or the mail script.
- Personas without interviews, and wireframes of pages that already shipped.

## Anti-goals

- Presenting AI-written reasons as the owner's, or AI reviewers as users.
- Any invented number, result or quote. Example data in a drawing is marked as an example.
- Promising homeowners something staff cannot do by hand today.

## Constraints

- Matching is done by hand. Firebase is on the Spark plan, so there are no Cloud Functions; the one scheduled job is the Apps Script that mails contact messages.
- An account is optional when sending a request.
- Nothing is submitted on the public site during the checks. Forms are filled in only on `/demo/`, with off-site requests blocked.
- This repository is public. The pages are published as private web pages that the owner can share by link, and at first their source was kept there, not here. Once both were finished, the owner asked for them to be added to the repository: see `design/`.

## Approaches considered (what the prototype covers)

| Approach | Trade-off |
| --- | --- |
| **A. Only the part after "Send request" (chosen)** | The least solved part of the service and the one that needs the most thought. Covers few screens. |
| B. The whole website again | Many screens, mostly repeating decisions already live. |
| C. Use `/demo/` as the prototype | No work, but it shows statuses that nothing updates on the real site. |

## Calls made without asking

- The pages are in English, like the site.
- They use the site's own colours and typeface.
- One web page holds the parts as tabs, so there is one link to share, and each tab has its own address.
- Severity follows Nielsen's 0 to 4 scale. Each rating is the rounded average of three separate ratings by one AI model, made without seeing each other. The page says so and calls them a first estimate.
- Each draft is drawn at four moments: right after sending, while waiting, when a contractor fits and when nobody does.
- All three drafts send staff an email for every new request. The workflow shows that nothing on the site does this today, and a promised date means little without it.
- No draft counts a reminder to staff before a promised date, the iPhone app (it sends the same request and shows the same card), or the words about requests on the help page, in the assistant and in the Privacy Policy. The page says so.
