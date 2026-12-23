import { copy as baseCopy, demoCopy } from "./content.js?v=__BUILD__";
import { MATCH_ID, cityFsas, images, parsePostal, serviceImage, serviceKeys } from "./data.js?v=__BUILD__";
import { guides, guidesUpdated } from "./guides.js?v=__BUILD__";
import { checklists, stageNames } from "./checklists.js?v=__BUILD__";
import { featureArt, finishBoard, finishPalette, houseSection, messageArt, vignette } from "./drawing.js?v=__BUILD__";
import { clockOffsetFrom, isDocumentId, jobStage, listTime, metaDescription, onPublicProfile, otherSide, publishedEarly, publishFields, reviewDeadline, reviewDocument, reviewId, reviewTextProblem, roleIn, summarize, toMillis, validateReview, visibleCount } from "./reviews.js?v=__BUILD__";

// The demo version (served from /demo/) uses made-up contractors and an
// in-memory backend. The public site has neither.
const DEMO = document.documentElement.dataset.mode === "demo";
const ASSETS = new URL("./assets/", import.meta.url).href;

function merge(base, extra) {
  const out = { ...base };
  Object.entries(extra).forEach(([key, value]) => {
    const both = value && typeof value === "object" && !Array.isArray(value) && base[key] && typeof base[key] === "object" && !Array.isArray(base[key]);
    out[key] = both ? merge(base[key], value) : value;
  });
  return out;
}

const copy = DEMO ? merge(baseCopy, demoCopy) : baseCopy;
const demoData = DEMO ? await import("./demo-data.js?v=__BUILD__") : null;
const contractors = demoData ? demoData.contractors : [];

const SAVED_KEY = DEMO ? "topbuilder:demo:saved" : "topbuilder:saved";
const CHECKS_KEY = DEMO ? "topbuilder:demo:checks" : "topbuilder:checks";
// The checklist last opened or ticked in on this device.
const LIST_KEY = DEMO ? "topbuilder:demo:checklist" : "topbuilder:checklist";

const app = document.querySelector("#app");
const toastRoot = ensureRoot("toast-root", { role: "status", "aria-live": "polite" });
const modalRoot = ensureRoot("modal-root");

const state = {
  route: "home",
  param: "",
  menuOpen: false,
  passwordVisible: false,
  firebaseStatus: "loading",
  authReady: false,
  authUser: null,
  userProfile: null,
  saved: new Set(readStored(SAVED_KEY).filter((id) => contractorById(id))),
  inquiries: [],
  inquiriesStatus: "idle",
  accountTab: contractors.length ? "saved" : "messages",
  profileTab: "projects",
  guideCategory: "",
  guideQuery: "",
  helpQuery: "",
  checkService: serviceKeys[0],
  checks: new Set(readStored(CHECKS_KEY)),
  // The checklist the visitor is working on ("" until there is one), see currentList().
  currentList: "",
  // After a contact message is sent: { email }, shown as a confirmation page.
  contactDone: null,
  match: newMatch(),
  dir: { service: "", city: "", rating: 0, sort: "match", postal: "", postalError: "" },
  // Demo only: finished projects of the signed-in homeowner and their two-way
  // reviews, the review being written, and the one that was just published.
  finished: demoData ? demoData.demoProjects.map((item) => ({ ...item })) : [],
  reviewDraft: null,
  revealed: "",
  // Public site: the contractor profile last opened, see loadLiveProfile().
  liveProfile: null,
  // Public site: Account → Reviews, see loadLiveReviews().
  live: newLive(),
};

function newMatch(service = "") {
  return { step: 1, service, postal: "", timeline: "", description: "", budget: "", name: "", email: "", phone: "", errors: {}, sending: false, done: null };
}

// The signed-in user's finished jobs, each with { job, role, own, other }, and
// the review being written ({ jobId, rating, scores, text, errors } or null).
function newLive(status = "idle") {
  return { status, isContractor: false, items: [], draft: null };
}

// ---------------------------------------------------------------------------
// Backend (Firebase on the public site, an in-memory stand-in on the demo).
// Loaded lazily so the site renders even if the Firebase SDK is unreachable.
// ---------------------------------------------------------------------------

let fb = null;
const firebasePromise = import(DEMO ? "./demo-backend.js?v=__BUILD__" : "./firebase.js?v=__BUILD__")
  .then((module) => {
    fb = module.firebaseReady ? module : null;
    return fb;
  })
  .catch((error) => {
    console.error("Backend failed to load", error);
    return null;
  });

class AppError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function requireFirebase() {
  const firebase = fb || (await firebasePromise);
  if (!firebase) throw new AppError("app/unavailable");
  return firebase;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ensureRoot(id, attrs = {}) {
  let node = document.getElementById(id);
  if (!node) {
    node = document.createElement("div");
    node.id = id;
    document.body.append(node);
  }
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  return node;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function readStored(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeStored(key, values) {
  try {
    if (values.length) localStorage.setItem(key, JSON.stringify(values));
    else localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode); the page still works for this visit.
  }
}

const monthFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "long" });
const dayFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric" });

function formatDate(value, format = dayFormat) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(`${value.length === 7 ? `${value}-15` : value}T12:00:00`) : value;
  return Number.isNaN(date.getTime()) ? "" : format.format(date);
}

// "" for anything but the site's own keys. A job's service is typed by staff
// in the console and copied into its reviews, so it can be any text, even
// "constructor", which every object has.
const serviceLabel = (key) => (serviceKeys.includes(key) ? copy.services[key] : "");
const serviceShort = (key) => (serviceKeys.includes(key) ? copy.serviceShort[key] : "");

function contractorById(id) {
  return contractors.find((item) => item.id === id) || null;
}

function guideById(id) {
  return guides.find((item) => item.id === id) || null;
}

function icon(name) {
  const paths = {
    search: "<circle cx='11' cy='11' r='7'/><path d='m20 20-4.2-4.2'/>",
    user: "<circle cx='12' cy='8' r='4'/><path d='M4 21a8 8 0 0 1 16 0'/>",
    menu: "<path d='M4 7h16'/><path d='M4 12h16'/><path d='M4 17h16'/>",
    close: "<path d='M6 6l12 12'/><path d='M18 6 6 18'/>",
    check: "<path d='m5 12.5 4.5 4.5L19 7.5'/>",
    plus: "<path d='M12 5v14'/><path d='M5 12h14'/>",
    chevron: "<path d='m9 6 6 6-6 6'/>",
    back: "<path d='m15 6-6 6 6 6'/>",
    eye: "<path d='M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z'/><circle cx='12' cy='12' r='3'/>",
    star: "<path d='m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z'/>",
    heart: "<path d='M20.8 5.6a5.1 5.1 0 0 0-7.2 0L12 7.2l-1.6-1.6a5.1 5.1 0 1 0-7.2 7.2L12 21l8.8-8.2a5.1 5.1 0 0 0 0-7.2Z'/>",
    mail: "<rect x='3' y='5' width='18' height='14' rx='2'/><path d='m3 7 9 6 9-6'/>",
    pin: "<path d='M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z'/><circle cx='12' cy='9' r='2.5'/>",
    clock: "<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/>",
    print: "<path d='M7 9V4h10v5'/><rect x='4' y='9' width='16' height='8' rx='1.5'/><path d='M7 14h10v6H7z'/>",
    shield: "<path d='M12 3 5 6v5c0 4.6 2.9 8.3 7 10 4.1-1.7 7-5.4 7-10V6l-7-3Z'/><path d='m9 12 2 2 4-4'/>",
    people: "<circle cx='9' cy='8' r='3.2'/><path d='M3 20a6 6 0 0 1 12 0'/><path d='M16 5.2a3.2 3.2 0 0 1 0 5.6'/><path d='M17.5 14.4A6 6 0 0 1 21 20'/>",
    calendar: "<rect x='4' y='5' width='16' height='15' rx='2'/><path d='M4 10h16'/><path d='M8 3v4'/><path d='M16 3v4'/>",
    info: "<circle cx='12' cy='12' r='9'/><path d='M12 11v5'/><path d='M12 8h.01'/>",
    cube: "<path d='m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z'/><path d='m4 7.5 8 4.5 8-4.5'/><path d='M12 12v9'/>",
    reply: "<path d='M9 7 4 12l5 5'/><path d='M4 12h9a7 7 0 0 1 7 7'/>",
    hidden: "<path d='M3 3l18 18'/><path d='M10.6 6.2A9.7 9.7 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.1 3.8'/><path d='M6.6 6.7C3.6 8.6 2 12 2 12s3.5 6 10 6c1.6 0 3-.4 4.3-.9'/><path d='M9.9 9.9a3 3 0 0 0 4.2 4.2'/>",
    chat: "<path d='M4 5h16v11H9l-5 4V5Z'/><path d='M8 9h8'/><path d='M8 12.5h5'/>",
    send: "<path d='M4 12 20 4l-6 16-3-7-7-1Z'/>",
  };
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[name] || ""}</svg>`;
}

function picture(key, { alt, className = "", sizes = "100vw", eager = false } = {}) {
  const image = images[key] || images.hero;
  const src = (width) => `${ASSETS}${image.base}-${width}.webp`;
  const srcset = image.widths.map((width) => `${src(width)} ${width}w`).join(", ");
  const loading = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  return `<img${className ? ` class="${className}"` : ""} src="${src(image.widths[0])}" srcset="${srcset}" sizes="${sizes}" width="${image.w}" height="${image.h}" alt="${esc(alt ?? image.alt)}" ${loading} decoding="async" />`;
}

// Several pages share each photo. Showing a different part of it on each page
// (focus point x, y in percent, and zoom) keeps them from looking identical.
const framings = [[50, 50, 1], [0, 45, 1.45], [100, 40, 1.45], [50, 100, 1.3], [18, 92, 1.5], [82, 8, 1.5], [0, 0, 1.25], [100, 100, 1.25]];

function framedPicture(key, index, options = {}) {
  const [x, y, zoom] = framings[Math.max(0, index) % framings.length];
  return `<span class="framed" style="--x:${x}%;--y:${y}%;--zoom:${zoom}">${picture(key, { alt: "", ...options })}</span>`;
}

function displayName(user) {
  return state.userProfile?.name || user?.displayName || user?.email?.split("@")[0] || copy.account.noName;
}

function providerLabel(user) {
  const provider = user?.providerData?.[0]?.providerId || "password";
  if (provider.includes("google")) return "Google";
  if (provider.includes("password")) return "Email";
  return provider;
}

function needsEmailVerification(user) {
  return Boolean(user && !user.emailVerified && user.providerData?.some((item) => item.providerId === "password"));
}

function isInAppBrowser() {
  return /MicroMessenger|WeChat|FBAN|FBAV|Instagram|Line\/|Weibo|QQ\/|; wv\)/i.test(navigator.userAgent || "");
}

function authErrorMessage(error) {
  if (error?.code === "app/unavailable") return copy.auth.unavailable;
  const message = copy.authErrors[error?.code];
  if (!message) console.error(error);
  return message || copy.errors.generic;
}

function toast(message) {
  window.clearTimeout(toast.timer);
  toastRoot.textContent = "";
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  toastRoot.append(node);
  toast.timer = window.setTimeout(() => {
    toastRoot.textContent = "";
  }, 5000);
}

// On the demo nothing leaves the browser; say so whenever something is "sent".
const sentMessage = (message) => (DEMO ? `${message} Demo: nothing was actually sent.` : message);

function setBusy(button, busy, label = copy.auth.working) {
  if (!button) return;
  if (busy) {
    button.dataset.idleHtml = button.innerHTML;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = label;
  } else {
    button.disabled = false;
    button.removeAttribute("aria-busy");
    if (button.dataset.idleHtml) button.innerHTML = button.dataset.idleHtml;
  }
}

function fieldError(id, message) {
  return message ? `<p class="field-error" id="${id}">${icon("info")}<span>${esc(message)}</span></p>` : "";
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

// Old addresses keep working.
const aliases = {
  main: "home",
  community: "guides",
  article: "guide",
  join: "pros",
  team: "about",
  verification: "review",
  "case-studies": "help",
  "contractor-qa": "help",
};
if (!DEMO) aliases.search = "match";

// `stable` routes keep the same page when only the part after the slash changes.
const routes = {
  home: { view: HomePage },
  match: { view: MatchPage, stable: true, title: () => copy.match.title, description: () => copy.match.lead },
  // `keep`: moving between sections of this page must not redraw it (a 3D tour may be running).
  how: { view: HowPage, stable: true, keep: true, title: () => copy.how.title, description: () => copy.how.lead },
  guides: { view: GuidesPage, stable: true, title: () => copy.guides.title, description: () => copy.guides.lead },
  guide: { view: GuidePage, title: () => guideById(state.param)?.title, description: () => guideById(state.param)?.summary },
  checklists: { view: ChecklistsPage, stable: true, title: () => copy.checklists.title, description: () => copy.checklists.lead },
  help: { view: HelpPage, title: () => copy.help.title, description: () => copy.help.lead },
  pros: { view: ProsPage, title: () => copy.pros.title, description: () => copy.pros.lead },
  about: { view: AboutPage, title: () => copy.about.title, description: () => copy.about.lead },
  review: { view: ReviewPage, title: () => copy.review.title, description: () => copy.review.lead },
  contact: { view: ContactPage, title: () => (state.contactDone ? copy.contact.doneTitle : copy.contact.title), description: () => copy.contact.lead },
  privacy: { view: () => LegalPage("privacy"), title: () => copy.legal.privacy.title, description: () => copy.legal.privacy.lead },
  terms: { view: () => LegalPage("terms"), title: () => copy.legal.terms.title, description: () => copy.legal.terms.lead },
  login: { view: AuthPage, chrome: false, title: () => copy.auth.login },
  register: { view: AuthPage, chrome: false, title: () => copy.auth.register },
  account: { view: AccountPage, title: () => copy.nav.account },
  notfound: { view: NotFoundPage, title: () => copy.notFound.title },
};
if (DEMO) {
  routes.search = { view: DirectoryPage, stable: true, title: () => copy.directory.title, description: () => copy.directory.lead };
  routes.profile = { view: ProfilePage, title: () => contractorById(state.param)?.name, description: () => contractorById(state.param)?.tagline };
} else {
  routes.profile = { view: LiveProfilePage, title: () => state.liveProfile?.contractor?.name, description: liveProfileDescription };
}

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [first = "", second = ""] = raw.split("/");
  let param = second;
  try {
    param = decodeURIComponent(second);
  } catch {
    // Keep the raw value.
  }
  const route = first || "home";
  if (Object.prototype.hasOwnProperty.call(aliases, route)) {
    const target = aliases[route];
    history.replaceState(null, "", hrefFor(target, param));
    return { route: target, param };
  }
  return { route, param };
}

function hrefFor(route, param = "") {
  return param ? `#${route}/${encodeURIComponent(param)}` : `#${route}`;
}

// Link clicks start at the top of the new page; Back/Forward return to where
// the visitor was on that page.
const scrollMemory = new Map();
let renderedHash = window.location.hash;
let linkNavigation = false;
let trackScroll = true;

function jumpTo(top) {
  window.scrollTo({ top, left: 0, behavior: "instant" });
}

function navigate(route, param = "") {
  const target = hrefFor(route, param);
  if (window.location.hash === target) {
    applyRoute({ fromLink: true });
  } else {
    linkNavigation = true;
    window.location.hash = target;
  }
}

function replaceRoute(route, param = "") {
  history.replaceState(null, "", hrefFor(route, param));
  state.route = route;
  state.param = param;
}

function applyRoute({ fromLink = false } = {}) {
  const previous = `${state.route}/${state.param}`;
  const { route, param } = parseHash();
  const service = serviceKeys.includes(param) ? param : "";
  state.route = route;
  state.param = param;
  state.menuOpen = false;
  // Following a link to the form after sending a request starts a new one;
  // Back and Forward still return to the confirmation.
  if (route === "match" && state.match.done && fromLink) state.match = newMatch();
  // The project type in the address is taken from a link or on arrival. On
  // Back and Forward the form keeps whatever the visitor has chosen since.
  if (route === "match" && service && !state.match.done && (fromLink || lastViewKey === null || !state.match.service)) {
    if (state.match.service !== service) state.match.errors = {};
    state.match.service = service;
  } else if (route === "match" && service && !state.match.done && service !== state.match.service) {
    // The address names another type than the form holds: make it tell the truth.
    replaceRoute("match", state.match.service);
  }
  if (route === "guides") state.guideCategory = service;
  if (route === "checklists") {
    // An address that names no list shows the one the visitor is working on,
    // and is made to say so. Their ticks are on that list, not on the first one.
    state.checkService = service || state.currentList || serviceKeys[0];
    if (!service) replaceRoute("checklists", state.checkService);
    setCurrentList(state.checkService);
  }
  // Following a link to the form after sending a message starts a new one;
  // Back and Forward still return to the confirmation.
  if (route === "contact" && state.contactDone && fromLink) state.contactDone = null;
  // A list of requests that failed to load is fetched again on the next visit,
  // and the reviews on every visit (see reloadLiveReviews).
  if (route === "account" && state.inquiriesStatus === "error") state.inquiriesStatus = "idle";
  if (route === "account") reloadLiveReviews();
  if (route === "search") state.dir.service = service;
  if (route === "profile" && previous !== `${route}/${param}`) state.profileTab = "projects";
  // A contractor's public profile is fetched when it is opened, again on the
  // next visit if it could not be loaded, and again when it is more than a
  // minute old (kept on screen meanwhile), so reviews published since appear.
  // An id Firestore cannot hold (a mangled link) is not read: it is not found
  // (see resolveRedirects).
  const live = state.liveProfile;
  if (route === "profile" && !DEMO && isDocumentId(param)) {
    if (live?.uid !== param || live.status === "error" || live.reviewsError) loadLiveProfile(param);
    else if (live.status === "ready" && profileLoad === live && Date.now() - live.loadedAt > PROFILE_FRESH_MS) loadLiveProfile(param, { keep: true });
  }
  // A dialog belongs to the page it was opened on.
  if (previous !== `${route}/${param}`) closeDialog(modalRoot.querySelector("dialog"));
  if (route !== "login" && route !== "register") state.passwordVisible = false;
  render();
}

function onHashChange() {
  const fromLink = linkNavigation;
  linkNavigation = false;
  applyRoute({ fromLink });
  if (!fromLink) jumpTo(scrollMemory.get(window.location.hash) ?? 0);
  trackScroll = true;
}

function resolveRedirects() {
  const { route, param } = state;
  if (route === "profile" && !param) replaceRoute(DEMO ? "search" : "match");
  else if (route === "guide" && !param) replaceRoute("guides");
  else if (route === "profile" && DEMO && !contractorById(param)) state.route = "notfound";
  else if (route === "profile" && !DEMO && (!isDocumentId(param) || (state.liveProfile?.uid === param && state.liveProfile.status === "missing"))) state.route = "notfound";
  else if (route === "guide" && !guideById(param)) state.route = "notfound";
  else if (!Object.prototype.hasOwnProperty.call(routes, route)) state.route = "notfound";

  if (state.route === "account" && state.authReady && !state.authUser) replaceRoute("login");
  if ((state.route === "login" || state.route === "register") && state.authUser) replaceRoute("account");
}

function updateMeta(definition) {
  const title = definition.title?.();
  document.title = title ? `${title} | ${DEMO ? "TopBuilder demo" : "TopBuilder"}` : copy.meta.title;
  const description = definition.description?.() || copy.meta.description;
  document.querySelector('meta[name="description"]')?.setAttribute("content", description);
}

// ---------------------------------------------------------------------------
// Rendering (keeps typed values, focus and open answers when a page re-renders)
// ---------------------------------------------------------------------------

let lastViewKey = null;
// The project type currently highlighted on the home page (see highlightZone).
let activeZone = "";
const focusAttributes = [
  "data-action",
  "data-save",
  "data-contact",
  "data-profile-tab",
  "data-account-tab",
  "data-preview",
  "data-check",
  "data-review-start",
  "data-tour-open",
];

// True for HTML links and for links inside an SVG (the rooms of the house
// drawing), which report their tag name in lower case.
const isLink = (element) => element.tagName.toLowerCase() === "a";

function focusSelector(element) {
  const form = element.closest("form[data-form]");
  if (element.name && form) {
    const base = `form[data-form="${form.dataset.form}"] [name="${element.name}"]`;
    return element.type === "radio" ? `${base}[value="${CSS.escape(element.value)}"]` : base;
  }
  if (element.id) return `#${CSS.escape(element.id)}`;
  const attribute = focusAttributes.find((name) => element.hasAttribute(name));
  if (attribute) return `${element.tagName.toLowerCase()}[${attribute}="${CSS.escape(element.getAttribute(attribute))}"]`;
  if (isLink(element) && element.getAttribute("href")) return `a[href="${CSS.escape(element.getAttribute("href"))}"]`;
  return null;
}

function isDirty(field) {
  if (field.type === "checkbox" || field.type === "radio") return field.checked !== field.defaultChecked;
  if (field.tagName === "SELECT") return [...field.options].some((option) => option.selected !== option.defaultSelected);
  return field.value !== field.defaultValue;
}

function captureUi() {
  const fields = [];
  app.querySelectorAll("form[data-form] [name]").forEach((field) => {
    if (field.type === "radio" || !isDirty(field)) return;
    const form = field.closest("form[data-form]").dataset.form;
    fields.push({ form, name: field.name, value: field.value, checked: field.checked });
  });
  const active = document.activeElement;
  let focus = null;
  if (active && active !== document.body && app.contains(active)) {
    focus = { selector: focusSelector(active), start: active.selectionStart ?? null, end: active.selectionEnd ?? null };
  }
  const openDetails = [...app.querySelectorAll("details")].map((item) => item.open);
  return { fields, focus, openDetails };
}

function restoreUi({ fields, focus, openDetails }) {
  fields.forEach(({ form, name, value, checked }) => {
    const field = app.querySelector(`form[data-form="${form}"] [name="${name}"]`);
    if (!field) return;
    if (field.type === "checkbox") field.checked = checked;
    else field.value = value;
  });
  const details = app.querySelectorAll("details");
  if (details.length === openDetails.length) details.forEach((item, index) => (item.open = openDetails[index]));
  if (!focus) return;
  const target = focus.selector ? app.querySelector(focus.selector) : null;
  if (!target) {
    // The focused control is gone; keep keyboard focus inside the page.
    document.getElementById("main")?.focus({ preventScroll: true });
    return;
  }
  target.focus({ preventScroll: true });
  if (focus.start !== null && typeof target.setSelectionRange === "function") {
    try {
      target.setSelectionRange(focus.start, focus.end);
    } catch {
      // Some input types (email) do not support selection ranges.
    }
  }
}

function render() {
  resolveRedirects();
  const definition = routes[state.route];
  const viewKey = definition.stable ? state.route : `${state.route}/${state.param}`;
  const sameView = viewKey === lastViewKey;
  if (sameView && definition.keep) {
    // Same page, different section: leave the page as it is and move to the section.
    updateMeta(definition);
    renderHeader();
    renderedHash = window.location.hash;
    afterRender();
    return;
  }
  const snapshot = sameView ? captureUi() : null;

  disposeTours(app);
  const page = definition.view();
  app.innerHTML = definition.chrome === false ? page : `${SkipLink()}<div id="site-header">${Header()}</div>${page}${Footer()}`;
  updateMeta(definition);

  if (snapshot) {
    restoreUi(snapshot);
  } else if (lastViewKey !== null) {
    jumpTo(0);
    document.getElementById("main")?.focus({ preventScroll: true });
  }
  lastViewKey = viewKey;
  renderedHash = window.location.hash;
  afterRender();
}

// Redraws only the header (menu toggle, log-in state) so the page below is untouched.
function renderHeader() {
  const holder = document.getElementById("site-header");
  if (!holder) return;
  const hadFocus = holder.contains(document.activeElement) ? focusSelector(document.activeElement) : null;
  holder.innerHTML = Header();
  if (hadFocus) holder.querySelector(hadFocus)?.focus({ preventScroll: true });
}

function afterRender() {
  activeZone = "";
  if (state.route === "how" && state.param) scrollToId(`how-${state.param}`);
  if (state.route === "account" && state.accountTab === "messages" && state.authUser && state.inquiriesStatus === "idle") {
    loadInquiries();
  }
  if (!DEMO && state.route === "account" && state.accountTab === "reviews" && state.authUser && state.live.status === "idle") {
    loadLiveReviews();
  }
  syncReviewUpdates();
  updateReading();
}

// ---------------------------------------------------------------------------
// Shared components
// ---------------------------------------------------------------------------

function SkipLink() {
  return `<a class="skip-link" href="#main" data-action="skip">${copy.skipToContent}</a>`;
}

function Logo() {
  return `<a class="logo" href="#home" aria-label="TopBuilder home"><img src="${ASSETS}logo.png" width="165" height="40" alt="${copy.brand}" /></a>`;
}

function navLinks() {
  const links = [
    ["how", copy.nav.how],
    ["guides", copy.nav.guides],
    ["checklists", copy.nav.checklists],
    ["pros", copy.nav.pros],
  ];
  if (DEMO) links.unshift(["search", copy.nav.directory]);
  return links;
}

function isCurrent(route) {
  if (route === "search") return state.route === "search" || state.route === "profile";
  if (route === "guides") return state.route === "guides" || state.route === "guide";
  return state.route === route;
}

function Header() {
  const accountRoute = state.authUser ? "account" : "login";
  const accountLabel = state.authUser ? copy.nav.account : copy.nav.login;
  const links = navLinks()
    .map(([route, label]) => `<a href="#${route}"${isCurrent(route) ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("");
  return `
    <header class="site-header">
      <div class="container nav">
        ${Logo()}
        <nav class="nav-links" aria-label="${copy.nav.primary}">${links}</nav>
        <div class="nav-actions">
          <a class="nav-account" href="#${accountRoute}"${isCurrent(accountRoute) ? ' aria-current="page"' : ""}>${icon("user")}<span>${accountLabel}</span></a>
          <a class="btn btn-primary btn-sm nav-cta" href="#match">${copy.nav.match}</a>
          <button class="icon-btn menu-toggle" type="button" data-action="toggle-menu" aria-expanded="${state.menuOpen}" aria-controls="mobile-menu" aria-label="${state.menuOpen ? copy.nav.close : copy.nav.menu}">${icon(state.menuOpen ? "close" : "menu")}</button>
        </div>
      </div>
      ${
        state.menuOpen
          ? `<nav class="mobile-menu" id="mobile-menu" aria-label="${copy.nav.primary}">
              <div class="container">
                ${links}
                <a href="#${accountRoute}">${accountLabel}</a>
                <a class="btn btn-primary" href="#match">${copy.nav.match}</a>
              </div>
            </nav>`
          : ""
      }
    </header>
  `;
}

function Footer() {
  const groups = copy.footer.groups
    .map(
      ([title, links]) => `
        <div class="footer-group">
          <h2>${title}</h2>
          <ul>${links.map(([label, route]) => `<li><a href="#${route}">${label}</a></li>`).join("")}</ul>
        </div>`,
    )
    .join("");
  return `
    <footer class="site-footer">
      <div class="container footer-grid">
        <div class="footer-brand">${Logo()}<p>${copy.footer.blurb}</p></div>
        ${groups}
      </div>
      <div class="container footer-legal"><p>© ${new Date().getFullYear()} TopBuilder. ${copy.footer.rights}</p></div>
    </footer>
  `;
}

function PageHead(title, lead, extra = "") {
  return `<header class="page-head"><h1>${esc(title)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ""}${extra}</header>`;
}

function Faq(keys) {
  return `<div class="faq">${keys
    .map((key) => {
      const [question, answer] = copy.help.items[key];
      return `<details class="faq-item"><summary><span>${esc(question)}</span>${icon("plus")}</summary><p>${esc(answer)}</p></details>`;
    })
    .join("")}</div>`;
}

// `level` is the heading level of each step: 3 under a section heading, 2
// when the list sits directly under the page title.
function Steps(items, level = 3) {
  return `<ol class="steps">${items.map(([title, body]) => `<li><h${level} class="step-title">${esc(title)}</h${level}><p>${esc(body)}</p></li>`).join("")}</ol>`;
}

function GuideRow(guide, { showCategory = false } = {}) {
  return `
    <li class="guide-row">
      <a href="${hrefFor("guide", guide.id)}">
        <span class="guide-row-title">${esc(guide.title)}</span>
        <span class="guide-row-summary">${esc(guide.summary)}</span>
        ${showCategory ? `<span class="tag">${serviceShort(guide.category)}</span>` : ""}
      </a>
    </li>`;
}

function Rating(contractor) {
  return `<p class="rating">${icon("star")}<b>${contractor.rating.toFixed(1)}</b><span>${copy.directory.reviews(contractor.reviewCount)}</span></p>`;
}

function Stars(count) {
  return `<span class="stars" role="img" aria-label="${count} out of 5 stars">${Array.from({ length: 5 }, (_, index) => `<span class="${index < count ? "on" : ""}">${icon("star")}</span>`).join("")}</span>`;
}

function SaveButton(contractor, withLabel = false) {
  const saved = state.saved.has(contractor.id);
  const label = saved ? copy.directory.saved : copy.directory.save;
  return withLabel
    ? `<button class="btn btn-secondary save-button${saved ? " is-saved" : ""}" type="button" data-save="${contractor.id}" aria-pressed="${saved}">${icon("heart")}<span>${label}</span></button>`
    : `<button class="icon-btn save-button${saved ? " is-saved" : ""}" type="button" data-save="${contractor.id}" aria-pressed="${saved}" aria-label="${label}: ${esc(contractor.name)}" title="${label}">${icon("heart")}</button>`;
}

function monogram(contractor) {
  const letters = contractor.name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("");
  return `<span class="monogram tone-${contractor.tone}" aria-hidden="true">${letters}</span>`;
}

function ContractorCard(contractor) {
  const href = hrefFor("profile", contractor.id);
  return `
    <article class="contractor-card">
      ${monogram(contractor)}
      <div class="contractor-main">
        <h2 class="contractor-name"><a href="${href}">${esc(contractor.name)}</a></h2>
        <p class="contractor-tagline">${esc(contractor.tagline)}</p>
        <div class="contractor-meta">${Rating(contractor)}<p class="place">${icon("pin")}<span>${esc(contractor.city)}</span></p></div>
        <ul class="tags">${contractor.tags.map((tag) => `<li>${esc(tag)}</li>`).join("")}</ul>
      </div>
      <div class="contractor-actions">
        <a class="btn btn-primary btn-sm" href="${href}" aria-label="${copy.directory.view}: ${esc(contractor.name)}">${copy.directory.view}</a>
        <button class="btn btn-secondary btn-sm" type="button" data-contact="${contractor.id}">${copy.directory.contact}</button>
        ${SaveButton(contractor)}
      </div>
    </article>
  `;
}

// `about` adds a link to the contractor (home page); `replyFrom` shows the
// contractor's public reply under the review (profile page). An empty `area`
// is left out (reviews on the public site have none), and so is a service the
// site does not know (a public review copies its job's, as staff typed it).
function ReviewCard(review, { about = null, replyFrom = "" } = {}) {
  const service = serviceLabel(review.service);
  return `
    <article class="review">
      ${Stars(review.rating)}
      <p class="review-text">${esc(review.text)}</p>
      <p class="review-by"><b>${esc(review.name)}</b>${review.area ? `<span>${esc(review.area)}</span>` : ""}${service ? `<span>${service}</span>` : ""}<span>${formatDate(review.date, monthFormat)}</span></p>
      ${about ? `<p class="review-for">About <a href="${hrefFor("profile", about.id)}">${esc(about.name)}</a></p>` : ""}
      ${review.reply && replyFrom ? ReplyBlock(replyFrom, review.reply) : ""}
    </article>`;
}

function ReplyBlock(name, text) {
  return `<div class="review-reply"><p class="review-reply-by">${icon("reply")}<span>${esc(copy.reviews.replyFrom(name))}</span></p><p>${esc(text)}</p></div>`;
}

// Average scores as labelled bars (profile, client rating).
function ScoreList(labels, scores) {
  return `<dl class="score-list">${labels
    .map((label, index) => `<div><dt>${label}</dt><dd><span class="score-bar" aria-hidden="true"><span style="width:${(scores[index] / 5) * 100}%"></span></span><b>${scores[index].toFixed(1)}</b><span class="sr-only"> ${copy.reviews.outOfFive("")}</span></dd></div>`)
    .join("")}</dl>`;
}

// One review's scores as a compact row.
function ScoreChips(labels, scores) {
  return `<ul class="score-chips">${labels.map((label, index) => `<li>${label} <b>${scores[index]}</b></li>`).join("")}</ul>`;
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

let heroDrawn = false;

function HomePage() {
  const zoneRoute = DEMO ? "search" : "match";
  const animate = !heroDrawn;
  heroDrawn = true;
  const featured = guideById("contractor-estimates");
  const more = ["whole-home-budget", "permit-timeline", "bathroom-waterproofing", "basement-moisture"].map(guideById);
  return `
    <main id="main" tabindex="-1">
      <section class="hero">
        <div class="container hero-grid">
          <div class="hero-copy">
            <h1 class="display">${copy.home.title}</h1>
            <p class="lead">${copy.home.lead}</p>
            <div class="actions" data-keep-clear>
              <a class="btn btn-primary" href="#${DEMO ? "search" : "match"}">${copy.home.primary}</a>
              <a class="btn btn-secondary" href="#guides">${copy.home.secondary}</a>
            </div>
          </div>
          <figure class="hero-figure${animate ? " is-drawing" : ""}" data-keep-clear=".zone-tag">
            <div class="sheet-frame">${houseSection((service) => hrefFor(zoneRoute, service), serviceLabel)}</div>
            <figcaption>${copy.home.drawingCaption}</figcaption>
          </figure>
        </div>
        <nav class="container schedule" data-keep-clear aria-label="${copy.home.drawingList}">
          ${serviceKeys
            .map((key) => `<a href="${hrefFor(zoneRoute, key)}" data-zone="${key}"><b>${serviceLabel(key)}</b><span>${copy.serviceBlurb[key]}</span></a>`)
            .join("")}
        </nav>
      </section>

      ${DEMO ? FeaturedContractors() : ""}

      <section class="section">
        <div class="container">
          <div class="section-head">
            <h2>${copy.home.stepsTitle}</h2>
            <a class="btn btn-secondary" href="#how">${copy.home.stepsMore}</a>
          </div>
          ${Steps(copy.home.steps)}
          <h2 class="features-title">${copy.home.featuresTitle}</h2>
          <ul class="feature-row">
            ${copy.home.features
              .map(([kind, title, text]) => {
                const [label, section] = copy.home.featuresLink[kind];
                const [standing, standingLabel] = copy.home.featureStatus[kind];
                const status = DEMO ? "" : `<p class="feature-status is-${standing}">${esc(standingLabel)}</p>`;
                const open = kind === "assistant" ? `<button class="btn btn-secondary btn-sm" type="button" data-action="assistant-start">${icon("chat")}${copy.assistant.launcher}</button>` : "";
                return `<li>${featureArt(kind)}<h3>${esc(title)}</h3>${status}<p>${esc(text)}</p>${open}<a class="link" href="${hrefFor("how", section)}">${label}</a></li>`;
              })
              .join("")}
          </ul>
        </div>
      </section>

      <section class="section section-sheet">
        <div class="container">
          <div class="section-head">
            <div><h2>${copy.home.guidesTitle}</h2><p class="lead">${copy.home.guidesLead}</p></div>
            <a class="btn btn-secondary" href="#guides">${copy.home.guidesAll(guides.length)}</a>
          </div>
          <div class="guide-feature">
            <a class="feature-card" href="${hrefFor("guide", featured.id)}">
              ${picture(serviceImage[featured.category], { sizes: "(max-width: 900px) 100vw, 560px" })}
              <div>
                <span class="tag">${copy.guides.featured}</span>
                <h3>${esc(featured.title)}</h3>
                <p>${esc(featured.summary)}</p>
              </div>
            </a>
            <ul class="guide-list">${more.map((guide) => GuideRow(guide, { showCategory: true })).join("")}</ul>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container checklist-band">
          <div>
            <h2>${copy.home.checklistTitle}</h2>
            <p class="lead">${copy.home.checklistLead}</p>
            <div class="chip-row" role="group" aria-label="${copy.checklists.tabs}">
              ${serviceKeys.map((key) => `<button type="button" class="chip" data-preview="${key}" aria-pressed="${previewList() === key}">${serviceShort(key)}</button>`).join("")}
            </div>
          </div>
          ${ChecklistPreview(previewList())}
        </div>
      </section>

      ${DEMO ? HomeReviews() : ""}

      <section class="section section-ink">
        <div class="container pros-band">
          <div>
            <h2>${copy.home.prosTitle}</h2>
            <p class="lead">${copy.home.prosLead}</p>
            <a class="btn btn-primary" href="#pros">${copy.home.prosButton}</a>
          </div>
          <ul class="plain-list">${copy.pros.benefits.map(([title]) => `<li>${icon("check")}<span>${esc(title)}</span></li>`).join("")}</ul>
        </div>
      </section>

      <section class="section">
        <div class="container faq-layout">
          <div><h2>${copy.home.faqTitle}</h2><p><a class="link" href="#help">${copy.home.faqMore}</a></p></div>
          ${Faq(copy.home.faqKeys)}
        </div>
      </section>
    </main>
  `;
}

function FeaturedContractors() {
  const top = [...contractors].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount).slice(0, 3);
  return `
    <section class="section section-tight">
      <div class="container">
        <div class="section-head">
          <h2>${copy.directory.featuredTitle}</h2>
          <a class="btn btn-secondary" href="#search">${copy.directory.featuredAll}</a>
        </div>
        <div class="contractor-list">${top.map(ContractorCard).join("")}</div>
      </div>
    </section>`;
}

function HomeReviews() {
  const picks = contractors.slice(3, 6).map((contractor) => [contractor.reviews[0], contractor]);
  return `
    <section class="section section-sheet">
      <div class="container">
        <h2>${copy.directory.reviewsTitle}</h2>
        <div class="review-grid">${picks.map(([review, contractor]) => ReviewCard(review, { about: contractor })).join("")}</div>
      </div>
    </section>`;
}

// ---------------------------------------------------------------------------
// Checklists
// ---------------------------------------------------------------------------

const checkId = (service, stage, index) => `${service}-${stage}-${index}`;

// The checklist the visitor is working on: the one they last opened or ticked
// in. It is kept on the device, like the ticks, so that coming back to
// "Checklists" shows that list and its progress, not the first list with
// nothing ticked. Before one has been chosen, a list that already has ticks
// counts as the one in use.
function readCurrentList() {
  try {
    const key = localStorage.getItem(LIST_KEY);
    if (serviceKeys.includes(key)) return key;
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit.
  }
  const ticked = serviceKeys.map((key) => [...state.checks].filter((id) => id.startsWith(`${key}-`)).length);
  const most = Math.max(...ticked);
  return most ? serviceKeys[ticked.indexOf(most)] : "";
}

function setCurrentList(service) {
  if (!serviceKeys.includes(service) || state.currentList === service) return;
  state.currentList = service;
  try {
    localStorage.setItem(LIST_KEY, service);
  } catch {
    // As above.
  }
}

state.currentList = readCurrentList();

function checklistProgress(service) {
  const stages = checklists[service].stages;
  let total = 0;
  let done = 0;
  stages.forEach((items, stage) =>
    items.forEach((_, index) => {
      total += 1;
      if (state.checks.has(checkId(service, stage, index))) done += 1;
    }),
  );
  return { done, total };
}

function CheckItem(service, stage, index, text) {
  const id = checkId(service, stage, index);
  return `<li><label class="check"><input type="checkbox" data-check="${id}"${state.checks.has(id) ? " checked" : ""} /><span class="box">${icon("check")}</span><span class="check-text">${esc(text)}</span></label></li>`;
}

function Progress(service) {
  const { done, total } = checklistProgress(service);
  return `
    <div class="progress" data-progress="${service}">
      <div class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="${serviceLabel(service)}"><span style="width:${(done / total) * 100}%"></span></div>
      <p class="progress-text">${copy.checklists.progress(done, total)}</p>
    </div>`;
}

// The list shown on the home page: the one being worked on, or the kitchen
// list for a visitor who has not opened one yet.
const previewList = () => state.currentList || "kitchen";

function ChecklistPreview(service) {
  const items = checklists[service].stages[0];
  return `
    <div class="card checklist-card">
      <h3>${serviceLabel(service)}: ${stageNames[0].toLowerCase()}</h3>
      <ul class="check-list">${items.map((text, index) => CheckItem(service, 0, index, text)).join("")}</ul>
      ${Progress(service)}
      <a class="link" href="${hrefFor("checklists", service)}">${copy.home.checklistOpen}</a>
    </div>`;
}

function ChecklistsPage() {
  const service = state.checkService;
  const list = checklists[service];
  const related = guides.filter((guide) => guide.category === service).slice(0, 4);
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        ${PageHead(copy.checklists.title, copy.checklists.lead)}
        <nav class="chip-row no-print" aria-label="${copy.checklists.tabs}">
          ${serviceKeys.map((key) => `<a class="chip" href="${hrefFor("checklists", key)}"${key === service ? ' aria-current="page"' : ""}>${serviceShort(key)}</a>`).join("")}
        </nav>
        <div class="checklist-layout">
          <section class="checklist-main" aria-labelledby="checklist-title">
            <div class="checklist-top">
              <div>
                <h2 id="checklist-title">${serviceLabel(service)}</h2>
                <p>${esc(list.intro)}</p>
              </div>
              <div class="checklist-tools no-print">
                <button class="btn btn-secondary btn-sm" type="button" data-action="print">${icon("print")}${copy.checklists.print}</button>
                <button class="btn btn-quiet btn-sm" type="button" data-action="reset-checks">${copy.checklists.reset}</button>
              </div>
            </div>
            ${Progress(service)}
            <ol class="stage-list">
              ${list.stages
                .map(
                  (items, stage) => `
                    <li class="stage">
                      <h3>${stageNames[stage]}</h3>
                      <ul class="check-list">${items.map((text, index) => CheckItem(service, stage, index, text)).join("")}</ul>
                    </li>`,
                )
                .join("")}
            </ol>
          </section>
          <aside class="side-panel no-print">
            ${vignette(service)}
            <h2>${copy.checklists.related}</h2>
            <ul class="guide-list compact">${related.map((guide) => GuideRow(guide)).join("")}</ul>
            <a class="btn btn-primary" href="${hrefFor(DEMO ? "search" : "match", service)}">${DEMO ? copy.nav.directory : copy.nav.match}</a>
          </aside>
        </div>
      </div>
    </main>
  `;
}

function updateProgress(service) {
  const { done, total } = checklistProgress(service);
  app.querySelectorAll(`[data-progress="${service}"]`).forEach((node) => {
    node.querySelector(".progress-bar").setAttribute("aria-valuenow", String(done));
    node.querySelector(".progress-bar span").style.width = `${(done / total) * 100}%`;
    node.querySelector(".progress-text").textContent = copy.checklists.progress(done, total);
  });
}

// ---------------------------------------------------------------------------
// Get matched
// ---------------------------------------------------------------------------

function Stepper(current) {
  return `
    <ol class="stepper" aria-label="${copy.match.stepOf(current, 3)}">
      ${copy.match.stepNames
        .map((name, index) => {
          const number = index + 1;
          const status = number < current ? "done" : number === current ? "current" : "todo";
          return `<li class="${status}"${status === "current" ? ' aria-current="step"' : ""}><span class="stepper-mark">${status === "done" ? icon("check") : number}</span><span>${name}</span></li>`;
        })
        .join("")}
    </ol>`;
}

function MatchPage() {
  const match = state.match;
  if (match.done) return MatchDone();
  const user = state.authUser;
  const postal = parsePostal(match.postal);
  let body = "";

  if (match.step === 1) {
    body = `
      <fieldset class="field"${match.errors.service ? ' aria-describedby="match-service-error"' : ""}>
        <legend>${copy.match.serviceLegend}</legend>
        ${fieldError("match-service-error", match.errors.service)}
        <div class="choice-grid">
          ${serviceKeys
            .map(
              (key) => `
                <label class="choice">
                  <input type="radio" name="service" value="${key}"${match.service === key ? " checked" : ""} />
                  <span class="choice-body">${vignette(key)}<b>${serviceLabel(key)}</b><span>${copy.serviceBlurb[key]}</span></span>
                </label>`,
            )
            .join("")}
        </div>
      </fieldset>
      <div class="field-pair">
        <label class="field">
          <span class="label">${copy.match.postal}</span>
          <input class="input" name="postal" value="${esc(match.postal)}" autocomplete="postal-code" maxlength="7" inputmode="text"${match.errors.postal ? ' aria-invalid="true" aria-describedby="match-postal-error"' : ' aria-describedby="match-postal-hint"'} />
          ${match.errors.postal ? fieldError("match-postal-error", match.errors.postal) : `<span class="hint" id="match-postal-hint">${copy.match.postalHint}</span>`}
        </label>
        <label class="field">
          <span class="label">${copy.match.timeline}</span>
          <select class="input" name="timeline">
            ${copy.match.timelines.map(([value, label]) => `<option value="${value}"${match.timeline === value ? " selected" : ""}>${label}</option>`).join("")}
          </select>
        </label>
      </div>`;
  } else if (match.step === 2) {
    body = `
      <label class="field">
        <span class="label">${copy.match.description}</span>
        <textarea class="input" name="description" rows="7" maxlength="3500"${match.errors.description ? ' aria-invalid="true" aria-describedby="match-description-error"' : ' aria-describedby="match-description-hint"'}>${esc(match.description)}</textarea>
        ${match.errors.description ? fieldError("match-description-error", match.errors.description) : `<span class="hint" id="match-description-hint">${copy.match.descriptionHint}</span>`}
      </label>
      <label class="field">
        <span class="label">${copy.match.budget}</span>
        <select class="input" name="budget">
          ${copy.match.budgets.map(([value, label]) => `<option value="${value}"${match.budget === value ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </label>`;
  } else {
    body = `
      ${postal.fsa && !postal.inArea ? `<p class="notice">${icon("info")}<span>${esc(copy.match.outsideArea(postal.value))}</span></p>` : ""}
      <label class="field">
        <span class="label">${copy.match.name}</span>
        <input class="input" name="name" value="${esc(match.name || (user ? displayName(user) : ""))}" autocomplete="name" maxlength="100" required />
      </label>
      <div class="field-pair">
        <label class="field">
          <span class="label">${copy.match.email}</span>
          <input class="input" name="email" type="email" value="${esc(match.email || user?.email || "")}" autocomplete="email" maxlength="200" required />
        </label>
        <label class="field">
          <span class="label">${copy.match.phone}</span>
          <input class="input" name="phone" type="tel" value="${esc(match.phone)}" autocomplete="tel" maxlength="40" />
        </label>
      </div>
      <p class="hint">${copy.match.consent} ${LegalLinks()}.</p>`;
  }

  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        ${PageHead(copy.match.title, copy.match.lead)}
        <div class="split">
          <form class="card form" data-form="match" novalidate>
            ${Stepper(match.step)}
            ${body}
            ${match.step < 3 ? `<p class="hint assistant-inline">${copy.assistant.matchPrompt} <button class="link" type="button" data-action="assistant-start">${copy.assistant.launcher}</button></p>` : ""}
            <div class="form-actions">
              ${match.step > 1 ? `<button class="btn btn-secondary" type="button" data-action="match-back">${copy.match.back}</button>` : "<span></span>"}
              <button class="btn btn-primary" type="submit"${match.sending ? ' disabled aria-busy="true"' : ""}>${match.sending ? copy.match.sending : match.step < 3 ? copy.match.next : copy.match.submit}</button>
            </div>
          </form>
          <aside class="side-panel">
            <h2>${copy.match.asideTitle}</h2>
            <ol class="mini-steps">${copy.match.aside.map((text) => `<li>${esc(text)}</li>`).join("")}</ol>
            <div class="assistant-prompt"><h3>${copy.assistant.matchPrompt}</h3><p>${copy.assistant.matchPromptText}</p><button class="btn btn-secondary btn-sm" type="button" data-action="assistant-start">${icon("chat")}${copy.assistant.launcher}</button></div>
          </aside>
        </div>
      </div>
    </main>
  `;
}

function MatchDone() {
  const { service, email } = state.match.done;
  const name = serviceLabel(service).toLowerCase();
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container narrow">
        <div class="card done-card">
          <span class="done-mark">${icon("check")}</span>
          <h1>${copy.match.doneTitle}</h1>
          <p class="lead">${esc(sentMessage(copy.match.done(name, email)))}</p>
          <h2>${copy.match.doneNext}</h2>
          <div class="actions">
            <a class="btn btn-primary" href="${hrefFor("checklists", service)}">${copy.match.doneChecklist(name)}</a>
            <a class="btn btn-secondary" href="${hrefFor("guides", service)}">${copy.match.doneGuides(name)}</a>
          </div>
          <p class="done-links">
            ${state.authUser ? `<a class="link" href="#account">${copy.match.doneAccount}</a>` : ""}
            <button class="link" type="button" data-action="match-again">${copy.match.another}</button>
          </p>
        </div>
      </div>
    </main>
  `;
}

function readMatchFields(form) {
  const values = formValues(form);
  const match = state.match;
  ["service", "postal", "timeline", "description", "budget", "name", "email", "phone"].forEach((key) => {
    if (key in values) match[key] = values[key];
  });
}

function matchStepErrors() {
  const match = state.match;
  const errors = {};
  if (match.step === 1) {
    if (!serviceKeys.includes(match.service)) errors.service = copy.match.errors.service;
    const postal = parsePostal(match.postal);
    if (postal.invalid) errors.postal = copy.match.errors.postal;
    else match.postal = postal.value;
  }
  if (match.step === 2 && match.description.length < 10) errors.description = copy.match.errors.description;
  return errors;
}

async function submitMatch(form) {
  if (state.match.sending) return;
  trimFields(form);
  readMatchFields(form);
  const match = state.match;
  match.errors = matchStepErrors();
  const firstError = Object.keys(match.errors)[0];
  if (firstError) {
    render();
    app.querySelector(`form[data-form="match"] [name="${firstError}"]`)?.focus();
    return;
  }
  if (match.step < 3) {
    match.step += 1;
    render();
    app.querySelector('form[data-form="match"] .input, form[data-form="match"] input')?.focus({ preventScroll: true });
    document.getElementById("main")?.scrollIntoView({ block: "start" });
    return;
  }
  if (!form.reportValidity()) return;
  const label = (list, value) => list.find(([key]) => key === value)?.[1] || "";
  const details = [`Timeline: ${label(copy.match.timelines, match.timeline || "asap")}`];
  if (match.budget) details.push(`Budget: ${label(copy.match.budgets, match.budget)}`);
  match.sending = true;
  const sent = await sendDocument(
    form.querySelector('[type="submit"]'),
    "inquiries",
    {
      contractorId: MATCH_ID,
      contractorName: copy.match.contractorName,
      name: match.name,
      email: match.email,
      phone: match.phone || "",
      service: match.service,
      postal: match.postal || "",
      message: `${match.description}\n\n${details.join("\n")}`,
      status: "new",
    },
    copy.match.sending,
  );
  match.sending = false;
  if (!sent) {
    // The form may have been redrawn while sending; give it a working button again.
    if (state.route === "match" && state.match === match) render();
    return;
  }
  state.match = { ...newMatch(), done: { service: match.service, email: match.email } };
  if (state.authUser) {
    state.inquiriesStatus = "idle";
    state.accountTab = "messages";
  }
  if (state.route !== "match") {
    // The visitor moved on while it was sending: tell them where they are instead of redrawing that page.
    toast(sentMessage(`${copy.match.doneTitle}.`));
    return;
  }
  render();
  jumpTo(0);
  document.getElementById("main")?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Guides
// ---------------------------------------------------------------------------

function matchingGuides() {
  const words = state.guideQuery.toLowerCase().split(/\s+/).filter(Boolean);
  return guides.filter((guide) => {
    if (state.guideCategory && guide.category !== state.guideCategory) return false;
    if (!words.length) return true;
    const text = `${guide.title} ${guide.summary} ${serviceLabel(guide.category)} ${guide.sections.map(([heading]) => heading).join(" ")}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function GuideResults() {
  const list = matchingGuides();
  if (!list.length) {
    return `<div class="empty"><p>${copy.guides.empty}</p><button class="btn btn-secondary" type="button" data-action="clear-guide-search">${copy.guides.clear}</button></div>`;
  }
  if (state.guideQuery.trim()) {
    return `<ul class="guide-list two-col">${list.map((guide) => GuideRow(guide, { showCategory: true })).join("")}</ul>`;
  }
  const groups = serviceKeys.filter((key) => list.some((guide) => guide.category === key));
  return groups
    .map(
      (key) => `
        <section class="guide-group" aria-labelledby="group-${key}">
          <div class="guide-group-head">
            ${vignette(key)}
            <h2 id="group-${key}">${serviceLabel(key)}</h2>
            <p>${copy.serviceBlurb[key]}</p>
            <a class="link" href="${hrefFor("checklists", key)}">${copy.guides.nextChecklist(serviceShort(key).toLowerCase())}</a>
          </div>
          <ul class="guide-list">${list.filter((guide) => guide.category === key).map((guide) => GuideRow(guide)).join("")}</ul>
        </section>`,
    )
    .join("");
}

function GuidesPage() {
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        ${PageHead(copy.guides.title, copy.guides.lead)}
        <div class="toolbar">
          <label class="search-field">
            ${icon("search")}
            <span class="sr-only">${copy.guides.search}</span>
            <input type="search" id="guide-search" data-action="guide-search" value="${esc(state.guideQuery)}" placeholder="${copy.guides.search}" autocomplete="off" />
          </label>
          <nav class="chip-row" aria-label="${copy.checklists.tabs}">
            <a class="chip" href="#guides"${state.guideCategory ? "" : ' aria-current="page"'}>${copy.guides.all}</a>
            ${serviceKeys.map((key) => `<a class="chip" href="${hrefFor("guides", key)}"${state.guideCategory === key ? ' aria-current="page"' : ""}>${serviceShort(key)}</a>`).join("")}
          </nav>
        </div>
        <p class="result-count" id="guide-count" aria-live="polite">${copy.guides.count(matchingGuides().length, guides.length)}</p>
        <div id="guide-results">${GuideResults()}</div>
      </div>
    </main>
  `;
}

function updateGuideResults() {
  const results = document.getElementById("guide-results");
  if (!results) return;
  results.innerHTML = GuideResults();
  document.getElementById("guide-count").textContent = copy.guides.count(matchingGuides().length, guides.length);
}

function GuidePage() {
  const guide = guideById(state.param);
  const short = serviceShort(guide.category).toLowerCase();
  const more = guides.filter((item) => item.category === guide.category && item.id !== guide.id);
  return `
    <div class="read-progress" aria-hidden="true"><span id="read-progress"></span></div>
    <main id="main" tabindex="-1" class="page">
      <div class="container guide-layout">
        <article class="guide">
          <nav class="crumbs" aria-label="Breadcrumb">
            <a href="#guides">${copy.guides.breadcrumb}</a>${icon("chevron")}<a href="${hrefFor("guides", guide.category)}">${serviceLabel(guide.category)}</a>
          </nav>
          <h1>${esc(guide.title)}</h1>
          <p class="guide-meta"><span>${copy.guides.minutes(guide.minutes)}</span><span>${copy.guides.updated(guidesUpdated)}</span></p>
          <p class="lead">${esc(guide.summary)}</p>
          <figure class="guide-figure">${framedPicture(serviceImage[guide.category], guides.filter((item) => item.category === guide.category).indexOf(guide), { eager: true, sizes: "(max-width: 900px) 150vw, 1080px" })}</figure>
          ${guide.sections.map(([heading, body], index) => `<section id="part-${index + 1}"><h2>${esc(heading)}</h2><p>${esc(body)}</p></section>`).join("")}
          <section class="takeaways" aria-labelledby="takeaways-title">
            <h2 id="takeaways-title">${copy.guides.takeaways}</h2>
            <ul>${guide.takeaways.map((text) => `<li>${icon("check")}<span>${esc(text)}</span></li>`).join("")}</ul>
          </section>
          <section class="guide-next">
            <h2>${copy.guides.nextTitle}</h2>
            <div class="actions">
              <a class="btn btn-primary" href="${hrefFor(DEMO ? "search" : "match", guide.category)}">${DEMO ? copy.nav.directory : copy.guides.nextMatch}</a>
              <a class="btn btn-secondary" href="${hrefFor("checklists", guide.category)}">${copy.guides.nextChecklist(short)}</a>
            </div>
          </section>
        </article>
        <aside class="guide-aside">
          <nav class="toc" aria-label="${copy.guides.toc}">
            <h2>${copy.guides.toc}</h2>
            <ol>${guide.sections.map(([heading], index) => `<li><a href="${hrefFor("guide", guide.id)}" data-action="toc" data-target="part-${index + 1}">${esc(heading)}</a></li>`).join("")}</ol>
          </nav>
          <div class="more-guides">
            <h2>${copy.guides.more(short)}</h2>
            <ul class="guide-list compact">${more.map((item) => `<li class="guide-row"><a href="${hrefFor("guide", item.id)}"><span class="guide-row-title">${esc(item.title)}</span></a></li>`).join("")}</ul>
          </div>
        </aside>
      </div>
    </main>
  `;
}

function updateReading() {
  const bar = document.getElementById("read-progress");
  if (!bar) return;
  const article = app.querySelector(".guide");
  const top = article.getBoundingClientRect().top + window.scrollY;
  const distance = Math.max(1, article.offsetHeight - window.innerHeight * 0.6);
  const ratio = Math.min(1, Math.max(0, (window.scrollY - top + 120) / distance));
  bar.style.width = `${ratio * 100}%`;
  let current = null;
  article.querySelectorAll("section[id^='part-']").forEach((section) => {
    if (section.getBoundingClientRect().top < 160) current = section.id;
  });
  app.querySelectorAll(".toc a").forEach((link) => link.classList.toggle("active", link.dataset.target === current));
}

// ---------------------------------------------------------------------------
// How it works
// ---------------------------------------------------------------------------

// The example home shown in the 3D tour on this page.
const exampleTour = { scene: "kitchen", seed: "topbuilder-example", palette: { wood: "#dbb98d", metal: "#2b2f33", tile: "#ece6da", paint: "#f3efe6" } };

// A screen captured from the demo. On the public site the caption says so,
// because the companies and reviews in it are examples.
function Shot(key, caption, { fromDemo = true } = {}) {
  return `
    <figure class="shot">
      ${picture(key, { sizes: "(max-width: 1000px) 100vw, 560px" })}
      <figcaption>${esc(caption)}${fromDemo && !DEMO ? ` <span>${copy.how.figureDemo}</span>` : ""}</figcaption>
    </figure>`;
}

function HowAside(id) {
  // The assistant is the same on the public site, where this was captured: not a demo screen.
  if (id === "plan") return Shot("shotAssistant", copy.how.figures.assistant, { fromDemo: false });
  if (id === "match") {
    return `
      <ul class="type-grid" aria-label="${copy.home.drawingList}">
        ${serviceKeys.map((key) => `<li><a href="${hrefFor(DEMO ? "search" : "match", key)}">${vignette(key)}<span>${serviceShort(key)}</span></a></li>`).join("")}
      </ul>`;
  }
  if (id === "compare") {
    return `
      <div class="tour-intro"><h3>${copy.how.tourTitle}</h3><p>${copy.how.tourLead}</p></div>
      ${TourBox(exampleTour)}
      ${Shot("shotProfile", copy.how.figures.profile)}`;
  }
  if (id === "hire") {
    const items = checklists.home.stages[1];
    return `
      <div class="card hire-card">
        <h3>${serviceLabel("home")}: ${stageNames[1].toLowerCase()}</h3>
        <ul class="plain-list dark">${items.map((text) => `<li>${icon("check")}<span>${esc(text)}</span></li>`).join("")}</ul>
        <a class="link" href="${hrefFor("checklists", "home")}">${copy.home.checklistOpen}</a>
      </div>`;
  }
  return `${Shot("shotReviewsWrite", copy.how.figures.reviewsWrite)}${Shot("shotReviewsProfile", copy.how.figures.reviewsProfile)}`;
}

function HowPage() {
  const steps = copy.how.steps;
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        ${PageHead(copy.how.title, copy.how.lead)}
        <nav class="chip-row how-nav" aria-label="${copy.how.contents}">
          ${steps.map((step, index) => `<a class="chip" href="${hrefFor("how", step.id)}">${index + 1}. ${step.short}</a>`).join("")}
        </nav>
        <ol class="how-steps">
          ${steps
            .map((step) => {
              const actions = [...step.actions];
              if (DEMO && step.id === "compare") actions.unshift([copy.nav.directory, "search"]);
              const points = (!DEMO && copy.how.livePoints?.[step.id]) || step.points;
              return `
                <li class="how-step" id="how-${step.id}">
                  <div class="how-text">
                    <h2>${esc(step.title)}</h2>
                    ${step.body.map((text) => `<p>${esc(text)}</p>`).join("")}
                    ${points ? `<ul class="how-points">${points.map((text) => `<li>${icon("check")}<span>${esc(text)}</span></li>`).join("")}</ul>` : ""}
                    ${!DEMO && step.status.length ? `<ul class="status-lines">${step.status.map(([label, status]) => `<li class="is-${status}"><b>${esc(label)}</b><span>${copy.how.statusText[status]}</span></li>`).join("")}</ul>` : ""}
                    ${actions.length ? `<div class="actions">${step.id === "plan" ? `<button class="btn btn-secondary" type="button" data-action="assistant-start">${icon("chat")}${copy.assistant.launcher}</button>` : ""}${actions.map(([label, target], index) => `<a class="btn ${step.id === "match" && index === 0 ? "btn-primary" : "btn-secondary"}" href="#${target}">${esc(label)}</a>`).join("")}</div>` : ""}
                  </div>
                  <div class="how-aside">${HowAside(step.id)}</div>
                </li>`;
            })
            .join("")}
        </ol>
        <section class="callout how-closing">
          <div><h2>${copy.how.closingTitle}</h2><p>${copy.how.closingLead}</p></div>
          <div class="actions">
            <a class="btn btn-primary" href="#${DEMO ? "search" : "match"}">${DEMO ? copy.nav.directory : copy.nav.match}</a>
            <a class="link" href="#pros">${copy.how.closingPros}</a>
          </div>
        </section>
      </div>
    </main>
  `;
}

// ---------------------------------------------------------------------------
// 3D tours. The viewer (tour.js and the 3D library it needs) is loaded only
// when someone starts a tour, so it costs nothing on every other visit.
// ---------------------------------------------------------------------------

const liveTours = new Map(); // tour box element -> the mounted viewer

// The assistant's button steps aside while a part marked data-keep-clear is
// under it (see assistant.js): a tour's viewer (not its notes, which are plain
// text), and the home page's first buttons, the labels of its drawing and its
// row of services. (Of the drawing only the labels: its parts are large, and the
// button covers little of any of them.)
function TourBox(spec) {
  return `
    <div class="tour-box" data-tour="${esc(JSON.stringify(spec))}">
      <div class="tour-stage" data-keep-clear>
        <div class="tour-poster">
          ${picture("tourPoster", { alt: copy.tour.poster, sizes: "(max-width: 1000px) 100vw, 640px" })}
          <button class="btn btn-primary" type="button" data-action="start-tour">${icon("cube")}${copy.tour.start}</button>
        </div>
      </div>
      <ol class="tour-notes" hidden></ol>
    </div>`;
}

async function startTour(box) {
  if (!box || liveTours.has(box) || box.classList.contains("is-loading")) return;
  const stage = box.querySelector(".tour-stage");
  const poster = stage.innerHTML;
  const hadFocus = stage.contains(document.activeElement);
  box.classList.add("is-loading");
  stage.innerHTML = `<p class="tour-status" role="status">${copy.tour.loading}</p>`;
  try {
    const { mountTour } = await import("./tour.js?v=__BUILD__");
    const holder = document.createElement("div");
    holder.className = "tour-canvas";
    stage.textContent = "";
    stage.append(holder);
    const tour = await mountTour(holder, JSON.parse(box.dataset.tour));
    if (!box.isConnected) {
      tour.destroy();
      return;
    }
    liveTours.set(box, tour);
    box.classList.add("is-live");
    // The start button is gone; a keyboard user carries on from the model itself.
    if (hadFocus) holder.querySelector("canvas")?.focus({ preventScroll: true });
    // The same notes the markers show, as ordinary text under the viewer.
    const notes = box.querySelector(".tour-notes");
    if (notes && tour.hotspots?.length) {
      notes.innerHTML = tour.hotspots.map((spot) => `<li><b>${esc(spot.title)}</b><span>${esc(spot.text)}</span></li>`).join("");
      notes.hidden = false;
    }
  } catch (error) {
    const unsupported = error?.message === "webgl-unavailable";
    if (!unsupported) console.error("3D tour failed", error);
    stage.innerHTML = `${poster}<p class="tour-status tour-error" role="alert">${unsupported ? copy.tour.unsupported : copy.tour.failed}</p>`;
    // A browser that cannot draw 3D gets no button; a failed download can be tried again.
    const again = stage.querySelector('[data-action="start-tour"]');
    if (unsupported) again?.remove();
    else if (hadFocus) again?.focus({ preventScroll: true });
  } finally {
    box.classList.remove("is-loading");
  }
}

// Stops and removes every running tour inside `root` (before a redraw or when a dialog closes).
function disposeTours(root) {
  liveTours.forEach((tour, box) => {
    if (!root.contains(box)) return;
    tour.destroy();
    liveTours.delete(box);
  });
}

// ---------------------------------------------------------------------------
// Help, contractors, about, contact, legal
// ---------------------------------------------------------------------------

function HelpResults() {
  const words = state.helpQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (key) => words.every((word) => copy.help.items[key].join(" ").toLowerCase().includes(word));
  const groups = copy.help.groups
    .map(([title, keys]) => [title, keys.filter(matches)])
    .filter(([, keys]) => keys.length);
  if (!groups.length) return `<div class="empty"><p>${copy.help.empty}</p></div>`;
  return groups.map(([title, keys]) => `<section class="help-group"><h2>${title}</h2>${Faq(keys)}</section>`).join("");
}

function HelpPage() {
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        ${PageHead(copy.help.title, copy.help.lead)}
        <div class="split">
          <div>
            <label class="search-field wide">
              ${icon("search")}
              <span class="sr-only">${copy.help.search}</span>
              <input type="search" id="help-search" data-action="help-search" value="${esc(state.helpQuery)}" placeholder="${copy.help.search}" autocomplete="off" />
            </label>
            <div id="help-results" aria-live="polite">${HelpResults()}</div>
          </div>
          <aside class="side-panel">
            <h2>${copy.help.contactTitle}</h2>
            <p>${copy.help.contactLead}</p>
            <a class="btn btn-primary" href="#contact">${copy.help.contactButton}</a>
          </aside>
        </div>
      </div>
    </main>
  `;
}

function ProsPage() {
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        ${PageHead(copy.pros.title, copy.pros.lead, `<div class="actions"><a class="btn btn-primary" href="#pros" data-action="scroll-to" data-target="apply">${copy.pros.formTitle}</a></div>`)}
        <ul class="benefits">${copy.pros.benefits.map(([title, body]) => `<li><h2>${esc(title)}</h2><p>${esc(body)}</p></li>`).join("")}</ul>
      </div>
      <section class="section section-sheet">
        <div class="container">
          <h2>${copy.pros.stepsTitle}</h2>
          ${Steps(copy.pros.steps)}
        </div>
      </section>
      <section class="section" id="apply">
        <div class="container split">
          <form class="card form join-form" data-form="join">
            <h2>${copy.pros.formTitle}</h2>
            <div class="field-pair">
              <label class="field"><span class="label">${copy.pros.company}</span><input class="input" name="company" autocomplete="organization" maxlength="120" required /></label>
              <label class="field"><span class="label">${copy.pros.contactName}</span><input class="input" name="contactName" autocomplete="name" maxlength="100" required /></label>
            </div>
            <div class="field-pair">
              <label class="field"><span class="label">${copy.pros.email}</span><input class="input" name="email" type="email" autocomplete="email" maxlength="200" required /></label>
              <label class="field"><span class="label">${copy.pros.phone}</span><input class="input" name="phone" type="tel" autocomplete="tel" maxlength="40" required /></label>
            </div>
            <div class="field-pair">
              <label class="field"><span class="label">${copy.pros.city}</span><input class="input" name="city" autocomplete="address-level2" maxlength="80" required /></label>
              <label class="field"><span class="label">${copy.pros.service}</span>
                <select class="input" name="service" required>${serviceKeys.map((key) => `<option value="${key}">${serviceLabel(key)}</option>`).join("")}</select>
              </label>
            </div>
            <label class="field"><span class="label">${copy.pros.intro}</span><textarea class="input" name="intro" rows="4" maxlength="2000" aria-describedby="intro-hint"></textarea><span class="hint" id="intro-hint">${copy.pros.introHint}</span></label>
            <p class="hint">${copy.pros.consent} ${LegalLinks()}.</p>
            <div class="form-actions"><span></span><button class="btn btn-primary" type="submit">${copy.pros.submit}</button></div>
          </form>
          <div class="side-panel">
            <h2>${copy.pros.faqTitle}</h2>
            ${Faq(copy.pros.faqKeys)}
          </div>
        </div>
      </section>
    </main>
  `;
}

function AboutPage() {
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container narrow prose">
        ${PageHead(copy.about.title, copy.about.lead)}
        ${copy.about.sections.map(([title, body]) => `<section><h2>${esc(title)}</h2><p>${esc(body)}</p></section>`).join("")}
        <section class="callout"><p>${copy.about.contact}</p><a class="btn btn-primary" href="#contact">${copy.about.contactButton}</a></section>
      </div>
    </main>
  `;
}

function ReviewPage() {
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container narrow">
        ${PageHead(copy.review.title, copy.review.lead)}
        ${Steps(copy.review.steps, 2)}
        <section class="callout"><p>${copy.review.after}</p><a class="link" href="${hrefFor("guide", "contractor-estimates")}">${copy.review.guideLink}</a></section>
      </div>
    </main>
  `;
}

// Links to the Terms and the Privacy Policy, opened in a new tab so a half-filled form is not lost.
function LegalLinks() {
  return `<a class="link" href="#terms" target="_blank" rel="noopener">${copy.auth.terms}</a> ${copy.auth.and} <a class="link" href="#privacy" target="_blank" rel="noopener">${copy.auth.privacy}</a>`;
}

// Under both review forms: sending a review agrees to the Terms, whose rules
// for reviews the text check's errors point to. The link opens in a new tab,
// as in LegalLinks, so the review being written is not lost.
function ReviewTermsNote() {
  return copy.reviews.termsNote(`<a class="link" href="#terms" target="_blank" rel="noopener">${copy.auth.terms}</a>`);
}

// What a visitor sees once a contact message has been sent. A passing toast is
// easy to miss; this page stays until they move on.
function ContactDone() {
  const { email } = state.contactDone;
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container narrow">
        <div class="card done-card">
          <div class="done-art">${messageArt()}</div>
          <h1>${copy.contact.doneTitle}</h1>
          <p class="lead">${esc(sentMessage(copy.contact.done(email)))}</p>
          <p>${copy.contact.doneNote} <a class="link" href="mailto:${copy.contact.address}">${copy.contact.address}</a>.</p>
          <h2>${copy.contact.doneNext}</h2>
          <div class="actions">
            <a class="btn btn-primary" href="#guides">${copy.contact.doneGuides}</a>
            <a class="btn btn-secondary" href="#checklists">${copy.contact.doneChecklists}</a>
          </div>
          <p class="done-links">
            <button class="link" type="button" data-action="contact-again">${copy.contact.another}</button>
            <a class="link" href="#home">${copy.contact.doneHome}</a>
          </p>
        </div>
      </div>
    </main>
  `;
}

function ContactPage() {
  if (state.contactDone) return ContactDone();
  const user = state.authUser;
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container narrow">
        ${PageHead(copy.contact.title, copy.contact.lead, `<p><a class="link" href="mailto:${copy.contact.address}">${copy.contact.address}</a></p>`)}
        <form class="card form info-form" data-form="contact">
          <div class="field-pair">
            <label class="field"><span class="label">${copy.contact.name}</span><input class="input" name="name" autocomplete="name" maxlength="100" value="${esc(user ? displayName(user) : "")}" required /></label>
            <label class="field"><span class="label">${copy.contact.email}</span><input class="input" name="email" type="email" autocomplete="email" maxlength="200" value="${esc(user?.email || "")}" required /></label>
          </div>
          <label class="field"><span class="label">${copy.contact.message}</span><textarea class="input" name="message" rows="6" maxlength="4000" required></textarea></label>
          <p class="hint">${copy.contact.consent} ${LegalLinks()}.</p>
          <div class="form-actions"><span></span><button class="btn btn-primary" type="submit">${copy.contact.submit}</button></div>
        </form>
      </div>
    </main>
  `;
}

function LegalPage(key) {
  const page = copy.legal[key];
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container narrow prose legal-text">
        ${PageHead(page.title, page.lead, `<p class="guide-meta"><span>${page.updated}</span></p>`)}
        ${page.sections
          .map(([heading, items]) => `<section><h2>${heading}</h2>${items.length > 1 ? `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>` : `<p>${items[0]}</p>`}</section>`)
          .join("")}
        <p><a class="link" href="#contact">${copy.contact.title}</a></p>
      </div>
    </main>
  `;
}

function NotFoundPage() {
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container narrow">
        ${PageHead(copy.notFound.title, copy.notFound.lead)}
        <div class="actions">
          <a class="btn btn-primary" href="#home">${copy.notFound.home}</a>
          <a class="btn btn-secondary" href="#guides">${copy.nav.guides}</a>
          <a class="btn btn-secondary" href="#match">${copy.nav.match}</a>
        </div>
      </div>
    </main>
  `;
}

// ---------------------------------------------------------------------------
// Sign in and account
// ---------------------------------------------------------------------------

function AuthPage() {
  const isLogin = state.route === "login";
  const passwordType = state.passwordVisible ? "text" : "password";
  const legalLinks = LegalLinks();
  return `
    <main id="main" tabindex="-1" class="auth">
      <div class="auth-panel">
        <div class="auth-top">${Logo()}<a class="link" href="#home">${copy.auth.back}</a></div>
        <div class="auth-card">
          <h1>${isLogin ? copy.auth.loginTitle : copy.auth.registerTitle}</h1>
          ${state.firebaseStatus === "unavailable" ? `<p class="notice">${icon("info")}<span>${copy.auth.unavailable}</span></p>` : ""}
          <form class="form" data-form="auth">
            ${isLogin ? "" : `<label class="field"><span class="label">${copy.auth.name}</span><input class="input" name="name" autocomplete="name" maxlength="100" required /></label>`}
            <label class="field"><span class="label">${copy.auth.email}</span><input class="input" name="email" type="email" autocomplete="email" required /></label>
            <div class="field">
              <label class="label" for="auth-password">${copy.auth.password}</label>
              <div class="password-field">
                <input class="input" id="auth-password" name="password" type="${passwordType}" autocomplete="${isLogin ? "current-password" : "new-password"}" minlength="6" required${isLogin ? "" : ' aria-describedby="password-hint"'} />
                <button class="icon-btn" type="button" data-action="toggle-password" aria-pressed="${state.passwordVisible}" aria-label="${state.passwordVisible ? copy.auth.hidePassword : copy.auth.showPassword}">${icon("eye")}</button>
              </div>
              ${isLogin ? "" : `<span class="hint" id="password-hint">${copy.auth.passwordHint}</span>`}
            </div>
            ${
              isLogin
                ? `<div class="auth-row">
                    <label class="check small"><input type="checkbox" name="remember" checked /><span class="box">${icon("check")}</span><span class="check-text">${copy.auth.remember}</span></label>
                    <button class="link" type="button" data-action="reset-password">${copy.auth.forgot}</button>
                  </div>`
                : `<label class="field"><span class="label">${copy.auth.confirmPassword}</span><input class="input" name="confirm" type="${passwordType}" autocomplete="new-password" minlength="6" required /></label>
                   <label class="check small auth-agree"><input type="checkbox" name="agree" required /><span class="box">${icon("check")}</span><span class="check-text">${copy.auth.agreePrefix} ${legalLinks}</span></label>`
            }
            <button class="btn btn-primary btn-block auth-submit" type="submit">${isLogin ? copy.auth.login : copy.auth.register}</button>
          </form>
          <p class="auth-or"><span>${copy.auth.or}</span></p>
          <button class="btn btn-secondary btn-block google-button" type="button" data-action="google-login"><span class="google-g" aria-hidden="true">G</span>${copy.auth.google}</button>
          <p class="auth-switch">${isLogin ? copy.auth.noAccount : copy.auth.hasAccount} <a class="link" href="#${isLogin ? "register" : "login"}">${isLogin ? copy.auth.freeSignup : copy.auth.login}</a></p>
          <p class="hint auth-terms">${copy.auth.termsHint} ${legalLinks}.</p>
        </div>
      </div>
      <aside class="auth-aside">
        ${picture("auth", { sizes: "(max-width: 900px) 100vw, 50vw" })}
        <p>${copy.auth.aside}</p>
      </aside>
    </main>
  `;
}

function accountTabs() {
  return DEMO ? ["saved", "messages", "reviews", "profile"] : ["messages", "reviews", "profile"];
}

function AccountPage() {
  const user = state.authUser;
  if (!user) {
    return `<main id="main" tabindex="-1" class="page"><div class="container"><p class="loading">${copy.account.loading}</p></div></main>`;
  }
  const tabs = accountTabs();
  if (!tabs.includes(state.accountTab)) state.accountTab = tabs[0];
  const name = displayName(user);
  const titles = { saved: copy.account.savedTitle, messages: copy.account.messagesTitle, reviews: copy.account.reviewsTitle, profile: copy.account.profileTitle };
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container account-layout">
        <aside class="account-sidebar">
          ${
            user.photoURL
              ? `<img class="avatar" src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer" width="64" height="64" />`
              : `<span class="avatar" aria-hidden="true">${esc(name.trim().charAt(0).toUpperCase() || "T")}</span>`
          }
          <h1>${esc(name)}</h1>
          <p class="account-email">${esc(user.email || "")}</p>
          <div class="account-tabs" role="group" aria-label="${copy.nav.account}">
            ${tabs.map((tab) => `<button type="button" class="${state.accountTab === tab ? "active" : ""}" aria-pressed="${state.accountTab === tab}" data-account-tab="${tab}">${copy.account[tab]}</button>`).join("")}
          </div>
          <button class="btn btn-quiet btn-sm account-signout" type="button" data-action="logout">${copy.account.signOut}</button>
        </aside>
        <section class="account-content">
          ${needsEmailVerification(user) ? VerifyBanner() : ""}
          <h2>${titles[state.accountTab]}</h2>
          ${AccountPanel()}
        </section>
      </div>
    </main>
  `;
}

function VerifyBanner() {
  return `
    <div class="notice verify-banner">
      ${icon("mail")}
      <div><b>${copy.account.verifyTitle}</b><p>${copy.account.verifyCopy}</p></div>
      <div class="actions">
        <button class="btn btn-secondary btn-sm" type="button" data-action="resend-verification">${copy.account.verifyResend}</button>
        <button class="btn btn-secondary btn-sm" type="button" data-action="refresh-verification">${copy.account.verifyRefresh}</button>
      </div>
    </div>
  `;
}

function AccountPanel() {
  const user = state.authUser;
  if (state.accountTab === "messages") {
    if (state.inquiriesStatus === "loading" || state.inquiriesStatus === "idle") return `<p class="loading">${copy.account.messagesLoading}</p>`;
    if (state.inquiriesStatus === "error") return `<div class="empty"><p>${copy.account.messagesFailed}</p></div>`;
    if (!state.inquiries.length) {
      return `<div class="empty"><p>${copy.account.messagesEmpty}</p><a class="btn btn-primary" href="#${DEMO ? "search" : "match"}">${DEMO ? copy.account.browse : copy.account.messagesEmptyButton}</a></div>`;
    }
    return `
      <ul class="inquiry-list">
        ${state.inquiries
          .map((item) => {
            const title = item.contractorId === MATCH_ID ? copy.account.matchRequest : copy.account.requestTo(item.contractorName);
            const status = copy.account.status[item.status] ? item.status : "new";
            return `
              <li class="card inquiry-item">
                <div class="inquiry-head"><h3>${esc(title)}</h3><span class="status status-${status}">${copy.account.status[status]}</span></div>
                <p class="inquiry-meta">${[serviceLabel(item.service), formatDate(item.createdAt?.toDate?.())].filter(Boolean).map((text) => `<span>${esc(text)}</span>`).join("")}</p>
                <p class="inquiry-text">${esc(item.message)}</p>
              </li>`;
          })
          .join("")}
      </ul>
    `;
  }
  if (state.accountTab === "reviews") return DEMO ? ReviewsPanel() : LiveReviewsPanel();
  if (state.accountTab === "profile") {
    return `
      <form class="card form" data-form="profile">
        <label class="field"><span class="label">${copy.account.name}</span><input class="input" name="name" value="${esc(displayName(user))}" autocomplete="name" maxlength="100" required /></label>
        <label class="field"><span class="label">${copy.account.email}</span><input class="input" value="${esc(user.email || "")}" disabled /></label>
        <label class="field"><span class="label">${copy.account.provider}</span><input class="input" value="${esc(state.userProfile?.provider || providerLabel(user))}" disabled /></label>
        <div class="form-actions"><span></span><button class="btn btn-primary" type="submit">${copy.account.saveProfile}</button></div>
      </form>
    `;
  }
  const saved = contractors.filter((item) => state.saved.has(item.id));
  if (!saved.length) return `<div class="empty"><p>${copy.account.savedEmpty}</p><a class="btn btn-primary" href="#search">${copy.account.browse}</a></div>`;
  return `<div class="contractor-list">${saved.map(ContractorCard).join("")}</div>`;
}

// ---------------------------------------------------------------------------
// Demo only: two-way reviews in the account
// ---------------------------------------------------------------------------

// Finished projects where both reviews are in, newest first.
function publishedPairs() {
  return state.finished.filter((item) => item.yours && item.theirs).sort((a, b) => b.completed.localeCompare(a.completed));
}

// What contractors have said about the signed-in homeowner: the average
// overall rating and the average of each area, or null before any review.
function clientRating() {
  const reviews = publishedPairs().map((item) => item.theirs);
  if (!reviews.length) return null;
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    count: reviews.length,
    rating: mean(reviews.map((review) => review.rating)),
    scores: copy.reviews.clientCategories.map((_, index) => mean(reviews.map((review) => review.scores[index]))),
  };
}

// Five radio buttons drawn as stars. `value` is the current choice (0 = none).
function StarInput(name, value, legend) {
  return `
    <div class="star-input" role="radiogroup" aria-label="${legend}">
      ${[1, 2, 3, 4, 5]
        .map((n) => `<label class="star${n <= value ? " on" : ""}"><input type="radio" name="${name}" value="${n}"${n === value ? " checked" : ""} /><span class="sr-only">${copy.reviews.stars(n)}</span>${icon("star")}</label>`)
        .join("")}
    </div>`;
}

function ReviewForm(item, contractor) {
  const draft = state.reviewDraft;
  return `
    <form class="form review-form" data-form="review" data-project="${item.id}" novalidate>
      <fieldset class="field"${draft.errors.rating ? ' aria-describedby="review-rating-error"' : ""}>
        <legend>${copy.reviews.overall}</legend>
        ${fieldError("review-rating-error", draft.errors.rating)}
        ${StarInput("rating", draft.rating, copy.reviews.overall)}
      </fieldset>
      <div class="score-inputs"${draft.errors.scores ? ' aria-describedby="review-scores-error"' : ""}>
        ${copy.reviews.categories.map((label, index) => `<div class="score-input"><span class="label" id="score-label-${index}">${label}</span>${StarInput(`score${index}`, draft.scores[index], label)}</div>`).join("")}
      </div>
      ${fieldError("review-scores-error", draft.errors.scores)}
      <label class="field">
        <span class="label">${copy.reviews.text}</span>
        <textarea class="input" name="text" rows="5" maxlength="2000"${draft.errors.text ? ' aria-invalid="true" aria-describedby="review-text-error"' : ' aria-describedby="review-text-hint"'}>${esc(draft.text)}</textarea>
        ${draft.errors.text ? fieldError("review-text-error", draft.errors.text) : `<span class="hint" id="review-text-hint">${copy.reviews.textHint}</span>`}
      </label>
      <p class="hint">${esc(copy.reviews.publishNote(contractor.name))} ${ReviewTermsNote()}</p>
      <div class="form-actions">
        <button class="btn btn-secondary" type="button" data-action="review-cancel">${copy.reviews.cancel}</button>
        <button class="btn btn-primary" type="submit">${copy.reviews.publish}</button>
      </div>
    </form>`;
}

// The homeowner's rating as a client: `rating` is { count, rating, scores } or
// null before any review. `note` says who sees it; `none` replaces it without one.
function ClientRatingCard(rating, note, none) {
  return `
    <div class="card client-rating">
      <div class="client-rating-main">
        ${rating ? `<p class="big-rating">${icon("star")}<b>${rating.rating.toFixed(1)}</b></p>` : ""}
        <div>
          <h3>${copy.reviews.clientRating}</h3>
          <p>${rating ? `${copy.reviews.clientRatingCount(rating.count)} ${note}` : none}</p>
        </div>
      </div>
      ${rating ? ScoreList(copy.reviews.clientCategories, rating.scores) : ""}
    </div>`;
}

function ReviewsPanel() {
  const rating = clientRating();
  const waiting = state.finished.filter((item) => !item.yours);
  const pairs = publishedPairs();
  const projectMeta = (item, contractor) => `<p class="inquiry-meta"><a class="link" href="${hrefFor("profile", contractor.id)}">${esc(contractor.name)}</a><span>${serviceLabel(item.service)}</span><span>${copy.reviews.completed(formatDate(item.completed))}</span></p>`;
  return `
    ${ClientRatingCard(rating, copy.reviews.clientRatingNote, copy.reviews.clientRatingNone)}
    ${
      waiting.length
        ? `<h3 class="sub-title">${copy.reviews.waitingTitle}</h3>
           <ul class="review-pairs">
             ${waiting
               .map((item) => {
                 const contractor = contractorById(item.contractorId);
                 const writing = state.reviewDraft?.id === item.id;
                 return `
                   <li class="card review-pending" id="review-${item.id}">
                     <h4>${esc(item.title)}</h4>
                     ${projectMeta(item, contractor)}
                     <p class="notice">${icon("hidden")}<span>${esc(copy.reviews.waitingTheirs(contractor.name, formatDate(item.closes)))}</span></p>
                     ${writing ? ReviewForm(item, contractor) : `<button class="btn btn-primary" type="button" data-review-start="${item.id}">${copy.reviews.write}</button>`}
                   </li>`;
               })
               .join("")}
           </ul>`
        : ""
    }
    ${
      pairs.length
        ? `<h3 class="sub-title">${copy.reviews.publishedTitle}</h3>
           <ul class="review-pairs">
             ${pairs
               .map((item) => {
                 const contractor = contractorById(item.contractorId);
                 return `
                   <li class="card review-pair" id="review-${item.id}">
                     <h4>${esc(item.title)}</h4>
                     ${projectMeta(item, contractor)}
                     ${state.revealed === item.id ? `<p class="notice notice-ok" role="status">${icon("check")}<span>${esc(copy.reviews.revealed(contractor.name))}</span></p>` : ""}
                     <div class="pair-grid">
                       <div class="pair-side">
                         <p class="pair-label">${copy.reviews.youWrote}</p>
                         ${Stars(item.yours.rating)}
                         ${ScoreChips(copy.reviews.categories, item.yours.scores)}
                         <p class="review-text">${esc(item.yours.text)}</p>
                         ${item.yours.reply ? ReplyBlock(contractor.name, item.yours.reply) : ""}
                       </div>
                       <div class="pair-side pair-theirs">
                         <p class="pair-label">${esc(copy.reviews.theyWrote(contractor.name))}</p>
                         ${Stars(item.theirs.rating)}
                         ${ScoreChips(copy.reviews.clientCategories, item.theirs.scores)}
                         <p class="review-text">${esc(item.theirs.text)}</p>
                       </div>
                     </div>
                   </li>`;
               })
               .join("")}
           </ul>`
        : ""
    }
    ${!waiting.length && !pairs.length ? `<div class="empty"><p>${copy.reviews.empty}</p></div>` : ""}
  `;
}

function startReview(id) {
  state.reviewDraft = { id, rating: 0, scores: copy.reviews.categories.map(() => 0), text: "", errors: {} };
  render();
  app.querySelector(`#review-${CSS.escape(id)} .star-input input`)?.focus();
}

async function submitReview(form) {
  const draft = state.reviewDraft;
  const item = state.finished.find((entry) => entry.id === form.dataset.project);
  if (!draft || !item) return;
  draft.text = formValues(form).text || "";
  draft.errors = {};
  if (!draft.rating) draft.errors.rating = copy.reviews.errors.rating;
  if (draft.scores.some((score) => !score)) draft.errors.scores = copy.reviews.errors.scores;
  if (draft.text.length < 20) draft.errors.text = copy.reviews.errors.text;
  // The same text check as on the public site (see submitLiveReview).
  if (!draft.errors.text) {
    const problem = reviewTextProblem(draft.text);
    if (problem) draft.errors.text = copy.reviews.errors[problem];
  }
  if (Object.keys(draft.errors).length) {
    render();
    const first = draft.errors.rating ? '[name="rating"]' : draft.errors.scores ? `[name="score${draft.scores.findIndex((score) => !score)}"]` : '[name="text"]';
    app.querySelector(`form[data-form="review"] ${first}`)?.focus();
    return;
  }
  const contractor = contractorById(item.contractorId);
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const review = { rating: draft.rating, scores: [...draft.scores], date, text: draft.text };
  const sent = await sendDocument(form.querySelector('[type="submit"]'), "reviews", { contractorId: contractor.id, project: item.id, ...review }, copy.reviews.publishing);
  if (!sent) return;
  item.yours = review;
  // The new review also appears at the top of the contractor's profile.
  const user = state.authUser;
  const [first = "", last = ""] = displayName(user).split(" ");
  contractor.reviews = [{ name: last ? `${first} ${last[0]}.` : first, area: demoData.demoUser.area, service: item.service, date: date.slice(0, 7), rating: review.rating, text: review.text }, ...contractor.reviews];
  contractor.reviewCount += 1;
  state.reviewDraft = null;
  state.revealed = item.id;
  render();
  toast(sentMessage(copy.reviews.published));
  const card = document.getElementById(`review-${item.id}`);
  card?.scrollIntoView({ block: "start" });
  card?.setAttribute("tabindex", "-1");
  card?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Public site: two-way reviews in the account (data in loadLiveReviews)
// ---------------------------------------------------------------------------

// Homeowners rate the contractor in five areas, contractors the client in four.
const scoreLabels = (side) => (side === "homeowner" ? copy.reviews.categories : copy.reviews.clientCategories);

// Stars and scores can be shown, and averaged, only when they have the shape
// the rules give them; staff could have changed a review by hand.
function wellFormed(review, side) {
  const errors = validateReview(review, side);
  return !errors.rating && !errors.scores;
}

// jobStage() counts a sent review as published once this device's clock passes
// the deadline. A clock running ahead gets there before the server does, and
// the server still hides the other review: the job is shown as waiting until then.
function liveStage(item, now) {
  const stage = jobStage({ ...item, now });
  return stage === "published" && item.other.state === "hidden" ? "sent" : stage;
}

// A review being written stays open when this device's clock passes the
// deadline: the server decides whether it is accepted (see LiveReviewForm).
function shownStage(item, now) {
  const stage = liveStage(item, now);
  return stage === "closed" && state.live.draft?.jobId === item.job.id ? "write" : stage;
}

// One side of a pair: who wrote it, the stars, the scores and the text.
function LiveSide(label, review, side, theirs = false) {
  const shaped = wellFormed(review, side);
  return `
    <div class="pair-side${theirs ? " pair-theirs" : ""}">
      <p class="pair-label">${esc(label)}</p>
      ${shaped ? `${Stars(review.rating)}${ScoreChips(scoreLabels(side), review.scores)}` : ""}
      <p class="review-text">${esc(review.text)}</p>
    </div>`;
}

function LiveReviewForm(item) {
  const draft = state.live.draft;
  const live = copy.liveReviews;
  const homeowner = item.role === "homeowner";
  const late = Date.now() >= reviewDeadline(item.job);
  return `
    <form class="form review-form" data-form="review" data-job="${esc(item.job.id)}" novalidate>
      <fieldset class="field"${draft.errors.rating ? ' aria-describedby="review-rating-error"' : ""}>
        <legend>${copy.reviews.overall}</legend>
        ${fieldError("review-rating-error", draft.errors.rating)}
        ${StarInput("rating", draft.rating, copy.reviews.overall)}
      </fieldset>
      <div class="score-inputs"${draft.errors.scores ? ' aria-describedby="review-scores-error"' : ""}>
        ${scoreLabels(item.role).map((label, index) => `<div class="score-input"><span class="label" id="score-label-${index}">${label}</span>${StarInput(`score${index}`, draft.scores[index], label)}</div>`).join("")}
      </div>
      ${fieldError("review-scores-error", draft.errors.scores)}
      <label class="field">
        <span class="label">${homeowner ? copy.reviews.text : live.clientText}</span>
        <textarea class="input" name="text" rows="5" maxlength="2000"${draft.errors.text ? ' aria-invalid="true" aria-describedby="review-text-error"' : ' aria-describedby="review-text-hint"'}>${esc(draft.text)}</textarea>
        ${draft.errors.text ? fieldError("review-text-error", draft.errors.text) : `<span class="hint" id="review-text-hint">${homeowner ? copy.reviews.textHint : live.clientTextHint}</span>`}
      </label>
      ${late ? `<p class="notice" id="review-late-note">${icon("clock")}<span>${live.lateNote}</span></p>` : ""}
      <p class="hint">${live.sendNote} ${ReviewTermsNote()}</p>
      <div class="form-actions">
        <button class="btn btn-secondary" type="button" data-action="review-cancel">${copy.reviews.cancel}</button>
        <button class="btn btn-primary" type="submit"${late ? ' aria-describedby="review-late-note"' : ""}>${live.send}</button>
      </div>
    </form>`;
}

function LiveReviewCard(item, stage, now) {
  const live = copy.liveReviews;
  const { job, role, own, other } = item;
  const homeowner = role === "homeowner";
  // The other side of the job, by the name staff entered for it.
  const name = homeowner ? job.contractorName : job.homeownerDisplay;
  const deadline = formatDate(new Date(reviewDeadline(job)));
  const completed = formatDate(new Date(toMillis(job.completedAt)));
  const who = homeowner ? `<a class="link" href="${hrefFor("profile", job.contractorUid)}">${esc(name)}</a>` : `<span>${esc(name)}</span>`;
  // A service staff typed wrong is left out, not shown as an empty gap.
  const service = serviceLabel(job.service);
  const meta = `<p class="inquiry-meta">${who}${service ? `<span>${service}</span>` : ""}${stage === "upcoming" ? "" : `<span>${copy.reviews.completed(completed)}</span>`}</p>`;
  const mine = () => LiveSide(copy.reviews.youWrote, own, role);
  const theirs = () => LiveSide(copy.reviews.theyWrote(name), other.review, otherSide(role), true);
  let body = "";
  if (stage === "write") {
    body = `
      ${other.state === "hidden" ? `<p class="notice">${icon("hidden")}<span>${esc(live.theyWroteHidden(name, deadline))}</span></p>` : `<p class="notice">${icon("clock")}<span>${esc(live.deadline(deadline))}</span></p>`}
      ${state.live.draft?.jobId === job.id ? LiveReviewForm(item) : `<button class="btn btn-primary" type="button" data-review-start="${esc(job.id)}">${copy.reviews.write}</button>`}`;
  } else if (stage === "sent") {
    body = `<p class="notice notice-ok">${icon("check")}<span>${esc(live.sent(name, deadline))}</span></p>${mine()}`;
  } else if (stage === "published") {
    const missing = `<div class="pair-side pair-theirs"><p class="pair-label">${esc(copy.reviews.theyWrote(name))}</p><p>${esc(live.didNotReview(name))}</p></div>`;
    // Only once the homeowner's own review is on the profile (see watchJobReviews):
    // paired, which a device clock behind the server's cannot hide, or visible by now.
    const onProfile = homeowner && onPublicProfile(own, now);
    body = `<div class="pair-grid">${mine()}${other.state === "visible" ? theirs() : missing}</div>${onProfile ? `<p class="hint">${live.onProfile}</p>` : ""}`;
  } else if (stage === "closed") {
    body = `<p>${esc(live.closed(deadline))}</p>${other.state === "visible" ? theirs() : ""}`;
  } else {
    body = `<p>${esc(live.upcoming(completed))}</p>`;
  }
  return `
    <li class="card ${stage === "published" ? "review-pair" : "review-pending"}" id="review-${esc(job.id)}">
      <h4>${esc(job.title)}</h4>
      ${meta}
      ${body}
    </li>`;
}

// Account → Reviews on the public site. Jobs are grouped by where their
// reviews stand; a contractor who is also a homeowner sees both kinds of job.
function LiveReviewsPanel() {
  const live = copy.liveReviews;
  const { status, isContractor, items } = state.live;
  if (status === "error") {
    return `<div class="empty"><p>${live.loadFailed}</p><button class="btn btn-secondary" type="button" data-action="live-retry">${live.retry}</button></div>`;
  }
  if (status !== "ready") return `<p class="loading">${live.reviewsLoading}</p>`;
  const profile = isContractor ? `<p><a class="link" href="${hrefFor("profile", state.authUser.uid)}">${live.yourProfile}</a></p>` : "";
  if (!items.length) return `${profile}<div class="empty"><p>${copy.reviews.empty}</p></div>`;
  const now = Date.now();
  const groups = { write: [], sent: [], published: [], closed: [], upcoming: [] };
  items.forEach((item) => groups[shownStage(item, now)].push(item));
  const titles = { write: copy.reviews.waitingTitle, sent: live.sentTitle, published: copy.reviews.publishedTitle, closed: live.closedTitle, upcoming: live.upcomingTitle };
  // What contractors have said about this user as a client, once it can be read.
  const homeownerItems = items.filter((item) => item.role === "homeowner");
  const aboutMe = homeownerItems.filter((item) => item.other.state === "visible" && wellFormed(item.other.review, "contractor")).map((item) => item.other.review);
  const rating = summarize(aboutMe, copy.reviews.clientCategories.length);
  return `
    ${profile}
    ${homeownerItems.length ? ClientRatingCard(rating, live.clientRatingNote, live.clientRatingNone) : ""}
    ${Object.entries(groups)
      .filter(([, list]) => list.length)
      .map(([stage, list]) => `<h3 class="sub-title">${titles[stage]}</h3><ul class="review-pairs">${list.map((item) => LiveReviewCard(item, stage, now)).join("")}</ul>`)
      .join("")}
  `;
}

function startLiveReview(jobId) {
  const item = state.live.items.find((entry) => entry.job.id === jobId);
  if (!item) return;
  state.live.draft = { jobId, rating: 0, scores: scoreLabels(item.role).map(() => 0), text: "", errors: {} };
  render();
  app.querySelector(`#review-${CSS.escape(jobId)} .star-input input`)?.focus();
}

// Checks the review, sends it (see sendLiveReview), then reloads the tab so
// it shows what is stored, and moves to the job's card.
async function submitLiveReview(form) {
  const draft = state.live.draft;
  const item = state.live.items.find((entry) => entry.job.id === form.dataset.job);
  if (!draft || !item || draft.jobId !== item.job.id) return;
  draft.text = formValues(form).text || "";
  const messages = {
    rating: copy.reviews.errors.rating,
    scores: item.role === "homeowner" ? copy.reviews.errors.scores : copy.liveReviews.clientScoresError,
    text: copy.reviews.errors.text,
  };
  draft.errors = Object.fromEntries(Object.keys(validateReview(draft, item.role)).map((key) => [key, messages[key]]));
  // A text of the right length can still break the rules for reviews (phone
  // numbers, links, insults): refused here, as the rules cannot check it.
  if (!draft.errors.text) {
    const problem = reviewTextProblem(draft.text);
    if (problem) draft.errors.text = copy.reviews.errors[problem];
  }
  if (Object.keys(draft.errors).length) {
    render();
    const first = draft.errors.rating ? '[name="rating"]' : draft.errors.scores ? `[name="score${draft.scores.findIndex((score) => !score)}"]` : '[name="text"]';
    app.querySelector(`form[data-form="review"] ${first}`)?.focus();
    return;
  }
  const button = form.querySelector('[type="submit"]');
  const uid = state.authUser.uid;
  let send = null;
  let published = false;
  setBusy(button, true, copy.liveReviews.sending);
  try {
    if (navigator.onLine === false) throw new AppError("app/offline");
    const firebase = await requireFirebase();
    send = liveReviewSend(firebase, item, draft, uid);
    send.waiting += 1;
    try {
      published = await withTimeout(send.promise, SEND_TIMEOUT);
    } finally {
      send.waiting -= 1;
    }
  } catch (error) {
    console.error("Could not send review", error);
    if (error?.code === "app/timeout") {
      toast(copy.errors.sendSlow);
      watchLateReview(send, item.job.id, uid);
    } else {
      toast(reviewSendError(error));
    }
    return;
  } finally {
    setBusy(button, false);
  }
  toast(published ? copy.reviews.published : copy.liveReviews.sentToast);
  if (state.authUser?.uid !== uid) return;
  // Starts again from "loading", which also drops the finished draft.
  const reload = loadLiveReviews();
  if (state.route === "account") render();
  await reload;
  if (state.route === "account" && state.accountTab === "reviews") scrollToId(`review-${item.job.id}`);
}

// Reviews still on their way, by user and review: { promise, waiting, late }.
// After "This is taking longer than usual" the form can be sent again; that
// waits for the same write instead of starting a second one, which the rules
// would refuse once the first is stored (a review is written once).
const sendingReviews = new Map();

const sendKey = (uid, { job, role }) => `${uid}|${reviewId(job.id, role)}`;

function liveReviewSend(firebase, item, draft, uid) {
  const key = sendKey(uid, item);
  let send = sendingReviews.get(key);
  if (!send) {
    send = { promise: sendLiveReview(firebase, item, draft, uid), waiting: 0, late: false };
    sendingReviews.set(key, send);
    const done = () => sendingReviews.delete(key);
    send.promise.then(done, done);
  }
  return send;
}

// A review the form stopped waiting for. When it is stored, the tab is loaded
// again (now, or on the next visit) so it no longer offers to write it, unless
// the review of another job is being written: then only this job's card is
// read again (see showSentReview), so nothing typed there is lost. When it
// fails, the user is told after all. A form sent again while it is on its way
// waits for it too, and then reports the result itself.
function watchLateReview(send, jobId, uid) {
  if (send.late) return;
  send.late = true;
  // The result is reported here: no form is waiting for it again, and the same account is signed in.
  const reportHere = () => !send.waiting && state.authUser?.uid === uid;
  send.promise.then(
    () => {
      if (!reportHere()) return;
      // Only a loaded tab has a review being written (a load on its way has none).
      if (state.live.draft && state.live.draft.jobId !== jobId) return void showSentReview(state.live, jobId);
      // A new state, not just "idle": a load still on its way may have read the tab before the review was stored.
      state.live = newLive();
      if (state.route === "account") render();
    },
    (error) => {
      if (!reportHere()) return;
      console.error("Could not send review", error);
      toast(reviewSendError(error));
    },
  );
}

// The send of the review being written, while it is on its way. A redraw then
// would undo its form's "Sending…" state, and the tab is loaded again once it
// is stored.
function pendingSend(live) {
  const writing = live.draft && live.items.find((entry) => entry.job.id === live.draft.jobId);
  return writing ? sendingReviews.get(sendKey(state.authUser.uid, writing)) : null;
}

// After a review sent late is stored, reads its job's reviews again and redraws
// that card where it is, as the job's watch does (see watchJobReviews), so the
// review being written for another job keeps its stars, text and focus. Not
// while that one is on its way (see pendingSend): this waits until its result
// has been handled, which loads the tab again when it is stored. Like a load,
// it publishes a pair left half-published (see finishPublishing). The job's
// watch carries on: with this side's review stored, it waits for the same
// things as before (the other side's review, the deadline). A read that fails
// is tried again while the tab stays the same.
async function showSentReview(live, jobId) {
  const item = live.items.find((entry) => entry.job.id === jobId);
  const current = () => state.live === live && live.items.includes(item);
  if (!item || !current()) return;
  const again = (delay) => setTimeout(() => showSentReview(live, jobId), delay);
  const send = pendingSend(live);
  if (send) {
    send.promise.then(() => again(0), () => again(0));
    return;
  }
  try {
    let updated = await loadJobReviews(fb, item.job, item.role);
    if (current()) updated = (await publishPair(fb, updated, state.authUser.uid)) || updated;
    if (!current()) return;
    // A send of the other review began meanwhile: wait for it instead.
    if (pendingSend(live)) return void again(0);
    Object.assign(item, updated);
    if (state.route === "account") render();
  } catch {
    if (current()) again(30000);
  }
}

// Refused by the rules (sendLiveReview has already tried twice): trying again
// will not help, unlike a connection that failed.
function reviewSendError(error) {
  return error?.code === "permission-denied" ? copy.liveReviews.refused : copy.errors.sendFailed;
}

// Account → Reviews is loaded again each time it is opened, so a tab left open
// does not go on showing what was true then. Not while a review is being
// written: the form would be lost.
function reloadLiveReviews() {
  if (state.live.status === "error" || (state.live.status === "ready" && !state.live.draft)) state.live.status = "idle";
}

// ---------------------------------------------------------------------------
// Demo only: directory and contractor profiles
// ---------------------------------------------------------------------------

function filteredContractors(postal) {
  const { service, city, rating, sort } = state.dir;
  let list = contractors.filter((item) => (!service || item.services.includes(service)) && (!city || item.city === city) && item.rating >= rating);
  if (sort === "rating") list = [...list].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  if (sort === "reviews") list = [...list].sort((a, b) => b.reviewCount - a.reviewCount);
  if (postal.city) list = [...list].sort((a, b) => Number(b.city === postal.city) - Number(a.city === postal.city));
  return list;
}

function DirectoryPage() {
  const dir = state.dir;
  const postal = parsePostal(dir.postal);
  const list = filteredContractors(postal);
  const cities = [...new Set(contractors.map((item) => item.city))].sort();
  const near = postal.city && list.some((item) => item.city === postal.city) ? ` ${copy.directory.nearFirst(postal.city)}` : "";
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        ${PageHead(copy.directory.title, copy.directory.lead)}
        <nav class="chip-row" aria-label="${copy.directory.service}">
          <a class="chip" href="#search"${dir.service ? "" : ' aria-current="page"'}>${copy.directory.allServices}</a>
          ${serviceKeys.map((key) => `<a class="chip" href="${hrefFor("search", key)}"${dir.service === key ? ' aria-current="page"' : ""}>${serviceShort(key)}</a>`).join("")}
        </nav>
        <form class="filters" data-form="directory" role="search" novalidate>
          <label class="field"><span class="label">${copy.directory.city}</span>
            <select class="input" name="city" data-action="dir-filter">
              <option value="">${copy.directory.allCities}</option>
              ${cities.map((name) => `<option value="${esc(name)}"${dir.city === name ? " selected" : ""}>${esc(name)}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span class="label">${copy.directory.rating}</span>
            <select class="input" name="rating" data-action="dir-filter">
              <option value="0">${copy.directory.anyRating}</option>
              ${[4.5, 4.8].map((value) => `<option value="${value}"${dir.rating === value ? " selected" : ""}>${copy.directory.ratingAtLeast(value)}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span class="label">${copy.directory.sort}</span>
            <select class="input" name="sort" data-action="dir-filter">
              ${copy.directory.sorts.map(([value, label]) => `<option value="${value}"${dir.sort === value ? " selected" : ""}>${label}</option>`).join("")}
            </select>
          </label>
          <div class="field">
            <label class="label" for="dir-postal">${copy.directory.postal}</label>
            <div class="inline-field">
              <input class="input" id="dir-postal" name="postal" value="${esc(dir.postal)}" autocomplete="postal-code" maxlength="7" placeholder="M5V"${dir.postalError ? ' aria-invalid="true" aria-describedby="dir-postal-error"' : ""} />
              <button class="btn btn-secondary" type="submit">${copy.directory.apply}</button>
            </div>
            ${fieldError("dir-postal-error", dir.postalError)}
          </div>
        </form>
        <p class="result-count" aria-live="polite">${copy.directory.count(list.length)}.${esc(near)}</p>
        ${
          list.length
            ? `<div class="contractor-list">${list.map(ContractorCard).join("")}</div>`
            : `<div class="empty"><p>${copy.directory.empty}</p><button class="btn btn-secondary" type="button" data-action="clear-filters">${copy.directory.clear}</button></div>`
        }
      </div>
    </main>
  `;
}

function ProfilePage() {
  const contractor = contractorById(state.param);
  const tabs = ["projects", "reviews", "about"];
  const cover = serviceImage[contractor.services[0]];
  const coverIndex = contractors.filter((item) => serviceImage[item.services[0]] === cover).indexOf(contractor);
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        <a class="back-link" href="#search">${icon("back")}${copy.profile.back}</a>
        <header class="profile-head">
          <div class="profile-cover">${framedPicture(cover, coverIndex, { eager: true, sizes: "(max-width: 900px) 150vw, 780px" })}</div>
          <div class="profile-summary">
            <div class="profile-title">${monogram(contractor)}<div><h1>${esc(contractor.name)}</h1><p class="contractor-tagline">${esc(contractor.tagline)}</p></div></div>
            ${Rating(contractor)}
            <ul class="facts">
              <li>${icon("pin")}<span>${esc(contractor.city)}</span></li>
              <li>${icon("calendar")}<span>${copy.profile.founded(contractor.founded)}</span></li>
              <li>${icon("people")}<span>${copy.profile.crew(contractor.crew)}</span></li>
              <li>${icon("clock")}<span>${copy.profile.replies(contractor.replies)}</span></li>
            </ul>
            <div class="actions">
              <button class="btn btn-primary" type="button" data-contact="${contractor.id}">${copy.profile.contact}</button>
              ${SaveButton(contractor, true)}
            </div>
          </div>
        </header>
        <div class="tabs" role="group" aria-label="${esc(contractor.name)}">
          ${tabs.map((tab) => `<button type="button" class="${state.profileTab === tab ? "active" : ""}" aria-pressed="${state.profileTab === tab}" data-profile-tab="${tab}">${copy.profile.tabs[tab]}${tab === "reviews" ? ` <span class="count">${contractor.reviewCount}</span>` : ""}</button>`).join("")}
        </div>
        ${ProfilePanel(contractor)}
      </div>
    </main>
  `;
}

function ProfilePanel(contractor) {
  if (state.profileTab === "about") {
    return `
      <section class="about-panel">
        <div class="prose"><h2>${copy.profile.aboutTitle(esc(contractor.name))}</h2>${contractor.about.map((text) => `<p>${esc(text)}</p>`).join("")}</div>
        <dl class="spec">
          <div><dt>${copy.profile.services}</dt><dd>${contractor.services.map(serviceLabel).join(", ")}</dd></div>
          <div><dt>${copy.profile.areas}</dt><dd>${contractor.areas.map(esc).join(", ")}</dd></div>
          <div><dt>${copy.profile.credentials}</dt><dd><ul class="plain-list dark">${contractor.credentials.map((text) => `<li>${icon("shield")}<span>${esc(text)}</span></li>`).join("")}</ul></dd></div>
        </dl>
      </section>
    `;
  }
  if (state.profileTab === "reviews") {
    return `
      <section class="reviews-panel">
        <div class="reviews-summary">
          <div class="reviews-total">
            <p class="big-rating">${icon("star")}<b>${contractor.rating.toFixed(1)}</b></p>
            <p class="result-count">${copy.profile.reviewsSummary(contractor.rating.toFixed(1), contractor.reviewCount)}. ${copy.profile.reviewsShown(contractor.reviews.length, contractor.reviewCount)}.</p>
          </div>
          <div>
            <h2 class="mini-title">${copy.reviews.breakdown}</h2>
            ${ScoreList(copy.reviews.categories, contractor.scores)}
          </div>
          <div class="reviews-how">
            <h2 class="mini-title">${copy.reviews.howTitle}</h2>
            <p>${copy.reviews.howText}</p>
            <a class="link" href="${hrefFor("how", "reviews")}">${copy.reviews.howLink}</a>
          </div>
        </div>
        <div class="review-list">${contractor.reviews.map((review) => ReviewCard(review, { replyFrom: contractor.name })).join("")}</div>
      </section>
    `;
  }
  return `
    <section class="project-grid">
      ${contractor.projects
        .map(
          (project, index) => `
            <article class="project-card">
              ${finishBoard(`${contractor.id}-${index}`, project.finishes, index)}
              <div>
                <span class="tag">${serviceShort(project.service)}</span>
                <h2>${esc(project.title)}</h2>
                <p class="project-meta">${esc(copy.profile.projectMeta(project.area, project.weeks))}</p>
                <p>${esc(project.summary)}</p>
                <ul class="tags">${project.finishes.map((text) => `<li>${esc(text)}</li>`).join("")}</ul>
                ${project.tour ? `<button class="btn btn-secondary btn-sm tour-open" type="button" data-tour-open="${contractor.id}:${index}" aria-label="${esc(copy.tour.openLabel(project.title))}">${icon("cube")}${copy.tour.open}</button>` : ""}
              </div>
            </article>`,
        )
        .join("")}
    </section>
  `;
}

// The profile's meta description: the first paragraph of the intro, clipped
// (see metaDescription), or a line built from the name when there is no intro.
function liveProfileDescription() {
  const contractor = state.liveProfile?.contractor;
  if (!contractor) return "";
  return metaDescription(contractor.intro) || metaDescription(copy.liveReviews.profileDescription(contractor.name));
}

// The public site's contractor profile (see loadLiveProfile): the business
// details staff approved and the reviews homeowners have published.
function LiveProfilePage() {
  const { status, contractor, reviews, reviewsError } = state.liveProfile || {};
  const live = copy.liveReviews;
  if (status !== "ready") {
    const body = status === "error" ? `<div class="empty"><p>${live.failed}</p></div>` : `<p class="loading">${live.loading}</p>`;
    return `<main id="main" tabindex="-1" class="page"><div class="container">${body}</div></main>`;
  }
  // Null when there is nothing to average, and when the list could not be
  // loaded: then nothing but the "could not be loaded" line is shown.
  const summary = reviewsError ? null : summarize(reviews, copy.reviews.categories.length);
  const services = contractor.services.map(serviceLabel).join(", ");
  const facts = [
    services ? `<div><dt>${live.servicesLabel}</dt><dd>${services}</dd></div>` : "",
    contractor.area ? `<div><dt>${live.areaLabel}</dt><dd>${esc(contractor.area)}</dd></div>` : "",
  ].join("");
  // A colour of its own for each contractor, the same on every visit.
  const tone = [...state.liveProfile.uid].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6;
  let total = `<p>${live.noReviews}</p>`;
  if (reviewsError) total = `<p class="notice">${icon("info")}<span>${live.reviewsFailed}</span></p>`;
  else if (summary) total = `<p class="big-rating">${icon("star")}<b>${summary.rating.toFixed(1)}</b><span class="sr-only"> ${copy.reviews.outOfFive("")}</span></p><p class="result-count">${live.reviewCount(summary.count)}</p>`;
  return `
    <main id="main" tabindex="-1" class="page">
      <div class="container">
        <section class="about-panel">
          <div class="prose">
            <div class="profile-title">${monogram({ name: contractor.name, tone })}<h1>${esc(contractor.name)}</h1></div>
            ${contractor.intro.split(/\n+/).filter((text) => text.trim()).map((text) => `<p>${esc(text)}</p>`).join("")}
            <div class="actions"><a class="btn btn-primary" href="#match">${live.request}</a></div>
            <p class="hint">${esc(live.requestNote(contractor.name))}</p>
          </div>
          ${facts ? `<dl class="spec">${facts}</dl>` : ""}
        </section>
        <section class="reviews-panel">
          <div class="reviews-summary">
            <div class="reviews-total">${total}</div>
            ${summary ? `<div><h2 class="mini-title">${copy.reviews.breakdown}</h2>${ScoreList(copy.reviews.categories, summary.scores)}</div>` : ""}
            <div class="reviews-how">
              <h2 class="mini-title">${copy.reviews.howTitle}</h2>
              <p>${copy.reviews.howText}</p>
              <a class="link" href="${hrefFor("how", "reviews")}">${copy.reviews.howLink}</a>
            </div>
          </div>
          ${
            summary
              ? `<h2 class="sub-title">${live.reviewsTitle}</h2><div class="review-list">${reviews
                  .map((review) => {
                    const created = toMillis(review.createdAt);
                    return ReviewCard({ name: review.authorDisplay, area: "", service: review.service, date: created === null ? null : new Date(created), rating: review.rating, text: review.text });
                  })
                  .join("")}</div>`
              : ""
          }
        </section>
      </div>
    </main>
  `;
}

function InquiryDialog(contractor) {
  const user = state.authUser;
  const defaultService = contractor.services.includes(state.dir.service) ? state.dir.service : contractor.services[0];
  return `
    <dialog class="dialog" aria-labelledby="inquiry-title">
      <form class="form" data-form="inquiry" data-contractor="${contractor.id}">
        <div class="dialog-head">
          <h2 id="inquiry-title">${esc(copy.inquiry.title(contractor.name))}</h2>
          <button class="icon-btn" type="button" data-action="close-dialog" aria-label="${copy.inquiry.close}">${icon("close")}</button>
        </div>
        <p>${copy.inquiry.lead}</p>
        ${user && clientRating() ? `<p class="hint client-note">${icon("star")}<span>${esc(copy.reviews.seenByContractor(clientRating().rating.toFixed(1)))}</span></p>` : ""}
        <div class="field-pair">
          <label class="field"><span class="label">${copy.inquiry.name}</span><input class="input" name="name" autocomplete="name" maxlength="100" value="${esc(user ? displayName(user) : "")}" required /></label>
          <label class="field"><span class="label">${copy.inquiry.email}</span><input class="input" name="email" type="email" autocomplete="email" maxlength="200" value="${esc(user?.email || "")}" required /></label>
        </div>
        <div class="field-pair">
          <label class="field"><span class="label">${copy.inquiry.phone}</span><input class="input" name="phone" type="tel" autocomplete="tel" maxlength="40" /></label>
          <label class="field"><span class="label">${copy.inquiry.postal}</span><input class="input" name="postal" autocomplete="postal-code" maxlength="7" value="${esc(state.dir.postal)}" /></label>
        </div>
        <label class="field"><span class="label">${copy.inquiry.service}</span>
          <select class="input" name="service">${serviceKeys.map((key) => `<option value="${key}"${key === defaultService ? " selected" : ""}>${serviceLabel(key)}</option>`).join("")}</select>
        </label>
        <label class="field"><span class="label">${copy.inquiry.message}</span><textarea class="input" name="message" rows="5" maxlength="4000" aria-describedby="inquiry-hint" required></textarea><span class="hint" id="inquiry-hint">${copy.inquiry.messageHint}</span></label>
        <div class="form-actions">
          <button class="btn btn-secondary" type="button" data-action="close-dialog">${copy.inquiry.cancel}</button>
          <button class="btn btn-primary" type="submit">${copy.inquiry.submit}</button>
        </div>
      </form>
    </dialog>
  `;
}

// ---------------------------------------------------------------------------
// Data: profiles, saved contractors, requests
// ---------------------------------------------------------------------------

// With `strict`, a failed write is thrown instead of being papered over.
async function saveUserProfile(user, extra = {}, { strict = false } = {}) {
  if (!fb?.db || !user) return null;
  const ref = fb.doc(fb.db, "users", user.uid);
  const payload = {
    uid: user.uid,
    name: extra.name || user.displayName || user.email?.split("@")[0] || "",
    email: user.email || "",
    photoURL: user.photoURL || "",
    provider: providerLabel(user),
    updatedAt: fb.serverTimestamp(),
  };
  try {
    const existing = await fb.getDoc(ref);
    if (!existing.exists()) payload.createdAt = fb.serverTimestamp();
    await fb.setDoc(ref, payload, { merge: true });
    return { ...(existing.exists() ? existing.data() : {}), ...payload };
  } catch (error) {
    if (strict || stillSignedIn(user)) console.error("Could not save profile", error);
    if (strict) throw error;
    return { ...(state.userProfile || {}), ...payload };
  }
}

// Returns the stored profile, creates one for a first-time sign-in, or
// returns null when the profile could not be read.
async function loadUserProfile(user) {
  if (!fb?.db || !user) return null;
  try {
    const snapshot = await fb.getDoc(fb.doc(fb.db, "users", user.uid));
    return snapshot.exists() ? snapshot.data() : saveUserProfile(user);
  } catch (error) {
    if (stillSignedIn(user)) console.error("Could not load profile", error);
    return null;
  }
}

// Signing out while a profile read or write is on its way ends it with
// "permission denied". That is expected, not a fault worth reporting.
function stillSignedIn(user) {
  return state.authUser?.uid === user.uid;
}

// Adds or removes ids with array operations so a save from this device can
// never overwrite contractors saved elsewhere.
async function updateRemoteSaved(operation, ids) {
  const user = state.authUser;
  if (!fb?.db || !user || !ids.length) return false;
  try {
    await fb.setDoc(
      fb.doc(fb.db, "users", user.uid),
      { uid: user.uid, savedContractors: fb[operation](...ids), updatedAt: fb.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (error) {
    console.error("Could not update saved contractors", error);
    return false;
  }
}

// Moves contractors saved while logged out into the account.
async function mergeSavedAfterLogin(profile) {
  const remote = (profile?.savedContractors || []).filter((id) => contractorById(id));
  const local = readStored(SAVED_KEY).filter((id) => contractorById(id));
  state.saved = new Set([...remote, ...local]);
  const unsynced = local.filter((id) => !remote.includes(id));
  if (!unsynced.length) writeStored(SAVED_KEY, []);
  else if (await updateRemoteSaved("arrayUnion", unsynced)) writeStored(SAVED_KEY, []);
}

async function toggleSave(id) {
  if (!contractorById(id)) return;
  const previous = state.saved;
  const next = new Set(previous);
  const adding = !next.has(id);
  if (adding) next.add(id);
  else next.delete(id);
  state.saved = next;
  render();
  if (state.authUser) {
    if (!(await updateRemoteSaved(adding ? "arrayUnion" : "arrayRemove", [id]))) {
      state.saved = previous;
      render();
      toast(copy.errors.generic);
      return;
    }
  } else {
    writeStored(SAVED_KEY, [...next]);
  }
  toast(adding ? copy.directory.savedToast : copy.directory.removedToast);
}

async function loadInquiries() {
  const user = state.authUser;
  state.inquiriesStatus = "loading";
  try {
    const firebase = await requireFirebase();
    const snapshot = await firebase.getDocs(firebase.query(firebase.collection(firebase.db, "inquiries"), firebase.where("uid", "==", user.uid)));
    // Someone else has signed in on this tab since the list was asked for: drop it.
    if (state.authUser?.uid !== user.uid) return;
    // Without a connection the SDK answers from an empty local copy; that is not "no requests".
    if (snapshot.metadata?.fromCache) throw new AppError("app/offline");
    state.inquiries = snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    state.inquiriesStatus = "ready";
  } catch (error) {
    if (state.authUser?.uid !== user.uid) return;
    console.error("Could not load requests", error);
    state.inquiriesStatus = "error";
  }
  render();
}

// The newest load of a contractor's profile (see loadLiveProfile), and how long
// a loaded one is shown again before it is loaded afresh when it is opened again.
let profileLoad = null;
const PROFILE_FRESH_MS = 60000;
// While a profile is open, how often it checks for reviews released without a
// write, and for how long it goes on with no change of page or tab (see
// watchPublicReviews).
const PROFILE_CHECK_MS = 600000;
const PROFILE_WATCH_MS = 7200000;
// How far this device's clock is behind the server's (negative when it runs
// fast). Set from the site's Date header once a time query has been refused,
// then measured again at each load and check while in use (see recheckClock).
let clockOffset = 0;

// Public site: opens a contractor's profile. Only an active contractors/{uid}
// with a name is shown; the rules refuse an inactive one to everyone but its
// owner, so a refusal reads as "not found" too, and so does an id the server
// refuses as invalid (applyRoute already skips ids it can tell, see
// isDocumentId). Read existing reviews, then subscribe to completed pairs (see
// watchPublicReviews). A failed list still shows the contractor. `ask` is the
// reading of the site's clock to use (see siteClock): a check passes its own.
async function loadLiveProfile(uid, { keep = false, ask = siteClock() } = {}) {
  // `through`, the list's cutoff, is set once the clock has been measured.
  const profile = { uid, status: "loading", contractor: null, reviews: [], reviewsError: false, loadedAt: 0, checkedAt: 0, through: 0, known: new Map() };
  profileLoad = profile;
  // `keep`: the profile on screen is only being refreshed, and stays until this one is in.
  if (!keep) state.liveProfile = profile;
  // Measured while the contractor is read, so it adds no wait.
  const clock = recheckClock(ask);
  try {
    const firebase = await requireFirebase();
    const snapshot = await firebase.getDoc(firebase.doc(firebase.db, "contractors", uid));
    const data = snapshot.exists() ? snapshot.data() : null;
    // Typed by staff in the console: anything unexpected is shown as nothing.
    const text = (value) => (typeof value === "string" ? value.trim() : "");
    if (data?.active !== true) {
      profile.status = "missing";
    } else if (!text(data.name)) {
      // The heading, the page title and the request note need the name, so a
      // profile without one is not shown. Staff see why in the browser's
      // developer console.
      console.warn("Skipped a contractor without a name", uid);
      profile.status = "missing";
    } else {
      profile.contractor = {
        name: text(data.name),
        services: Array.isArray(data.services) ? data.services.filter((key) => serviceKeys.includes(key)) : [],
        area: text(data.area),
        intro: text(data.intro),
      };
      await clock;
      profile.through = listTime(Date.now(), clockOffset);
      profile.reviews = await loadPublishedReviews(firebase, profile, ask).catch((error) => {
        console.error("Could not load reviews", error);
        profile.reviewsError = true;
        return [];
      });
      profile.status = "ready";
    }
  } catch (error) {
    if (error?.code === "permission-denied" || error?.code === "invalid-argument") {
      profile.status = "missing";
    } else {
      console.error("Could not load profile", error);
      profile.status = "error";
    }
  }
  profile.loadedAt = profile.checkedAt = Date.now();
  // A newer load (another profile, or this one again) replaces this one.
  if (profileLoad !== profile) return;
  const shown = state.liveProfile;
  if (keep && (profile.status === "error" || profile.reviewsError)) {
    // A failed background refresh keeps what is on screen, and its listener.
    // The next check tries again. A missing or deactivated contractor still
    // comes down immediately.
    shown.loadedAt = shown.checkedAt = profile.loadedAt;
    profileLoad = shown;
  } else {
    // A background refresh keeps the profile's listener (see syncReviewUpdates),
    // which has nothing new to say: carry its paired reviews over.
    if (keep && profile.status === "ready" && watchingReviews?.target === profileTarget(profile) && watchingReviews.paired) {
      applyPaired(profile, watchingReviews.paired);
    }
    state.liveProfile = profileLoad = profile;
  }
  // Redraw only if the visitor is still on this profile.
  if (state.route === "profile" && state.param === uid) render();
}

function publicReviewsQuery(firebase, uid, through = null, after = null) {
  return firebase.query(
    firebase.collection(firebase.db, "reviews"),
    firebase.where("aboutUid", "==", uid),
    firebase.where("side", "==", "homeowner"),
    through === null ? firebase.where("paired", "==", true) : firebase.where("visibleFrom", "<=", firebase.Timestamp.fromMillis(through)),
    ...(after === null ? [] : [firebase.where("visibleFrom", ">", firebase.Timestamp.fromMillis(after))]),
  );
}

// The time query covers older website versions and one-sided reviews that
// reach their deadline without a write. The live query needs no device time.
async function loadPublishedReviews(firebase, profile, ask) {
  const read = (sdk) => sdk.getDocs(publicReviewsQuery(sdk, profile.uid, profile.through));
  const snapshot = await read(firebase).catch(async (error) => {
    if (error?.code !== "permission-denied") throw error;
    // A device clock more than a minute fast puts the cutoff in the future.
    // Correct it by the site's HTTP date for the retry (the load's one reading,
    // see siteClock), by the error as measured, however small, since this
    // cutoff was refused. Firestore is still the authority on visibility.
    const [fresh, time] = await Promise.all([firebase.freshReader(), ask()]);
    if (time !== null) {
      clockOffset = time - Date.now();
      profile.through = listTime(Date.now(), clockOffset);
    }
    return read(fresh);
  });
  // Without a connection the SDK answers from an empty local copy; that is not "no reviews".
  if (snapshot.metadata?.fromCache) throw new AppError("app/offline");
  profile.known = knownReviews(snapshot);
  return publicReviewRows(snapshot).sort(newestReview);
}

// The site's clock, from the Date header of a request to it: whole seconds,
// so never ahead of the server. Null when it cannot be had, or has not come
// within SITE_TIME_MS: while an offset is in use, every load and check waits
// for it (see recheckClock), and a request that stalls instead of failing
// must not keep a profile loading or hold up the checks.
const SITE_TIME_MS = 5000;
async function siteTime() {
  const response = await fetch("/", { method: "HEAD", cache: "no-store", signal: timeoutSignal(SITE_TIME_MS) }).catch(() => null);
  const time = Date.parse(response?.headers.get("Date"));
  return Number.isFinite(time) ? time : null;
}

// A signal that aborts a request after `ms`. Browsers without
// AbortSignal.timeout (Safari before 16) get one from a timer.
function timeoutSignal(ms) {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

// One reading of the site's clock for a load or a check, a reload it starts
// included: the first call asks the site, later ones get the same answer, so
// each asks at most once. An answer used again a moment later only puts the
// cutoff that much earlier, never ahead of the server.
function siteClock() {
  let reading = null;
  return () => (reading ||= siteTime());
}

// While an offset is in use, a load or a check measures it again before it
// sets its cutoff. The device's clock may have been set right since (by a
// time sync, or by hand), and the old offset would list releases late by the
// old error until the page is reloaded. Once the clock agrees with the site's,
// the offset goes back to none (see clockOffsetFrom), and these requests stop:
// a device whose time query was never refused never asks. Without an answer
// the offset stays, and a refused query still falls back as before.
async function recheckClock(ask) {
  if (clockOffset === 0) return;
  const time = await ask();
  if (time !== null) clockOffset = clockOffsetFrom(time, Date.now());
}

const newestReview = (a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0);
const sameReviews = (a, b) => a.length === b.length && a.every((review, i) => review.id === b[i].id && toMillis(review.createdAt) === toMillis(b[i].createdAt));

function publicReviewRows(snapshot) {
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter((review) => {
      if (!wellFormed(review, "homeowner")) console.warn("Skipped a malformed review", review.id);
      return wellFormed(review, "homeowner");
    });
}

// What the profile knows of the reviews a time query can count, by id: when
// each became visible, and whether the listener follows it. Malformed reviews
// are in it too, because the server counts them.
function knownReviews(snapshot) {
  return new Map(snapshot.docs.map((item) => [item.id, { at: toMillis(item.data().visibleFrom), paired: item.data().paired === true }]));
}

// Shows the listener's latest paired reviews with the ones the time query
// listed. A paired review missing from the snapshot was deleted.
function applyPaired(profile, paired) {
  const ids = new Set(paired.known.keys());
  profile.reviews = [...profile.reviews.filter((review) => review.paired !== true && !ids.has(review.id)), ...paired.rows].sort(newestReview);
  for (const [id, entry] of profile.known) if (entry.paired && !ids.has(id)) profile.known.delete(id);
  paired.known.forEach((entry, id) => profile.known.set(id, entry));
}

// Keep one set of subscriptions for the visible view, across redraws. A new
// account, tab or profile disowns any reads still in flight for the old one.
let watchingReviews = null;

// A profile is watched by uid, so a background refresh keeps its listener.
// Without a list there is no listener (see watchPublicReviews).
const profileTarget = (profile) => `profile/${profile.uid}${profile.reviewsError ? "/unlisted" : ""}`;

function stopReviewUpdates() {
  watchingReviews?.stop();
  watchingReviews = null;
}

function syncReviewUpdates() {
  if (DEMO) return;
  let target = null;
  const profile = state.liveProfile;
  if (!document.hidden && navigator.onLine !== false) {
    if (state.route === "account" && state.accountTab === "reviews" && state.authUser && state.live.status === "ready") target = state.live;
    if (state.route === "profile" && profile?.status === "ready" && profile.uid === state.param) target = profileTarget(profile);
  }
  if (target === (watchingReviews?.target ?? null)) return;
  stopReviewUpdates();
  if (!target) return;
  if (typeof target === "string") {
    watchingReviews = Object.assign(watchPublicReviews(profile.uid, !profile.reviewsError), { target });
  } else {
    const stops = target.items.map((item) => watchJobReviews(target, item));
    watchingReviews = { target, stop: () => stops.forEach((stop) => stop()) };
  }
}

document.addEventListener("visibilitychange", syncReviewUpdates);
window.addEventListener("offline", stopReviewUpdates);
window.addEventListener("online", syncReviewUpdates);
window.addEventListener("pagehide", stopReviewUpdates);
window.addEventListener("pageshow", syncReviewUpdates);

// An open profile's updates. The listener shows paired reviews as soon as
// they are published (its query has no time filter, so no device clock), and
// drops deleted ones. A one-sided review released at its deadline, a pair
// published by an older version of the site, or a review staff delete writes
// nothing it hears of, so every 10 minutes a count of the time query is
// compared with what the profile knows: two reads at most, and while a clock
// offset is in use one request to the site for its time. After two hours
// with no change of page or tab, the checks stop, so a profile left open on a
// screen costs nothing more; showing the tab again starts them afresh. While
// the time list could not be loaded there is no listener, whose subset alone
// would misstate the reviews; each check loads the profile again instead.
function watchPublicReviews(uid, live) {
  let stopped = false;
  let timer = null;
  const startedAt = Date.now();
  const shown = () => {
    const profile = state.liveProfile;
    return !stopped && profile?.uid === uid && profile.status === "ready" ? profile : null;
  };
  const watch = { paired: null, stop };
  const unsubscribe = live && fb.onSnapshot(publicReviewsQuery(fb, uid), { includeMetadataChanges: true }, (snapshot) => {
    if (stopped || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
    watch.paired = { rows: publicReviewRows(snapshot), known: knownReviews(snapshot) };
    const profile = shown();
    if (!profile || profile.reviewsError) return;
    const before = profile.reviews;
    applyPaired(profile, watch.paired);
    if (!sameReviews(before, profile.reviews)) render();
  }, (error) => {
    if (!stopped) console.warn("Could not listen for published reviews", error);
  });

  function schedule() {
    const profile = shown();
    if (!profile) return;
    // A full interval after the last check, or now when that was longer ago.
    const delay = Date.now() - profile.checkedAt >= PROFILE_CHECK_MS ? 0 : PROFILE_CHECK_MS;
    if (Date.now() + delay - startedAt > PROFILE_WATCH_MS) return;
    timer = setTimeout(check, delay);
  }
  async function check() {
    timer = null;
    const profile = shown();
    if (!profile) return;
    profile.checkedAt = Date.now();
    // One reading of the site's clock serves the whole check, a reload included.
    const ask = siteClock();
    await recheckClock(ask);
    let reload = profile.reviewsError;
    // Nothing to count for a profile left, or loaded afresh, meanwhile.
    if (!reload && shown() === profile) {
      try {
        reload = await reviewsChanged(profile, ask);
      } catch (error) {
        console.warn("Could not check for published reviews", error);
      }
    }
    if (reload && shown() === profile) await loadLiveProfile(uid, { keep: true, ask });
    if (!stopped) schedule();
  }
  function stop() {
    stopped = true;
    if (unsubscribe) unsubscribe();
    clearTimeout(timer);
  }
  schedule();
  return watch;
}

// Whether the time query now finds other reviews than the profile knows of,
// up to a minute ago (see listTime), by the clock as the check measured it.
async function reviewsChanged(profile, ask) {
  let through = listTime(Date.now(), clockOffset);
  const count = async (after = null) => (await fb.getCountFromServer(publicReviewsQuery(fb, profile.uid, through, after))).data().count;
  let total;
  try {
    total = await count();
  } catch (error) {
    // Refused when this device's clock runs more than a minute fast: correct
    // it by the site's clock (the check's one reading), as the list does, and
    // ask once more.
    const time = error?.code === "permission-denied" ? await ask() : null;
    if (time === null) throw error;
    clockOffset = time - Date.now();
    through = listTime(Date.now(), clockOffset);
    total = await count();
  }
  const known = [...profile.known.values()];
  const times = known.map((entry) => entry.at);
  if (total !== visibleCount(times, through)) return true;
  // A review staff deleted and one released since the last check leave the
  // total as it was. The listener reports deleted paired reviews, so this
  // second count is needed only while the profile lists others.
  const unfollowed = known.some((entry) => !entry.paired && entry.at <= profile.through);
  if (unfollowed && through > profile.through && await count(profile.through) !== visibleCount(times, through, profile.through)) return true;
  profile.through = through;
  return false;
}

// Only listen for a missing counterpart. The first submission can turn an
// absent document into a protected one, which ends the listener with a
// refusal. Treat that as a change signal, never as permission to show text.
// Opening and closing the review period do not write a document, so also
// wake at those boundaries. Refresh one card without replacing the draft.
// When both reviews are in but one is still hidden before the deadline (the
// other side's publish step never arrived), publish it, once per watch, as a
// load of the tab does (see publishPair). Refused, the pair is read again: the
// other side's publish step may have landed first.
function watchJobReviews(live, item) {
  const { job, role } = item;
  const deadline = reviewDeadline(job);
  const completed = toMillis(job.completedAt);
  let stopped = false;
  let unsubscribe;
  let timer;
  let repairTried = false;
  let waitingFor = null;
  const current = () => !stopped && state.live === live && live.items.includes(item);
  function clear() {
    clearTimeout(timer);
    unsubscribe?.();
    unsubscribe = null;
  }
  function schedule() {
    const now = Date.now();
    if (item.own && item.other.state === "visible") return;
    if (item.other.state === "hidden" && (item.own || item.checkedAt >= deadline)) {
      // Past the deadline by this device's clock, the server may still be
      // catching up. Before it, a pair this watch could not publish waits for it.
      const wait = repairTried && now < deadline ? deadline - now + 100 : 30000;
      timer = setTimeout(refresh, Math.min(2147483647, wait));
    } else if (item.checkedAt < deadline) {
      const next = item.checkedAt < completed ? completed : deadline;
      timer = setTimeout(refresh, Math.min(2147483647, Math.max(0, next - now + 100)));
    }
    if (item.other.state === "none" && now >= completed && now < deadline) {
      const ref = fb.doc(fb.db, "reviews", reviewId(job.id, otherSide(role)));
      unsubscribe = fb.onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
        if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites && snap.exists()) changed();
      }, (error) => changed(error.code === "permission-denied" ? 250 : 30000));
    }
  }
  function changed(delay = 250) {
    clear();
    if (current()) timer = setTimeout(refresh, delay);
  }
  async function refresh() {
    clear();
    if (!current()) return;
    const send = pendingSend(live);
    if (send) {
      // Wait for it without reading. After a refusal the card is read then.
      if (waitingFor !== send) {
        waitingFor = send;
        const resume = () => setTimeout(() => {
          waitingFor = null;
          refresh();
        });
        send.promise.then(resume, resume);
      }
      return;
    }
    try {
      let updated = await loadJobReviews(fb, job, role);
      if (current() && !pendingSend(live) && !repairTried && hiddenSides(updated, Date.now()).length) {
        repairTried = true;
        const repaired = await publishPair(fb, updated, state.authUser.uid);
        // Refused: read it again, unless a send began meanwhile (it is read after that, below).
        updated = repaired || (current() && !pendingSend(live) ? await loadJobReviews(fb, job, role) : updated);
      }
      if (!current()) return;
      // A send started meanwhile: wait for it instead.
      if (pendingSend(live)) {
        refresh();
        return;
      }
      const changedStage = liveStage(item, item.checkedAt) !== liveStage(updated, Date.now());
      const changedReview = item.other.state !== updated.other.state || Boolean(item.own) !== Boolean(updated.own)
        || toMillis(item.own?.visibleFrom) !== toMillis(updated.own?.visibleFrom);
      Object.assign(item, updated);
      schedule();
      if (changedStage || changedReview) render();
    } catch {
      if (current()) timer = setTimeout(refresh, 30000);
    }
  }
  schedule();
  return () => {
    stopped = true;
    clear();
  };
}

// Public site, Account → Reviews: the signed-in user's finished jobs (as the
// homeowner, and as the contractor when staff have approved them as one), each
// with the user's own review and the other side's. Staff register jobs by hand,
// so one without a usable completion date is left out with a warning, and so is
// one whose review by this user the rules refuse to read: staff changed the
// job's homeownerUid or contractorUid after the account first entered there had
// written its review, which the rules keep from the account entered now (and
// refuse it a review of its own there).
async function loadLiveReviews() {
  const user = state.authUser;
  const live = newLive("loading");
  state.live = live;
  let firebase = null;
  try {
    firebase = await requireFirebase();
    const contractor = await firebase.getDoc(firebase.doc(firebase.db, "contractors", user.uid));
    live.isContractor = contractor.exists() && contractor.data().active === true;
    const fields = live.isContractor ? ["homeownerUid", "contractorUid"] : ["homeownerUid"];
    const snapshots = await Promise.all(fields.map((field) => firebase.getDocs(firebase.query(firebase.collection(firebase.db, "jobs"), firebase.where(field, "==", user.uid)))));
    // Without a connection the SDK answers from an empty local copy; that is not "no jobs".
    if (snapshots.some((snapshot) => snapshot.metadata?.fromCache)) throw new AppError("app/offline");
    const jobs = new Map();
    snapshots.forEach((snapshot) => snapshot.docs.forEach((item) => jobs.set(item.id, { ...item.data(), id: item.id })));
    // A review copies completedAt as stored, so it has to be a timestamp (not text, or a number typed in the console).
    const usable = [...jobs.values()].filter((job) => {
      const dated = typeof job.completedAt?.toMillis === "function" && reviewDeadline(job) !== null;
      if (!dated) console.warn("Skipped a job without a completion date", job.id);
      return dated;
    });
    // readOtherReview takes a refusal as "hidden", so one from here is of the user's own review.
    const loaded = await Promise.all(usable.map((job) => loadJobReviews(firebase, job, roleIn(job, user.uid)).catch((error) => {
      if (error?.code !== "permission-denied") throw error;
      console.warn("Skipped a job whose review this account cannot read", job.id);
      return null;
    })));
    live.items = loaded.filter(Boolean);
    live.items.sort((a, b) => toMillis(b.job.completedAt) - toMillis(a.job.completedAt));
    live.status = "ready";
  } catch (error) {
    // Signed out, or reloaded, while this was on its way: drop it.
    if (state.live !== live) return;
    console.error("Could not load reviews", error);
    live.status = "error";
  }
  if (state.live === live && state.route === "account") render();
  if (state.live === live && live.status === "ready") finishPublishing(firebase, live, user.uid);
}

// Pairs where both reviews are in but one is still hidden, before the deadline:
// the update that publishes the first review after the second did not get
// through (the connection dropped, or the form stopped waiting), or both were
// sent at the same moment and each waits for the deadline. The rules let
// either party publish either review then, so this finishes it, once per load
// (and an open tab's watch does the same, see watchJobReviews).
async function finishPublishing(firebase, live, uid) {
  const changed = await Promise.all(live.items.map((item) => publishPair(firebase, item, uid)));
  if (state.live !== live || !changed.some(Boolean)) return;
  live.items = live.items.map((item, index) => changed[index] || item);
  if (state.route === "account") render();
}

// The hidden side or sides of a pair that can be published now: both reviews
// are in, the deadline has not passed, and one is still hidden.
function hiddenSides({ job, role, own, other }, now) {
  if (!own || other.state === "none" || now >= reviewDeadline(job)) return [];
  const sides = [];
  if (other.state === "hidden") sides.push(otherSide(role));
  if (toMillis(own.visibleFrom) > now) sides.push(role);
  return sides;
}

// Publishes them, unless this user's review of the job is still being sent
// (that send publishes the other itself). Best effort: a refusal is only
// logged. Returns the pair read again, or null when nothing was published.
async function publishPair(firebase, item, uid) {
  const sides = hiddenSides(item, Date.now());
  if (!sides.length || sendingReviews.has(sendKey(uid, item))) return null;
  const published = await Promise.all(sides.map((side) => publishReview(firebase, item.job, side)));
  if (!published.some(Boolean)) return null;
  return loadJobReviews(firebase, item.job, item.role).catch((error) => {
    console.warn("Could not read the reviews again", item.job.id, error);
    return null;
  });
}

async function loadJobReviews(firebase, job, role) {
  const checkedAt = Date.now();
  const [own, peer] = await Promise.all([
    firebase.getDoc(firebase.doc(firebase.db, "reviews", reviewId(job.id, role))),
    readOtherReview(firebase, job, role),
  ]);
  if (own.metadata?.fromCache) throw new AppError("app/offline");
  // Visibility depends on request.time. An existing listen stream can still
  // refuse a just-published review. When both sides have submitted or the
  // deadline has passed, ask the server again independently of that stream.
  const recheck = peer.state === "hidden" && (own.exists() || checkedAt >= reviewDeadline(job));
  const other = recheck ? await readOtherReview(firebase, job, role, true) : peer;
  // Only well-formed reviews count towards the client rating (see LiveReviewsPanel).
  if (role === "homeowner" && other.state === "visible" && !wellFormed(other.review, "contractor")) {
    console.warn("Skipped a malformed review", reviewId(job.id, "contractor"));
  }
  return { job, role, own: own.exists() ? own.data() : null, other, checkedAt };
}

// The other side's review of a job: { state: "visible", review }, "none", or
// "hidden" while the rules keep it from this user (it exists, see firestore.rules).
async function readOtherReview(firebase, job, role, fresh = false) {
  const ref = firebase.doc(firebase.db, "reviews", reviewId(job.id, otherSide(role)));
  try {
    const snapshot = fresh ? await firebase.runTransaction(firebase.db, (transaction) => transaction.get(ref)) : await firebase.getDoc(ref);
    if (snapshot.metadata?.fromCache) throw new AppError("app/offline");
    return snapshot.exists() ? { state: "visible", review: snapshot.data() } : { state: "none" };
  } catch (error) {
    if (error?.code === "permission-denied") return { state: "hidden" };
    throw error;
  }
}

// Stores the user's review of a job (reviewDocument builds it). The first
// review of a job stays hidden until the end of the review period. The second
// is visible from the time it is written; then, if the first is still hidden
// from this user, a separate update publishes it. The rules allow that update
// only once this review is stored, so nobody can learn anything about the other
// review before committing their own. If the update does not get through, the
// review still counts as sent: the next load of the tab finishes it (see
// finishPublishing). If the other review lands between reading it and writing,
// the rules refuse the write; it is read again and sent once more. Refused
// again, it may be because the review is already stored (by a send the form
// stopped waiting for, or from another tab): that counts as sent, and as
// published when the stored review is public already.
// Returns true when the review is published straight away.
async function sendLiveReview(firebase, { job, role }, draft, uid) {
  const own = firebase.doc(firebase.db, "reviews", reviewId(job.id, role));
  const time = { server: firebase.serverTimestamp, at: (seconds, nanoseconds) => new firebase.Timestamp(seconds, nanoseconds) };
  for (let attempt = 1; ; attempt += 1) {
    const other = (await readOtherReview(firebase, job, role)).state;
    try {
      await firebase.setDoc(own, reviewDocument({ job, role, uid, draft, second: other !== "none" }, time));
    } catch (error) {
      if (error?.code !== "permission-denied") throw error;
      if (attempt === 1) continue;
      const stored = await firebase.getDoc(own);
      if (!stored.exists()) throw error;
      // Sent as the second review, or sent first and published since, by the
      // other side's update or by this user's own repair (publishPair, from
      // another tab, say): either way at a time later than createdAt.
      return publishedEarly(stored.data());
    }
    if (other === "hidden") await publishReview(firebase, job, otherSide(role));
    return other !== "none";
  }
}

// Publishes a hidden review of a job once both are in: the only update the
// rules allow. Returns false, with a warning, when it does not get through.
async function publishReview(firebase, job, side) {
  try {
    await firebase.updateDoc(firebase.doc(firebase.db, "reviews", reviewId(job.id, side)), publishFields(side, firebase.serverTimestamp()));
    return true;
  } catch (error) {
    console.warn("Could not publish a review yet", reviewId(job.id, side), error);
    return false;
  }
}

// Reads a form into an object. Text is trimmed, except fields listed in
// `rawFields` (passwords must reach Firebase exactly as typed).
function formValues(form, rawFields = []) {
  const values = {};
  new FormData(form).forEach((value, key) => {
    values[key] = typeof value === "string" && !rawFields.includes(key) ? value.trim() : value;
  });
  return values;
}

// Without a connection the Firestore SDK does not fail: it waits to send. A
// form must not wait with it, so a write that has not gone through in this
// time is reported as not sent.
const SEND_TIMEOUT = 15000;

function withTimeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = window.setTimeout(() => reject(new AppError("app/timeout")), ms);
  });
  return Promise.race([promise, limit]).finally(() => window.clearTimeout(timer));
}

// Writes still on their way after a timeout, by content. Trying again with the
// same content waits for the same write, so a slow first attempt and a retry
// never produce two requests.
const waitingWrites = new Map();

// Stores one document and reports failure plainly. Returns true when stored.
async function sendDocument(button, collectionName, fields, busyLabel) {
  setBusy(button, true, busyLabel);
  try {
    if (navigator.onLine === false) throw new AppError("app/offline");
    const firebase = await requireFirebase();
    const key = `${collectionName}|${state.authUser?.uid || ""}|${JSON.stringify(fields)}`;
    let write = waitingWrites.get(key);
    if (!write) {
      const payload = { ...fields, source: "web", createdAt: firebase.serverTimestamp() };
      if (state.authUser) payload.uid = state.authUser.uid;
      write = { done: false, promise: firebase.addDoc(firebase.collection(firebase.db, collectionName), payload) };
      write.promise.then(
        () => {
          write.done = true;
        },
        () => waitingWrites.delete(key),
      );
      waitingWrites.set(key, write);
    }
    if (!write.done) await withTimeout(write.promise, SEND_TIMEOUT);
    waitingWrites.delete(key);
    return true;
  } catch (error) {
    console.error(`Could not send ${collectionName}`, error);
    toast(error?.code === "app/timeout" ? copy.errors.sendSlow : copy.errors.sendFailed);
    return false;
  } finally {
    setBusy(button, false);
  }
}

// Removes stray spaces so a field holding only spaces counts as empty.
function trimFields(form) {
  form.querySelectorAll("input, textarea").forEach((field) => {
    if (field.type !== "checkbox" && field.type !== "radio" && field.type !== "password") field.value = field.value.trim();
  });
}

// Sends a contact message, then shows the page that says it was sent.
async function submitContact(form) {
  trimFields(form);
  if (!form.reportValidity()) return;
  const values = formValues(form);
  const sent = await sendDocument(form.querySelector('[type="submit"]'), "contactMessages", { name: values.name, email: values.email, message: values.message }, copy.contact.sending);
  if (!sent) return;
  state.contactDone = { email: values.email };
  if (state.route !== "contact") {
    // The visitor moved on while it was sending: tell them where they are instead of redrawing that page.
    toast(sentMessage(copy.contact.sent));
    return;
  }
  render();
  jumpTo(0);
  document.getElementById("main")?.focus({ preventScroll: true });
}

async function sendForm(form, collectionName, buildFields, busyLabel, successMessage) {
  trimFields(form);
  if (!form.reportValidity()) return false;
  const sent = await sendDocument(form.querySelector('[type="submit"]'), collectionName, buildFields(formValues(form)), busyLabel);
  if (sent) {
    form.reset();
    toast(sentMessage(successMessage));
  }
  return sent;
}

// ---------------------------------------------------------------------------
// 3D tour dialog (demo only)
// ---------------------------------------------------------------------------

function TourDialog(contractor, project, index) {
  const spec = { scene: project.tour, seed: `${contractor.id}-${index}`, palette: finishPalette(`${contractor.id}-${index}`, project.finishes, index), notes: project.tourNotes };
  return `
    <dialog class="dialog dialog-wide" aria-labelledby="tour-title">
      <div class="dialog-head">
        <div>
          <h2 id="tour-title">${esc(project.title)}</h2>
          <p class="project-meta">${esc(contractor.name)}, ${esc(copy.profile.projectMeta(project.area, project.weeks))}</p>
        </div>
        <button class="icon-btn" type="button" data-action="close-dialog" aria-label="${copy.tour.close}">${icon("close")}</button>
      </div>
      <p>${copy.tour.dialogLead}</p>
      ${TourBox(spec)}
      <p>${esc(project.summary)}</p>
      <ul class="tags">${project.finishes.map((text) => `<li>${esc(text)}</li>`).join("")}</ul>
    </dialog>
  `;
}

function openTour(key, opener) {
  const [contractorId, position] = key.split(":");
  const contractor = contractorById(contractorId);
  const project = contractor?.projects[Number(position)];
  if (!project?.tour) return;
  modalRoot.innerHTML = TourDialog(contractor, project, Number(position));
  const dialog = modalRoot.querySelector("dialog");
  dialog.addEventListener("close", () => {
    disposeTours(modalRoot);
    modalRoot.innerHTML = "";
    const target = opener?.isConnected ? opener : app.querySelector(`[data-tour-open="${CSS.escape(key)}"]`);
    target?.focus({ preventScroll: true });
  });
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  startTour(dialog.querySelector(".tour-box"));
}

// ---------------------------------------------------------------------------
// Inquiry dialog (demo only)
// ---------------------------------------------------------------------------

let dialogOpener = null;

function openInquiry(contractorId, opener) {
  const contractor = contractorById(contractorId);
  if (!contractor) return;
  dialogOpener = opener || null;
  modalRoot.innerHTML = InquiryDialog(contractor);
  const dialog = modalRoot.querySelector("dialog");
  dialog.addEventListener("close", () => {
    modalRoot.innerHTML = "";
    const target = dialogOpener?.isConnected ? dialogOpener : app.querySelector(`[data-contact="${contractorId}"]`);
    target?.focus({ preventScroll: true });
    dialogOpener = null;
  });
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  dialog.querySelector(state.authUser ? "textarea" : "input")?.focus();
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === "function" && dialog.open) dialog.close();
  else dialog.dispatchEvent(new Event("close"));
}

// Clicking outside does not dismiss the dialog, so a half-written request is
// never lost by accident; Close, Cancel and Esc do.
modalRoot.addEventListener("click", (event) => {
  if (event.target.closest('[data-action="close-dialog"]')) closeDialog(modalRoot.querySelector("dialog"));
  else if (event.target.closest('[data-action="start-tour"]')) startTour(event.target.closest(".tour-box"));
});

modalRoot.addEventListener("submit", async (event) => {
  const form = event.target.closest('form[data-form="inquiry"]');
  if (!form) return;
  event.preventDefault();
  const contractor = contractorById(form.dataset.contractor);
  const sent = await sendForm(
    form,
    "inquiries",
    (values) => ({
      contractorId: contractor.id,
      contractorName: contractor.name,
      name: values.name,
      email: values.email,
      phone: values.phone || "",
      service: serviceKeys.includes(values.service) ? values.service : "",
      postal: parsePostal(values.postal).value || "",
      message: values.message,
      status: "new",
    }),
    copy.inquiry.sending,
    copy.inquiry.sent,
  );
  if (sent) {
    closeDialog(modalRoot.querySelector("dialog"));
    if (state.authUser) state.inquiriesStatus = "idle";
  }
});

// ---------------------------------------------------------------------------
// Auth actions
// ---------------------------------------------------------------------------

// Resolves once a sign-up in progress has stored its profile, so the auth
// listener does not create a competing profile without the chosen name.
let registration = null;

async function submitAuth(form) {
  const values = formValues(form, ["password", "confirm"]);
  const isLogin = state.route === "login";
  if (!isLogin && values.password !== values.confirm) {
    toast(copy.auth.passwordMismatch);
    form.querySelector('[name="confirm"]')?.focus();
    return;
  }
  const button = form.querySelector('[type="submit"]');
  setBusy(button, true);
  try {
    const firebase = await requireFirebase();
    let credential;
    if (isLogin) {
      await firebase.setRememberMe(Boolean(values.remember));
      credential = await firebase.signInWithEmailAndPassword(firebase.auth, values.email, values.password);
      state.authUser = credential.user;
      toast(copy.auth.loginSuccess);
    } else {
      let finishRegistration;
      registration = new Promise((resolve) => {
        finishRegistration = resolve;
      });
      try {
        credential = await firebase.createUserWithEmailAndPassword(firebase.auth, values.email, values.password);
        if (values.name) await firebase.updateProfile(credential.user, { displayName: values.name });
        state.authUser = credential.user;
        state.userProfile = await saveUserProfile(credential.user, { name: values.name });
      } finally {
        registration = null;
        finishRegistration();
      }
      firebase.sendEmailVerification(credential.user).catch((error) => console.error("Verification email failed", error));
      toast(sentMessage(copy.auth.registerSuccess));
    }
    navigate("account");
  } catch (error) {
    toast(authErrorMessage(error));
  } finally {
    setBusy(button, false);
  }
}

async function googleLogin(button) {
  if (isInAppBrowser()) {
    toast(copy.auth.inAppBrowser);
    return;
  }
  setBusy(button, true);
  try {
    // Call the popup synchronously when the backend is already loaded so
    // browsers treat it as part of the click and do not block it.
    const firebase = fb || (await requireFirebase());
    firebase.rememberWithoutWaiting();
    const credential = await firebase.signInWithPopup(firebase.auth, firebase.googleProvider);
    state.authUser = credential.user;
    state.userProfile = await saveUserProfile(credential.user);
    toast(copy.auth.googleSuccess);
    navigate("account");
  } catch (error) {
    toast(authErrorMessage(error));
  } finally {
    setBusy(button, false);
  }
}

async function resetPassword() {
  const input = app.querySelector('form[data-form="auth"] [name="email"]');
  const email = input?.value.trim();
  if (!email || !input.checkValidity()) {
    toast(copy.auth.resetNeedsEmail);
    input?.focus();
    return;
  }
  try {
    const firebase = await requireFirebase();
    await firebase.sendPasswordResetEmail(firebase.auth, email);
    toast(sentMessage(copy.auth.resetSent));
  } catch (error) {
    toast(error?.code === "auth/user-not-found" ? sentMessage(copy.auth.resetSent) : authErrorMessage(error));
  }
}

async function logout() {
  try {
    const firebase = await requireFirebase();
    await firebase.signOut(firebase.auth);
    state.authUser = null;
    state.userProfile = null;
    state.saved = new Set(readStored(SAVED_KEY).filter((id) => contractorById(id)));
    state.inquiries = [];
    state.inquiriesStatus = "idle";
    state.reviewDraft = null;
    // The next person at this device must not find the last one's name, phone and project in the form.
    state.match = newMatch();
    toast(copy.auth.logoutSuccess);
    navigate("home");
  } catch (error) {
    toast(authErrorMessage(error));
  }
}

async function resendVerification(button) {
  setBusy(button, true);
  try {
    const firebase = await requireFirebase();
    await firebase.sendEmailVerification(firebase.auth.currentUser);
    toast(sentMessage(copy.account.verifySent));
  } catch (error) {
    toast(authErrorMessage(error));
  } finally {
    setBusy(button, false);
  }
}

async function refreshVerification(button) {
  setBusy(button, true);
  try {
    const firebase = await requireFirebase();
    await firebase.auth.currentUser?.reload();
    state.authUser = firebase.auth.currentUser;
    toast(state.authUser?.emailVerified ? copy.account.verifyDone : copy.account.verifyPending);
    render();
  } catch (error) {
    toast(authErrorMessage(error));
  } finally {
    setBusy(button, false);
  }
}

async function saveProfileForm(form) {
  const { name } = formValues(form);
  if (!name || !state.authUser) return;
  const button = form.querySelector('[type="submit"]');
  setBusy(button, true);
  try {
    const firebase = await requireFirebase();
    await firebase.updateProfile(state.authUser, { displayName: name });
    state.userProfile = await saveUserProfile(state.authUser, { name }, { strict: true });
    toast(copy.account.profileSaved);
    render();
  } catch (error) {
    toast(authErrorMessage(error));
  } finally {
    setBusy(button, false);
  }
}

// ---------------------------------------------------------------------------
// Events (delegated once on #app)
// ---------------------------------------------------------------------------

function togglePassword(button) {
  state.passwordVisible = !state.passwordVisible;
  button.closest("form").querySelectorAll('[name="password"], [name="confirm"]').forEach((field) => {
    field.type = state.passwordVisible ? "text" : "password";
  });
  button.setAttribute("aria-pressed", String(state.passwordVisible));
  button.setAttribute("aria-label", state.passwordVisible ? copy.auth.hidePassword : copy.auth.showPassword);
}

function scrollToId(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ block: "start" });
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}

app.addEventListener("click", (event) => {
  const element = event.target.closest("a, button");
  if (!element || !app.contains(element)) return;
  const { action } = element.dataset;

  if (action === "skip") {
    event.preventDefault();
    document.getElementById("main")?.focus();
    return;
  }
  if (action === "toc" || action === "scroll-to") {
    event.preventDefault();
    scrollToId(element.dataset.target);
    return;
  }

  if (isLink(element)) {
    const href = element.getAttribute("href") || "";
    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (!href.startsWith("#") || element.getAttribute("target") === "_blank" || !plainClick) return;
    if (href === (window.location.hash || "#home")) {
      event.preventDefault();
      applyRoute({ fromLink: true });
      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } else {
      linkNavigation = true;
    }
    return;
  }

  if (element.dataset.save) return void toggleSave(element.dataset.save);
  if (element.dataset.contact) return void openInquiry(element.dataset.contact, element);
  if (element.dataset.preview) {
    setCurrentList(element.dataset.preview);
    return void render();
  }
  if (element.dataset.profileTab) {
    state.profileTab = element.dataset.profileTab;
    return void render();
  }
  if (element.dataset.reviewStart) return void (DEMO ? startReview : startLiveReview)(element.dataset.reviewStart);
  if (element.dataset.tourOpen) return void openTour(element.dataset.tourOpen, element);
  if (element.dataset.accountTab) {
    state.reviewDraft = null;
    state.live.draft = null;
    state.accountTab = element.dataset.accountTab;
    if (state.accountTab === "reviews") reloadLiveReviews();
    if (state.accountTab === "messages" && state.inquiriesStatus === "error") state.inquiriesStatus = "idle";
    return void render();
  }

  switch (action) {
    case "toggle-menu":
      state.menuOpen = !state.menuOpen;
      renderHeader();
      break;
    case "toggle-password":
      togglePassword(element);
      break;
    case "reset-password":
      resetPassword();
      break;
    case "google-login":
      googleLogin(element);
      break;
    case "logout":
      logout();
      break;
    case "resend-verification":
      resendVerification(element);
      break;
    case "refresh-verification":
      refreshVerification(element);
      break;
    case "match-back":
      readMatchFields(element.closest("form"));
      state.match.errors = {};
      state.match.step = Math.max(1, state.match.step - 1);
      render();
      break;
    case "match-again":
      state.match = newMatch();
      render();
      break;
    case "contact-again":
      state.contactDone = null;
      render();
      app.querySelector('form[data-form="contact"] .input')?.focus({ preventScroll: true });
      break;
    case "review-cancel":
      state.reviewDraft = null;
      state.live.draft = null;
      render();
      break;
    case "live-retry":
      state.live.status = "idle";
      render();
      break;
    case "start-tour":
      startTour(element.closest(".tour-box"));
      break;
    case "assistant-start":
      assistant?.open();
      break;
    case "clear-guide-search": {
      state.guideQuery = "";
      const input = document.getElementById("guide-search");
      if (input) input.value = "";
      if (state.guideCategory) navigate("guides");
      else updateGuideResults();
      input?.focus();
      break;
    }
    case "reset-checks": {
      const service = state.checkService;
      state.checks = new Set([...state.checks].filter((id) => !id.startsWith(`${service}-`)));
      writeStored(CHECKS_KEY, [...state.checks]);
      render();
      toast(copy.checklists.resetDone);
      break;
    }
    case "print":
      window.print();
      break;
    case "clear-filters": {
      state.dir = { service: "", city: "", rating: 0, sort: "match", postal: "", postalError: "" };
      const postal = document.getElementById("dir-postal");
      if (postal) {
        postal.value = "";
        postal.defaultValue = "";
      }
      navigate("search");
      break;
    }
    default:
      break;
  }
});

app.addEventListener("change", (event) => {
  const field = event.target;
  if (field.dataset.check) {
    if (field.checked) state.checks.add(field.dataset.check);
    else state.checks.delete(field.dataset.check);
    writeStored(CHECKS_KEY, [...state.checks]);
    const service = field.dataset.check.split("-")[0];
    updateProgress(service);
    setCurrentList(service);
    return;
  }
  if (field.dataset.action === "dir-filter") {
    const values = formValues(field.form);
    state.dir.city = values.city || "";
    state.dir.rating = Number(values.rating) || 0;
    state.dir.sort = values.sort || "match";
    render();
    return;
  }
  const draft = DEMO ? state.reviewDraft : state.live.draft;
  if (field.type === "radio" && field.closest(".star-input") && draft) {
    // Stars: remember the choice and fill the stars up to it, without a redraw.
    const value = Number(field.value);
    if (field.name === "rating") draft.rating = value;
    else draft.scores[Number(field.name.replace("score", ""))] = value;
    field.closest(".star-input").querySelectorAll(".star").forEach((star, index) => star.classList.toggle("on", index < value));
    return;
  }
  if (field.name === "service" && field.closest('form[data-form="match"]')) {
    state.match.service = field.value;
    state.match.errors.service = "";
    app.querySelector("#match-service-error")?.remove();
    field.closest("fieldset")?.removeAttribute("aria-describedby");
    // Keep the address in step with the choice, so Back and Forward return to it.
    history.replaceState(null, "", hrefFor("match", field.value));
    state.param = field.value;
    renderedHash = window.location.hash;
  }
});

app.addEventListener("input", (event) => {
  const draft = DEMO ? state.reviewDraft : state.live.draft;
  if (event.target.name === "text" && draft && event.target.closest('form[data-form="review"]')) {
    draft.text = event.target.value;
    return;
  }
  // Answers in the request form are remembered as they are typed, so leaving
  // the page and coming back loses nothing.
  const matchForm = event.target.closest('form[data-form="match"]');
  if (matchForm) {
    readMatchFields(matchForm);
    return;
  }
  const { action } = event.target.dataset;
  if (action === "guide-search") {
    state.guideQuery = event.target.value;
    updateGuideResults();
  } else if (action === "help-search") {
    state.helpQuery = event.target.value;
    document.getElementById("help-results").innerHTML = HelpResults();
  }
});

app.addEventListener("submit", (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.form;

  if (kind === "match") {
    submitMatch(form);
  } else if (kind === "directory") {
    const postal = parsePostal(formValues(form).postal);
    state.dir.postalError = postal.invalid ? copy.match.errors.postal : "";
    if (!postal.invalid) {
      state.dir.postal = postal.value;
      const input = form.querySelector('[name="postal"]');
      input.value = postal.value;
      input.defaultValue = postal.value;
    }
    render();
    if (postal.invalid) app.querySelector("#dir-postal")?.focus();
  } else if (kind === "auth") {
    if (form.reportValidity()) submitAuth(form);
  } else if (kind === "review") {
    if (DEMO) submitReview(form);
    else submitLiveReview(form);
  } else if (kind === "profile") {
    saveProfileForm(form);
  } else if (kind === "join") {
    sendForm(
      form,
      "contractorApplications",
      (values) => ({
        company: values.company,
        contactName: values.contactName,
        email: values.email,
        phone: values.phone,
        city: values.city,
        service: serviceKeys.includes(values.service) ? values.service : "",
        intro: values.intro || "",
        status: "new",
      }),
      copy.pros.sending,
      copy.pros.submitted,
    );
  } else if (kind === "contact") {
    submitContact(form);
  }
});

// On the home page, pointing at (or tabbing to) a project type lights up both
// its room in the drawing and its entry in the list underneath.
function highlightZone(zone) {
  if (zone === activeZone) return;
  activeZone = zone;
  app.querySelectorAll(".hero [data-zone]").forEach((node) => node.classList.toggle("is-active", zone !== "" && node.dataset.zone === zone));
}

["pointerover", "focusin"].forEach((type) => {
  app.addEventListener(type, (event) => {
    if (state.route === "home") highlightZone(event.target.closest?.(".hero [data-zone]")?.dataset.zone || "");
  });
});
app.addEventListener("pointerleave", () => highlightZone(""));
app.addEventListener("focusout", (event) => {
  if (!event.relatedTarget) highlightZone("");
});

// Checklist ticks made in another tab of this browser show up here too,
// instead of being overwritten by the next tick in this one.
window.addEventListener("storage", (event) => {
  // The list chosen in another tab is the one to come back to; what is on screen here stays.
  if (event.key === LIST_KEY && serviceKeys.includes(event.newValue)) state.currentList = event.newValue;
  if (event.key !== CHECKS_KEY) return;
  state.checks = new Set(readStored(CHECKS_KEY));
  if (state.route === "checklists" || state.route === "home") render();
});

window.addEventListener("hashchange", onHashChange);
// On Back/Forward the browser can move the scroll position before the page for
// that entry has been rendered; ignore those until the new page is in place.
window.addEventListener("popstate", () => {
  trackScroll = false;
});
window.addEventListener(
  "scroll",
  () => {
    if (trackScroll) scrollMemory.set(renderedHash, window.scrollY);
    updateReading();
  },
  { passive: true },
);

// ---------------------------------------------------------------------------
// Assistant. The panel lives outside #app so it stays open while pages change.
// On the public site its answers come from the assistant service; in the demo
// they are put together in the browser and nothing is sent. See assistant.js.
// ---------------------------------------------------------------------------

let assistant = null;

{
  Promise.all([import("./assistant.js?v=__BUILD__"), DEMO ? { ASSISTANT_SERVICE: "" } : import("./assistant-config.js?v=__BUILD__")])
    .then(([{ mountAssistant }, { ASSISTANT_SERVICE }]) => {
      assistant = mountAssistant({
        service: ASSISTANT_SERVICE,
        root: ensureRoot("assistant-root"),
        copy,
        guides,
        serviceKeys,
        parsePostal,
        icon,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        places: Object.keys(cityFsas),
        links: {
          how: (section) => hrefFor("how", section),
          search: (type) => hrefFor(DEMO ? "search" : "match", type),
          guide: (id) => hrefFor("guide", id),
          checklist: (type) => hrefFor("checklists", type),
          help: () => "#help",
          contact: () => "#contact",
          review: () => "#review",
          privacy: () => "#privacy",
          pros: () => "#pros",
        },
        // Puts the drafted request into the form, on the step where the
        // description is. What the visitor had already typed there (a name, an
        // email, a phone number, a postal code the draft does not have) stays.
        onUseDraft(draft) {
          const held = state.match.done ? newMatch() : state.match;
          state.match = { ...held, service: draft.service, postal: draft.postal || held.postal, timeline: draft.timeline || held.timeline, budget: draft.budget, description: draft.description, step: 2, errors: {}, sending: false, done: null };
          // Show the description just filled in, wherever the page had been scrolled to.
          const show = () => {
            jumpTo(0);
            app.querySelector('form[data-form="match"] textarea[name="description"]')?.focus({ preventScroll: true });
          };
          const onForm = window.location.hash === hrefFor("match");
          if (!onForm) window.addEventListener("hashchange", () => window.setTimeout(show, 0), { once: true });
          navigate("match");
          if (onForm) show();
          toast(copy.assistant.filledToast);
        },
      });
    })
    .catch((error) => console.error("Assistant failed to load", error));
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

applyRoute();

// Pages whose content depends on who is logged in are redrawn when that
// changes; everywhere else only the header needs to change.
const authPages = ["account", "login", "register", "match", "contact", "search", "profile", ...(DEMO ? ["home"] : [])];

function refreshForAuth() {
  if (authPages.includes(state.route)) render();
  else renderHeader();
}

firebasePromise.then((firebase) => {
  state.firebaseStatus = firebase ? "ready" : "unavailable";
  if (!firebase) {
    state.authReady = true;
    refreshForAuth();
    return;
  }

  let signedInUid = null;
  firebase.onAuthStateChanged(firebase.auth, async (user) => {
    if (registration) await registration;
    const uid = user?.uid || null;
    if (uid !== signedInUid) {
      // Signed out in another tab, or another account: the request being written was the last person's.
      // A request started before logging in is kept.
      if (signedInUid) state.match = newMatch();
      signedInUid = uid;
      state.inquiries = [];
      state.inquiriesStatus = "idle";
      state.live = newLive();
    }
    state.authUser = user;
    state.authReady = true;
    if (!user) {
      state.userProfile = null;
      state.saved = new Set(readStored(SAVED_KEY).filter((id) => contractorById(id)));
      refreshForAuth();
      return;
    }
    // Show who is signed in straight away; the stored profile can take a while on a slow connection.
    if (state.userProfile?.uid && state.userProfile.uid !== uid) state.userProfile = null;
    refreshForAuth();
    const profile = await loadUserProfile(user);
    if (firebase.auth.currentUser?.uid !== uid || !profile) return;
    state.userProfile = profile;
    await mergeSavedAfterLogin(profile);
    refreshForAuth();
  });
});
