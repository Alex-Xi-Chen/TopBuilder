// The TopBuilder assistant as it runs in the demonstration version: a chat
// panel whose replies are put together in the browser from the site's own
// guides and help answers. No language model is involved and nothing is sent
// anywhere. It shows how the assistant is meant to behave; the public site
// needs a server-side model behind the same panel (see the README).

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

// Words that point to a project type, most specific first.
const typeWords = {
  kitchen: ["kitchen", "cabinet", "countertop", "island", "backsplash", "pantry"],
  bathroom: ["bathroom", "bath ", "shower", "tub", "vanity", "ensuite", "powder room", "toilet"],
  basement: ["basement", "second unit", "in-law", "underpin", "rec room"],
  addition: ["addition", "second storey", "second story", "extension", "garden suite", "laneway", "dormer", "sunroom"],
  commercial: ["commercial", "office", "restaurant", "cafe", "café", "retail", "shop", "store", "clinic", "salon"],
  home: ["whole home", "whole house", "entire house", "full gut", "main floor", "several rooms", "every room", "old house"],
};

const stopWords = new Set(
  "a an and are as at be but by can do does for from have how i if in is it me my of on or our should so that the their there this to was we what when where which who why will with would you your about need want much many get any long take really big best good right make thing way know tell see".split(" "),
);

// Words that say which room or project is meant but not what is being asked.
// They count for little when choosing a guide; the project type is handled apart.
const placeWords = new Set(["kitchen", "bathroom", "basement", "house", "home", "renovation", "renovate", "remodel", "finish", "project", "room", "addition", "commercial", "contractor", "build", "work", "new", "old"]);

const words = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stopWords.has(word))
    .map((word) => word.replace(/(ing|ed|es|s)$/, ""))
    .filter((word) => word.length > 2 && !stopWords.has(word));

function detectType(text) {
  const lower = ` ${text.toLowerCase()} `;
  let best = "";
  let bestCount = 0;
  Object.entries(typeWords).forEach(([type, list]) => {
    const count = list.filter((word) => lower.includes(word)).length;
    if (count > bestCount) {
      best = type;
      bestCount = count;
    }
  });
  return best;
}

const sentences = (text) => text.match(/[^.!?]+[.!?]+/g)?.map((part) => part.trim()) || [text];
const isQuestion = (text) => /\?\s*$/.test(text) || /^(what|how|why|when|where|which|who|do|does|is|are|can|could|should|will|would)\b/i.test(text.trim());

function tidy(text) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const first = clean[0].toUpperCase() + clean.slice(1);
  return /[.!?]$/.test(first) ? first : `${first}.`;
}

/**
 * Works out a reply. `flow` is the request being put together (or null) and is
 * returned updated. A reply is { text, links, choices, draft }.
 */
function createEngine({ copy, guides, serviceKeys, parsePostal, links }) {
  const text = copy.assistant;
  const typeLabel = (type) => copy.services[type].toLowerCase();
  const shortLabel = (type) => copy.serviceShort[type].toLowerCase();
  const typeChoices = () => serviceKeys.map((key) => [copy.serviceShort[key], key]);
  const indexed = guides.map((guide) => ({
    guide,
    title: words(guide.title),
    lead: words(`${guide.summary} ${guide.sections.map(([heading]) => heading).join(" ")} ${guide.takeaways.join(" ")}`),
    body: guide.sections.map(([heading, body]) => words(`${heading} ${body}`)),
  }));
  const helpIndex = Object.entries(copy.help.items).map(([key, [question, answer]]) => ({ key, question, answer, ask: words(question), tokens: words(`${question} ${answer}`) }));

  // A word found in few guides says more about what is being asked than one
  // found in most of them, and a word naming the room says least of all.
  const spread = new Map();
  indexed.forEach((entry) => new Set([...entry.title, ...entry.lead, ...entry.body.flat()]).forEach((word) => spread.set(word, (spread.get(word) || 0) + 1)));
  const weight = (word) => (spread.has(word) ? Math.log(1 + indexed.length / spread.get(word)) * (placeWords.has(word) ? 0.3 : 1) : 0);

  // "How long" and "how much" questions are answered by the part of a guide
  // that talks about time or money, whichever words it happens to use.
  const hints = [
    [/\bhow long\b|\bhow much time\b|\bhow soon\b|\btimeline\b|\bwait\b/, ["time", "day", "week", "month"]],
    [/\bhow much\b|\bcost\b|\bprice\b|\bbudget\b|\bexpensive\b|\bafford\b/, ["cost", "percent", "price", "dollar", "contingency"]],
  ];

  function bestGuide(query, type) {
    const tokens = [...new Set(words(query))];
    const hinted = hints.filter(([pattern]) => pattern.test(query.toLowerCase())).flatMap(([, list]) => list);
    let best = null;
    indexed.forEach((entry) => {
      const weigh = (list) => tokens.reduce((sum, token) => sum + (list.includes(token) ? weight(token) : 0), 0);
      const sections = entry.body.map(weigh);
      const strongest = Math.max(...sections);
      let score = weigh(entry.title) * 2 + weigh(entry.lead) + strongest * 1.5;
      if (score && type && entry.guide.category === type) score += 0.8;
      if (best && score <= best.score) return;
      // The part of the guide to quote: the one sharing most with the question,
      // with a nudge towards parts about time or money when that was asked.
      const ranked = entry.body.map((list, index) => sections[index] + hinted.filter((word) => list.includes(word)).length * 1.0);
      const top = Math.max(...ranked);
      best = { ...entry, score, section: top > 0 ? ranked.indexOf(top) : -1, titleHits: tokens.filter((token) => !placeWords.has(token) && entry.title.includes(token)).length };
    });
    return best && best.score >= 4 ? best : null;
  }

  function bestHelp(query) {
    const tokens = [...new Set(words(query))];
    let best = null;
    helpIndex.forEach((entry) => {
      // Words shared with the question itself count double.
      const askHits = tokens.filter((token) => !placeWords.has(token) && entry.ask.includes(token)).length;
      const score = tokens.reduce((sum, token) => sum + (entry.ask.includes(token) ? 2 : entry.tokens.includes(token) ? 1 : 0), 0);
      if (!best || score > best.score) best = { ...entry, score, askHits };
    });
    return best && best.score >= 3 ? best : null;
  }

  // Answers a question from the guides and help answers, or returns null.
  function answer(message) {
    const lower = message.toLowerCase();
    const type = detectType(message);
    if (/\b(review|reviews|rating|ratings|rate)\b/.test(lower)) {
      return { text: copy.help.items.reviewsHow[1], links: [[copy.reviews.howLink, links.how("reviews")]] };
    }
    if (/\b3d\b|\btour\b|walk ?through/.test(lower)) {
      return { text: copy.help.items.tour3d[1], links: [[copy.home.featuresLink.tour[0], links.how("compare")]] };
    }
    if (/\b(find|see|show|browse|recommend)\b.*\b(contractor|contractors|builder|builders|company|companies)\b/.test(lower)) {
      return { text: text.browse, links: [[type ? text.findContractors(shortLabel(type)) : copy.nav.directory, links.search(type)]] };
    }
    const guide = bestGuide(message, type);
    const help = bestHelp(message);
    // A help answer wins only when its question matches better than the guide's title does.
    if (help && (!guide || help.askHits > guide.titleHits)) return { text: help.answer, links: [[copy.home.faqMore, links.help()]] };
    if (guide) {
      const found = guide.section >= 0 ? sentences(guide.guide.sections[guide.section][1]).slice(0, 2).join(" ") : guide.guide.summary;
      const listFor = type || guide.guide.category;
      return {
        text: `${found}\n\n${text.fromGuide(guide.guide.title)}`,
        links: [
          [text.readGuide(guide.guide.title), links.guide(guide.guide.id)],
          [text.openChecklist(shortLabel(listFor)), links.checklist(listFor)],
        ],
      };
    }
    return null;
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
    const wantsRequest = /\b(describe|request|quote me|get matched|match me|help me (plan|start|with)|start a|my project)\b/.test(lower);
    const describesProject = !isQuestion(message) && type && /\b(we|i)( would| 'd|'d)? (want|need|like|plan|are planning|am planning|hope) to\b|\blooking to\b|\bthinking (of|about)\b/.test(lower);
    if (wantsRequest || describesProject) {
      // A sentence that already describes the job becomes the start of the description.
      const seed = describesProject && message.length > 30 ? tidy(message) : "";
      return nextStep({ service: type, description: seed });
    }

    // A bare project type ("kitchen") is an opening, not a question.
    if (type && words(message).length <= 1) {
      return { flow, reply: { text: text.offerRequest(typeLabel(type)), choices: [[text.starters[0], "start"]], links: [[text.openChecklist(shortLabel(type)), links.checklist(type)]] } };
    }

    const found = answer(message);
    if (found) return { flow, reply: found };
    if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(lower.trim())) return { flow, reply: { text: text.hello, choices: text.starters.map((label) => [label, ""]) } };
    if (type) return { flow, reply: { text: text.offerRequest(typeLabel(type)), choices: [[text.starters[0], "start"]], links: [[text.openChecklist(shortLabel(type)), links.checklist(type)]] } };
    return { flow, reply: { text: text.noAnswer, links: [[text.contact, links.contact()]] } };
  }

  return { reply, nextStep };
}

/**
 * Adds the assistant to `root`: a launcher button and, once opened, the panel.
 * `onUseDraft(draft)` is called when the visitor accepts a drafted request.
 */
export function mountAssistant({ root, copy, guides, serviceKeys, parsePostal, links, icon, onUseDraft, reducedMotion = false }) {
  const text = copy.assistant;
  const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links });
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
      <li class="assistant-message from-${message.from}">
        <div class="assistant-bubble">${body}</div>
        ${message.draft ? Draft(message.draft) : ""}
        ${message.links?.length ? `<ul class="assistant-links">${message.links.map(([name, href]) => `<li><a class="link" href="${esc(href)}">${esc(name)}</a></li>`).join("")}</ul>` : ""}
        ${last && message.choices?.length ? `<div class="assistant-choices">${message.choices.map(([name, value]) => `<button class="chip" type="button" data-assistant="choice" data-value="${esc(value)}" data-label="${esc(name)}">${esc(name)}</button>`).join("")}</div>` : ""}
      </li>`;
  }

  function Panel() {
    return `
      <section class="assistant-panel" role="dialog" aria-label="${text.title}">
        <header class="assistant-head">
          <h2>${text.title}</h2>
          <button class="icon-btn" type="button" data-assistant="close" aria-label="${text.close}">${icon("close")}</button>
        </header>
        <ol class="assistant-log" role="log" aria-live="polite" aria-relevant="additions">
          ${state.messages.map((message, index) => Message(message, index === state.messages.length - 1 && !state.busy)).join("")}
          ${state.busy ? `<li class="assistant-message from-bot is-typing"><div class="assistant-bubble"><span class="sr-only">${text.typing}</span><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span></div></li>` : ""}
        </ol>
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
