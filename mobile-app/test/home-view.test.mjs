// What Home shows (src/home-view.js), worked out without a screen: which of its
// parts are there in which state, which rows they have, and the words in them. The
// order of the parts, and that a press opens what it says, are in the browser check
// (app-check/home.cjs). Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { homeView } from "../src/home-view.js";
import { checklists } from "../src/web/checklists.js";

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 28, 17); // noon in Toronto
const at = (month, day) => Date.UTC(2026, month - 1, day, 17);
// A time as Firestore gives it.
const timestamp = (ms) => ({ toMillis: () => ms });

const nobody = { ready: true, uid: null };
const anna = { ready: true, uid: "anna" };
const noReviews = { status: "ready", items: [], stored: [], sending: [] };
const noRequests = { status: "ready", items: [] };

// What Home shows somebody new, or with what is different.
const view = (change) =>
  homeView({
    now: NOW,
    account: nobody,
    requests: { status: "idle", items: [] },
    reviews: { ...noReviews, status: "idle" },
    unsent: [],
    lists: { ready: true, saved: "", checks: new Set() },
    request: { started: false, service: "", step: 1 },
    send: "",
    largeText: false,
    ...change,
  });
// And what it shows Anna, who is signed in, once both lists have come.
const annas = (change) => view({ account: anna, requests: noRequests, reviews: noReviews, ...change });

// The first `count` items of a list, ticked.
const ticked = (service, count) => {
  const ids = checklists[service].stages.flatMap((items, stage) => items.map((_, index) => `${service}-${stage}-${index}`));
  return new Set(ids.slice(0, count));
};
const itemsOf = (service) => checklists[service].stages.flat();

// A job to review by January 10, 2027, or what is different.
const job = (id, change, { role = "homeowner", own = null, other = { state: "none" } } = {}) => ({
  job: { id, title: "Kitchen cabinets (test)", contractorName: "Test Contractor Co.", homeownerDisplay: "Alex T.", completedAt: timestamp(at(12, 27)), ...change },
  role,
  own,
  other,
});
const withJobs = (...items) => ({ ...noReviews, items });

test("someone new", () => {
  assert.deepEqual(view(), {
    account: "out",
    lead: true,
    drawing: true,
    todo: [],
    todoMore: 0,
    problem: "",
    offer: "block",
    block: { title: "Get matched", detail: "Tell us about your project. When we have a contractor who fits, we introduce you. It\u00a0is\u00a0free." },
    requests: null,
    checklist: null,
    guides: ["contractor-estimates", "whole-home-budget", "permit-timeline"],
  });
});

test("with large text the drawing leaves its room to the words", () => {
  assert.deepEqual(view({ largeText: true }), { ...view(), drawing: false });
});

test("somebody signed in who has nothing yet", () => {
  assert.deepEqual(annas(), { ...view(), account: "in", lead: false, drawing: false });
});

test("a list in use brings its guides and takes the sentence and the drawing away", () => {
  const { lead, drawing, checklist, guides } = view({ lists: { ready: true, saved: "kitchen", checks: ticked("kitchen", 5) } });
  assert.deepEqual([lead, drawing, checklist, guides], [
    false,
    false,
    { service: "kitchen", title: "Kitchen checklist", done: 5, total: 18, state: "5 of 18 done", next: `Next: ${itemsOf("kitchen")[5]}` },
    ["kitchen-layout", "kitchen-island-size", "kitchen-storage"],
  ]);
  // Signed in it is the same one: ticks are the phone's.
  assert.deepEqual(annas({ lists: { ready: true, saved: "kitchen", checks: ticked("kitchen", 5) } }).checklist, checklist);
});

test("a list with every item ticked, and one whose ticks were taken away", () => {
  const all = itemsOf("kitchen").length;
  assert.deepEqual(view({ lists: { ready: true, saved: "kitchen", checks: ticked("kitchen", all) } }).checklist, {
    service: "kitchen", title: "Kitchen checklist", done: 18, total: 18, state: "All 18 done", next: "",
  });
  const { lead, drawing, checklist } = view({ lists: { ready: true, saved: "home", checks: new Set() } });
  assert.deepEqual([lead, drawing, checklist], [
    false,
    false,
    { service: "home", title: "Whole home checklist", done: 0, total: itemsOf("home").length, state: "Not started", next: `Next: ${itemsOf("home")[0]}` },
  ]);
});

test("until the saved ticks have been read", () => {
  // Nothing says that no list is in use, neither the sentence with its drawing nor "Start a checklist".
  const { lead, drawing, checklist, guides } = view({ lists: { ready: false, saved: "", checks: new Set() } });
  assert.deepEqual([lead, drawing, checklist, guides], [false, false, "loading", view().guides]);
  // What is ticked before they are there shows at once (see stores/checklists.js).
  assert.equal(view({ lists: { ready: false, saved: "kitchen", checks: ticked("kitchen", 1) } }).checklist.state, "1 of 18 done");
});

test("a request that was started continues", () => {
  const started = view({ request: { started: true, service: "kitchen", step: 2 } });
  assert.deepEqual([started.lead, started.drawing, started.block], [false, false, { title: "Continue your request", detail: "Kitchen remodel · step 2 of 3" }]);
  assert.deepEqual(view({ request: { started: true, service: "", step: 1 } }).block, { title: "Continue your request", detail: "Step 1 of 3" });
  // A type that was only looked at, as from a guide's "Get matched", is no request yet.
  assert.deepEqual(view({ request: { started: false, service: "kitchen", step: 1 } }), view());
});

test("what sending does stands in the block", () => {
  // The request is still in its form, but for one that has arrived.
  const kitchen = { started: true, service: "kitchen", step: 3 };
  const block = (send, request = kitchen) => view({ send, request }).block;
  const notSent = { title: "Continue your request", detail: "Your request was not sent. Open it to try again." };
  assert.deepEqual(block("sending"), { title: "Sending your request…", detail: "" });
  assert.deepEqual([block("failed"), block("unconfirmed")], [notSent, notSent]);
  const sent = view({ send: "sent" });
  assert.deepEqual([sent.block, sent.lead, sent.drawing], [{ title: "Request sent", detail: "" }, false, false]);
});

test("reviews to write: nearest deadline first, three at most", () => {
  // Done on these days of December, in no order.
  const jobs = [["b", 26], ["a", 27], ["e", 23], ["d", 24], ["c", 25]].map(([id, day]) => job(id, { completedAt: timestamp(at(12, day)) }));
  const due = (items) => {
    const { todo, todoMore } = annas({ reviews: withJobs(...items) });
    return [todo.map(({ jobId }) => jobId), todoMore];
  };
  assert.deepEqual(due(jobs), [["e", "d", "c"], 5]);
  assert.deepEqual(due(jobs.slice(0, 4)), [["e", "d", "b"], 4]);
  assert.deepEqual(due(jobs.slice(0, 3)), [["e", "b", "a"], 0], "all of them are there: nothing more to see");
  assert.deepEqual(annas({ reviews: withJobs(jobs[1]) }).todo, [
    { jobId: "a", title: "Review Test Contractor Co.", detail: "Kitchen cabinets (test) · until Jan 10, 2027" },
  ]);
  // Whoever did the job reviews the client.
  assert.equal(annas({ reviews: withJobs(job("a", {}, { role: "contractor" })) }).todo[0].title, "Review Alex T.");
});

test("only what can be written now is to do", () => {
  const written = { rating: 5 };
  const reviews = withJobs(
    job("written", {}, { own: written }),
    job("to come", { completedAt: timestamp(NOW + DAY) }),
    job("over", { completedAt: timestamp(NOW - 14 * DAY) }),
    job("stored", {}),
    job("no date", { completedAt: null }),
    job("last minute", { completedAt: timestamp(NOW - 14 * DAY + 60000) }),
  );
  const ids = (now) => annas({ now, reviews: { ...reviews, stored: ["stored"] } }).todo.map(({ jobId }) => jobId);
  assert.deepEqual(ids(NOW), ["last minute"]);
  assert.deepEqual(ids(NOW + 60000), [], "a minute later its time is over");
  assert.deepEqual(ids(NOW + DAY), ["to come"]);
});

test("a review on its way, and one that may not have arrived", () => {
  const reviews = { ...withJobs(job("a", { completedAt: timestamp(at(12, 26)) }), job("b")), sending: ["a"] };
  assert.deepEqual(annas({ reviews, unsent: ["b"] }).todo, [
    { jobId: "a", title: "Review Test Contractor Co.", detail: "Sending…" },
    { jobId: "b", title: "Review Test Contractor Co.", detail: "It may not have reached us. Check it and send it again by Jan 10, 2027." },
  ]);
  // Sent once more, it is on its way.
  assert.equal(annas({ reviews: { ...reviews, sending: ["b"] }, unsent: ["b"] }).todo[1].detail, "Sending…");
});

const kitchen = { id: "r1", service: "kitchen", status: "replied", createdAt: timestamp(at(12, 23)) };
const bathroom = { id: "r2", service: "bathroom", status: "new", createdAt: timestamp(at(12, 20)) };
const addition = { id: "r3", service: "addition", status: "quoted", createdAt: timestamp(at(11, 2)) };

test("the two latest requests", () => {
  const rows = (items, status = "ready") => annas({ requests: { status, items } }).requests;
  assert.deepEqual(rows([kitchen, bathroom, addition]), [
    { id: "r1", title: "Kitchen remodel", detail: "Sent Dec 23, 2026", status: "Replied", answered: true },
    { id: "r2", title: "Bathroom remodel", detail: "Sent Dec 20, 2026", status: "", answered: false }, // the line beneath says it
  ]);
  assert.deepEqual(rows([addition]), [{ id: "r3", title: "Addition or new build", detail: "Sent Nov 2, 2026", status: "Quote received", answered: true }]);
  assert.equal(rows([]), null, "none sent");
  // `idle` is what the store says for a moment, just after somebody has signed in.
  assert.deepEqual([rows([], "loading"), rows([], "idle")], ["loading", "loading"]);
  // What has come before stays while it loads again, and when that fails.
  assert.deepEqual([rows([addition], "loading"), rows([addition], "failed")], [rows([addition]), rows([addition])]);
});

test("once a request has been sent, the requests come before the offer", () => {
  const two = { status: "ready", items: [kitchen, bathroom] };
  const offers = (...views) => views.map(({ offer }) => offer);
  // The block on top: for nobody signed in, for an account that is not known yet, and for
  // somebody of whom it is known that they have sent nothing.
  assert.deepEqual(offers(view(), view({ account: { ready: false, uid: null }, requests: two }), annas()), ["block", "block", "block"]);
  // A button beneath them: with requests to show, also while they load again and after that
  // has failed, and as long as nobody knows whether there are any.
  const all = ["ready", "loading", "failed"].map((status) => annas({ requests: { ...two, status } }));
  const unknown = ["idle", "loading", "failed"].map((status) => annas({ requests: { ...noRequests, status } }));
  assert.deepEqual(offers(...all, ...unknown), Array(6).fill("button"));
  // The words are the same either way.
  assert.deepEqual(all[0].block, annas().block);
  // What there is to go on with stands on top again: a request that is begun, and one that is
  // sent or was not.
  const again = [{ request: { started: true, service: "kitchen", step: 2 } }, ...["sending", "failed", "unconfirmed", "sent"].map((send) => ({ send }))];
  assert.deepEqual(offers(...again.map((change) => annas({ requests: two, ...change }))), Array(5).fill("block"));
});

test("without a list in use the request says what it is about", () => {
  const begun = (service) => ({ started: true, service, step: 1 });
  const ready = (...items) => ({ status: "ready", items });
  const about = ({ checklist, guides }) => [checklist, guides];
  const ofKitchen = [
    { service: "kitchen", title: "Kitchen checklist", done: 0, total: 18, state: "Not started", next: `Next: ${itemsOf("kitchen")[0]}` },
    ["kitchen-layout", "kitchen-island-size", "kitchen-storage"],
  ];
  const ofAddition = [
    { service: "addition", title: "Addition checklist", done: 0, total: itemsOf("addition").length, state: "Not started", next: `Next: ${itemsOf("addition")[0]}` },
    ["addition-up-or-out", "addition-foundation", "adu-design"],
  ];
  const ofNobody = about(view());

  // The one that is begun, signed out too; the newest that was sent.
  assert.deepEqual(about(view({ request: begun("kitchen") })), ofKitchen);
  assert.deepEqual(about(annas({ requests: ready(addition, bathroom) })), ofAddition);
  // The one that is begun before the one that was sent, and a list in use before both, also
  // one whose ticks were taken away.
  assert.deepEqual(about(annas({ request: begun("kitchen"), requests: ready(addition) })), ofKitchen);
  const cleared = annas({ lists: { ready: true, saved: "home", checks: new Set() }, request: begun("kitchen"), requests: ready(addition) });
  assert.deepEqual([cleared.checklist.service, cleared.guides[0]], ["home", "whole-home-budget"]);
  // One that is begun without a type so far says nothing yet.
  assert.deepEqual(about(annas({ request: begun(""), requests: ready(addition) })), ofAddition);
  // What is no type of the app says nothing either, and no older request speaks in its place.
  for (const typed of ["roof", "constructor", "", undefined, null, 7]) {
    assert.deepEqual(about(annas({ requests: ready({ ...addition, service: typed }, kitchen) })), ofNobody, String(typed));
    assert.deepEqual(about(view({ request: begun(typed) })), ofNobody, String(typed));
  }

  // Until the ticks have been read nobody knows whether a list is in use.
  const unread = { lists: { ready: false, saved: "", checks: new Set() }, request: begun("kitchen"), requests: ready(addition) };
  assert.deepEqual(about(annas(unread)), ["loading", ofNobody[1]]);
  // Until the requests have come, and when they could not be loaded, it is as for somebody
  // new. Those that have come before go on speaking.
  for (const status of ["idle", "loading", "failed"]) assert.deepEqual(about(annas({ requests: { status, items: [] } })), ofNobody, status);
  for (const status of ["loading", "failed"]) assert.deepEqual(about(annas({ requests: { status, items: [addition] } })), ofAddition, status);
  // Of somebody who is not known yet, or no longer there, nothing is said.
  for (const account of [nobody, { ready: false, uid: null }]) assert.deepEqual(about(view({ account, requests: ready(addition) })), ofNobody);
});

test("what could not be loaded is named", () => {
  const failed = { requests: { status: "failed", items: [] }, reviews: { ...noReviews, status: "error" } };
  const shown = (change) => {
    const { problem, requests, todo, todoMore } = annas(change);
    return [problem, requests, todo, todoMore];
  };
  assert.deepEqual(shown({ requests: failed.requests }), ["requests", null, [], 0]);
  assert.deepEqual(shown({ reviews: failed.reviews }), ["reviews", null, [], 0]);
  assert.deepEqual(shown(failed), ["both", null, [], 0]);
  // Beside what has come before, which stays.
  const [problem, requests, todo] = shown({ requests: { ...failed.requests, items: [kitchen] }, reviews: { ...failed.reviews, items: [job("a")] } });
  assert.deepEqual([problem, requests.length, todo.length], ["both", 1, 1]);
  // While they load, nothing has failed yet.
  assert.equal(shown({ requests: { status: "loading", items: [] }, reviews: { ...noReviews, status: "loading" } })[0], "");
});

test("until the sign-in is known", () => {
  // Whatever else is known by then.
  const unknown = { account: { ready: false, uid: null }, requests: { status: "failed", items: [kitchen] }, reviews: { ...withJobs(job("a")), status: "error" } };
  assert.deepEqual(view(unknown), { ...view(), account: "loading", lead: false, drawing: false });
  assert.equal(view({ ...unknown, lists: { ready: true, saved: "kitchen", checks: ticked("kitchen", 5) } }).checklist.done, 5, "the ticks are the phone's");
});

test("nobody signed in has no to-dos, no requests and no problem", () => {
  // As the lists of whoever was there stand for the moment in which they log out.
  const left = { requests: { status: "failed", items: [kitchen] }, reviews: { ...withJobs(job("a")), status: "error" } };
  assert.deepEqual(view(left), view());
});

test("what staff left out is replaced", () => {
  const row = (change, options) => annas({ reviews: withJobs(job("a", change, options)) }).todo[0];
  const until = "Kitchen cabinets (test) · until Jan 10, 2027";
  for (const none of [undefined, null, "", "  ", 7, {}]) {
    assert.deepEqual(row({ contractorName: none }), { jobId: "a", title: "Review the contractor", detail: until });
    assert.equal(row({ homeownerDisplay: none }, { role: "contractor" }).title, "Review the client");
    assert.equal(row({ title: none }).detail, "Until Jan 10, 2027");
  }
  const sent = (change) => annas({ requests: { status: "ready", items: [{ ...kitchen, ...change }] } }).requests[0];
  for (const unknown of [undefined, null, "", "roof", "constructor", 7, {}]) {
    assert.equal(sent({ service: unknown }).title, "Match request");
    assert.equal(sent({ status: unknown }).status, "", "the line beneath says that it was sent");
  }
  // Without a date there is no line beneath, and the status says it.
  for (const none of [undefined, null, "Dec 23, 2026", {}, NaN]) {
    const rows = ["new", "roof", "replied", "quoted"].map((status) => sent({ createdAt: none, status }));
    assert.deepEqual(rows.map(({ detail, status }) => [detail, status]), [["", "Sent"], ["", "Sent"], ["", "Replied"], ["", "Quote received"]]);
  }
});
