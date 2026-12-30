# Clickable prototype of the request page: plan

> **For agentic workers:** the owner has picked the draft and asked for the prototype, so this plan is carried out in the same session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a web page on which a homeowner can send a request, follow it and answer its emails, ready for a test with about five people.

**Architecture:** plain files without a build step. `flow.js` holds the state and the rules and knows nothing about the page. `words.js` holds the sentences of the form, the request page, the emails and the prototype itself; the home page, the footer and the list of screens keep their own. `screens.js` lists the screens that open directly with example data. `app.js` draws the site, the inbox and the bar around them, and moves between them with the hash. `site.css` is a copy of the site's stylesheet, `site-parts.js` a copy of the few parts it repeats. The source stays with the published page (now also in `design/prototype/`, with its checks).

**Tech Stack:** HTML, CSS, plain JavaScript; Node's test runner for the rules, Playwright for the page.

**Spec:** `docs/superpowers/specs/2026-12-29-request-page-prototype-design.md`

## Global Constraints

- No change to the live site, `/demo/`, the database rules or the mail script.
- Nothing typed leaves the browser, and the page requests only its own files.
- Contractors are invented and marked as invented. Example people use `.example` or `example.com` addresses.
- The request page never shows name, phone, description, the question or the contractor. It shows the email address only in the browser that sent the request, until the page is opened from an email.
- Readable at 360, 720 and 1280 px wide. Targets at least 44 px high on a phone, except links inside a sentence; inputs at least 16 px.

## Review Focus

1. Going back after sending: the form must not come back to life and send a second request (Task 2).
2. A reload, or a new version of the page, in the middle of a step: the answers are still there (Task 2).
3. Confirmation emails opened twice, out of order or after the request was closed: each does what it says at most once, and the page says why nothing changed (Tasks 1 and 2).
4. Typed text with quotes and angle brackets: shown as typed, in the page, the emails and the replies (Task 2).
5. A date that lies in the past after a late answer or a holiday: the page never promises a day that has gone (Task 1).

### Task 1: Rules

- [x] `flow.js`: send, ask, confirm or decline, reply, and what can happen next with its date.
- [x] Test the dates of the draft, weekends and holidays, the clock that stops for a question, nothing changing before it is confirmed, confirmation emails in any order, a change during a question and after an introduction, closing and opening again, a late answer, and every order of events up to six steps deep.

### Task 2: Page

- [x] The three steps, the request page in every status, the three forms on it and the page that confirms them, the inbox with every email, the date control, the list of screens and the three test stories.
- [x] Walk through every path in a browser at phone size and at computer size: errors, Back, reload, edit from the check, wrong address, missing postal code, change, close, another contractor, all events, the three stories.
- [x] Open every screen at 360, 390, 720, 900 and 1280 px: nothing cut off, nothing below 13 px, no request to another host, no console errors.
- [x] Press twice in quick succession, tap a button at the bottom edge right after typing, use Back and other tabs while something is being sent, and use the page at random for some thousand steps: nothing is skipped, sent twice or lost. Ask, confirm and refuse changes in random order: no page and no email contradicts itself.

### Task 3: Test material

- [x] Goal, who to invite, set-up, the script to read aloud, tasks that do not use the words on the buttons, what counts as success, and a note sheet to copy.

### Task 4: Independent check

- [x] Readers who did not write it look at the rules and the wording before the page is finished, and go through the finished page and the script. Check each finding before acting on it, then walk through the changed parts again.

### Task 5: Hand over

- [x] Create the page, private to the owner. Update the design review page: the draft that was picked, a link to the prototype, the test.
- [x] Give the owner the links and the one decision to make.
