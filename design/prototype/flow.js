// The state of the prototype and what each event does to it. No page code here.
// Dates are plain "2027-01-04" strings, so no time zone can move them.
const F = (() => {
  const DAY = 864e5;
  const START = "2027-01-04"; // a Monday
  const DAYS_TO_ANSWER = 5; // business days, a placeholder
  const DAYS_TO_SECOND_LOOK = 28; // four weeks, a placeholder
  // Days in 2027 on which offices in Ontario are closed. They do not count as business days.
  const HOLIDAYS = ["2027-01-01", "2027-02-15", "2027-03-26", "2027-05-24", "2027-07-01", "2027-09-06", "2027-10-11", "2027-12-27", "2027-12-28"];

  const time = (date) => Date.parse(`${date}T00:00:00Z`);
  const plus = (date, days) => new Date(time(date) + days * DAY).toISOString().slice(0, 10);
  const weekday = (date) => new Date(time(date)).getUTCDay();
  const open = (date) => weekday(date) % 6 !== 0 && !HOLIDAYS.includes(date);
  const business = (date, days) => {
    let day = date;
    for (let left = days; left > 0; ) {
      day = plus(day, 1);
      if (open(day)) left -= 1;
    }
    return day;
  };
  const orNextOpen = (date) => (open(date) ? date : business(date, 1));
  const between = (a, b) => Math.round((time(b) - time(a)) / DAY);
  const later = (a, b) => (a > b ? a : b);
  const earlier = (a, b) => (a < b ? a : b);

  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  // "Monday, January 11"; the space inside "January 11" never breaks.
  const long = (date) => `${WEEKDAYS[weekday(date)]}, ${MONTHS[+date.slice(5, 7) - 1]}\u00a0${+date.slice(8)}`;
  const short = (date) => `${WEEKDAYS[weekday(date)].slice(0, 3)}, ${MONTHS[+date.slice(5, 7) - 1].slice(0, 3)}\u00a0${+date.slice(8)}`;

  const copy = (value) => JSON.parse(JSON.stringify(value));
  const blank = () => ({ service: "", postal: "", timeline: "", budget: "", description: "", name: "", email: "", phone: "", outside: false });
  const VERSION = 2; // a new number whenever the state changes its shape: what a browser kept from before is then left alone
  const fresh = (mode = "explore") => ({ v: VERSION, mode, today: START, draft: blank(), editing: false, told: false, req: null, count: 0, sent: false, flash: "", asking: 0, mails: [], ask: {}, web: "project", box: "inbox", undo: null, replacing: false });

  // ------------------------------------------------ emails
  // Every email keeps what was true when it was sent.
  const NEWS = ["looking", "question", "answered", "introduction", "none", "late"];
  function mail(s, kind, extra = {}) {
    const { a, status, due, fits, nones, again, asked, introduced } = s.req;
    // Asked for on the page and not confirmed yet. The next email with news names it, once.
    const open = NEWS.includes(kind) ? unconfirmed(s).filter((item) => !item.named && !item.m.same) : [];
    const waits = open.map((item) => ({ kind: item.m.ask.kind, d: item.d }));
    open.forEach((item) => { item.named = true; });
    s.mails.unshift({ id: s.mails.length + 1, kind, d: s.today, unread: true, done: false, replies: [], req: s.req.id, m: copy({ a, status, due, fits, nones, again, asked, introduced, waits, ...extra }) });
  }
  const letter = (s, id) => s.mails.find((item) => item.id === id);
  const log = (s, t) => s.req.log.push({ t, d: s.today });
  // Something new from the homeowner starts the business days again.
  function newDate(s, from = s.today) {
    s.req.due = business(from, DAYS_TO_ANSWER);
    s.req.late = false;
  }

  // ------------------------------------------------ what the homeowner does
  const IDS = ["k7f2", "p3x9", "t8d4", "w5n6"];
  function send(s) {
    if (s.replacing) s.mails = s.mails.filter((item) => item.req !== s.req.id);
    s.count += 1;
    s.req = { id: IDS[(s.count - 1) % IDS.length] + (s.count > IDS.length ? s.count : ""), a: copy(s.draft), status: "received", again: false, fits: 0, nones: 0, copy: "receipt", copied: s.today, opened: false, pending: null, log: [] };
    newDate(s);
    log(s, "received");
    s.sent = true; // the form says that it has been sent, until the day is over
    s.editing = s.replacing = false;
    s.flash = "";
    s.asking = 0;
    s.draft = blank();
    s.ask = {}; // nothing that was typed about an earlier request
    mail(s, "receipt");
  }
  // The first request went to a wrong address. The corrected one replaces it, and its emails, when it is sent.
  function resend(s) {
    s.draft = copy(s.req.a);
    s.sent = false;
    s.replacing = true;
  }
  const CONFIRM = { change: "confirmChange", close: "confirmClose", other: "confirmOther" };
  function ask(s, kind, given = {}) {
    // Without empty fields and in a fixed order, so that the same thing asked for twice can be recognized.
    const data = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== "").sort());
    s.flash = "";
    // The form keeps what was typed, so a second request of the same kind repeats or corrects the first one. Only the newer one waits.
    s.mails.forEach((item) => { if (item.req === s.req.id && item.m.ask?.kind === kind) item.settled = true; });
    mail(s, CONFIRM[kind], { ask: { kind, data }, same: kind === "change" && !isNew(data, s.req.a) });
    remember(s);
  }
  // What waits for the button in its email, the newest first. Settled means that nothing waits any more, although the email still works.
  const unconfirmed = (s) => s.mails.filter((item) => item.req === s.req.id && Object.values(CONFIRM).includes(item.kind) && !item.settled && ["open", "same"].includes(standing(s, item.id)));
  // The page speaks of the newest one.
  function remember(s) {
    const [item] = unconfirmed(s);
    s.req.pending = item ? { id: item.id, kind: item.m.ask.kind, d: item.d } : null;
  }
  const same = (x, y) => x.kind === y.kind && JSON.stringify(x.data) === JSON.stringify(y.data);
  // Whether a change would still change anything. It would not, when the request already says all of it.
  const isNew = (data, a) => ["postal", "timeline", "budget"].some((key) => data[key] && data[key] !== a[key]) || Boolean(data.text && !(a.changes || []).includes(data.text));
  // What the button in a confirmation email still does. Every one of them works once, whatever was asked for later.
  function standing(s, id) {
    const item = letter(s, id);
    if (!item || item.done) return "used";
    if (s.req.status === "closed") return "over";
    if (item.m.ask.kind === "other" && s.req.status !== "introduced") return "used"; // we are already looking for someone else
    // The email says that there is nothing to confirm. The page must not, because anyone with the link could find out what the request says.
    return item.m.same ? "same" : "open";
  }
  // The button in the email only opens the page. The page asks once more, because some mail programs open every link by themselves.
  function visit(s, id) {
    const state = standing(s, id), item = letter(s, id);
    s.asking = state === "open" ? id : 0;
    s.flash = state === "open" ? "" : state === "same" && isNew(item.m.ask.data, s.req.a) ? "kept" : state; // it may say something else by now
    if (state === "same") {
      item.done = true;
      remember(s);
    }
    return state;
  }
  function decline(s, id) {
    s.asking = 0;
    s.flash = "kept";
    const said = letter(s, id).m.ask;
    unconfirmed(s).forEach((item) => { if (same(item.m.ask, said)) item.settled = true; }); // a No counts for the same thing asked for twice
    remember(s);
  }
  function confirm(s, id) {
    const item = letter(s, id), state = standing(s, id), r = s.req;
    if (state !== "open") return visit(s, id);
    s.asking = 0;
    const { kind, data } = item.m.ask, { late, due: was } = r;
    const answers = r.status === "question" && data.postal ? r.asked : ""; // the question was where the property is
    // The same thing asked for twice is confirmed once.
    s.mails.forEach((other) => { if (other.req === r.id && other.m.ask && same(other.m.ask, item.m.ask)) other.done = true; });
    remember(s);
    if (kind === "close") {
      close(s, "closed");
      mail(s, "closed", { late });
    } else if (kind === "change") {
      if (data.postal) Object.assign(r.a, { postal: data.postal, outside: data.outside });
      if (data.timeline) r.a.timeline = data.timeline;
      if (data.budget) r.a.budget = data.budget;
      if (data.text && !(r.a.changes || []).includes(data.text)) r.a.changes = [...(r.a.changes || []), data.text];
      // The other emails that have nothing left to change are confirmed with it.
      s.mails.forEach((other) => { if (other.req === r.id && other.m.ask?.kind === "change" && !isNew(other.m.ask.data, r.a)) other.done = true; });
      Object.assign(r, { copy: "changed", copied: s.today });
      log(s, "changed");
      if (r.status === "question" && !answers) {
        if (data.text) r.repliedOn = s.today; // the answer may be in it, so staff read it like a reply
      } else if (r.status !== "introduced") {
        newDate(s);
        r.status = r.status === "received" ? "received" : "looking";
        r.changed = true; // nobody has read the change yet
      }
      mail(s, "changed", { late, was, answers, ask: item.m.ask });
    } else {
      // Every wish of this kind was about the contractor they have now. None of them may come back after the next introduction.
      s.mails.forEach((other) => { if (other.req === r.id && other.m.ask?.kind === "other") other.done = true; });
      r.status = "looking";
      r.again = true;
      r.nones = 0;
      newDate(s);
      log(s, "other");
      mail(s, "again");
    }
    remember(s);
    s.flash = kind;
    return "done";
  }
  function close(s, why) {
    const r = s.req;
    r.before = r.status;
    r.status = "closed";
    r.late = s.sent = s.replacing = false;
    s.mails.forEach((item) => { if (item.req === r.id) item.settled = true; }); // nothing waits any more, also after the request is opened again
    r.pending = null;
    log(s, why);
  }
  function reply(s, id, text) {
    const item = letter(s, id), r = s.req;
    item.replies.push({ d: s.today, text });
    // A person reads every reply, whichever of our emails it answers.
    if (item.req === r.id && r.status === "question") r.repliedOn = s.today;
    if (item.req === r.id && r.status === "closed") r.reopen = s.today;
    mail(s, "auto");
  }

  // ------------------------------------------------ what happens next, and when
  function possible(s) {
    const r = s.req;
    if (!r) return [];
    // Two invented companies for each project, so there are two introductions at most, in the stories too.
    const answers = [...(r.fits < 2 ? ["fit"] : []), "nobody", ...(r.again ? [] : ["cannot"]), ...(r.late ? [] : ["late"])];
    const question = r.asked || r.again ? [] : ["question"];
    return {
      received: ["read", ...question, ...answers],
      looking: [...question, ...answers],
      question: r.repliedOn ? ["answered"] : [],
      introduced: [],
      none: answers,
      closed: r.reopen ? ["reopened"] : [],
    }[r.status];
  }
  function when(s, event) {
    const r = s.req, next = business(s.today, 1);
    if (event === "late") return business(r.due, 1);
    if (event === "wait") return business(s.today, 2);
    if (r.late || ["read", "question", "answered", "reopened"].includes(event)) return next;
    if (event === "nobody" || r.status === "none") return later(r.due, s.today); // on the promised day, or at the second look
    if (event === "cannot") return next;
    return later(next, earlier(business(s.today, 3), r.due)); // a contractor fits: a few days of looking, never after the promised day
  }
  function happen(s, event) {
    s.undo = null;
    s.undo = copy(s);
    const r = s.req;
    s.today = when(s, event);
    if (s.replacing) s.draft = blank(); // the first request was not corrected after all
    s.sent = s.replacing = false;
    s.flash = "";
    s.asking = 0;
    if (event === "wait") {
      r.waited = true; // only in a story: days pass and no email comes
      return;
    }
    if (event === "late") {
      r.late = true;
      mail(s, "late"); // goes out by itself, so nobody has to remember it
      return;
    }
    const late = r.late;
    r.changed = false;
    if (event === "read") {
      r.status = "looking";
      if (late) newDate(s); // the old date has passed
      log(s, "read");
      mail(s, "looking", { late });
    } else if (event === "question") {
      r.status = "question";
      r.asked = s.today;
      log(s, "question");
      mail(s, "question", { late, was: r.due, due: business(s.today, DAYS_TO_ANSWER) }); // the date for someone who replies the same day
    } else if (event === "answered") {
      r.status = "looking";
      newDate(s, r.repliedOn);
      log(s, "answered");
      mail(s, "answered");
    } else if (event === "fit") {
      r.status = "introduced";
      r.fits += 1;
      r.introduced = s.today;
      log(s, r.fits > 1 ? "introducedAgain" : "introduced");
      mail(s, "introduction", { late });
    } else if (event === "nobody") {
      r.status = "none";
      r.nones += 1;
      r.due = orNextOpen(plus(s.today, DAYS_TO_SECOND_LOOK));
      log(s, r.again ? "noneAgain" : "none");
      mail(s, "none", { late });
    } else if (event === "cannot") {
      close(s, "closedByUs");
      r.byUs = true;
      mail(s, "cannot", { late });
    } else if (event === "reopened") {
      r.status = r.before;
      if (!["introduced", "question"].includes(r.status)) newDate(s, r.reopen);
      r.reopen = "";
      r.byUs = false;
      log(s, "reopened");
      mail(s, "reopened");
    }
    r.late = false;
  }
  // One step back in time, for a date that was moved too early.
  const undo = (s) => { if (s.undo) Object.assign(s, s.undo); };

  // ------------------------------------------------ the three stories for the usability test
  // The next step is fixed, and nothing on the screen says what it is.
  const SAMPLE = { service: "kitchen", postal: "M4M", timeline: "1-3", budget: "25-75", description: "Remove the wall between kitchen and dining room, new island.", name: "Robin Example", email: "person@example.com", phone: "" };
  const BASEMENT = { service: "basement", postal: "M4M", timeline: "asap", budget: "under-25", description: "Finish the basement: one bedroom, a bathroom with a shower, and a place for the laundry.", name: "Robin Example", email: "person@example.com", phone: "" };
  const BATHROOM = { service: "bathroom", postal: "M4M", timeline: "1-3", budget: "", description: "Replace the tub with a walk-in shower. New tile, vanity and fan.", name: "Robin Example", email: "person@example.com", phone: "" };
  const stories = {
    "test-1": { start: () => fresh("test-1"), go: "project", next: (r) => ({ received: "read", looking: r.fits < 2 ? "fit" : "nobody" })[r.status] },
    "test-2": { start: () => play(fresh("test-2"), BATHROOM, ["read", "question"]), go: "inbox", next: (r) => (r.status === "received" ? "read" : r.status === "question" ? r.repliedOn && "answered" : r.status === "looking" && (r.late ? "nobody" : r.waited ? "late" : "wait")) },
    // Only a change that was confirmed brings a contractor. Without it there is still nobody at the second look.
    "test-3": { start: () => play(fresh("test-3"), BASEMENT, ["read", "nobody"]), go: "inbox", next: (r) => ({ received: "read", looking: r.fits < 2 ? "fit" : "nobody", none: "nobody" })[r.status] },
  };
  function play(s, answers, events) {
    s.draft = { ...blank(), ...copy(answers) };
    send(s);
    for (const event of events) {
      if (Array.isArray(event)) ask(s, ...event);
      else if (event === "confirm") confirm(s, s.mails[0].id);
      else if (event === "visit") visit(s, s.mails[0].id);
      else if (event === "reply") reply(s, s.mails[0].id, s.mails[0].kind === "closed" ? "I closed it by mistake. Please open it again." : "It is a house.");
      else happen(s, event);
    }
    s.sent = !events.length;
    s.req.opened = !s.sent;
    s.flash = "";
    s.undo = null;
    s.mails.forEach((item, index) => { item.unread = index === 0 && item.id !== s.asking; });
    return s;
  }
  const next = (s) => (!s.req || !stories[s.mode] ? "" : s.req.status === "closed" ? (s.req.reopen ? "reopened" : "") : stories[s.mode].next(s.req) || "");

  return { VERSION, START, DAYS_TO_ANSWER, DAYS_TO_SECOND_LOOK, plus, business, between, long, short, blank, fresh, send, resend, ask, standing, visit, decline, confirm, reply, when, possible, happen, undo, play, next, stories, SAMPLE };
})();
if (typeof module !== "undefined") module.exports = F;
