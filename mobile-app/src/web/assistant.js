// Copied from src/assistant.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// The TopBuilder assistant: a chat panel that answers questions about
// renovating and about TopBuilder, and helps a visitor describe a project.
//
// On the public site the answers are written by a language model that is given
// the passages of the site's own guides to read. The model runs in the
// assistant service (assistant-worker/); the page sends it the conversation.
// Whenever the service cannot answer, and always in the demonstration version,
// the replies are put together here in the browser from the same guides.

import { createIndex, detectType, fits, hintsFor, isAddressed, placeWords, search, subject, withoutYesNo, words } from "./retrieval.js";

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

// The two sentences of a passage that share most with the question. A sentence
// that leans on the one before it ("That is why...") brings that one along.
function quote(passage, asked) {
  const parts = sentences(passage);
  if (parts.length <= 2) return parts.join(" ");
  const hits = parts.map((part) => {
    const found = new Set(words(part));
    return asked.filter((word) => found.has(word)).length;
  });
  // The pair that shares most with the question. When the opening of the
  // passage shares anything at all it is preferred: it usually says the most.
  let start = 0;
  let best = -1;
  for (let at = 0; at < parts.length - 1; at += 1) {
    const shared = hits[at] + hits[at + 1];
    const score = shared + (at === 0 && shared ? 0.5 : 0);
    if (score > best) {
      start = at;
      best = score;
    }
  }
  if (start > 0 && /^(it|that|this|these|those|they|then|but|and|so|also|otherwise|instead|either|both|each|neither)\b/i.test(parts[start])) start -= 1;
  return `${parts[start]} ${parts[start + 1]}`;
}

// ---- reading what a visitor types in answer to the request's questions

const counts = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2, few: 3 };
const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// The month in the middle of each season, as an index: April, July, October, January.
const seasons = { spring: 3, summer: 6, fall: 9, autumn: 9, winter: 0 };

// How many months from `now` what was said is, or null when it names no time.
function monthsAway(said, now) {
  const span = said.match(/\b(?:(\d+(?:\.\d+)?)|(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|(?:a )?(couple|few)(?: of)?)\s+(day|week|month|year)s?\b/);
  if (span) {
    const amount = span[1] ? Number(span[1]) : counts[span[2] || span[3]];
    return amount * { day: 1 / 30, week: 7 / 30, month: 1, year: 12 }[span[4]];
  }
  // "Next year" or a bare year is too far, or too vague, to place.
  if (/\b(next|this|following) year\b/.test(said)) return 99;
  const until = (month, year) => {
    const target = new Date(year ?? now.getFullYear(), month, 15);
    // Without a year it is the next time that month comes round; this month counts as now.
    if (year === undefined && target < now && month !== now.getMonth()) target.setFullYear(target.getFullYear() + 1);
    return Math.max(0, (target - now) / (30.44 * 86400000));
  };
  // "may" is a month only where a month can stand: "in May", "next May", "May 2027".
  const named = said.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b(?:,?\s+(?:of\s+)?(20\d\d))?|\b(?:in|by|from|until|early|late|mid|next|this|of|around|before|after)\s+(may)\b(?:,?\s+(?:of\s+)?(20\d\d))?|\b(may)\s+(20\d\d)\b/);
  if (named) {
    const word = named[1] || named[3] || named[5];
    const year = named[2] || named[4] || named[6];
    return until(monthNames.indexOf(word.slice(0, 3)), year ? Number(year) : undefined);
  }
  const season = said.match(/\b(spring|summer|fall|autumn|winter)\b/);
  if (season) return until(seasons[season[1]]);
  if (/\b20\d\d\b/.test(said)) return 99;
  return null;
}

/**
 * When the visitor wants to start, as one of the request form's options:
 * "asap", "1-3", "3-6" or "research". "" when what they said names no time
 * that fits one of them (more than six months away, or not understood): the
 * options are then offered again rather than one being guessed.
 */
export function readTimeline(message, now = new Date()) {
  const said = message.toLowerCase();
  if (/\b(do not|don't|dont) know\b|\bnot sure\b|\bno idea\b|\bunsure\b|\bundecided\b|\bwhenever\b|\bno rush\b|\bjust (looking|researching|browsing|curious)\b|\bresearch|\bmaybe later\b|\bnot (yet|now|soon)\b|\bsome ?day\b|\beventually\b/.test(said)) return "research";
  if (/\b(asap|right away|immediately|as soon as|soon|now|urgent|urgently|today|tomorrow|this week|next week|this month)\b/.test(said)) return "asap";
  const months = monthsAway(said, now);
  if (months === null) return "";
  if (months < 1) return "asap";
  if (months <= 3.2) return "1-3";
  if (months <= 6.2) return "3-6";
  return "";
}

/**
 * The budget the visitor names, as one of the request form's ranges. "" when
 * they say they have none in mind; null when no amount can be read.
 */
export function readBudget(message) {
  const said = message.toLowerCase();
  if (/\b(not sure|no idea|do not know|don't know|dont know|unsure|none|no budget|not yet|flexible|it depends|open)\b/.test(said)) return "";
  const clean = said
    .replace(/[$,]|\bcad\b|\bdollars?\b/g, " ")
    .replace(/(\d)\s+(?=\d{3}\b)/g, "$1")
    .replace(/\bhalf a million\b/g, "500000")
    .replace(/\b(a|one) million\b/g, "1000000");
  const found = [...clean.matchAll(/(\d+(?:\.\d+)?)\s*(k|thousand|grand|mil|mill|million|m)?\b/g)];
  if (!found.length) return null;
  // A unit said once, after the last figure, goes for the others too: "100 to 150 thousand".
  const shared = found[found.length - 1][2] || "";
  const amount = Math.max(
    ...found.map(([, digits, unit]) => {
      const scale = unit || shared;
      const value = Number(digits) * (/^(k|thousand|grand)$/.test(scale) ? 1000 : scale ? 1000000 : 1);
      // "Around 50" means fifty thousand: nobody renovates for fifty dollars.
      return !scale && value < 1000 ? value * 1000 : value;
    }),
  );
  if (!(amount > 0)) return null;
  return amount < 25000 ? "under-25" : amount <= 75000 ? "25-75" : amount <= 150000 ? "75-150" : "over-150";
}

/**
 * Works out a reply. `flow` is the request being put together (or null) and is
 * returned updated. A reply is { text, links, choices, draft, topic }; `topic`
 * says where the answer came from.
 *
 * reply() also returns `ask` when the message is a question a language model
 * should answer if one is available. The reply is then what to say when none
 * is; `ask.after` and `ask.choices` are what follows the model's answer when
 * a request is being put together, and `ask.links` goes under an answer that
 * rests on no guide.
 */
export function createEngine({ copy, guides, serviceKeys, parsePostal, links, places = [], now = () => new Date() }) {
  const text = copy.assistant;
  const help = copy.help.items;
  const index = createIndex({ guides, help });
  const typeLabel = (type) => copy.services[type].toLowerCase();
  const shortLabel = (type) => copy.serviceShort[type].toLowerCase();
  const typeChoices = () => serviceKeys.map((key) => [copy.serviceShort[key], key]);
  const label = (list, value) => list.find(([key]) => key === value)?.[1] || "";
  const budgetGuide = guides.find((guide) => guide.id === "whole-home-budget") || guides[0];

  // TopBuilder, however a visitor refers to it, and the companies on it.
  const SITE = "(?:you|topbuilder|this (?:site|website|service|platform)|your (?:site|website|service|platform|company|team))";
  const PROS = "(?:contractors?|compan(?:y|ies)|pros|builders?|trades(?:people)?|firms?)";
  const PLACE = `(?:my (?:area|city|town|neighbou?rhood|region)|the gta|gta|ontario|toronto|canada${places.map((name) => `|${name.toLowerCase().replace(/[^a-z ]/g, "")}`).join("")})`;
  const pattern = (source) => new RegExp(source);
  const sitePatterns = {
    about: pattern(String.raw`^(?:so )?(?:who|what) are you\b|\bare you (?:a |an )?(?:real |actual )?(?:ai|bot|robot|human|person|chatbot|machine|computer)\b|\bwhat can you (?:do|help (?:me )?with)\b|\b(?:talking|chatting|speaking) (?:to|with) (?:a |an )?(?:real )?(?:ai|bot|robot|human|person|machine)\b|\bis this (?:a |an )?(?:ai|bot|chatbot|real person|human)\b`),
    kept: pattern(String.raw`\b(?:is|are) (?:this|my|the|our) (?:conversation|chat|messages?|questions?) (?:private|saved|stored|kept|recorded|confidential|shared)\b|\b(?:do|does) (?:you|the assistant|this assistant|topbuilder) (?:save|store|keep|record|remember) (?:what i (?:type|say|write|ask)|my (?:messages?|questions?|conversation|chat))\b|\bwho (?:can )?(?:sees?|reads?) (?:this|my) (?:conversation|chat|messages?)\b`),
    human: pattern(String.raw`\b(?:talk|speak|chat|write) (?:to|with) (?:a |an |some)?(?:human|person|someone|somebody|real person|agent|staff member|your team|the team|support|representative)\b|\b(?:contact|reach|email|phone|call) (?:you|topbuilder|support|the team|your team)\b|\bcustomer (?:service|support)\b|\bwho (?:do|can|should) i (?:call|contact|talk to|email)\b|\bwho (?:runs|owns|is behind|operates) (?:topbuilder|this site|this website)\b`),
    waiting: pattern(String.raw`\b(?:sent|send|submitted|made|posted) (?:a |my |the |our )?request\b.*\b(?:not heard|no reply|no response|no answer|no one (?:has )?(?:called|replied|answered)|nobody (?:has )?(?:called|replied|answered)|haven't heard|have not heard|still waiting|nothing (?:back|yet))\b|\b(?:not heard|no reply|no response|haven't heard|have not heard|still waiting)\b.*\b(?:my|the|our) request\b`),
    request: pattern(String.raw`\b(?:cancel|change|edit|update|withdraw|delete|correct|fix) (?:my|the|a|our) request\b|\b(?:my|the|our) request (?:be |get )?(?:cancell?ed|changed|edited|withdrawn|deleted|corrected)\b`),
    next: pattern(String.raw`\bwhat happens (?:after|once|when) (?:i|we) (?:send|sent|submit|post|make)\b|\bwhat happens (?:next|then|after that)\b.*\brequest\b|\bafter (?:i|we) (?:send|sent|submit) (?:a |the |my |our )?request\b`),
    quote: pattern(String.raw`\b(?:can|could|will|would) (?:you|topbuilder) (?:give|get|send|do) me (?:a |an )?(?:quote|estimate|price|bid)\b|\bcan i get (?:a |an )?(?:quote|estimate|price) (?:from you|from topbuilder|here|on topbuilder|on this site)\b|\b(?:do|does) (?:you|topbuilder) (?:give|do|provide) (?:quotes|estimates)\b`),
    choose: pattern(
      [
        String.raw`\b(?:do|does|did|will) ${SITE} (?:\w+ ){0,2}?(?:check|vet|screen|verify|review|approve|choose|pick|select)(?:s|es|ed)? (?:\w+ ){0,3}?${PROS}\b`,
        String.raw`\bhow (?:do|does) ${SITE} (?:\w+ ){0,2}?(?:check|vet|screen|verify|review|approve|choose|pick|select|find) (?:\w+ ){0,3}?${PROS}\b`,
        String.raw`\b(?:are|is) (?:all |the )?(?:contractors|companies|pros|builders) (?:\w+ ){0,2}?(?:checked|vetted|screened|verified|approved|background.?checked)\b`,
        String.raw`\b(?:are|is) (?:all |every |each )?(?:of )?your ${PROS} (?:\w+ ){0,2}?(?:checked|vetted|screened|verified|approved|reviewed|licen[cs]ed|insured|bonded|qualified|legit|legitimate|trustworthy|reliable|reputable)\b`,
        String.raw`\b(?:are|is) (?:every|each|all) ${PROS} (?:on (?:topbuilder|your (?:site|platform)|the site|this site) )(?:\w+ ){0,2}?(?:checked|vetted|screened|verified|approved|reviewed|licen[cs]ed|insured)\b`,
        String.raw`\b${PROS} (?:on|at|with|from) (?:topbuilder|your (?:site|platform)|this site) (?:\w+ ){0,2}?(?:checked|vetted|screened|verified|approved|reviewed|licen[cs]ed|insured|legit|trustworthy|reliable)\b`,
        String.raw`\bcan i trust (?:the |your |these )?(?:contractors|companies|pros|builders)(?: (?:on|at|from|with|you|here)\b|\s*\??$)`,
        String.raw`\bhow (?:do|does) (?:you|topbuilder) choose\b`,
      ].join("|"),
    ),
    reviewsClient: pattern(String.raw`\bcan (?:a |the |my )?contractors? (?:review|rate) (?:me|us)\b|\b(?:do|does|will) (?:the |a |my )?contractors? (?:review|rate) (?:me|us|homeowners|clients|their clients|customers)\b|\b(?:am i|are we|are homeowners|are clients) (?:rated|reviewed)\b|\bwho (?:can )?sees? my (?:client )?rating\b|\bmy (?:client )?rating as a (?:client|homeowner)\b`),
    reviewsHow: pattern(String.raw`\bhow do (?:the |your )?reviews work\b|\bhow does (?:the |your )?review(?:ing)? (?:system|process) work\b|\bcan i (?:leave|write|post|read|see|trust) (?:a |the |your )?reviews?\b|\bare (?:the |your |these )?reviews (?:real|fake|verified|honest|moderated|public|genuine|checked)\b|\b(?:two.way|both.ways?) reviews?\b|\breviews? (?:on|at) (?:topbuilder|your (?:site|platform)|the site|this site|a profile|profiles|here)\b|\bwhere (?:are|can i (?:see|read|find)) (?:the |your )?reviews\b|\bwhen (?:are|do|will) (?:the )?reviews (?:be )?(?:shown|published|open|go live|appear)\b|\bwho can (?:leave|write|post) (?:a )?reviews?\b`),
    tour3d: pattern(String.raw`\b(?:3d|3-d|three[- ]d|virtual) (?:home |house |room |project )?tours?\b|\btours? in 3d\b|\b3d model of (?:a |the )?(?:finished|renovated|completed)\b`),
    data: pattern(
      [
        String.raw`\b(?:do|does|will|would) ${SITE} (?:sell|share|give|pass on|keep|store|use) (?:my|our) (?:data|information|info|details|email(?: address)?|phone(?: number)?|number|contact details)\b`,
        String.raw`\bwhat (?:do|does|will) ${SITE} do with my (?:data|information|info|details|email|phone number)\b`,
        String.raw`\bhow is my (?:data|information|info) used\b|\bprivacy policy\b|\bwhat happens (?:to|with) my (?:data|information|info|details|email|phone number)\b`,
        String.raw`\b(?:is|are|will) my (?:data|information|info|email|email address|phone number|number|details|contact details) (?:be )?(?:safe|private|secure|shared|sold|given|passed|visible)\b`,
        String.raw`\bwho (?:can )?sees? my (?:email|phone number|details|contact details|information)\b`,
      ].join("|"),
    ),
    join: pattern(String.raw`\b(?:sign up|join|apply|register|get listed) as a (?:contractor|pro|company|builder|tradesperson)\b|\bhow (?:do|can) (?:i|we) (?:join|apply to join|get listed|list (?:my|our) (?:company|business))\b|\bapply to join\b|\blist my (?:company|business) (?:on|with) (?:topbuilder|your site|you)\b`),
    proFee: pattern(
      [
        String.raw`\b(?:fees?|costs?|price|pricing|pay|free|charge) (?:\w+ ){0,3}?to (?:join|be listed|get listed|apply)(?: topbuilder| as a (?:contractor|pro|company)| your (?:site|network|platform)| the (?:site|network|platform)| here)?\s*\??$`,
        String.raw`\bhow much (?:does it cost|is it|do (?:contractors|companies|pros) pay) to (?:join|be listed|get listed)(?: topbuilder| as a (?:contractor|pro|company)| your (?:site|network|platform)| the (?:site|network|platform)| here| up)?\s*\??$`,
        String.raw`\bfree for (?:contractors|companies|pros|builders)\b|\b(?:do|does|will) (?:contractors|companies|pros|a contractor) pay (?:you|topbuilder|to be listed|to join|a fee to (?:join|be listed)|for leads|per lead)\b`,
        String.raw`\blead fees?\b|\bpay per lead\b|\bcost per lead\b|\bpay for leads\b|\bcharge (?:for|per) leads?\b|\bhow (?:do|does) (?:you|topbuilder) make money\b`,
      ].join("|"),
    ),
    cost: pattern(
      [
        String.raw`\bis (?:it|this|topbuilder|the (?:site|service)|your (?:site|service)) (?:really |actually |all )?free\b`,
        String.raw`\b(?:do|does|will|would) ${SITE} charge\b|\bhow much (?:do|does|will) ${SITE} (?:charge|cost)\b`,
        String.raw`\b(?:costs?|pay|fees?|charged?) (?:\w+ ){0,3}?to (?:send|post|make|submit) (?:a |the |my )?request\b`,
        String.raw`\b(?:costs?|pay|fees?|charge) (?:\w+ ){0,3}?to use (?:it|this|topbuilder|the (?:site|service)|your (?:site|service))\b`,
        String.raw`\bis (?:sending|posting|making) a request free\b|\b(?:is|are) (?:the )?(?:guides?|checklists?|matching|introductions?) free\b`,
        String.raw`^(?:does|will|would) (?:it|this) cost (?:me )?(?:anything|money|something)\s*\??$|^is (?:it|this) free\s*\??$|^how much (?:is|does) (?:it|this)(?: cost)?\s*\??$`,
      ].join("|"),
    ),
    how: pattern(String.raw`\bhow (?:does|do) (?:topbuilder|this (?:site|service|website)|the (?:site|service)|your (?:site|service)) work\b|^how does (?:it|this|matching|the matching|all this) work\s*\??$|\bhow (?:do|does) (?:you|topbuilder) match (?:me|us|people|homeowners|contractors|a contractor|requests)\b|\bhow does (?:the )?matching work\b|\bhow do i get matched\b|\bhow (?:do|can) i (?:use|start with|get started (?:with|on)) (?:topbuilder|this site|the site|your service)\b`),
    what: pattern(String.raw`\bwhat(?:'s| is) topbuilder\b|\bwhat does topbuilder do\b|\bwhat is this (?:site|website|service)\b|\btell me about (?:topbuilder|this site|your service)\b`),
    area: pattern(
      [
        String.raw`\b(?:is|are|does|do) (?:topbuilder|you|your (?:service|contractors)|the service) (?:\w+ ){0,3}?(?:available|cover|serve|operate|work|have contractors|take requests) (?:\w+ ){0,2}?(?:in|around|near|outside|from) ${PLACE}\b`,
        String.raw`\b(?:do|does) (?:you|topbuilder) (?:cover|serve) (?:the )?${PLACE}\b`,
        String.raw`\bwhich (?:cities|areas|towns|places) (?:do|does) (?:you|topbuilder)\b|\bwhat (?:areas?|cities|towns) (?:do|does) (?:you|topbuilder) (?:cover|serve)\b|\bwhere (?:do|does|is|are) (?:you|topbuilder) (?:operate|work|cover|available|based|located)\b`,
        String.raw`\bis topbuilder available\b|\b(?:your|topbuilder's) (?:service|coverage) area\b|\bavailable (?:in|near) ${PLACE}\b`,
      ].join("|"),
    ),
    browse: pattern(
      [
        String.raw`\b(?:can|could|will|would) (?:you|topbuilder) (?:recommend|suggest|find|refer|match)(?: me| us)?(?: with)? (?:a |an |some )?(?:good |local |reliable )?(?:\w+ )?(?:contractors?|builders?|compan(?:y|ies)|pros?)\b`,
        String.raw`\b(?:show|list|browse|see) (?:me )?(?:the |your |all (?:the )?)?(?:\w+ )?(?:contractors|companies|builders|profiles)(?: (?:near|in|on|around)\b|\s*\??$)`,
        String.raw`\bwhere can i (?:see|find|browse) (?:the |your )(?:contractors|profiles|companies)\b|\bfind (?:me )?(?:a |some )?(?:\w+ )?contractors? (?:near me|in my area|on topbuilder|here)\b|\bdo you have (?:a list of |any )?(?:contractors|companies|pros)\b`,
      ].join("|"),
    ),
  };
  // A place the visitor names that is not on our list still shows the question is about where we work.
  const namesPlace = (message) => /\b[Dd]o(?:es)? (?:you|[Tt]op[Bb]uilder) (?:cover|serve|work in|operate in) (?:the )?[A-Z][a-z]+/.test(message) || /\b(?:[Ii]s|[Aa]re) (?:[Tt]op[Bb]uilder|you|your service) (?:\w+ ){0,2}?available (?:in|near) [A-Z][a-z]+/.test(message);

  // Questions about TopBuilder itself, or about the assistant. Each is
  // recognised by the shape of the whole question (who does what to whom), not
  // by a word in it: "How do you find a leak?" is not about how TopBuilder
  // finds contractors. A question that only resembles one of these is left to
  // the guides, where the worst case is "I could not find that".
  function siteAnswer(message, type) {
    const lower = message.toLowerCase().replace(/[’`]/g, "'");
    const is = (name) => sitePatterns[name].test(lower);
    const fromHelp = (key, link) => ({ topic: `help:${key}`, text: withoutYesNo(help[key][1]), links: [link || [copy.home.faqMore, links.help()]] });
    const contact = [text.contact, links.contact()];

    // About the assistant and about reaching people: answered here, with or
    // without a model, because no guide or help answer covers them.
    if (is("about")) return { topic: "about", sure: true, text: text.about };
    if (is("kept")) return { topic: "kept", sure: true, text: text.kept, links: [[text.privacyLink, links.privacy()]] };
    if (is("human")) return { topic: "human", sure: true, text: text.human, links: [contact] };
    if (is("waiting")) return { topic: "help:wait", sure: true, text: withoutYesNo(help.wait[1]), links: [contact] };
    if (is("request")) return { topic: "request", sure: true, text: text.changeRequest, links: [contact] };
    if (is("next")) return { topic: "next", sure: true, text: copy.match.aside.join(" "), links: [[text.howLink, links.how()]] };
    if (is("quote")) return { topic: "quote", sure: true, text: text.noQuote, choices: [[text.starters[0], "start"]], links: [[text.findAll, links.search(type)]] };

    // About TopBuilder: a model answers these when there is one (it is told
    // the same facts); what is returned here is the reply when there is none.
    if (is("choose")) return fromHelp("choose", [text.reviewLink, links.review()]);
    if (is("reviewsClient")) return fromHelp("reviewsClient", [copy.reviews.howLink, links.how("reviews")]);
    if (is("reviewsHow")) return fromHelp("reviewsHow", [copy.reviews.howLink, links.how("reviews")]);
    if (is("tour3d")) return fromHelp("tour3d", [copy.home.featuresLink.tour[0], links.how("compare")]);
    if (is("data")) return fromHelp("data", [text.privacyLink, links.privacy()]);
    if (is("proFee")) return fromHelp("proFee", [text.applyLink, links.pros()]);
    if (is("join")) return { topic: "join", text: text.join, links: [[text.applyLink, links.pros()]] };
    if (is("cost")) return fromHelp("cost");
    if (is("how")) return fromHelp("how", [text.howLink, links.how()]);
    if (is("what")) return fromHelp("what", [text.howLink, links.how()]);
    if (is("area") || namesPlace(message)) return fromHelp("area");
    if (is("browse")) return { topic: "browse", text: text.browse, links: [[type ? text.findContractors(shortLabel(type)) : text.findAll, links.search(type)]] };
    return null;
  }

  // Answers a question from the guides and help answers, or returns null.
  function answer(message) {
    const type = detectType(message);
    const site = siteAnswer(message, type);
    if (site) return site;

    const asked = subject(message);
    if (!asked.length) return null;
    const fitting = search(index, message, { type, limit: 8, perSource: 4 }).filter((passage) => fits(index, passage, asked, { type, addressed: isAddressed(message), query: message }));
    let found = fitting[0];
    if (!found) return null;
    // "How long" and "how much" are answered by the part of that guide that speaks of time or money.
    const hinted = hintsFor(message);
    if (found.kind === "guide" && hinted.length) {
      const speaks = (passage) => hinted.filter((word) => passage.body.has(word)).length;
      found = fitting.filter((passage) => passage.kind === "guide" && passage.id === found.id).sort((a, b) => speaks(b) - speaks(a))[0];
    }
    if (found.kind === "help") return { topic: `help:${found.id}`, text: withoutYesNo(found.text), links: [[copy.home.faqMore, links.help()]] };
    const listFor = type || found.category;
    // "How long does a kitchen remodel take?" asks about the whole guide, not
    // one part of it: its summary answers, with the points that speak of time or money.
    let quoted = quote(found.text, asked);
    if (asked.every((word) => placeWords.has(word))) {
      const guide = guides.find((item) => item.id === found.id);
      const points = guide.takeaways.filter((point) => words(point).some((word) => hinted.includes(word)));
      quoted = [guide.summary, ...(points.length ? points : guide.takeaways).slice(0, 2)].join(" ");
    }
    return {
      topic: `guide:${found.id}`,
      text: `${quoted}\n\n${text.fromGuide(found.title)}`,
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
    if (!flow.timeline) return { flow: { ...flow, ask: "timeline" }, reply: { text: text.askTimeline, choices: copy.match.timelines.map(([value, name]) => [name, value]) } };
    if (flow.budget === undefined) return { flow: { ...flow, ask: "budget" }, reply: { text: text.askBudget, choices: copy.match.budgets.map(([value, name]) => [name, value || "none"]) } };
    if (!flow.description || flow.description.length < 25) {
      // Something was said, but too little for a contractor to go on: ask for more, in other words.
      return { flow: { ...flow, ask: "description" }, reply: { text: flow.description ? text.askMore : text.askDescription(text.place[flow.service]) } };
    }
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
      if (choice === "skip" || /^(skip|no|none|not sure|i do not know|i don't know|don't know|no idea)\b/.test(said)) return { ...flow, postal: "" };
      const found = message.toUpperCase().match(/\b[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z](\s?\d[ABCEGHJ-NPRSTV-Z]\d)?\b/);
      const postal = found ? parsePostal(found[0]) : null;
      return postal?.fsa ? { ...flow, postal: postal.value } : null;
    }
    if (flow.ask === "timeline") {
      const found = copy.match.timelines.find(([value, name]) => value === choice || name.toLowerCase() === said);
      if (found) return { ...flow, timeline: found[0] };
      const read = readTimeline(message, now());
      return read ? { ...flow, timeline: read } : null;
    }
    if (flow.ask === "budget") {
      const found = copy.match.budgets.find(([value, name]) => (value || "none") === choice || name.toLowerCase() === said);
      if (found) return { ...flow, budget: found[0] };
      const read = readBudget(message);
      return read === null ? null : { ...flow, budget: read };
    }
    if (flow.ask === "description") {
      // A description may open with "Would like to..." or "Can you open up...";
      // only a question mark makes it a question. A chip from earlier in the
      // conversation ("Help me describe my project") is not a description either.
      if (/\?\s*$/.test(message.trim()) || text.starters.includes(message.trim())) return null;
      return { ...flow, description: [flow.description, tidy(message)].filter(Boolean).join(" ") };
    }
    return null;
  }

  // How a typed answer was read, said back so a wrong reading is caught at once.
  function readBack(step, flow, message) {
    const said = message.trim().toLowerCase();
    const name = step === "timeline" ? label(copy.match.timelines, flow.timeline) : step === "budget" ? label(copy.match.budgets, flow.budget) : "";
    return name && name.toLowerCase() !== said ? text.readAs(name) : "";
  }

  function reply(message, { flow = null, choice = "" } = {}) {
    const lower = message.toLowerCase();
    if (choice === "restart") return nextStep({ description: "" });

    if (flow && flow.ask && flow.ask !== "done") {
      // Only the word on its own cancels: "Stop the water coming in..." is a description.
      if (/^(cancel|stop|never ?mind|forget it|quit)[\s.!]*$/.test(lower.trim())) return { flow: null, reply: { text: text.cancelled } };
      const next = takeAnswer(flow, message, choice);
      if (next) {
        const step = nextStep(next);
        const read = choice ? "" : readBack(flow.ask, next, message);
        return read ? { ...step, reply: { ...step.reply, text: `${read}\n\n${step.reply.text}` } } : step;
      }
      // Not an answer to the step. If it is a question we can answer, answer it, then ask the step again.
      const pending = nextStep({ ...flow, ask: undefined }).reply;
      const asking = flow.ask === "description" ? /\?\s*$/.test(message.trim()) : isQuestion(message) || words(message).length > 3;
      const aside = asking ? answer(message) : null;
      const back = { after: `${text.backToRequest} ${pending.text}`, choices: pending.choices || [] };
      if (aside) return { flow, reply: { ...aside, text: `${aside.text}\n\n${back.after}`, choices: back.choices }, ask: aside.sure ? null : { ...back, links: aside.topic?.startsWith("guide:") ? [] : aside.links } };
      const retry = flow.ask === "postal" ? text.postalRetry : flow.ask === "description" ? pending.text : text.askTypeRetry;
      return { flow, reply: { text: retry, choices: back.choices }, ask: asking ? back : null };
    }

    const type = detectType(message);
    const statement = !isQuestion(message);
    // Asking outright starts a request. "Can you help me with a permit question?"
    // and "My project is over budget" do not.
    const wantsRequest =
      text.starters[0].toLowerCase() === lower.trim() ||
      /\bhelp me (describe|write|draft|put together|start|plan) (my|a|the|our) (project|request|renovation|reno|job|brief|kitchen|bathroom|basement|addition)\b/.test(lower) ||
      /\bdescribe my (project|renovation|reno|job|kitchen|bathroom|basement|addition|space)\b/.test(lower) ||
      /\b(match me|quote me)\b/.test(lower) ||
      (statement && /\b(start|make|write|draft|send|begin) (a|my|the) request\b|\bget matched\b/.test(lower));
    const describesProject = statement && type && /\b(we|i)( would| 'd|'d)? (want|need|like|plan|are planning|am planning|hope) to\b|\blooking to\b|\bthinking (of|about)\b/.test(lower);
    if (wantsRequest || describesProject) {
      // A sentence that already describes the job becomes the start of the description.
      const seed = describesProject && message.length > 30 ? tidy(message) : "";
      return nextStep({ service: type, description: seed });
    }

    // A bare project type ("kitchen") is an opening, not a question.
    if (type && words(message).length <= 1 && statement) {
      return { flow, reply: { text: text.offerRequest(typeLabel(type)), choices: [[text.starters[0], "start"]], links: [[text.openChecklist(shortLabel(type)), links.checklist(type)]] } };
    }

    const found = answer(message);
    // A guide answer brings its own link from the service; any other answer keeps the one found here.
    if (found) return { flow, reply: found, ask: found.sure ? null : { links: found.topic.startsWith("guide:") ? [] : found.links } };
    const said = lower.trim();
    if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(said)) return { flow, reply: { topic: "hello", text: text.hello, choices: text.starters.map((name) => [name, ""]) } };
    if (/^(ok(ay)?[,. ]+)?(thanks|thank you|thx|cheers)\b|^(ok|okay|great|perfect|got it|cool|good)[.! ]*$/.test(said)) return { flow, reply: { topic: "thanks", text: text.welcome } };
    // Anything put as a question, or longer than a word or two, is worth a model's reading.
    const ask = isQuestion(message) || words(message).length >= 3 ? {} : null;
    // The guides give no price for a job: say why, and what does.
    if (/\bhow much\b|\bwhat (does|do|would|will|did|should) .*\bcost\b|\b(cost|price) of\b|\bhow expensive\b|\bgoing rate\b|\baverage (cost|price)\b|\bcheap(er|est)?\b/.test(lower) && isQuestion(message)) {
      return { flow, ask, reply: { topic: "cost", text: text.costAnswer(type ? text.place[type] : text.placeAny), choices: [[text.starters[0], "start"]], links: [[text.readGuide(budgetGuide.title), links.guide(budgetGuide.id)]] } };
    }
    if (type) return { flow, ask, reply: { topic: "offer", text: text.offerRequest(typeLabel(type)), choices: [[text.starters[0], "start"]], links: [[text.openChecklist(shortLabel(type)), links.checklist(type)]] } };
    return { flow, ask, reply: { topic: "none", text: text.noAnswer, links: [[text.contact, links.contact()]] } };
  }

  return { reply, nextStep, answer };
}

/**
 * The conversation as the assistant service takes it: turns by the visitor
 * and the assistant in strict alternation, starting and ending with the
 * visitor, within the service's limits (assistant-worker/src/index.js).
 *
 * `messages` is the panel's list: { from: "you" | "bot", text, said?, local? }.
 * The greeting is not part of the conversation, and neither are the questions
 * of a request and the answers to them (`local`): a postal code or a budget
 * typed for the request form stays in the browser. `said` is the model's own
 * words where the panel added something after them.
 */
export function conversationFor(messages, starters = []) {
  const turns = [];
  const newest = messages.length - 1;
  messages.forEach((message, at) => {
    if (at === 0 || message.local) return;
    // "Help me describe my project" says nothing about the project. It is
    // kept only as the last turn, where it is the request to draft one.
    if (at !== newest && message.from === "you" && starters.includes(message.text)) return;
    const role = message.from === "you" ? "user" : "assistant";
    const content = (message.said || message.text).replace(/\s+/g, " ").trim().slice(0, 780);
    if (!content) return;
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.content = `${last.content} ${content}`.slice(0, 780);
    else turns.push({ role, content });
  });
  let recent = turns.slice(-7);
  while (recent.length && recent[0].role !== "user") recent = recent.slice(1);
  while (recent.length > 1 && recent.reduce((sum, turn) => sum + turn.content.length, 0) > 5600) recent = recent.slice(2);
  return recent;
}

// What a model wrote, as plain text. It is asked for plain text and mostly
// obliges; whatever Markdown slips through is taken out rather than shown.
export const tidyReply = (reply) =>
  reply
    .replace(/\r/g, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[ \t]*[*•]\s+/gm, "- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 1800);

// Text as paragraphs and lists. Lines that start with "- " become a list.
function format(text) {
  const out = [];
  let lines = [];
  let items = [];
  const flush = () => {
    if (lines.length) out.push(`<p>${lines.join("<br>")}</p>`);
    if (items.length) out.push(`<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`);
    lines = [];
    items = [];
  };
  esc(text)
    .split("\n")
    .forEach((raw) => {
      const line = raw.trim();
      if (!line) flush();
      else if (/^-\s+/.test(line)) {
        if (lines.length) flush();
        items.push(line.replace(/^-\s+/, ""));
      } else {
        if (items.length) flush();
        lines.push(line);
      }
    });
  flush();
  return out.join("");
}

class Problem extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/**
 * Adds the assistant to `root`: a launcher button and, once opened, the panel.
 * `onUseDraft(draft)` is called when the visitor accepts a drafted request.
 *
 * `service` is the address of the assistant service. With it, questions go to
 * a language model that reads the guides, and a conversation can be turned
 * into a request. Without it, and whenever the service cannot answer, every
 * reply is put together in the browser.
 */
export function mountAssistant({ root, copy, guides, serviceKeys, parsePostal, links, places, icon, onUseDraft, service = "", reducedMotion = false }) {
  const text = copy.assistant;
  const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links, places });
  const state = { open: false, busy: false, flow: null, messages: [{ from: "bot", text: text.intro, choices: text.starters.map((label) => [label, ""]) }] };
  let timer = 0;
  let call = null; // the request to the service that is under way
  let writing = ""; // the model's reply as far as it has been written
  let quietUntil = 0; // no calls to the service before this time
  let told = false; // the visitor has been told the model is not available
  let kept = 0; // where the log was last scrolled to by the page, not by the visitor
  let gone = false;

  const part = (selector) => root.querySelector(selector);
  const label = (list, value) => list.find(([key]) => key === value)?.[1] || "";

  function Draft(draft, at) {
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
          <button class="btn btn-primary btn-sm" type="button" data-assistant="use" data-at="${at}">${text.useDraft}</button>
          <button class="btn btn-quiet btn-sm" type="button" data-assistant="choice" data-value="restart" data-label="${esc(text.restart)}">${text.restart}</button>
        </div>
      </div>`;
  }

  function Message(message, last, at = state.messages.indexOf(message)) {
    return `
      <div class="assistant-message from-${message.from}">
        <div class="assistant-bubble">${format(message.text)}</div>
        ${message.note ? `<p class="assistant-aside">${esc(message.note)}</p>` : ""}
        ${message.draft ? Draft(message.draft, at) : ""}
        ${message.links?.length ? `<ul class="assistant-links">${message.links.map(([name, href]) => `<li><a class="link" href="${esc(href)}">${esc(name)}</a></li>`).join("")}</ul>` : ""}
        ${last && message.choices?.length ? `<div class="assistant-choices">${message.choices.map(([name, value]) => `<button class="chip" type="button" data-assistant="choice" data-value="${esc(value)}" data-label="${esc(name)}">${esc(name)}</button>`).join("")}</div>` : ""}
      </div>`;
  }

  const Typing = () =>
    `<div class="assistant-message from-bot is-typing"><div class="assistant-bubble"><span class="sr-only">${text.typing}</span><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span></div></div>`;

  // A reply while it is being written. Hidden from screen readers, which are
  // told once that the assistant is writing and then read the finished reply.
  const Writing = () => `<div class="assistant-message from-bot is-writing" aria-hidden="true"><div class="assistant-bubble">${format(writing)}</div></div>`;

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
        <div class="assistant-log" role="log" aria-live="polite" aria-relevant="additions"></div>
        <form class="assistant-form" data-assistant-form>
          <label class="sr-only" for="assistant-input">${text.placeholder}</label>
          <input class="input" id="assistant-input" name="message" autocomplete="off" maxlength="600" placeholder="${text.placeholder}" />
          <button class="btn btn-primary btn-sm" type="submit" aria-label="${text.send}">${icon("send")}</button>
        </form>
      </section>`;
  }

  // Draws the launcher and, when open, the whole panel. Only opening and
  // closing do this. While the panel is open, messages are added to the log
  // one at a time, so a screen reader hears each new one once and what the
  // visitor is typing is never disturbed.
  function draw() {
    root.innerHTML = `
      <button class="assistant-launcher" type="button" data-assistant="toggle" aria-expanded="${state.open}">${icon("chat")}<span>${text.launcher}</span></button>
      ${state.open ? Panel() : ""}`;
    root.classList.toggle("is-open", state.open);
    watchClear();
    const log = part(".assistant-log");
    if (!log) return;
    log.innerHTML = state.messages.map((message, index) => Message(message, index === state.messages.length - 1 && !state.busy)).join("") + (state.busy ? (writing ? Writing() : Typing()) : "");
    reveal();
  }

  // Scrolls to the newest message. One that is taller than the log is shown
  // from its first line, so a long answer is read from the top and not found
  // scrolled to its end.
  function reveal() {
    const log = part(".assistant-log");
    const newest = log?.lastElementChild;
    if (!newest) return;
    const top = newest.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop;
    log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, Math.max(0, top - 12));
    kept = log.scrollTop;
  }

  function add(message) {
    state.messages.push(message);
    const log = part(".assistant-log");
    if (!log) return;
    // A visitor who has scrolled back to read is left where they are, unless they have just spoken.
    const following = message.from === "you" || Math.abs(log.scrollTop - kept) < 4;
    log.querySelectorAll(".assistant-choices, .is-typing, .is-writing").forEach((element) => element.remove());
    log.insertAdjacentHTML("beforeend", Message(message, !state.busy));
    if (following) reveal();
  }

  function wait() {
    state.busy = true;
    writing = "";
    const log = part(".assistant-log");
    if (!log) return;
    log.insertAdjacentHTML("beforeend", Typing());
    log.scrollTop = log.scrollHeight;
    kept = log.scrollTop;
  }

  // Shows the reply as far as it has been written.
  function show(soFar) {
    writing = soFar;
    const log = part(".assistant-log");
    if (!log || !writing) return;
    // Follow the text, unless the visitor has scrolled away to read something.
    const following = Math.abs(log.scrollTop - kept) < 4;
    const bubble = log.querySelector(".is-writing .assistant-bubble");
    if (bubble) bubble.innerHTML = format(writing);
    else {
      log.querySelector(".is-typing")?.remove();
      log.insertAdjacentHTML("beforeend", Writing());
    }
    if (following) reveal();
  }

  function finish(flow, reply) {
    state.flow = flow;
    state.busy = false;
    writing = "";
    // A step of the request, or the request itself: not part of what a model is told later.
    const local = reply.topic !== "model" && Boolean(flow?.ask || reply.draft);
    add({ from: "bot", ...reply, local });
  }

  // ---- the assistant service

  const canCall = () => Boolean(service) && Date.now() >= quietUntil && navigator.onLine !== false;

  // After a failure the service is left alone for a while, and the replies
  // come from the browser: until the minute's limit has passed, or for longer
  // when the day's free allowance is used up.
  function rest(code) {
    quietUntil = Date.now() + (code === "quota" ? 30 * 60000 : code === "rate_limited" ? 60000 : 45000);
  }

  const conversation = () => conversationFor(state.messages, text.starters);

  // Sends `body` to the service. Gives up if no answer has begun within `patience` milliseconds.
  async function send(path, body, patience) {
    const controller = new AbortController();
    call = controller;
    const limit = window.setTimeout(() => controller.abort(), patience);
    try {
      const response = await fetch(`${service}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) {
        const code = await response
          .json()
          .then((data) => data?.error)
          .catch(() => "");
        throw new Problem(code || "unavailable");
      }
      return response;
    } finally {
      window.clearTimeout(limit);
    }
  }

  // Reads the model's reply as it arrives and passes on each piece of text.
  // The stream is the model's own: one "data:" line of JSON per piece.
  async function read(response, onText) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let stall = 0;
    try {
      for (;;) {
        // A reply that stops arriving is given up on.
        window.clearTimeout(stall);
        stall = window.setTimeout(() => call?.abort(), 15000);
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        const events = buffer.split("\n\n");
        buffer = events.pop();
        events.forEach((event) => {
          event.split("\n").forEach((line) => {
            if (!line.startsWith("data:")) return;
            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") return;
            try {
              const parsed = JSON.parse(data);
              const piece = parsed.choices?.[0]?.delta?.content ?? parsed.response ?? "";
              if (typeof piece === "string" && piece) onText(piece);
            } catch {
              // A line that is not JSON carries no text.
            }
          });
        });
      }
    } finally {
      window.clearTimeout(stall);
    }
  }

  // Asks the model. `step` is what the browser would have replied: it is used
  // if the model cannot be reached, and says what follows the model's answer.
  async function answerWithModel(step) {
    let written = "";
    try {
      const response = await send("/chat", { messages: conversation(), ...(state.flow?.service ? { service: state.flow.service } : {}) }, 15000);
      const sources = (response.headers.get("x-assistant-sources") || "").split(",").filter(Boolean);
      try {
        await read(response, (piece) => {
          written += piece;
          show(tidyReply(written));
        });
      } catch (error) {
        // Cut off part-way: what arrived is kept if it reads as an answer, up to its last full sentence.
        const whole = tidyReply(written).match(/^[\s\S]*[.!?](?=\s|$)/)?.[0] || "";
        if (whole.length < 80) throw error;
        written = whole;
      }
      const answer = tidyReply(written);
      if (!answer) throw new Problem("empty");
      if (gone) return;
      told = false;
      const reading = sources
        .map((id) => guides.find((guide) => guide.id === id))
        .filter(Boolean)
        .map((guide) => [text.readGuide(guide.title), links.guide(guide.id)]);
      const { after, choices, links: own = [] } = step.ask;
      const drafted = state.messages.some((message) => message.draft);
      finish(step.flow, {
        topic: "model",
        // `said` is the model's own words: what a later call is told it answered.
        said: answer,
        text: after ? `${answer}\n\n${after}` : answer,
        // A question about TopBuilder links the page about it; any other
        // answer links the guides the service says it rests on.
        links: own.length ? own : reading,
        // In the middle of a request the step's own choices follow, or none:
        // offering to start a request there would make the offer its description.
        choices: after ? choices || [] : drafted ? [] : [[text.starters[0], "start"]],
      });
    } catch (error) {
      if (gone) return;
      rest(error?.code);
      // Said once, so the visitor knows why the answers have changed. It must
      // not claim an answer came from the guides when they had none.
      const quoted = /^(guide|help):/.test(step.reply.topic || "");
      const note = told ? "" : quoted ? text.offline : text.offlineNone;
      told = true;
      finish(step.flow, { ...step.reply, note });
    } finally {
      call = null;
    }
  }

  // What the visitor has already said about the project is read out of the
  // conversation, so the questions that follow are only the ones still open.
  async function draftWithModel(step) {
    let { flow, reply } = step;
    try {
      const response = await send("/draft", { messages: conversation() }, 12000);
      // The answer has to finish arriving, not only begin: a connection that
      // stalls half-way must not leave the panel waiting for good.
      const limit = window.setTimeout(() => call?.abort(), 12000);
      const found = await response.json().finally(() => window.clearTimeout(limit));
      const known = { ...step.flow };
      const noted = [];
      if (!known.service && serviceKeys.includes(found?.service)) {
        known.service = found.service;
        noted.push(copy.services[found.service].toLowerCase());
      }
      const postal = typeof found?.postal === "string" && found.postal ? parsePostal(found.postal) : null;
      if (known.postal === undefined && postal?.fsa) {
        known.postal = postal.value;
        noted.push(text.notedPostal(postal.value));
      }
      const timeline = label(copy.match.timelines, found?.timeline);
      if (!known.timeline && timeline) {
        known.timeline = found.timeline;
        noted.push(text.notedTimeline(timeline));
      }
      const budget = found?.budget ? label(copy.match.budgets, found.budget) : "";
      if (known.budget === undefined && budget) {
        known.budget = found.budget;
        noted.push(text.notedBudget(budget));
      }
      const description = typeof found?.description === "string" ? found.description.replace(/\s+/g, " ").trim().slice(0, 700) : "";
      if ((!known.description || known.description.length < 25) && description.length >= 25) {
        known.description = description;
        noted.push(text.notedDescription);
      }
      if (noted.length) {
        const next = engine.nextStep({ ...known, ask: undefined });
        flow = next.flow;
        // With nothing left to ask, the request itself shows what was understood.
        reply = { ...next.reply, text: next.reply.draft ? text.draftFromTalk : `${text.noted(noted)}\n\n${next.reply.text}` };
      }
    } catch (error) {
      rest(error?.code);
    } finally {
      call = null;
    }
    if (!gone) finish(flow, reply);
  }

  function say(message, choice = "") {
    const said = message.trim();
    if (state.busy || !said) return;
    const idle = !state.flow?.ask || state.flow.ask === "done";
    const step = engine.reply(said, { flow: state.flow, choice });
    // An answer to a step of the request (a postal code, a budget) is for the form only.
    add({ from: "you", text: said, local: !idle && !step.ask });
    const input = part("#assistant-input");
    if (input) {
      input.value = "";
      input.focus({ preventScroll: true });
    }
    wait();
    if (step.ask && canCall()) {
      answerWithModel(step);
      return;
    }
    // A request has just been started: see what the conversation already holds.
    // "Start over" means what it says.
    const starting = idle && step.flow?.ask && step.flow.ask !== "done" && choice !== "restart";
    const spoken = state.messages.filter((item) => item.from === "you" && !text.starters.includes(item.text)).reduce((sum, item) => sum + item.text.length, 0);
    if (starting && spoken >= 60 && canCall()) {
      draftWithModel(step);
      return;
    }
    // A short pause so the reply does not appear before the question has been read.
    timer = window.setTimeout(() => finish(step.flow, step.reply), reducedMotion ? 0 : 550);
  }

  // On a phone-sized screen the open panel covers the page. The page behind
  // it is then put out of reach of the keyboard, a screen reader and the
  // scroll wheel, so that nobody ends up in something they cannot see.
  const narrow = window.matchMedia("(max-width: 680px)");
  function cover() {
    const on = state.open && narrow.matches;
    const page = document.getElementById("app");
    if (page) page.inert = on;
    document.documentElement.classList.toggle("assistant-covers", on);
    part(".assistant-panel")?.setAttribute("aria-modal", String(on));
  }
  narrow.addEventListener("change", cover);

  function open() {
    state.open = true;
    draw();
    cover();
    part("#assistant-input")?.focus({ preventScroll: true });
  }

  function close() {
    state.open = false;
    // The page first, so that the button is measured where it will stay (in a
    // narrow window the page's scroll bar comes back).
    cover();
    draw();
    // Back to what opened it: the button in the corner, or, where it is not
    // shown, the page's own "Ask the assistant". A page with neither (the log-in
    // pages) gets the focus itself. Closed from the keyboard (Esc), the button
    // shows while it has the focus, even over a part it steps aside for; closed
    // with a click or a tap, it steps aside there all the same.
    const shown = (element) => (element?.getClientRects().length ? element : null);
    const opener = shown(part(".assistant-launcher")) || shown(document.querySelector('[data-action="assistant-start"]')) || document.getElementById("main");
    opener?.focus({ preventScroll: true });
    stepAside();
  }

  // The button floats over the page. Some parts of a page must never be under
  // it, and carry data-keep-clear: the home page's first buttons, the labels of
  // its drawing and its row of services, and a 3D tour's viewer. A value names
  // the parts inside to keep clear (the drawing's labels), instead of the whole.
  // While one of them is under the button, or within 8px of it, the button
  // steps aside (.is-aside: it cannot be seen or clicked), and it comes back once
  // that has scrolled on. On a phone the parts of the home page's first screen
  // are stacked close together: there a gap of less than 300px between two of
  // them counts as part of them, so that the button comes back once, after
  // them, not in each gap. It stays in the tab order, and shows while it has
  // the keyboard focus.
  const room = 8;
  let watched = []; // the marked parts on the page
  let covered = false; // a marked part (or a gap between them) is under it
  let watcher = null;
  let queued = 0;
  let keyed = false; // the visitor's last input was a key, not a pointer
  let lastY = window.scrollY; // where the page was when it last scrolled
  let ahead = 0; // how much further the room reaches as the visitor scrolls: below the button (more than 0) or above it (less)
  let scrolling = false; // the visitor scrolls: with the wheel, a swipe or the keys
  let dragging = false; // the visitor holds the page's scroll bar
  let autoscroll = false; // the visitor pressed the middle button, which can start the browser's autoscroll
  let still = 0;

  const markedParts = () => [...document.querySelectorAll("[data-keep-clear]")].flatMap((element) => (element.dataset.keepClear ? [...element.querySelectorAll(element.dataset.keepClear)] : [element]));

  // A part in a dialog that is open over the page (in the browser's top layer)
  // is above the button, which is under the dialog's backdrop: there is nothing
  // to keep clear.
  function overPage(element) {
    const dialog = element.closest("dialog");
    if (!dialog?.open) return false;
    try {
      return dialog.matches(":modal");
    } catch {
      // A browser without :modal: the site opens its dialogs with showModal() where there is one.
      return typeof dialog.showModal === "function";
    }
  }

  // Whether the button has the focus from the keyboard. After a click or a tap
  // it does not, and steps aside all the same, until a key is pressed. (The
  // browser says it with :focus-visible, but not in every case: Firefox does not
  // when a key is pressed afterwards, and older browsers have no :focus-visible.)
  function keyboardFocus(launcher) {
    if (document.activeElement !== launcher) return false;
    if (keyed) return true;
    try {
      return launcher.matches(":focus-visible");
    } catch {
      return false;
    }
  }

  function stepAside() {
    const launcher = part(".assistant-launcher");
    if (!launcher) return;
    launcher.classList.toggle("is-aside", covered && !keyboardFocus(launcher));
  }

  // Whether a marked part is under the button now, with its room (touching
  // counts), in whole pixels: the parts in its column, from the top, with the
  // gaps between them that count as part of them. The button is measured where
  // it is now: on a phone it moves down as the browser's toolbar goes away.
  function measure() {
    covered = false;
    const box = watched.length ? part(".assistant-launcher")?.getBoundingClientRect() : null;
    if (box?.width) {
      const edges = { top: Math.floor(box.top) - room + Math.min(0, ahead), right: Math.ceil(box.right) + room, bottom: Math.ceil(box.bottom) + room + Math.max(0, ahead), left: Math.floor(box.left) - room };
      const stacked = narrow.matches ? 300 : 0;
      const spans = [];
      // (A part no longer on the page, or not shown, has an empty box.)
      watched
        .filter((element) => !overPage(element))
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => (rect.width || rect.height) && rect.right >= edges.left && rect.left <= edges.right)
        .sort((a, b) => a.top - b.top)
        .forEach((rect) => {
          const last = spans[spans.length - 1];
          if (last && rect.top - last.bottom < stacked) last.bottom = Math.max(last.bottom, rect.bottom);
          else spans.push({ top: rect.top, bottom: rect.bottom });
        });
      covered = spans.some((span) => span.bottom >= edges.top && span.top <= edges.bottom);
    }
    stepAside();
  }

  // Measures again as the page scrolls, in time for the frame that shows it,
  // and when a part comes near the button or leaves it otherwise (the page's
  // layout changes), which an observer tells: it looks at the window, less its
  // scroll bars and less what lies beyond the button's room. (On a phone whose
  // toolbar has gone, the window is taller than the page's clientHeight, which
  // stays as it was: cut to the smaller, what it looks at holds the room.)
  function watchClear() {
    window.cancelAnimationFrame(queued);
    queued = 0;
    watcher?.disconnect();
    watcher = null;
    watched = [];
    const box = gone ? null : part(".assistant-launcher")?.getBoundingClientRect();
    if (box?.width) watched = markedParts();
    if (watched.length && typeof IntersectionObserver === "function") {
      const view = document.documentElement;
      const right = Math.min(view.clientWidth, window.innerWidth);
      const bottom = Math.min(view.clientHeight, window.innerHeight);
      const gaps = [Math.floor(box.top) - room, right - Math.ceil(box.right) - room, bottom - Math.ceil(box.bottom) - room, Math.floor(box.left) - room].map((gap) => Math.max(0, gap));
      watcher = new IntersectionObserver(() => measure(), { rootMargin: gaps.map((gap) => `${-gap}px`).join(" ") });
      watched.forEach((element) => watcher.observe(element));
    }
    measure();
  }

  // Again when the window changes size (the button with it), and when the page
  // (or a dialog over it) changes what is marked on it.
  function rewatch() {
    if (!queued) queued = window.requestAnimationFrame(watchClear);
  }
  const pageWatcher = new MutationObserver(() => {
    const marked = markedParts();
    if (marked.length !== watched.length || marked.some((element, index) => element !== watched[index])) rewatch();
  });
  pageWatcher.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("resize", rewatch);
  root.addEventListener("focusin", stepAside);
  root.addEventListener("focusout", stepAside);

  // The browser scrolls the page by itself for the visitor's wheel, swipe, keys,
  // scroll bar and middle-button autoscroll, and can show two frames of it
  // before the page has answered (an instant scroll by a script it shows with
  // the answer). So while the visitor scrolls, the room reaches further on the
  // side the page comes from: by three times the last step, as the steps vary
  // (240px at most). As the scroll slows down (the end of a wheel's notch, an
  // uneven finger) it draws back no faster than the page moves, so that a part
  // it has reached stays in it: the button does not come back and go again.
  // Once the page has been still for a moment, it is measured without that.
  function onScroll() {
    const step = window.scrollY - lastY;
    lastY = window.scrollY;
    if (scrolling || dragging || autoscroll) {
      if (step) {
        const kept = Math.sign(step) === Math.sign(ahead) ? Math.abs(ahead) - Math.abs(step) : 0;
        ahead = Math.sign(step) * Math.max(Math.min(240, 3 * Math.abs(step)), kept);
      }
      settle();
    }
    measure();
  }
  function onScrolling() {
    scrolling = true;
    settle();
  }
  function settle() {
    window.clearTimeout(still);
    still = window.setTimeout(() => {
      scrolling = false;
      if (!ahead) return;
      ahead = 0;
      measure();
    }, 120);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("wheel", onScrolling, { passive: true });
  window.addEventListener("touchmove", onScrolling, { passive: true });

  // The last input, for keyboardFocus. A key pressed while the button has the
  // focus brings it back; a shortcut (with Ctrl, Alt or Cmd) does not, but
  // Option+Tab, with which Safari moves the focus to a button, does. The keys
  // that scroll the page say that the visitor scrolls; so does a press on the
  // page's own scroll bar (beside or below it), until it is let go, and a press
  // of the middle button, whose autoscroll goes on until the next press or Esc.
  const scrollKeys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
  function onKey(event) {
    if (event.key === "Escape") autoscroll = false;
    if (scrollKeys.includes(event.key)) onScrolling();
    if (event.ctrlKey || event.metaKey || (event.altKey && event.key !== "Tab")) return;
    keyed = true;
    if (document.activeElement === part(".assistant-launcher")) stepAside();
  }
  function onPointer(event) {
    keyed = false;
    const view = document.documentElement;
    autoscroll = event.pointerType === "mouse" && event.button === 1;
    if (event.target === view && (event.clientX >= view.clientWidth || event.clientY >= view.clientHeight)) dragging = true;
    if (autoscroll || dragging) settle();
  }
  function onRelease() {
    dragging = false;
  }
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("pointerup", onRelease, true);
  document.addEventListener("pointercancel", onRelease, true);

  // Esc closes the panel wherever the focus is, unless a dialog is open above it.
  function onEscape(event) {
    if (event.key !== "Escape" || !state.open || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    close();
  }
  document.addEventListener("keydown", onEscape);

  root.addEventListener("click", (event) => {
    const control = event.target.closest("[data-assistant]");
    if (!control) {
      // Following a link in a reply closes the panel wherever it would cover
      // what the link leads to: on a phone, and on a tablet, where it lies over half the page.
      if (event.target.closest(".assistant-links a") && window.matchMedia("(max-width: 1000px)").matches) close();
      return;
    }
    const kind = control.dataset.assistant;
    if (kind === "toggle") (state.open ? close : open)();
    else if (kind === "close") close();
    else if (kind === "choice") {
      const underWay = state.flow?.ask && state.flow.ask !== "done";
      if (control.dataset.value === "start") {
        if (!underWay) say(text.starters[0]);
      } else say(control.dataset.label, control.dataset.value);
    } else if (kind === "use") {
      // The request whose button was pressed, not simply the newest one.
      const draft = state.messages[Number(control.dataset.at)]?.draft || [...state.messages].reverse().find((message) => message.draft)?.draft;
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

  draw();
  return {
    open,
    close,
    destroy() {
      gone = true;
      call?.abort();
      window.clearTimeout(timer);
      state.open = false;
      cover();
      narrow.removeEventListener("change", cover);
      document.removeEventListener("keydown", onEscape);
      window.cancelAnimationFrame(queued);
      window.clearTimeout(still);
      watcher?.disconnect();
      pageWatcher.disconnect();
      window.removeEventListener("resize", rewatch);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onScrolling);
      window.removeEventListener("touchmove", onScrolling);
      root.removeEventListener("focusin", stepAside);
      root.removeEventListener("focusout", stepAside);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("pointerup", onRelease, true);
      document.removeEventListener("pointercancel", onRelease, true);
      covered = false;
      watched = [];
      root.innerHTML = "";
      root.classList.remove("is-open");
    },
  };
}
