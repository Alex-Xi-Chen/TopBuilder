// Draws the prototype: the site, the inbox and the bar around them.
// The words are in words.js, the rules in flow.js, the parts of the live site in site-parts.js.
{
  const { esc, lines, proto: P, form: T, page: G, ask: A } = W;
  const KEY = "topbuilder-request-prototype";
  const $ = (selector, within = document) => within.querySelector(selector);
  const app = $("#app"), bar = $("#bar"), strip = $("#strip"), sheet = $("#sheet"), jump = $("#jump"), toastRoot = $("#toast-root");
  const FORM = ["project", "details", "check"];
  const NOTE_DAYS = 7; // how long the page keeps asking for a confirmation, a placeholder
  const ASKS = { change: "change", close: "close", "someone-else": "other" };

  let s; // the state, see flow.js
  let route = "";
  const ui = { errors: {}, menu: false, sending: false, news: 0, focus: "", replying: false, opened: new Set() };

  const testing = () => Boolean(F.stories[s.mode]);
  // Every tab keeps its own story, so that two open links do not mix. Only looking around is also kept for the next visit.
  const store = (get, run) => { try { return run(get()); } catch { return null; /* The page works without it. */ } };
  const save = () => {
    const text = JSON.stringify(s);
    store(() => sessionStorage, (box) => box.setItem(KEY, text));
    if (!testing()) store(() => localStorage, (box) => box.setItem(KEY, text));
  };
  const load = () => [() => sessionStorage, () => localStorage].map((get) => store(get, (box) => JSON.parse(box.getItem(KEY)))).find((kept) => kept?.v === F.VERSION);
  const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SITE.icons[name]}</svg>`;

  // ------------------------------------------------ the site around the page
  const away = (to, label) => `<a href="https://topbuilderhome.com/#${to}" data-do="nothere">${label}</a>`;
  const Logo = () => `<a class="logo" href="#home" aria-label="TopBuilder home"><img src="logo.png" width="165" height="40" alt="TopBuilder"></a>`;
  function Header() {
    const links = SITE.nav.map(([to, label]) => away(to, label)).join("");
    return `<div id="site-header"><header class="site-header">
      <div class="container nav">${Logo()}
        <nav class="nav-links" aria-label="Main">${links}</nav>
        <div class="nav-actions">
          <a class="nav-account" href="https://topbuilderhome.com/#login" data-do="account">${icon("user")}<span>Log in</span></a>
          <a class="btn btn-primary btn-sm nav-cta" href="#project">Get matched</a>
          <button class="icon-btn menu-toggle" type="button" data-do="site-menu" aria-expanded="${ui.menu}" aria-controls="mobile-menu" aria-label="${ui.menu ? "Close menu" : "Menu"}">${icon(ui.menu ? "close" : "menu")}</button>
        </div>
      </div>
      ${ui.menu ? `<nav class="mobile-menu" id="mobile-menu" aria-label="Main"><div class="container">${links}<a href="https://topbuilderhome.com/#login" data-do="account">Log in</a><a class="btn btn-primary" href="#project">Get matched</a></div></nav>` : ""}
    </header></div>`;
  }
  const Footer = () => `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">${Logo()}<p>${SITE.footer.blurb}</p></div>
      ${SITE.footer.groups.map(([title, links]) => `<div class="footer-group"><h2>${title}</h2><ul>${links.map(([label, to]) => `<li>${to === "match" ? `<a href="#project">${label}</a>` : to === "contact" ? `<a href="https://topbuilderhome.com/#contact" data-do="write">${label}</a>` : away(to, label)}</li>`).join("")}</ul></div>`).join("")}
    </div>
    <div class="container footer-legal"><p>© ${s.today.slice(0, 4)} TopBuilder. ${SITE.footer.rights}</p></div>
  </footer>`;
  const Page = (body) => `${Header()}<main id="main" tabindex="-1" class="page">${body}</main>${Footer()}`;

  const Home = () => Page(`<div class="container p-home"><div>
      <h1 class="display">${SITE.home.title}</h1><p class="lead">${SITE.home.lead}</p>
      <div class="actions"><a class="btn btn-primary" href="#project">${SITE.home.primary}</a><a class="btn btn-secondary" href="https://topbuilderhome.com/#guides" data-do="nothere">${SITE.home.secondary}</a></div>
    </div>${SITE.drawings.home}</div>`);

  // ------------------------------------------------ the form
  const problem = (name) => (ui.errors[name] ? `<p class="field-error" id="${name}-error">${icon("info")}<span>${ui.errors[name]}</span></p>` : "");
  const described = (name, hint) => { const ids = [ui.errors[name] && `${name}-error`, hint && `${name}-hint`].filter(Boolean).join(" "); return `${ui.errors[name] ? ' aria-invalid="true"' : ""}${ids ? ` aria-describedby="${ids}"` : ""}`; };
  const options = (list, value) => list.map(([key, text]) => `<option value="${key}"${key === value ? " selected" : ""}>${text}</option>`).join("");
  const outside = (value) => { const p = SITE.parsePostal(value); return p.fsa && !p.inArea ? `<p class="notice">${icon("info")}<span>${T.outside(p.value)}</span></p>` : ""; };

  function Stepper(current) {
    return `<ol class="stepper" aria-label="Step ${current} of 3">${T.steps.map((name, index) => {
      const n = index + 1, state = n < current ? "done" : n === current ? "current" : "todo";
      return `<li class="${state}"${state === "current" ? ' aria-current="step"' : ""}><span class="stepper-mark">${state === "done" ? icon("check") : n}</span><span>${name}</span></li>`;
    }).join("")}</ol>`;
  }
  const Sent = () => Page(`<div class="container narrow"><div class="card done-card"><span class="done-mark">${icon("check")}</span><h1>${T.sentTitle}</h1><p class="lead">${T.sentText(s.req.a)}</p>
      <div class="actions"><a class="btn btn-primary" href="#request">${T.sentOpen}</a><button class="btn btn-secondary" type="button" data-do="another">${T.another}</button></div></div></div>`);
  function FormPage(step, body) {
    const n = FORM.indexOf(step) + 1;
    const label = n === 3 ? (ui.sending ? T.sending : T.send) : s.editing ? T.save : T.next;
    return Page(`<div class="container">
      <header class="page-head"><h1>${T.title}</h1><p class="lead">${T.lead}</p></header>
      <div class="split">
        <form class="card form" data-form="${step}" novalidate>${Stepper(n)}${body}
          <div class="form-actions">${n > 1 && !s.editing ? `<button class="btn btn-secondary" type="button" data-do="back">${T.back}</button>` : "<span></span>"}<button class="btn btn-primary" type="submit"${ui.sending ? ' disabled aria-busy="true"' : ""}>${label}</button></div>
        </form>
        <aside class="side-panel"><h2>${T.asideTitle}</h2><ol class="mini-steps">${T.aside.map((text) => `<li>${text}</li>`).join("")}</ol></aside>
      </div></div>`);
  }
  function Project() {
    const a = s.draft;
    return FormPage("project", `
      <fieldset class="field"${ui.errors.service ? ' aria-describedby="service-error"' : ""}><legend>${T.service}</legend>${problem("service")}
        <div class="choice-grid">${Object.entries(W.services).map(([key, [title, text]]) => `<label class="choice"><input type="radio" name="service" value="${key}"${a.service === key ? " checked" : ""}><span class="choice-body">${SITE.drawings[key]}<b>${title}</b><span>${text}</span></span></label>`).join("")}</div>
      </fieldset>
      <div class="field"><label class="label" for="f-postal">${T.postal}</label>
        <input class="input p-half" id="f-postal" name="postal" value="${esc(a.postal)}" autocomplete="postal-code" maxlength="7"${described("postal", true)}>
        ${problem("postal")}<span class="hint" id="postal-hint">${T.postalHint}</span><div id="outside" role="status">${outside(a.postal)}</div></div>
      <div class="field"><label class="label" for="f-timeline">${T.timeline}</label>
        <select class="input p-half" id="f-timeline" name="timeline"${described("timeline")}>${options([["", T.choose], ...W.timelines], a.timeline)}</select>${problem("timeline")}</div>`);
  }
  const LIMIT = 3500;
  const limit = (text, most = LIMIT) => (text.length >= most ? T.limit(most.toLocaleString("en-CA")) : "");
  function Details() {
    const a = s.draft;
    return FormPage("details", `
      <div class="field"><label class="label" for="f-description">${T.description}</label>
        <textarea class="input" id="f-description" name="description" rows="7" maxlength="${LIMIT}"${described("description", true)}>${esc(a.description)}</textarea>
        ${problem("description")}<span class="hint" id="description-hint">${T.descriptionHint}</span><span class="hint" id="limit" role="status">${limit(a.description)}</span></div>
      <div class="field"><label class="label" for="f-budget">${T.budget}</label><select class="input" id="f-budget" name="budget">${options(W.budgets, a.budget)}</select></div>`);
  }
  function Check() {
    const a = s.draft;
    const long = a.description.length > 320 || a.description.split("\n").length > 6;
    const row = (key, value, step) => `<div><dt>${T.rows[key]}</dt><dd>${key === "description" && long ? `<div class="ck-long">${lines(value)}</div><button class="link" type="button" data-do="show-all">${T.showAll}</button>` : lines(value)}</dd><dd class="ck-edit"><button class="link" type="button" data-do="edit" data-step="${step}" data-field="${key}" aria-label="${T.edit}: ${T.rows[key]}">${T.edit}</button></dd></div>`;
    return FormPage("check", `
      <h2>${T.check}</h2>
      <dl class="ck">${row("service", W.name(a), "project")}${row("postal", a.postal || T.none, "project")}${row("timeline", W.label(W.timelines, a.timeline), "project")}${row("budget", W.label(W.budgets, a.budget), "details")}${row("description", a.description, "details")}</dl>
      <p class="p-note">${testing() ? P.card : P.madeUp}</p>${s.replacing ? `<p class="notice">${icon("info")}<span>${T.replaces}</span></p>` : ""}
      <div class="field"><label class="label" for="f-name">${T.name}</label><input class="input" id="f-name" name="name" value="${esc(a.name)}" autocomplete="name" maxlength="100"${described("name")}>${problem("name")}</div>
      <div class="field-pair">
        <div class="field"><label class="label" for="f-email">${T.email}</label><input class="input" id="f-email" name="email" type="email" value="${esc(a.email)}" autocomplete="email" maxlength="200"${described("email", true)}>${problem("email")}<span class="hint" id="email-hint">${T.emailHint}</span></div>
        <div class="field"><label class="label" for="f-phone">${T.phone}</label><input class="input" id="f-phone" name="phone" type="tel" value="${esc(a.phone)}" autocomplete="tel" maxlength="40"></div>
      </div>
      ${Notice("mail", [T.promise, T.given])}
      <p class="hint">${T.consent}</p>`);
  }
  function errorsIn(step) {
    const a = s.draft, wrong = {};
    if (step === "project") {
      if (!W.services[a.service]) wrong.service = T.errors.service;
      if (SITE.parsePostal(a.postal).invalid) wrong.postal = T.errors.postal;
      if (!W.label(W.timelines, a.timeline)) wrong.timeline = T.errors.timeline;
    } else if (step === "details") {
      if (a.description.trim().length < 10) wrong.description = T.errors.description;
    } else {
      if (!a.name.trim()) wrong.name = T.errors.name;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email.trim())) wrong.email = T.errors.email;
    }
    return wrong;
  }

  // ------------------------------------------------ the request page
  function trackRows(r) {
    const t = W.track, d = F.long;
    const rows = r.log.map((item) => ["done", t[item.t], d(item.d)]);
    const last = rows[rows.length - 1];
    if (r.status === "looking" && r.log[r.log.length - 1].t === "read") rows.pop();
    if (r.status === "looking") rows.push(["now", r.again ? t.lookingAgain : t.looking, r.log[r.log.length - 1].t === "read" ? t.readOn(last[2]) : ""]);
    else if (r.status === "question" && r.log[r.log.length - 1].t !== "question") rows.push(["now", t.waiting, ""]);
    else if (!["introduced", "closed"].includes(r.status)) last[0] = "now";
    if (r.status === "received") rows.push(["todo", t.willLook, ""]);
    if (r.late) rows.push(["late", r.status === "none" ? t.again : t.answer, t.lateBy(d(r.due))]);
    else if (r.status === "received" || r.status === "looking") rows.push(["todo", t.answer, t.answerBy(d(r.due))]);
    else if (r.status === "question") rows.push(["todo", t.answer, t.answerAfter]);
    else if (r.status === "none") rows.push(["todo", t.again, t.againBy(d(r.due))]);
    return rows;
  }
  const Track = (r) => `<h2 class="sr-only">${G.progress}</h2><ol class="rq-track">${trackRows(r).map(([state, title, text]) => `<li class="${state}"${state === "now" ? ' aria-current="step"' : ""}><span class="rq-mark">${state === "done" ? icon("check") : state === "late" ? "!" : ""}</span><div><b>${title}</b>${text ? `<span>${text}</span>` : ""}</div></li>`).join("")}</ol>`;
  const Action = (to, [title, text]) => `<li><a class="btn btn-secondary" href="#${to}">${title}</a><p>${text}</p></li>`;
  const Pick = (to, [title, text]) => `<li><a href="#${to}"><b>${title}</b><span>${text}</span>${icon("chevron")}</a></li>`;

  const said = (kind, r) => W.mails[kind].subject(r); // the subject of an email that has been sent, to search for
  const Notice = (name, paragraphs, className = "") => `<div class="notice ${className}">${icon(name)}<div>${paragraphs.filter(Boolean).map((text) => `<p>${text}</p>`).join("")}</div></div>`;
  function RequestPage() {
    const r = s.req, a = r.a, key = r.late ? "late" : r.status;
    const quiet = (text) => `<p class="rq-quiet">${text}</p>`;
    const choices = (...list) => `<h2>${G.can}</h2><ul class="rq-picks">${list.map(([to, words]) => Pick(to, words)).join("")}</ul>${quiet(G.confirmNote)}`;
    const pending = r.pending && F.between(r.pending.d, s.today) < NOTE_DAYS, isToday = r.pending?.d === s.today;
    // Only the browser that sent the request knows the email address, until the page is opened from an email.
    const first = r.opened || ["introduced", "closed"].includes(r.status) ? "" : Notice("mail", [r.log[0].d === s.today ? G.first(a.email) : G.sendTo(a.email), G.wrong]);
    const panel = {
      question: Notice("reply", [G.question, G.find(said("question", r)), G.replied]),
      introduced: `${Notice("mail", [G.introduced, G.call, G.find(said("introduction", r))], "notice-ok")}${choices(["someone-else", G.other], ["close", G.closeIntroduced])}`,
      none: `${pending ? "" : `<p>${G.stays}</p>`}${choices(["change", a.outside ? G.changeOutside : G.changeNone], ["close", G.close])}`,
      late: Notice("mail", [G.late]),
      closed: `${r.byUs ? "" : `<p>${G.reopen}</p>`}<div class="actions"><button class="btn btn-secondary" type="button" data-do="another">${G.again}</button></div>`,
    }[key] || "";
    const after = first ? quiet(G.once) : key === "closed" ? "" : quiet(G.private(said(r.copy, r), F.long(r.copied))) + (key === "introduced" ? quiet(G.account) : "");
    const actions = { introduced: [], none: [], closed: [], question: [["change", G.changeQuestion], ["close", G.close]] }[key] || [["change", G.change], ["close", G.close]];
    const reading = r.status === "introduced" ? G.hire : ["received", "looking", "none"].includes(r.status) && !r.late ? G.wait : "";
    const flash = s.flash !== "change" ? s.flash : r.status === "introduced" ? "tell" : r.status === "question" && r.repliedOn ? "answer" : "change", good = ["change", "answer", "tell", "close", "other"].includes(flash);
    return Page(`<div class="container"><div class="split rq-split">
      <section class="card rq-card" aria-labelledby="rq-title">
        <header class="rq-head">${SITE.drawings[a.service]}<div><p>${G.kind}</p><h1 id="rq-title">${W.title(a)}</h1><span class="rq-status is-${key}">${(r.again && W.statusAgain[key]) || W.status[key]}</span></div></header>
        ${flash ? `<div role="status">${Notice(good ? "check" : "info", [G.flash[flash]], good ? "notice-ok" : "")}</div>` : ""}${pending ? `<div role="status">${Notice("mail", flash ? [`<b>${G.moreTitle}</b>`, G.more[r.pending.kind]] : [`<b>${G.pendingTitle}</b>`, `${isToday ? G.sending : G.sentOn(F.long(r.pending.d))} ${G.pending[r.pending.kind]}`, isToday ? G.noEmail : G.find(said(s.mails.find((letter) => letter.id === r.pending.id).kind, r))])}</div>` : ""}
        <p class="rq-lead">${W.lead[key](r, F.long)}</p>${first}${panel}${Track(r)}${after}
      </section>
      ${actions.length || reading ? `<aside class="side-panel">
        ${actions.length ? `<h2>${G.can}</h2><ul class="rq-actions">${actions.map(([to, words]) => Action(to, words)).join("")}</ul><p class="hint">${G.confirmNote}</p>` : ""}
        ${reading ? `<h2>${reading}</h2><ul class="rq-links"><li><a class="link" href="https://topbuilderhome.com/#checklists" data-do="nothere">${G.checklist(a)}</a></li><li><a class="link" href="https://topbuilderhome.com/#guides" data-do="nothere">${G.guides(a)}</a></li></ul>` : ""}
      </aside>` : ""}
    </div></div>`);
  }

  const Long = (name, text) => `<textarea class="input" id="f-${name}" name="text" rows="4" maxlength="2000"${name === "new-text" ? described("text") : ' aria-describedby="other-hint"'}>${esc(text)}</textarea><span class="hint" id="limit" role="status">${limit(text || "", 2000)}</span>`;
  function AskPage(kind) {
    const words = A[kind], kept = s.ask[kind] || {}, r = s.req;
    const lead = kind === "change" ? (r.status === "question" ? (r.a.postal ? words.question : words.where)(F.long(r.asked)) : words.lead(said(r.copy, r), F.long(r.copied), r.late || r.due === F.business(s.today, F.DAYS_TO_ANSWER) ? "" : F.long(r.due))) : kind === "close" && r.status === "introduced" ? words.introduced : words.lead;
    const field = {
      change: `${r.a.postal ? "" : `<div class="field"><label class="label" for="f-postal">${words.postal}</label><input class="input p-half" id="f-postal" name="postal" value="${esc(kept.postal)}" autocomplete="postal-code" maxlength="7"${described("postal", true)}>${problem("postal")}<span class="hint" id="postal-hint">${T.postalHint}</span></div>`}
        <div class="field-pair"><div class="field"><label class="label" for="f-new-start">${words.timeline}</label><select class="input" id="f-new-start" name="timeline">${options([["", words.same], ...W.timelines.filter(([key]) => key !== "research")], kept.timeline)}</select></div>
        <div class="field"><label class="label" for="f-new-budget">${words.budget}</label><select class="input" id="f-new-budget" name="budget">${options([["", words.same], ...W.budgets.slice(1)], kept.budget)}</select></div></div>
        <div class="field"><label class="label" for="f-new-text">${words.text}</label>${Long("new-text", kept.text)}${problem("text")}</div>`,
      other: `<div class="field"><label class="label" for="f-other-text">${words.text}</label>${Long("other-text", kept.text)}<span class="hint" id="other-hint">${words.hint}</span></div>`,
      close: "",
    }[kind];
    return Page(`<div class="container narrow"><form class="card form" data-form="ask" data-kind="${kind}" novalidate>
      <h1 class="rq-ask-title">${words.title}</h1><p>${lead}</p>${kind === "close" && r.fits ? `<p>${words.tell}</p>` : ""}${field}
      <p class="notice">${icon("mail")}<span>${A.confirm}</span></p>
      <div class="form-actions"><button class="btn btn-secondary" type="button" data-do="back">${A.back}</button><button class="btn btn-primary" type="submit">${words.submit}</button></div>
      ${words.note ? `<p class="hint">${words.note}</p>` : ""}</form></div>`);
  }
  // Where the button in a confirmation email leads. The email only opens this page, and this button does it.
  function ConfirmPage() {
    const { m } = s.mails.find((letter) => letter.id === s.asking), [title, yes, no] = G.sure[m.ask.kind];
    return Page(`<div class="container narrow"><section class="card form rq-sure" aria-labelledby="sure-title"><div><p class="rq-quiet">${W.title(s.req.a)}</p><h1 class="rq-ask-title" id="sure-title">${title}</h1></div>${W.wanted(m.ask, s.req.a)}
      <div class="actions"><button class="btn btn-primary" type="button" data-do="confirm">${yes}</button><button class="btn btn-secondary" type="button" data-do="decline">${no}</button></div></section></div>`);
  }
  const Gone = () => Page(`<div class="container narrow"><div class="card done-card"><h1>${G.gone[0]}</h1><p class="lead">${G.gone[1]}</p><div class="actions"><button class="btn btn-primary" type="button" data-do="another">${G.again}</button></div></div></div>`);

  // ------------------------------------------------ the inbox
  const address = () => s.req?.a.email || "you";
  // In a test, an email that answers something the person just did takes a moment to arrive, as it would on the real site.
  const WAIT = 15000;
  const arrived = () => s.mails.filter((letter) => !(letter.hold > Date.now()));
  function hold() {
    const now = Date.now();
    s.box = "inbox"; // a new email is on its way, so the tab leads to the list and not to the email that was open before
    if (testing()) s.mails[0].hold = now + WAIT;
  }
  const newToday = (other) => other.d === s.today && !ui.opened.has(other.subject);
  const unread = () => arrived().filter((letter) => letter.unread).length + W.others.filter(newToday).length;
  const Badge = (n) => (n ? `${n}<span class="sr-only"> unread</span>` : "");
  // Waits for the next email that is on its way. If the date moves or the story starts again in the meantime, there is nothing to announce.
  function watch() {
    clearTimeout(watch.timer);
    const next = s.mails.filter((letter) => letter.hold > Date.now()).sort((x, y) => x.hold - y.hold)[0];
    if (next) watch.timer = setTimeout(() => { arrive(next.id); watch(); }, next.hold - Date.now() + 50);
  }
  function arrive(id) {
    const list = $(".ml-list ul"), at = list?.contains(document.activeElement) && document.activeElement;
    if (list) list.innerHTML = List();
    if (at) [...list.querySelectorAll("a, button")].find((row) => (at.dataset.subject ? row.dataset.subject === at.dataset.subject : row.getAttribute("href") === at.getAttribute("href")))?.focus();
    $(".p-badge").innerHTML = Badge(unread());
    Line();
    const row = list?.querySelector(`[href="#mail-${id}"]`)?.getBoundingClientRect();
    if (row?.height && row.top >= bar.offsetHeight && row.bottom <= innerHeight) toastRoot.innerHTML = `<span class="sr-only">${P.newMail(1)}</span>`; // its line can be seen
    else toast(P.newMail(1), `mail-${id}`);
  }
  const text = (html) => html.replace(/<h2>.*$/s, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const day = (date) => F.short(date).replace(/^\w+, /, "");
  const ANSWERS = ["receipt", "confirmChange", "confirmClose", "confirmOther", "changed", "closed", "again", "auto"];
  function List() {
    const openId = +route.slice(5);
    const row = (letter) => `<li><a href="#mail-${letter.id}" class="${letter.unread ? "is-unread" : ""}"${letter.id === openId ? ' aria-current="true"' : ""}><b>TopBuilder</b><time>${day(letter.d)}</time><span>${letter.unread ? '<span class="sr-only">Unread: </span>' : ""}${W.mails[letter.kind].subject(letter.m)}</span><small>${text(W.mails[letter.kind].body(letter.m, F.long)).slice(0, 90)}</small></a></li>`;
    const other = (letter) => `<li><button type="button" data-do="filler"${newToday(letter) ? ' class="is-unread"' : ""} data-subject="${letter.subject}"><b>${letter.from}</b><time>${day(letter.d)}</time><span>${newToday(letter) ? '<span class="sr-only">Unread: </span>' : ""}${letter.subject}</span></button></li>`;
    const theirs = W.others.filter((letter) => letter.d <= s.today).map((letter) => [letter.d + 1, other(letter)]), mine = arrived().map((letter) => [letter.d + (ANSWERS.includes(letter.kind) ? 2 : 0), row(letter)]);
    return [...theirs, ...mine].sort((x, y) => (x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : 0)).map(([, html]) => html).join("");
  }
  function Mail(openId) {
    const item = arrived().find((letter) => letter.id === openId);
    return `<main id="main" tabindex="-1" class="ml${item ? " is-reading" : ""}">
      <section class="ml-list" aria-labelledby="ml-title"><div class="ml-rows"><h1 id="ml-title">Inbox</h1><ul>${List()}</ul></div></section>
      <section class="ml-read" aria-label="Email">${item ? Letter(item) : `<p class="ml-empty">Choose an email to read it.</p>`}</section></main>`;
  }
  function Letter(item) {
    const words = W.mails[item.kind];
    return `<a class="ml-back" href="#inbox">${icon("back")}Inbox</a>
      <h1 id="ml-subject" tabindex="-1">${words.subject(item.m)}</h1>
      <p class="ml-from"><span aria-hidden="true">T</span><b>TopBuilder</b> &lt;contact@topbuilderhome.com&gt;<br>to ${esc(item.m.a.email)}<br>${F.long(item.d)}${ui.replying ? "" : `<button type="button" data-do="reply" aria-label="Reply">${icon("reply")}</button>`}</p>
      <div class="ml-body" data-mail="${item.id}"><p>Hello${item.kind === "auto" ? "" : ` ${esc(item.m.a.name)}`},</p>${words.body(item.m, F.long)}
        <p>Best regards,<br><strong>The TopBuilder Team</strong><br>contact@topbuilderhome.com</p><img src="logo.png" width="165" height="40" alt="TopBuilder"></div>
      ${item.replies.map((reply) => `<div class="ml-reply" tabindex="-1"><p><b>You</b>, ${F.long(reply.d)}</p><p>${lines(reply.text)}</p></div>`).join("")}${item.replies.length && !testing() && !["question", "closed"].includes(item.kind) ? `<p class="p-note">${P.replied}</p>` : ""}
      ${ui.replying ? `<form class="ml-write" data-form="reply" novalidate><label class="label" for="f-reply">Your reply</label><textarea class="input" id="f-reply" name="reply" rows="3"${described("reply")}>${esc(s.ask[route])}</textarea>${problem("reply")}<div class="actions"><button class="ml-btn" type="submit">Send reply</button><button class="ml-plain" type="button" data-do="reply-cancel">Cancel</button></div></form>` : `<button class="ml-plain" type="button" data-do="reply">${icon("reply")}Reply</button>`}`;
  }

  // ------------------------------------------------ what belongs to the prototype
  const Screens = () => `<main id="main" tabindex="-1" class="page"><div class="container"><header class="page-head"><h1>${P.screens}</h1><p class="lead">Each one opens with example data and replaces what you typed.</p></header>
    <div class="p-screens">${SCREENS.map(([group, list]) => `<section><h2>${group}</h2><ul>${list.map(([id, name, note]) => `<li><a href="#see-${id}"><b>${name}</b><span>${note}</span></a></li>`).join("")}</ul></section>`).join("")}</div></div></main>`;
  const About = () => `<main id="main" tabindex="-1" class="page"><div class="container narrow p-about"><h1>${P.about}</h1>
    <p>This page plays two things: the TopBuilder website and the homeowner’s email. The request page in it does not exist on topbuilderhome.com yet.</p>
    <ul><li>Nothing you type is sent. It stays in this browser until you start over.</li><li>The contractors, their phone numbers and their email addresses are invented.</li><li>“Five business days” and “four weeks” are placeholders. TopBuilder has not promised them.</li><li>The assistant, accounts and the other pages of the site are left out.</li></ul>
    <p><a class="btn btn-primary" href="#project">Start at the form</a></p></div></main>`;

  function Bar() {
    const inMail = isMail(route);
    const where = inMail ? `Inbox of ${esc(address())}` : route === "screens" ? P.screens : route === "about" ? P.about : route === "home" ? "topbuilderhome.com" : route === "confirm" ? "topbuilderhome.com/#confirm/9q4x…" : route === "gone" || (s.req && (route === "request" || ASKS[route])) ? `topbuilderhome.com/#request/${s.req?.id || "k7f2"}…` : "topbuilderhome.com/#match";
    // In a test the button goes straight to the next date, and nothing on it says which date that is.
    const time = !s.req || (FORM.includes(route) && !s.sent) ? "" : `<button type="button" data-do="${testing() ? "skip" : "next"}"${testing() && !F.next(s) ? " disabled" : ""}>${P.next}</button>`;
    bar.innerHTML = `<nav class="p-tabs" aria-label="${P.label}">
        <a href="#${s.web}"${!inMail ? ' aria-current="page"' : ""}><img src="logo-mark.png" alt="" width="16" height="18">${P.site}</a>
        <a href="#${s.box}"${inMail ? ' aria-current="page"' : ""}>${icon("mail")}${P.mail}<b class="p-badge">${Badge(unread())}</b></a></nav>
      <div class="p-time${time ? "" : " is-empty"}">${icon("calendar")}<span>${F.short(s.today)}</span>${time}</div>
      <button class="p-menu" type="button" data-do="menu" aria-label="${P.menu}"><span></span><span></span><span></span></button>
      <p class="p-addr"><span>${where}</span><b>${P.label}</b></p>`;
    Line();
  }
  // The line under the bar: what this page is, or that there is new email. Its number is the one on the tab.
  function Line() {
    const line = !s.told ? `<p>${P.intro}</p><button type="button" data-do="told" aria-label="Close this note">${icon("close")}</button>`
      : ui.news && route !== "inbox" && !(isMail(route) && innerWidth >= 900) ? `<p>${icon("mail")}${P.newMail(unread())}</p><a href="#inbox">Open</a>` : "";
    if (line !== Line.last) strip.innerHTML = Line.last = line; // a screen reader reads it whenever it is written
  }
  function openSheet(title, body) {
    sheet.innerHTML = `<div class="dialog-head"><h2 id="sheet-title" tabindex="-1">${title}</h2><button class="icon-btn" type="button" data-do="close-sheet" aria-label="Close">${icon("close")}</button></div>${body}`;
    if (sheet.open) $("#sheet-title").focus(); // the window stays open and asks something new
    else sheet.showModal();
    turned = performance.now();
  }
  function NextSheet() {
    const list = F.possible(s).sort((x, y) => (F.when(s, x) < F.when(s, y) ? -1 : 1)), idle = P.idle[s.req.byUs ? "closedByUs" : s.req.status];
    openSheet(P.nextTitle, `${list.length ? `<p>${P.nextLead}</p><ul class="p-next">${list.map((event) => `<li><button type="button" data-do="happen" data-event="${event}"><time>${F.short(F.when(s, event))}</time><b>${P.events[event][0]}</b><span>${P.events[event][1]}</span></button></li>`).join("")}</ul>` : `<p>${idle}</p>`}${s.req.pending ? `<p>${P.waiting}</p>` : ""}`);
  }
  function MenuSheet() {
    const item = (action, label) => `<li><button type="button" data-do="${action}">${label}</button></li>`;
    openSheet(P.label, `<ul class="p-next is-menu">${s.undo ? item("undo", P.undo) : ""}${testing() ? item("ask-again", P.again) + item("ask-leave", P.leave) : item("screens", P.screens) + item("ask-over", P.over) + item("about", P.about)}</ul>`);
  }
  const SureSheet = (what, action) => openSheet(P.sure[what][0], `<p>${P.lost}</p><div class="actions"><button class="btn btn-primary" type="button" data-do="${action}">${P.sure[what][1]}</button><button class="btn btn-secondary" type="button" data-do="close-sheet">${P.stay}</button></div>`);
  // The new date fills the screen for a moment. In a test it stays until the person chooses where to go,
  // because a homeowner who comes back days later does not find the page still open either.
  function showJump(text) {
    const ask = testing();
    jump.innerHTML = `<div><h2 id="jump-date" tabindex="-1" autofocus>${F.long(s.today)}</h2><p>${text}</p>${ask ? `<div class="actions"><button type="button" data-do="to-site">${P.toSite}</button><button type="button" data-do="to-mail">${P.toMail}</button></div>` : ""}</div>`;
    if (!jump.open) jump.showModal();
    turned = performance.now();
    clearTimeout(showJump.timer);
    if (!ask) showJump.timer = setTimeout(() => jump.close(), 2500);
  }
  function toast(message, to) {
    clearTimeout(toast.timer);
    toastRoot.innerHTML = to ? `<a class="toast is-link" href="#${to}">${message}<b>Open</b></a>` : `<div class="toast">${message}</div>`;
    toast.at = performance.now();
    toast.timer = setTimeout(() => { toastRoot.innerHTML = ""; }, 10000);
  }

  // ------------------------------------------------ moving between the views
  const isMail = (to) => to === "inbox" || /^mail-\d+$/.test(to);
  const VIEWS = { home: Home, project: () => (s.sent ? Sent() : Project()), details: () => (s.sent ? Sent() : Details()), check: () => (s.sent ? Sent() : Check()), request: RequestPage, confirm: ConfirmPage, gone: Gone, change: () => AskPage("change"), close: () => AskPage("close"), "someone-else": () => AskPage("other"), inbox: () => Mail(0), screens: Screens, about: About };
  // Where an address really leads, given what has been filled in and sent.
  function settle(to) {
    if (isMail(to)) return arrived().some((letter) => `mail-${letter.id}` === to) ? to : "inbox";
    if (!VIEWS[to]) return "project";
    if (FORM.includes(to)) {
      if (s.sent) return to;
      const missing = FORM.slice(0, FORM.indexOf(to)).find((step) => Object.keys(errorsIn(step)).length);
      return missing || to;
    }
    if (to === "request" || to === "confirm" || ASKS[to]) {
      if (!s.req) return "project";
      if (to === "confirm" && F.standing(s, s.asking) !== "open") return "request";
      if (to === "someone-else" && s.req.status !== "introduced") return "request";
      if (to === "change" && ["introduced", "closed"].includes(s.req.status)) return "request";
      if (to === "close" && s.req.status === "closed") return "request";
    }
    return to;
  }
  const scrolls = new Map();
  const hash = () => location.hash.slice(1);
  const replace = (to) => history.replaceState(history.state, "", `#${to}`);
  function go(to) {
    if (hash() === to) show();
    else location.hash = to;
  }
  // Every entry in the browser's history remembers the view it was opened from, so that Back in a form is the browser's Back.
  function back(to) {
    if (history.state?.from === to) history.back();
    else go(to);
  }
  function show() {
    const wanted = hash() || history.state?.at || "";
    if (F.stories[wanted]) return startTest(wanted);
    if (wanted.startsWith("see-")) return openScreen(wanted.slice(4));
    if (route) scrolls.set(route, scrollY);
    const to = settle(wanted || s.last || "project");
    const followed = !history.state; // a new entry: a link or a button led here, not Back, Forward or a reload
    if (to !== hash() && (hash() || to !== "project")) replace(to);
    history.replaceState({ from: followed ? route : history.state.from, at: to }, "");
    if (route === "request" && to !== "request") s.flash = "";
    if (to === "check") { s.editing = false; Object.assign(s.draft, area(s.draft.postal)); } // also after Back
    if (to !== route) { ui.errors = {}; ui.menu = false; ui.replying = false; }
    const first = !route, fresh = to !== route;
    route = s.last = to;
    if (isMail(to)) {
      s.box = to;
      ui.news = 0;
      const letter = s.mails.find((item) => `mail-${item.id}` === to);
      if (letter) letter.unread = false;
    } else if (to !== "screens" && to !== "about") s.web = to;
    if (to !== "project" && to !== "home") s.told = true;
    save();
    draw();
    if (!fresh) return;
    scrollTo({ top: followed ? 0 : scrolls.get(to) || 0, behavior: "instant" });
    const field = ui.focus && ($(`[name="${ui.focus}"]:checked`) || $(`[name="${ui.focus}"]`)); // the chosen tile, not the first one
    ui.focus = "";
    if (field) { field.focus(); field.scrollIntoView({ block: "center" }); } else if (!first) ($("#ml-subject") || $("#main")).focus({ preventScroll: true });
  }
  function draw() {
    const at = $(".ml-rows")?.scrollTop;
    app.innerHTML = isMail(route) && route !== "inbox" ? Mail(+route.slice(5)) : VIEWS[route]();
    if (at) $(".ml-rows")?.scrollTo(0, at);
    Bar();
    aside();
    watch();
    turned = performance.now();
  }
  const shut = () => { [sheet, jump].forEach((dialog) => dialog.close()); toastRoot.innerHTML = ""; };
  function startTest(id) {
    shut();
    s = F.stories[id].start();
    s.told = true;
    ui.news = 0;
    route = "";
    s.web = s.req ? "home" : "project";
    replace(F.stories[id].go);
    show();
    ui.news = unread();
    Bar();
    if (P.scenes[id]) showJump(P.scenes[id]);
  }
  function openScreen(id) {
    const found = SCREENS.flatMap(([, list]) => list).find(([key]) => key === id);
    if (!found) { replace("screens"); return show(); }
    shut();
    s = found[3]();
    s.told = true;
    ui.news = 0;
    route = "";
    replace(found[4] === "mail" ? "mail-" + s.mails[0].id : found[4]);
    show();
  }
  function startOver() {
    s = F.fresh();
    route = "";
    ui.news = 0;
    go("project");
  }
  function happen(event) {
    const before = s.today, had = s.mails.length;
    $(".ml-rows")?.scrollTo(0, 0); // the new emails come at the top
    F.happen(s, event);
    s.mails.forEach((letter) => {
      letter.hold = 0;
      if (letter.kind === "auto") letter.unread = false; // nobody leaves that one unread for days, and its number would look like news
    });
    ui.news = s.mails.length - had;
    s.box = "inbox";
    if (testing()) s.web = "home";
    if (FORM.includes(route) || ASKS[route] || route === "confirm") go("request");
    else { save(); draw(); scrollTo({ top: 0, behavior: "instant" }); }
    showJump(P.later(F.between(before, s.today)));
  }

  // The whole reply form in view, with its button.
  function showReply() { $("#f-reply").focus({ preventScroll: true }); $(".ml-write").scrollIntoView({ block: "center" }); }

  // The keyboard of a phone leaves little room, so the date steps aside while someone types. It comes back a moment
  // after the press that ended the typing. At once, it would slide between the finger and the button at the bottom edge.
  function aside() {
    clearTimeout(aside.timer);
    if (document.activeElement?.matches('textarea, select, input:not([type="radio"])')) document.body.classList.add("is-typing");
    else aside.timer = setTimeout(() => document.body.classList.remove("is-typing"), 600);
  }
  ["focusin", "focusout"].forEach((kind) => document.addEventListener(kind, () => setTimeout(aside)));
  // The second half of a double tap was meant for the page before, not for what stands there now.
  let turned = 0, spot = [0, 0], passed = false;
  document.addEventListener("click", (event) => {
    if (passed) return; // the same press once more: a label passes it on to its radio button
    const { detail, clientX: x, clientY: y } = event;
    if (performance.now() - toast.at > 500) toastRoot.innerHTML = ""; // it may lie over the next button
    if (detail && performance.now() - turned < 500 && Math.hypot(x - spot[0], y - spot[1]) < 30) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (detail) spot = [x, y];
    passed = true;
    setTimeout(() => { passed = false; });
  }, true);

  // ------------------------------------------------ what a click does
  const letterOf = (el) => { const body = el.closest("[data-mail]"); return body && s.mails.find((item) => item.id === +body.dataset.mail); };
  const emptied = () => { delete s.ask[s.mails.find((item) => item.id === s.asking)?.m.ask.kind]; }; // the form that has just been answered, Yes or No
  const DO = {
    nothere: () => toast(P.notHere),
    account: () => toast(P.account),
    write: () => toast(P.write),
    call: () => toast(P.call),
    email: () => toast(P.email),
    filler: (el) => { ui.opened.add(el.dataset.subject); el.classList.remove("is-unread"); $(".sr-only", el)?.remove(); $(".p-badge").innerHTML = Badge(unread()); toast(P.filler); },
    told: () => { s.told = true; save(); Bar(); $("#main").focus({ preventScroll: true }); },
    "site-menu": () => { ui.menu = !ui.menu; draw(); $(".menu-toggle")?.focus(); },
    back: () => back(route === "details" ? "project" : route === "check" ? "details" : "request"),
    edit: (el) => { s.editing = true; ui.focus = el.dataset.field; go(el.dataset.step); },
    another: () => { s.sent = s.editing = s.replacing = false; s.draft = F.blank(); go("project"); },
    resend: () => { if (!s.replacing) F.resend(s); ui.focus = "email"; go("check"); }, // a second time, the corrected address is still there
    visit: (el) => { s.req.opened = true; go(F.visit(s, letterOf(el).id) === "open" ? "confirm" : "request"); },
    confirm: () => { emptied(); if (F.confirm(s, s.asking) === "done") hold(); go("request"); },
    decline: () => { emptied(); F.decline(s, s.asking); go("request"); },
    "show-all": (el) => { const text = el.previousElementSibling; text.classList.remove("ck-long"); el.remove(); text.tabIndex = -1; text.focus({ preventScroll: true }); },
    reply: () => { ui.replying = true; draw(); showReply(); },
    "reply-cancel": () => { ui.replying = false; ui.errors = {}; draw(); $(".ml-read > .ml-plain").focus({ preventScroll: true }); },
    next: NextSheet,
    menu: MenuSheet,
    "close-sheet": () => sheet.close(),
    happen: (el) => { sheet.close(); happen(el.dataset.event); },
    skip: () => happen(F.next(s)),
    undo: () => { sheet.close(); F.undo(s); ui.news = 0; show(); $("#main").focus({ preventScroll: true }); toast(P.back(F.long(s.today))); },
    "to-mail": () => { go("inbox"); jump.close(); },
    "to-site": () => { go("home"); jump.close(); },
    screens: () => { sheet.close(); go("screens"); },
    about: () => { sheet.close(); go("about"); },
    "ask-over": () => SureSheet("over", "over"),
    "ask-leave": () => SureSheet("leave", "leave"),
    "ask-again": () => SureSheet("again", "test-again"),
    over: () => { sheet.close(); startOver(); },
    leave: () => { sheet.close(); startOver(); },
    "test-again": () => { sheet.close(); go(s.mode); },
  };
  document.addEventListener("click", (event) => {
    const el = event.target.closest('[data-do], a[href^="#"]');
    if (!el) return;
    event.preventDefault();
    const action = el.dataset.do, letter = letterOf(el);
    if (el.matches(".toast")) toastRoot.innerHTML = "";
    // An email about an earlier request: its page no longer exists here, because the prototype follows one request at a time.
    if (letter && letter.req !== s.req?.id && (!action || action === "visit")) return toast(P.older);
    if (letter && !action) s.req.opened = true;
    if (action) DO[action](el);
    else go(el.getAttribute("href").slice(1));
  });
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); });

  document.addEventListener("input", (event) => {
    const field = event.target, name = field.name, kind = field.form?.dataset.form;
    if (FORM.includes(kind)) s.draft[name] = field.value;
    else if (kind === "ask") (s.ask[field.form.dataset.kind] ||= {})[name] = field.value;
    else if (kind === "reply") s.ask[route] = field.value;
    save();
    if (name === "postal" && kind === "project") $("#outside").innerHTML = outside(field.value);
    if ($("#limit") && field.matches("textarea")) $("#limit").textContent = limit(field.value, field.maxLength);
    if (ui.errors[name]) { delete ui.errors[name]; $(`#${name}-error`)?.remove(); field.removeAttribute("aria-invalid"); }
  });
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    const kind = event.target.dataset.form;
    if (FORM.includes(kind)) return submitStep(kind);
    if (kind === "ask") return submitAsk(event.target.dataset.kind);
    const answer = (s.ask[route] || "").trim();
    if (!answer) { ui.errors = { reply: P.empty }; draw(); return showReply(); }
    F.reply(s, +route.slice(5), answer);
    delete s.ask[route];
    ui.replying = false;
    hold();
    save();
    draw();
    [...document.querySelectorAll(".ml-reply")].pop().focus();
    toast("Reply sent.");
  });
  const area = (value) => { const p = SITE.parsePostal(value); return { postal: p.value, outside: Boolean(p.fsa && !p.inArea) }; };
  function submitStep(step) {
    if (ui.sending) return;
    ui.errors = errorsIn(step);
    const first = Object.keys(ui.errors)[0];
    if (first) { draw(); $(`[name="${first}"]`, app).focus(); return; }
    if (step === "project") Object.assign(s.draft, area(s.draft.postal));
    if (step !== "check") {
      const to = s.editing ? "check" : step === "project" ? "details" : "check";
      s.editing = false;
      save();
      return go(to);
    }
    for (const key of ["description", "name", "email", "phone"]) s.draft[key] = s.draft[key].trim();
    ui.sending = true;
    draw();
    const mine = s, sent = { ...s.draft };
    setTimeout(() => {
      ui.sending = false;
      if (s !== mine) return; // started over in the meantime
      s.draft = sent;
      F.send(s);
      hold();
      if (FORM.includes(route)) go("request");
      else { save(); draw(); }
    }, 700);
  }
  function submitAsk(kind) {
    const kept = Object.fromEntries(Object.entries(s.ask[kind] || {}).map(([key, value]) => [key, value.trim()]));
    if (SITE.parsePostal(kept.postal).invalid) { ui.errors = { postal: T.errors.postal }; draw(); $("#f-postal").focus(); return; }
    if (kind === "change" && !kept.postal && !kept.timeline && !kept.budget && !kept.text) { ui.errors = { text: A.change.error }; draw(); $("#f-new-text").focus(); return; }
    if (kept.postal) Object.assign(kept, area(kept.postal));
    F.ask(s, kind, kept);
    hold();
    go("request");
  }

  history.scrollRestoration = "manual";
  jump.addEventListener("click", () => { if (!testing()) jump.close(); });
  jump.addEventListener("cancel", (event) => { if (testing()) event.preventDefault(); });
  jump.addEventListener("close", () => { if (jump.open) return; clearTimeout(showJump.timer); $("#main").focus({ preventScroll: true }); });
  addEventListener("hashchange", show);
  function boot(kept) {
    s = (kept?.v === F.VERSION && kept) || load() || F.fresh();
    try { show(); } catch { startOver(); }
  }
  // Only for a copy that is hosted on claude.ai: a new version of the page takes over what was typed.
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => s);
  if (hot?.ready) hot.ready(boot);
  else boot(hot?.data);
}
