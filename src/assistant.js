// The TopBuilder assistant as it runs in the demonstration version: a chat
// panel whose replies are put together in the browser from the site's own
// guides and help answers. No language model is involved and nothing is sent
// anywhere. It shows how the assistant is meant to behave; the public site
// needs a server-side model behind the same panel (see the README).

import { createIndex, detectType, fits, hintsFor, isAddressed, search, subject, words } from "./retrieval.js?v=__BUILD__";

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

// A full stop inside a number ("2.4 m") does not end a sentence.
const sentences = (text) =>
  text
    .replace(/([.!?])\s+(?=[A-Z"(])/g, "$1\n")
    .split("\n")
    .map((part) => part.trim())
    .filter(Boolean);
const isQuestion = (text) => /\?\s*$/.test(text) || /^(what|how|why|when|where|which|who|do|does|is|are|can|could|should|will|would)\b/i.test(text.trim());

function tidy(text) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const first = clean[0].toUpperCase() + clean.slice(1);
  return /[.!?]$/.test(first) ? first : `${first}.`;
}

// A help answer opens with "Yes." or "No." to its own question. The visitor may
// have put it the other way round ("Is it free?" for "Does it cost anything?"),
// so the answer is given without that word.
const plain = (answer) => answer.replace(/^(Yes|No)\.\s+/, "");

// The two sentences of a passage that share most with the question. A sentence
// that leans on the one before it ("That is why...") brings that one along.
function quote(passage, asked) {
  const parts = sentences(passage);
  if (parts.length <= 2) return parts.join(" ");
  const hits = parts.map((part) => {
    const found = new Set(words(part));
    return asked.filter((word) => found.has(word)).length;
  });
  // The opening of a passage usually says the most, so a later pair has to share clearly more.
  let start = 0;
  let best = -1;
  for (let at = 0; at < parts.length - 1; at += 1) {
    const score = hits[at] + hits[at + 1] + (at === 0 ? 1.5 : 0);
    if (score > best) {
      start = at;
      best = score;
    }
  }
  if (start > 0 && /^(it|that|this|these|those|they|then|but|and|so|also|otherwise|instead|either|both|each|neither)\b/i.test(parts[start])) start -= 1;
  return `${parts[start]} ${parts[start + 1]}`;
}

/**
 * Works out a reply. `flow` is the request being put together (or null) and is
 * returned updated. A reply is { text, links, choices, draft, topic }; `topic`
 * says where the answer came from.
 */
export function createEngine({ copy, guides, serviceKeys, parsePostal, links, places = [] }) {
  const text = copy.assistant;
  const help = copy.help.items;
  const index = createIndex({ guides, help });
  const typeLabel = (type) => copy.services[type].toLowerCase();
  const shortLabel = (type) => copy.serviceShort[type].toLowerCase();
  const typeChoices = () => serviceKeys.map((key) => [copy.serviceShort[key], key]);
  const budgetGuide = guides.find((guide) => guide.id === "whole-home-budget") || guides[0];
  const placeNames = new RegExp(`\\b(gta|toronto|ontario|${places.map((name) => name.toLowerCase().replace(/[^a-z ]/g, "")).join("|")})\\b`);

  // Questions about TopBuilder itself. Each is recognised by the words that
  // make it that question and no other: a confident wrong answer is worse than
  // none, so anything less certain is left to the guides.
  function siteAnswer(message, type) {
    const lower = message.toLowerCase();
    const has = (pattern) => pattern.test(lower);
    const fromHelp = (key, link) => ({ topic: `help:${key}`, text: plain(help[key][1]), links: [link || [copy.home.faqMore, links.help()]] });
    const company = /\b(contractors?|compan(y|ies)|builders?|pros|trades(people)?|firms?|businesses)\b/;
    // "How do I check a contractor?" asks what the visitor should do, not what TopBuilder does.
    const mine = /\b(how|should) (do |can |could |would |should )?(i|we)\b|\bdo (i|we) (need|have)\b|\bcan (i|we) (check|verify|vet|screen)\b/;

    if (has(/\b(who|what) are you\b|\bare you (a |an )?(ai|bot|robot|human|person|real|chatbot|machine)\b|\bwhat can you (do|help)\b|\b(talking|chatting|speaking) (to|with) (a |an )?(ai|bot|robot|human|person|machine)\b|\bis this (a |an )?(ai|bot|chatbot|real person|human)\b/)) {
      return { topic: "about", text: text.about };
    }

    const vetting =
      (has(/\b(check|checks|checked|checking|vet|vets|vetted|vetting|screen|screens|screened|screening|verify|verifies|verified|verification|background|insured|licen[cs]ed|trust|trusted|legit|legitimate|reliable|reputable|qualified|approved?)\b/) && has(company) && !has(mine)) ||
      has(/\b(you|topbuilder)\b.*\breview(s|ed|ing)?\b.*\b(contractors?|compan(y|ies)|builders?|them)\b|\b(contractors?|compan(y|ies)|builders?)\b.*\breviewed (before|first|by you|by topbuilder)\b/) ||
      has(/\bhow (do|does) (you|topbuilder) (choose|pick|select|approve)\b/);
    if (vetting) return fromHelp("choose", [text.reviewLink, links.review()]);

    if (has(/\b(contractors?|compan(y|ies)|builders?|they)\b.*\b(review|rate|rates|rating)\b.*\b(me|us|homeowners?|clients?|customers?)\b|\b(my|our) rating\b|\b(am i|are we|are homeowners|are clients) (rated|reviewed)\b/)) {
      return fromHelp("reviewsClient", [copy.reviews.howLink, links.how("reviews")]);
    }
    if (has(/\breviews\b|\bratings?\b|\b(a|the|leave|write|post|read|see|public|honest|bad|good|fake|both) review\b|\brate (a|my|the|your|our) (contractor|builder|company)\b/)) {
      return fromHelp("reviewsHow", [copy.reviews.howLink, links.how("reviews")]);
    }
    if (has(/\b3d\b|\b3-d\b|\bthree[- ]d\b|\btours?\b/)) return fromHelp("tour3d", [copy.home.featuresLink.tour[0], links.how("compare")]);

    if (has(/\b(sell|sells|sold|selling|share|shares|shared|sharing)\b.*\b(data|information|info|details|email|phone|number|address)\b|\bprivacy\b|\b(my|our|personal) (data|information|info)\b/)) {
      return fromHelp("data", [text.privacyLink, links.privacy()]);
    }

    const joining = has(/\b(join|joining|get listed|be listed|list (my|our) (company|business|firm)|apply (to join|as a|to be listed)|sign up as a|become a (contractor|pro|member|partner))\b/);
    const money = has(/\b(fees?|costs?|price|pricing|pay|paid|free|charges?|commission|subscription)\b/);
    if ((!type && joining && money) || has(/\bfree for (contractors|companies|pros|builders)\b|\b(lead|leads) (fee|fees|cost|price|pricing)\b|\bpay (per|for) (a )?leads?\b/)) {
      return fromHelp("proFee", [text.applyLink, links.pros()]);
    }

    if (
      has(/\b(is|are) (it|this|topbuilder|the (site|service|website)) (really |actually )?free\b|\bfree to use\b|\b(do|does|will|would) (you|topbuilder) (charge|bill)\b|\bhow much (do|does) (you|topbuilder|the (site|service)) (charge|cost)\b/) ||
      has(/\b(cost|costs|pay|fee|fees|charge|charged)\b.*\b(to send (a|the|my) request|to use (it|this|topbuilder|the (site|service)|your (site|service))|to post a (request|project)|to sign up|to register|to (get|be) matched|for (a|an|the|this|your) (request|introduction|match))\b/) ||
      has(/\b(request|introduction|matching|topbuilder)\b.*\b(free|cost anything|cost money)\b/) ||
      // With no project named, "it" is the service.
      (!type && has(/^(does|will|would) (it|this) cost (me )?(anything|money|something)\b|^is (it|this) free\b|^how much (is|does) (it|this)( cost)?\W*$/))
    ) {
      return fromHelp("cost");
    }

    if (has(/\bhow (does|do|will) (it|this|topbuilder|the (site|service|matching)|matching|you) (all )?(work|match)\b|\bhow (do|does) (the )?matching\b|\bhow (do|will) you (match|find|pick)\b/)) {
      return fromHelp("how", [text.howLink, links.how()]);
    }
    if (has(/\bwhat('s| is| does) (topbuilder|this (site|website|service))\b|\bwhat (do|does) (you|topbuilder) do\b|\btell me about (topbuilder|this site|your service)\b/)) {
      return fromHelp("what", [text.howLink, links.how()]);
    }

    const placed =
      placeNames.test(lower) ||
      has(/\b(my|our) (area|city|town|neighbou?rhood|region)\b|\bwhere (i|we) live\b|\bnear me\b|\b(which|what) (cities|areas|towns|places)\b|\bservice area\b|\bwhere (do|are|does) (you|topbuilder)\b/) ||
      /\b(in|around|near|cover|covers|serve|serves)\s+[A-Z][a-z]+/.test(message);
    if (placed && has(/\b(available|cover|covers|covered|coverage|serve|serves|served|operate|operates|work|works|have|find|match|located|based)\b/) && has(/\b(you|your|topbuilder|contractors?|available)\b/)) {
      return fromHelp("area");
    }

    if (has(/\b(find|see|show|browse|recommend|search for)\b.*\b(contractors?|builders?|compan(y|ies))\b/)) {
      return { topic: "browse", text: text.browse, links: [[type ? text.findContractors(shortLabel(type)) : text.findAll, links.search(type)]] };
    }
    return null;
  }

  // Answers a question from the guides and help answers, or returns null.
  function answer(message) {
    const type = detectType(message);
    const site = siteAnswer(message, type);
    if (site) return site;

    const asked = subject(message);
    if (!asked.length) return null;
    const found = search(index, message, { type, limit: 6 }).find((passage) => fits(index, passage, asked, { type, addressed: isAddressed(message) }));
    if (!found) return null;
    if (found.kind === "help") return { topic: `help:${found.id}`, text: plain(found.text), links: [[copy.home.faqMore, links.help()]] };
    const listFor = type || found.category;
    return {
      topic: `guide:${found.id}`,
      text: `${quote(found.text, asked)}\n\n${text.fromGuide(found.title)}`,
      links: [
        [text.readGuide(found.title), links.guide(found.id)],
        [text.openChecklist(shortLabel(listFor)), links.checklist(listFor)],
      ],
    };
  }

  // The next question of the request flow, or the finished draft.
  function nextStep(flow) {
    if (!flow.service) return { flow: { ...flow, ask: "service" }, reply: { text: text.askType, choices: typeChoices() } };
    if (flow.postal === undefined) return { flow: { ...flow, ask: "postal" }, reply: { text: text.askPostal, choices: [[text.skip, "skip"]] } };
    if (!flow.timeline) return { flow: { ...flow, ask: "timeline" }, reply: { text: text.askTimeline, choices: copy.match.timelines.map(([value, label]) => [label, value]) } };
    if (flow.budget === undefined) return { flow: { ...flow, ask: "budget" }, reply: { text: text.askBudget, choices: copy.match.budgets.map(([value, label]) => [label, value || "none"]) } };
    if (!flow.description || flow.description.length < 25) return { flow: { ...flow, ask: "description" }, reply: { text: text.askDescription(text.place[flow.service]) } };
    const draft = { service: flow.service, postal: flow.postal, timeline: flow.timeline, budget: flow.budget, description: flow.description };
    return { flow: { ...flow, ask: "done" }, reply: { text: text.draftIntro, draft } };
  }

  // Reads the answer to the current step. Returns the updated flow, or null
  // when the message does not answer the step.
  function takeAnswer(flow, message, choice) {
    const said = message.trim().toLowerCase();
    if (flow.ask === "service") {
      const type = serviceKeys.includes(choice) ? choice : detectType(message);
      return type ? { ...flow, service: type } : null;
    }
    if (flow.ask === "postal") {
      if (choice === "skip" || /^(skip|no|none|not sure|i do not know|don't know)\b/.test(said)) return { ...flow, postal: "" };
      const found = message.toUpperCase().match(/[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z](\s?\d[ABCEGHJ-NPRSTV-Z]\d)?/);
      const postal = found ? parsePostal(found[0]) : null;
      return postal?.fsa ? { ...flow, postal: postal.value } : null;
    }
    if (flow.ask === "timeline") {
      const found = copy.match.timelines.find(([value, label]) => value === choice || label.toLowerCase() === said);
      if (found) return { ...flow, timeline: found[0] };
      if (/research|not sure|no rush|just looking|idea/.test(said)) return { ...flow, timeline: "research" };
      if (/soon|asap|now|immediately|right away/.test(said)) return { ...flow, timeline: "asap" };
      if (/spring|summer|fall|autumn|winter|month|year|week|\d/.test(said)) return { ...flow, timeline: /year|6|five|six|fall|autumn|winter/.test(said) ? "3-6" : "1-3" };
      return null;
    }
    if (flow.ask === "budget") {
      const found = copy.match.budgets.find(([value, label]) => (value || "none") === choice || label.toLowerCase() === said);
      if (found) return { ...flow, budget: found[0] };
      if (/not sure|no idea|do not know|don't know|unsure|none/.test(said)) return { ...flow, budget: "" };
      const amount = Number((said.replace(/,/g, "").match(/(\d+(\.\d+)?)\s*k?/) || [])[1] || 0) * (/\dk\b|\d\s*thousand/.test(said) ? 1000 : 1);
      if (amount > 0) return { ...flow, budget: amount < 25000 ? "under-25" : amount <= 75000 ? "25-75" : amount <= 150000 ? "75-150" : "over-150" };
      return null;
    }
    if (flow.ask === "description") {
      if (isQuestion(message)) return null;
      return { ...flow, description: [flow.description, tidy(message)].filter(Boolean).join(" ") };
    }
    return null;
  }

  function reply(message, { flow = null, choice = "" } = {}) {
    const lower = message.toLowerCase();
    if (choice === "restart") return nextStep({ description: "" });

    if (flow && flow.ask && flow.ask !== "done") {
      if (/^(cancel|stop|never ?mind|forget it)\b/.test(lower.trim())) return { flow: null, reply: { text: text.cancelled } };
      const next = takeAnswer(flow, message, choice);
      if (next) return nextStep(next);
      // Not an answer to the step. If it is a question we can answer, answer it, then ask the step again.
      const pending = nextStep({ ...flow, ask: undefined }).reply;
      const aside = isQuestion(message) || words(message).length > 3 ? answer(message) : null;
      if (aside) return { flow, reply: { ...aside, text: `${aside.text}\n\n${text.backToRequest} ${pending.text}`, choices: pending.choices } };
      const retry = flow.ask === "postal" ? text.postalRetry : flow.ask === "service" ? text.askTypeRetry : pending.text;
      return { flow, reply: { text: retry, choices: pending.choices } };
    }

    const type = detectType(message);
    // Asking outright starts a request. Looser words do so only in a statement:
    // "Do I need a permit for my project?" is a question to answer.
    const wantsRequest =
      /\b(help me (describe|plan|start|with)|describe my|match me|quote me)\b/.test(lower) ||
      (!isQuestion(message) && /\b(describe|request|get matched|start a|my project)\b/.test(lower));
    const describesProject = !isQuestion(message) && type && /\b(we|i)( would| 'd|'d)? (want|need|like|plan|are planning|am planning|hope) to\b|\blooking to\b|\bthinking (of|about)\b/.test(lower);
    if (wantsRequest || describesProject) {
      // A sentence that already describes the job becomes the start of the description.
      const seed = describesProject && message.length > 30 ? tidy(message) : "";
      return nextStep({ service: type, description: seed });
    }

    // A bare project type ("kitchen") is an opening, not a question.
    if (type && words(message).length <= 1 && !isQuestion(message)) {
      return { flow, reply: { text: text.offerRequest(typeLabel(type)), choices: [[text.starters[0], "start"]], links: [[text.openChecklist(shortLabel(type)), links.checklist(type)]] } };
    }

    const found = answer(message);
    if (found) return { flow, reply: found };
    const said = lower.trim();
    if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(said)) return { flow, reply: { topic: "hello", text: text.hello, choices: text.starters.map((label) => [label, ""]) } };
    if (/^(ok(ay)?[,. ]+)?(thanks|thank you|thx|cheers)\b|^(ok|okay|great|perfect|got it|cool|good)[.! ]*$/.test(said)) return { flow, reply: { topic: "thanks", text: text.welcome } };
    // The guides give no price for a job: say why, and what does.
    if (hintsFor(message).includes("cost") && isQuestion(message)) {
      return { flow, reply: { topic: "cost", text: text.costAnswer(type ? text.place[type] : text.placeAny), choices: [[text.starters[0], "start"]], links: [[text.readGuide(budgetGuide.title), links.guide(budgetGuide.id)]] } };
    }
    if (type) return { flow, reply: { text: text.offerRequest(typeLabel(type)), choices: [[text.starters[0], "start"]], links: [[text.openChecklist(shortLabel(type)), links.checklist(type)]] } };
    return { flow, reply: { topic: "none", text: text.noAnswer, links: [[text.contact, links.contact()]] } };
  }

  return { reply, nextStep, answer };
}

/**
 * Adds the assistant to `root`: a launcher button and, once opened, the panel.
 * `onUseDraft(draft)` is called when the visitor accepts a drafted request.
 */
export function mountAssistant({ root, copy, guides, serviceKeys, parsePostal, links, places, icon, onUseDraft, reducedMotion = false }) {
  const text = copy.assistant;
  const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links, places });
  const state = { open: false, busy: false, flow: null, messages: [{ from: "bot", text: text.intro, choices: text.starters.map((label) => [label, ""]) }] };
  let timer = 0;

  const label = (list, value) => list.find(([key]) => key === value)?.[1] || "";

  function Draft(draft) {
    const rows = [
      [text.draftLabels.service, copy.services[draft.service]],
      [text.draftLabels.postal, draft.postal || text.notGiven],
      [text.draftLabels.timeline, label(copy.match.timelines, draft.timeline)],
      [text.draftLabels.budget, label(copy.match.budgets, draft.budget)],
    ];
    return `
      <div class="assistant-draft">
        <dl>${rows.map(([name, value]) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
        <p>${esc(draft.description)}</p>
        <div class="assistant-draft-actions">
          <button class="btn btn-primary btn-sm" type="button" data-assistant="use">${text.useDraft}</button>
          <button class="btn btn-quiet btn-sm" type="button" data-assistant="choice" data-value="restart" data-label="${esc(text.restart)}">${text.restart}</button>
        </div>
      </div>`;
  }

  function Message(message, last) {
    const body = esc(message.text)
      .split("\n\n")
      .map((part) => `<p>${part}</p>`)
      .join("");
    return `
      <div class="assistant-message from-${message.from}">
        <div class="assistant-bubble">${body}</div>
        ${message.draft ? Draft(message.draft) : ""}
        ${message.links?.length ? `<ul class="assistant-links">${message.links.map(([name, href]) => `<li><a class="link" href="${esc(href)}">${esc(name)}</a></li>`).join("")}</ul>` : ""}
        ${last && message.choices?.length ? `<div class="assistant-choices">${message.choices.map(([name, value]) => `<button class="chip" type="button" data-assistant="choice" data-value="${esc(value)}" data-label="${esc(name)}">${esc(name)}</button>`).join("")}</div>` : ""}
      </div>`;
  }

  function Panel() {
    return `
      <section class="assistant-panel" role="dialog" aria-label="${text.title}">
        <div class="assistant-top">
          <div class="assistant-head">
            <h2>${text.title}</h2>
            <button class="icon-btn" type="button" data-assistant="close" aria-label="${text.close}">${icon("close")}</button>
          </div>
          ${text.note ? `<p class="assistant-note">${esc(text.note)}</p>` : ""}
        </div>
        <div class="assistant-log" role="log" aria-live="polite" aria-relevant="additions">
          ${state.messages.map((message, index) => Message(message, index === state.messages.length - 1 && !state.busy)).join("")}
          ${state.busy ? `<div class="assistant-message from-bot is-typing"><div class="assistant-bubble"><span class="sr-only">${text.typing}</span><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span></div></div>` : ""}
        </div>
        <form class="assistant-form" data-assistant-form>
          <label class="sr-only" for="assistant-input">${text.placeholder}</label>
          <input class="input" id="assistant-input" name="message" autocomplete="off" maxlength="600" placeholder="${text.placeholder}" />
          <button class="btn btn-primary btn-sm" type="submit" aria-label="${text.send}">${icon("send")}</button>
        </form>
      </section>`;
  }

  function render({ keepFocus = false } = {}) {
    const typed = root.querySelector("#assistant-input")?.value || "";
    root.innerHTML = `
      <button class="assistant-launcher" type="button" data-assistant="toggle" aria-expanded="${state.open}">${icon("chat")}<span>${text.launcher}</span></button>
      ${state.open ? Panel() : ""}`;
    root.classList.toggle("is-open", state.open);
    if (!state.open) return;
    const log = root.querySelector(".assistant-log");
    log.scrollTop = log.scrollHeight;
    const input = root.querySelector("#assistant-input");
    input.value = typed;
    if (keepFocus) input.focus({ preventScroll: true });
  }

  function say(message, choice = "") {
    if (state.busy || !message.trim()) return;
    state.messages.push({ from: "you", text: message.trim() });
    state.busy = true;
    render({ keepFocus: true });
    const input = root.querySelector("#assistant-input");
    if (input) input.value = "";
    const { flow, reply } = engine.reply(message, { flow: state.flow, choice });
    // A short pause so the reply does not appear before the question has been read.
    timer = window.setTimeout(
      () => {
        state.flow = flow;
        state.messages.push({ from: "bot", ...reply });
        state.busy = false;
        render({ keepFocus: true });
      },
      reducedMotion ? 0 : 550,
    );
  }

  function open() {
    state.open = true;
    render({ keepFocus: true });
  }

  function close() {
    state.open = false;
    render();
    root.querySelector(".assistant-launcher")?.focus({ preventScroll: true });
  }

  root.addEventListener("click", (event) => {
    const control = event.target.closest("[data-assistant]");
    if (!control) {
      // Following a link in a reply on a phone-sized screen closes the panel so the page is visible.
      if (event.target.closest(".assistant-links a") && window.matchMedia("(max-width: 680px)").matches) close();
      return;
    }
    const kind = control.dataset.assistant;
    if (kind === "toggle") (state.open ? close : open)();
    else if (kind === "close") close();
    else if (kind === "choice") {
      if (control.dataset.value === "start") say(text.starters[0]);
      else say(control.dataset.label, control.dataset.value);
    } else if (kind === "use") {
      const draft = [...state.messages].reverse().find((message) => message.draft)?.draft;
      if (!draft) return;
      state.flow = null;
      state.messages.push({ from: "bot", text: text.filled });
      close();
      onUseDraft(draft);
    }
  });

  root.addEventListener("submit", (event) => {
    if (!event.target.matches("[data-assistant-form]")) return;
    event.preventDefault();
    say(new FormData(event.target).get("message") || "");
  });

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.open) {
      event.stopPropagation();
      close();
    }
  });

  render();
  return {
    open,
    close,
    destroy() {
      window.clearTimeout(timer);
      root.innerHTML = "";
      root.classList.remove("is-open");
    },
  };
}
