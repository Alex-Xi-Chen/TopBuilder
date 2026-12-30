// Every screen with example data, for looking around: [id, name, what to notice, the state, where it opens].
const SCREENS = (() => {
  const at = (events, answers = F.SAMPLE) => () => F.play(F.fresh(), answers, events);
  const form = (answers) => () => Object.assign(F.fresh(), { draft: { ...F.blank(), ...answers } });
  const { service, postal, timeline, budget, description } = F.SAMPLE;
  const change = ["change", { timeline: "3-6", budget: "75-150", text: "The hallway floor too, if that helps." }];
  const other = ["other", { text: "They cannot start before the fall." }];
  return [
    ["Before sending", [
      ["project", "Choose the project", "The start time is asked. Nothing is chosen in advance.", form({}), "project"],
      ["area", "A postal code outside our area", "The notice stands under the postal code, in the first step.", form({ service, postal: "K1A 0B1" }), "project"],
      ["details", "Describe the project", "As on the site today.", form({ service, postal, timeline, budget, description }), "details"],
      ["check", "Check the request", "The whole request, with Edit on every line, before name and email.", form({ service, postal, timeline, budget, description }), "check"],
    ]],
    ["The request page", [
      ["sent", "Received, right after sending", "The email address is shown until the page is opened from the email.", at([]), "request"],
      ["looking", "Looking for a contractor", "Opened from the email. What was sent is not shown.", at(["read"]), "request"],
      ["question", "Waiting for your answer", "The five days stop until the answer comes.", at(["read", "question"]), "request"],
      ["introduced", "Contractor found", "Points to the email. The contractor’s details are not shown.", at(["read", "fit"]), "request"],
      ["none", "No contractor yet", "Doing nothing is fine. A change or closing is possible.", at(["read", "nobody"]), "request"],
      ["late", "Our answer is late", "The promised date has passed. The page and one email say so by themselves.", at(["read", "late"]), "request"],
      ["again", "Looking for another contractor", "A new date, and the first introduction stays.", at(["read", "fit", other, "confirm"]), "request"],
      ["closed", "Closed by the homeowner", "Can be opened again with a reply.", at(["read", ["close"], "confirm"]), "request"],
      ["cannot", "Closed by TopBuilder", "We cannot help, and we say so instead of keeping it open.", at(["cannot"]), "request"],
      ["gone", "A link that no longer works", "After the request was replaced or deleted.", form({}), "gone"],
    ]],
    ["Asking for something", [
      ["change", "Change the request", "Starts empty, because the page may not show what was sent.", at(["read", "nobody"]), "change"],
      ["other", "Ask for another contractor", "Also the way to a second quote.", at(["read", "fit"]), "someone-else"],
      ["close", "Close the request", "Says what happens after it.", at(["read"]), "close"],
      ["waiting", "Waiting for the confirmation", "Nothing has changed yet, and the page says so.", at(["read", "nobody", change]), "request"],
      ["sure", "Confirm it", "Opens from the button in the email. Nothing changes before “Yes”.", at(["read", "nobody", change, "visit"]), "confirm"],
    ]],
    ["Emails", [
      ["mail-receipt", "We have your request", "Repeats what was sent.", at([]), "mail"],
      ["mail-looking", "We are looking", "Someone has read the request.", at(["read"]), "mail"],
      ["mail-question", "A question", "Answered with a reply, so it has no button.", at(["read", "question"]), "mail"],
      ["mail-answered", "Thank you for your answer", "Comes when staff have read the reply, with a new date.", at(["read", "question", "reply", "answered"]), "mail"],
      ["mail-introduction", "A contractor", "The only place with the contractor’s name and number.", at(["read", "fit"]), "mail"],
      ["mail-none", "No contractor yet", "Says when we look again.", at(["read", "nobody"]), "mail"],
      ["mail-late", "Our answer is late", "Goes out by itself when the date has passed.", at(["read", "late"]), "mail"],
      ["mail-cannot", "We cannot help", "A clear no.", at(["cannot"]), "mail"],
      ["mail-confirm", "Please confirm: a change", "Nothing changes if it is ignored.", at(["read", "nobody", change]), "mail"],
      ["mail-confirm-close", "Please confirm: close the request", "The request is still open.", at(["read", ["close"]]), "mail"],
      ["mail-confirm-other", "Please confirm: another contractor", "The search has not started yet.", at(["read", "fit", other]), "mail"],
      ["mail-changed", "Your request has been changed", "With the request as it is now.", at(["read", "nobody", change, "confirm"]), "mail"],
      ["mail-again", "Looking for another contractor", "The first introduction still counts.", at(["read", "fit", other, "confirm"]), "mail"],
      ["mail-closed", "Your request is closed", "Says how to undo it.", at(["read", ["close"], "confirm"]), "mail"],
      ["mail-reopened", "Your request is open again", "After a reply to the email before it.", at(["read", ["close"], "confirm", "reply", "reopened"]), "mail"],
      ["mail-auto", "We have your email", "Answers every reply at once, so nobody writes into silence.", at(["read", "question", "reply"]), "mail"],
    ]],
  ];
})();
if (typeof module !== "undefined") module.exports = SCREENS;
