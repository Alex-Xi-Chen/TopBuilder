# Clickable prototype of the request page (draft B): design

Date: 2026-12-29. Step 3 of `2026-12-29-web-design-pages-design.md`. The site owner picked draft B, "a page with its own link", out of three.

## Intent

A homeowner who sends a request today gets a "Request sent" page and then silence. Draft B gives each request its own page, reached by a link in an email, without an account. The prototype makes that draft usable from the first form step to the last email, so that about five homeowners can try it before anyone builds it.

## What gets made

One web page that behaves like the site and like the homeowner's inbox:

- the three-step form with the changes all drafts share (check before sending, the start time asked and not chosen in advance, the out-of-area notice in step 1, answers that survive a reload, the browser's Back button);
- the request page in every status;
- every email the homeowner gets, with working links and a reply box;
- a date that can be moved forward, because the real wait is days or weeks.

What a tester types comes back in the emails. The request page shows only the project and the first three characters of the postal code.

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| **A. A plain web page with the site's own styles (chosen)** | Opens on the tester's own phone, keeps what they typed, and Back and reload work. Has to be written by hand. |
| B. Linked drawings on a design canvas | Quicker to draw, but every screen shows the same example text, and testers cannot type. |
| C. Build it into `/demo/` | Closest to the real thing, but it changes the site before anyone has tried the idea. |

## Statuses

| On the page | What sets it | Email |
| --- | --- | --- |
| Received | the site, when the request is stored | "We have your request": the link, the promised date, and a copy of the request without the phone number |
| Looking for a contractor | staff, after reading the request or an answer; or the site, after a confirmed change to a request with "No contractor yet", a confirmed "another contractor", or a change that answers where the property is | "We are looking" or "Thank you for your answer", with the date |
| Waiting for your answer | staff, who write the question into the request | the question; the answer is a reply |
| Contractor found | staff, after the contractor has said yes and has been sent the request in an email of its own | the contractor's name, phone and email |
| No contractor yet; after an introduction, No other contractor yet | staff, when nobody fits | the date of the second look |
| Closed | the homeowner; or staff, when TopBuilder cannot help or the homeowner asks in a reply | "Your request is closed", or "We cannot help" |

"Our answer is late" is not a status of its own. When the promised date has passed, the page shows it and one email says it, whatever the status is. Nobody has to do anything for that.

Staff may skip "Looking" when they already have an answer. Every status email is sent by the mail script when the status changes, so that the page and the email cannot disagree. Staff write only the question and the introduction, both in the request itself.

Other emails: please confirm (three kinds), your request has been changed, we are looking for another contractor, your request is open again, our answer is late, and an automatic "We have your email" after every reply.

## Rules

1. **The page shows progress, never content.** Anyone with the link can open it, so it leaves out name, email, phone, description, the question and the contractor. Of the postal code it shows the first three characters. The browser that sent the request also sees the email address, until the page is opened from an email. The page that a confirmation email opens has an address of its own and shows what was asked for, because only that email leads there. The form for a change does not know what the request says now. It offers every choice, because a missing one would give the answer away.
2. **Ask on the page, confirm from the email.** Change, close and "another contractor" work the same way. The button in the email opens a page that asks once more; only the button on that page does it, because some mail programs open every link by themselves. Each of these emails works once, in any order, until the request is closed. A second request of the same kind replaces the first one, because the form keeps what was typed, so the second one repeats, corrects or completes it. Only the newer one is waited for. The older email still works if it has anything left to change. A change and a wish to close wait independently of each other. A reply from the homeowner's own address counts as well: staff then do it by hand, as the staff guide says today.
3. **There is always a date.** Five business days from the last thing the homeowner sent: the request, an answer, a confirmed change, a confirmed "another contractor" or the reply that opens a closed request again. Four weeks for a second look. Weekends and Ontario holidays are not business days. Every text that moves a date says so. While staff wait for an answer there is no date; the question names the one that counts if the homeowner replies the same day. Staff type in the day the answer came, and the five days run from there. A request that is first read after its date gets a new one. The automatic reply to an email promises an answer to that email within the same five days. It does not set a new date for the request.
4. **A missed date is admitted.** The page and one email say that the answer is late and that there is no new date yet, because only staff can give one. The next email with news apologizes, whatever the news is. An email that only asks for a confirmation, or says that a reply has arrived, does not.
5. **Nothing is lost by a change.** A change that repeats what the request already says is not a change: the email says so, there is nothing to confirm, and no date moves. A change does not answer an open question, except when the question was where the property is and the change says so. What the homeowner wrote in it is read like a reply, because the answer may be in it. A change does not start a new search after an introduction. Everything that still waits for a confirmation is named once, with its day, in the next email with news, so that nobody thinks it counted.
6. **A corrected email address replaces the first request** when it is sent, not before. The first link then stops working, nothing more is sent there, and staff see one request.
7. **Every business day staff get a list** of what is due, what is late and who waits for an answer.
8. **Limits on typed text in outgoing email**, so that the form cannot be used to send messages to strangers: web addresses are left out, and there is a limit for each address, each request and each day. The numbers are kept outside this repository.

Five business days and four weeks are placeholders until the owner sets them, like the limits in rule 8. So is the week after which the page stops asking for a confirmation. Rules 7 and 8 are for the real service. The prototype does not play them.

## Different from the draft

- **Confirming takes effect at once.** In the draft, staff then made the change by hand, a second wait for the homeowner. Staff now get an email about it.
- **"Wrong email address? Correct it and send again"** in the browser that sent the request, until the page is opened from an email. A mistyped address is the one mistake that cuts the homeowner off completely.
- **The last step of the form says who gets the request and the contact details:** the contractor TopBuilder finds. The homeowner knows this before sending, not only when a contractor calls.
- **Plainer status words.** "Looking" became "Looking for a contractor", "Introduced" became "Contractor found", "No match yet" became "No contractor yet". "Our answer is late" is new.
- **"Keep it open" is a sentence, not a choice.** It looked like a button and did nothing.
- **After an introduction the page says how to write a review:** create an account with the same email address, and tell TopBuilder when the job is finished. Today nothing asks for that.
- **Cases the draft did not draw:** a question to the homeowner, the wait for another contractor, a date that passes, a closed request, a clear "We cannot help", and a link that no longer works.

If the test shows that confirming is too much work, there is a lighter way: the link in the email carries the right to change the request, and a link the homeowner passes on does not.

## Two ways to open it

- **To look around:** a menu offers every event that is possible next, and a list opens any screen with example data.
- **For a test:** three links (`#test-1` to `#test-3`) start a story: a room the tester chooses, from the empty form to an introduction; a bathroom with a question, some days without news and a late answer; a basement for which nobody fits. One button, "Go to a later day", moves the date and does not say what will happen, so the person who runs the test does not give the answer away. It can be taken back once. Emails that answer something the tester just did arrive after 15 seconds, because on the real site they would not be there at once either, and a short notice says when one has arrived. Every tab keeps its own story.

## Before this is built

The prototype does not settle these. They belong to the plan for the real thing.

- Privacy Policy: the email address kept in the browser, and who can open the page.
- The assistant tells people to write through the contact page to change or cancel a request. The Help page answers "How long until I hear back?" without a time, and tells people who want to compare contractors to ask for more than one introduction in the request. All three change.
- The staff guide, and the text of the automatic reply in the company mailbox.
- Start and budget become fields of their own. Today they are lines in the description.
- The request card in an account shows the same status words. Requests from the iPhone app get a page too.
- What staff do with "Just researching for now".
- Whether staff give a reason with "No contractor yet", such as the budget or the start time. The email could then say what would help.
- Whether a request may stay open forever. A possible rule: after two looks without a contractor, or four weeks without an answer, ask whether to go on, and close the request if nobody replies.

## Non-goals

- The live site, `/demo/`, the database rules, the mail script and the iPhone app stay as they are.
- The assistant, accounts and all other pages. Their links say they are not part of the prototype.
- Finding a request again without the email. The test asks how people would try.

## Constraints

- Nothing typed leaves the browser. The page makes no requests except for its own files.
- Contractors come from the demonstration version's invented list, with 555-01xx numbers and `.example` addresses, and are marked as invented.
- The source stays with the page, as in the first round, until the prototype is finished. Since then it is also in `design/prototype/`, at the owner's request.
