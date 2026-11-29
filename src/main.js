import { copy } from "./content.js?v=__BUILD__";
import { cityFsas, contractors, images, posts, serviceIcons, serviceImage, serviceKeys } from "./data.js?v=__BUILD__";

const LOCAL_SAVED_KEY = "topbuilder:saved";
const COMMUNITY_PAGE_SIZE = 5;

const app = document.querySelector("#app");
const toastRoot = ensureRoot("toast-root", { role: "status", "aria-live": "polite" });
const modalRoot = ensureRoot("modal-root");

const state = {
  route: "home",
  param: "",
  service: "",
  postal: "",
  postalError: "",
  sort: "recommended",
  communityCategory: "",
  communityPage: 1,
  communitySort: "latest",
  profileTab: "projects",
  accountTab: "saved",
  menuOpen: false,
  passwordVisible: false,
  firebaseStatus: "loading",
  authReady: false,
  authUser: null,
  userProfile: null,
  saved: new Set(readLocalSaved()),
  inquiries: [],
  inquiriesStatus: "idle",
};

// ---------------------------------------------------------------------------
// Firebase (loaded lazily so the site renders even if the SDK is unreachable)
// ---------------------------------------------------------------------------

let fb = null;
const firebasePromise = import("./firebase.js?v=__BUILD__")
  .then((module) => {
    fb = module.firebaseReady ? module : null;
    return fb;
  })
  .catch((error) => {
    console.error("Firebase failed to load", error);
    return null;
  });

async function getFirebase() {
  return fb || firebasePromise;
}

class AppError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function requireFirebase() {
  const firebase = await getFirebase();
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

const dateFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric" });

function formatDate(value) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(`${value}T12:00:00`) : value;
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

function serviceLabel(key) {
  return copy.services[key] || "";
}

function contractorById(id) {
  return contractors.find((item) => item.id === id) || null;
}

function postById(id) {
  return posts.find((item) => item.id === id) || null;
}

function postImageKey(post) {
  return serviceImage[post.category] || "hero";
}

function icon(name) {
  const paths = {
    search: "<circle cx='11' cy='11' r='7'/><path d='m20 20-4.2-4.2'/>",
    home: "<path d='m3 11 9-8 9 8'/><path d='M5 10v10h14V10'/><path d='M9 20v-6h6v6'/>",
    kitchen: "<path d='M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6Z'/><path d='M2 10h2'/><path d='M20 10h2'/><path d='M9 3.5c0 1-1 1.5-1 2.5s1 1.5 1 2'/><path d='M15 3.5c0 1-1 1.5-1 2.5s1 1.5 1 2'/>",
    bath: "<path d='M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3Z'/><path d='M6 12V6a2 2 0 0 1 3.7-1'/><path d='m7 19-1 2'/><path d='m17 19 1 2'/>",
    stairs: "<path d='M3 20h5v-5h5v-5h5V5h3'/><path d='M3 20V9'/>",
    addition: "<path d='m3 11 9-8 9 8'/><path d='M5 10v10h14V10'/><path d='M12 11v6'/><path d='M9 14h6'/>",
    building: "<rect x='4' y='3' width='16' height='18' rx='1'/><path d='M9 7h1'/><path d='M14 7h1'/><path d='M9 11h1'/><path d='M14 11h1'/><path d='M9 15h1'/><path d='M14 15h1'/><path d='M10 21v-3h4v3'/>",
    pin: "<path d='M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z'/><circle cx='12' cy='9' r='2.5'/>",
    user: "<circle cx='12' cy='8' r='4'/><path d='M4 21a8 8 0 0 1 16 0'/>",
    chevron: "<path d='m6 9 6 6 6-6'/>",
    eye: "<path d='M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z'/><circle cx='12' cy='12' r='3'/>",
    star: "<path d='m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z'/>",
    heart: "<path d='M20.8 5.6a5.1 5.1 0 0 0-7.2 0L12 7.2l-1.6-1.6a5.1 5.1 0 1 0-7.2 7.2L12 21l8.8-8.2a5.1 5.1 0 0 0 0-7.2Z'/>",
    mail: "<rect x='3' y='5' width='18' height='14' rx='2'/><path d='m3 7 9 6 9-6'/>",
    menu: "<path d='M4 7h16'/><path d='M4 12h16'/><path d='M4 17h16'/>",
    close: "<path d='M6 6l12 12'/><path d='M18 6 6 18'/>",
    arrow: "<path d='M5 12h14'/><path d='m13 6 6 6-6 6'/>",
    info: "<circle cx='12' cy='12' r='9'/><path d='M12 11v5'/><path d='M12 8h.01'/>",
  };
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[name] || ""}</svg>`;
}

function picture(key, alt, { className = "", sizes = "100vw", eager = false } = {}) {
  const image = images[key] || images.hero;
  const src = (width) => `./src/assets/${image.base}-${width}.webp`;
  const srcset = image.widths.map((width) => `${src(width)} ${width}w`).join(", ");
  const loading = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  return `<img${className ? ` class="${className}"` : ""} src="${src(image.widths[0])}" srcset="${srcset}" sizes="${sizes}" width="${image.w}" height="${image.h}" alt="${esc(alt)}" ${loading} decoding="async" />`;
}

function readLocalSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_SAVED_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter((id) => contractorById(id)) : [];
  } catch {
    return [];
  }
}

function writeLocalSaved(ids) {
  try {
    if (ids.length) localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(ids));
    else localStorage.removeItem(LOCAL_SAVED_KEY);
  } catch {
    // Storage can be unavailable (private mode); saving still works for this visit.
  }
}

function parsePostal(raw) {
  const value = String(raw || "").trim().toUpperCase();
  if (!value) return { value: "" };
  const match = value.replace(/\s+/g, "").match(/^([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])(\d[ABCEGHJ-NPRSTV-Z]\d)?$/);
  if (!match) return { value, invalid: true };
  const fsa = match[1];
  const city = fsa.startsWith("M") ? "Toronto" : Object.keys(cityFsas).find((name) => cityFsas[name].includes(fsa)) || "";
  return { value: match[2] ? `${fsa} ${match[2]}` : fsa, fsa, city, inArea: /^[ML]/.test(fsa) };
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
  if (error?.code === "app/unavailable") return copy.auth.configuredRequired;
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
  }, 4500);
}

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

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

const infoRoutes = {
  help: "help",
  verification: "verification",
  "case-studies": "caseStudies",
  "contractor-qa": "contractorQa",
  team: "team",
  privacy: "privacy",
  terms: "terms",
  contact: "contact",
};

const routes = {
  home: { view: HomePage },
  search: { view: SearchPage, title: () => copy.search.title, description: () => copy.search.copy },
  profile: {
    view: ProfilePage,
    title: () => contractorById(state.param)?.name,
    description: () => contractorById(state.param)?.blurb,
  },
  login: { view: AuthPage, chrome: false, title: () => copy.auth.login },
  register: { view: AuthPage, chrome: false, title: () => copy.auth.register },
  account: { view: AccountPage, title: () => copy.nav.account },
  community: { view: CommunityPage, title: () => copy.community.listTitle },
  article: {
    view: ArticlePage,
    title: () => postById(state.param)?.title,
    description: () => postById(state.param)?.excerpt,
  },
  join: { view: JoinPage, title: () => copy.join.eyebrow, description: () => copy.join.title },
  notfound: { view: NotFoundPage, title: () => copy.notFound.eyebrow },
};

Object.entries(infoRoutes).forEach(([route, key]) => {
  routes[route] = {
    view: () => InfoPage(key),
    title: () => copy.info[key].title,
    description: () => copy.info[key].copy,
  };
});

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [route = "", param = ""] = raw.split("/");
  let decoded = param;
  try {
    decoded = decodeURIComponent(param);
  } catch {
    // Keep the raw value.
  }
  return { route: route || "home", param: decoded };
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

window.addEventListener(
  "scroll",
  () => {
    if (trackScroll) scrollMemory.set(renderedHash, window.scrollY);
  },
  { passive: true },
);

// On Back/Forward the browser can move the scroll position before the page for
// that entry has been rendered; ignore those until the new page is in place.
window.addEventListener("popstate", () => {
  trackScroll = false;
});

function jumpTo(top) {
  window.scrollTo({ top, left: 0, behavior: "instant" });
}

function navigate(route, param = "") {
  const target = hrefFor(route, param);
  if (window.location.hash === target) {
    applyRoute();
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

function applyRoute() {
  const previous = `${state.route}/${state.param}`;
  const { route, param } = parseHash();
  state.route = route;
  state.param = param;
  state.menuOpen = false;
  if (route === "search") state.service = serviceKeys.includes(param) ? param : "";
  if (route === "community") {
    state.communityCategory = serviceKeys.includes(param) ? param : "";
    state.communityPage = 1;
  }
  if (route === "profile" && previous !== `${route}/${param}`) state.profileTab = "projects";
  if (route !== "login" && route !== "register") state.passwordVisible = false;
  render();
}

function onHashChange() {
  const fromLink = linkNavigation;
  linkNavigation = false;
  applyRoute();
  if (!fromLink) jumpTo(scrollMemory.get(window.location.hash) ?? 0);
  trackScroll = true;
}

function resolveRedirects() {
  const { route, param } = state;
  if (route === "profile" && !param) replaceRoute("search");
  else if (route === "article" && !param) replaceRoute("community");
  else if (route === "profile" && !contractorById(param)) state.route = "notfound";
  else if (route === "article" && !postById(param)) state.route = "notfound";
  else if (!Object.prototype.hasOwnProperty.call(routes, route)) state.route = "notfound";

  if (state.route === "account" && state.authReady && !state.authUser) replaceRoute("login");
  if ((state.route === "login" || state.route === "register") && state.authUser) replaceRoute("account");
}

function updateMeta(definition) {
  const title = definition.title?.();
  document.title = title ? `${title} | TopBuilder` : copy.meta.defaultTitle;
  const description = definition.description?.() || copy.meta.defaultDescription;
  document.querySelector('meta[name="description"]')?.setAttribute("content", description);
}

// ---------------------------------------------------------------------------
// Rendering (keeps typed values and focus when the same page re-renders)
// ---------------------------------------------------------------------------

let lastViewKey = null;
const focusAttributes = [
  "data-action",
  "data-save",
  "data-contact",
  "data-profile-tab",
  "data-account-tab",
  "data-community-page",
  "data-community-step",
];

function focusSelector(element) {
  const form = element.closest("form[data-form]");
  if (element.name && form) return `form[data-form="${form.dataset.form}"] [name="${element.name}"]`;
  if (element.id) return `#${CSS.escape(element.id)}`;
  const attribute = focusAttributes.find((name) => element.hasAttribute(name));
  if (attribute) return `${element.tagName.toLowerCase()}[${attribute}="${CSS.escape(element.getAttribute(attribute))}"]`;
  if (element.tagName === "A" && element.getAttribute("href")) return `a[href="${CSS.escape(element.getAttribute("href"))}"]`;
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
    if (!isDirty(field)) return;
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
    if (field.type === "checkbox" || field.type === "radio") field.checked = checked;
    else field.value = value;
  });
  const details = app.querySelectorAll("details");
  if (details.length === openDetails.length) details.forEach((item, index) => (item.open = openDetails[index]));
  if (!focus) return;
  const target = focus.selector ? app.querySelector(focus.selector) : null;
  if (!target) {
    // The focused control is gone (for example an un-saved card); keep keyboard focus inside the page.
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
  // Search filters live in the URL but should not count as a page change.
  const viewKey = state.route === "search" ? "search" : `${state.route}/${state.param}`;
  const sameView = viewKey === lastViewKey;
  const snapshot = sameView ? captureUi() : null;

  const page = definition.view();
  app.innerHTML = definition.chrome === false ? page : `${SkipLink()}${Nav()}${page}${Footer()}`;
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

function afterRender() {
  if (state.route === "account" && state.accountTab === "messages" && state.authUser && state.inquiriesStatus === "idle") {
    loadInquiries();
  }
}

// ---------------------------------------------------------------------------
// Shared components
// ---------------------------------------------------------------------------

function SkipLink() {
  return `<a class="skip-link" href="#main" data-action="skip">${copy.skipToContent}</a>`;
}

function Logo() {
  return `<a class="logo" href="#home" aria-label="TopBuilder home"><img src="./src/assets/logo.png" width="165" height="40" alt="${copy.brandAlt}" /></a>`;
}

function navLinks() {
  return [
    ["search", copy.nav.findContractors],
    ["community", copy.nav.guides],
    ["team", copy.nav.about],
  ];
}

function isCurrent(route) {
  if (route === "search") return state.route === "search" || state.route === "profile";
  if (route === "community") return state.route === "community" || state.route === "article";
  return state.route === route;
}

function Nav() {
  const accountRoute = state.authUser ? "account" : "login";
  const accountLabel = state.authUser ? copy.nav.account : copy.nav.login;
  const links = navLinks()
    .map(([route, label]) => `<a href="#${route}"${isCurrent(route) ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("");
  return `
    <header class="site-header">
      <div class="nav-shell">
        ${Logo()}
        <nav class="main-nav" aria-label="${copy.nav.primary}">${links}</nav>
        <div class="nav-actions">
          <a class="icon-only utility" href="#${accountRoute}" aria-label="${accountLabel}" title="${accountLabel}">${icon("user")}</a>
          <a class="primary compact join-button" href="#join">${copy.nav.join}</a>
          <button class="icon-only menu-toggle" type="button" data-action="toggle-menu" aria-expanded="${state.menuOpen}" aria-controls="mobile-menu" aria-label="${copy.nav.menu}">${icon(state.menuOpen ? "close" : "menu")}</button>
        </div>
      </div>
      ${
        state.menuOpen
          ? `<nav class="mobile-menu" id="mobile-menu" aria-label="${copy.nav.primary}">
              ${links}
              <a href="#${accountRoute}">${icon("user")}<span>${accountLabel}</span></a>
              <a class="primary" href="#join">${copy.nav.join}</a>
            </nav>`
          : ""
      }
    </header>
  `;
}

function Footer() {
  const groups = copy.footer.groups
    .map(
      (group) => `
        <div>
          <h2>${group.title}</h2>
          ${group.links.map(([label, route]) => `<a href="#${route}">${label}</a>`).join("")}
        </div>`,
    )
    .join("");
  return `
    <footer class="site-footer">
      <div class="footer-brand">${Logo()}<p>TopBuilder helps homeowners compare local contractors, review project work, and start a conversation with confidence.</p></div>
      ${groups}
      <p class="footer-legal">© ${new Date().getFullYear()} TopBuilder. ${copy.footer.rights}</p>
    </footer>
  `;
}

function SampleNotice() {
  return `<p class="sample-notice">${icon("info")}<span>${copy.sampleNotice}</span></p>`;
}

function SaveButton(contractor, extraClass = "") {
  const saved = state.saved.has(contractor.id);
  return `<button class="ghost save-button ${extraClass} ${saved ? "is-saved" : ""}" type="button" data-save="${contractor.id}" aria-pressed="${saved}">${icon("heart")}<span>${saved ? copy.card.saved : copy.card.save}</span></button>`;
}

function Rating(contractor) {
  return `<span class="rating">${icon("star")}${contractor.rating.toFixed(1)} <small>(${contractor.reviews} reviews)</small></span>`;
}

function ContractorCard(contractor) {
  const href = hrefFor("profile", contractor.id);
  return `
    <article class="contractor-card">
      <a class="contractor-image ${contractor.tone}" href="${href}" tabindex="-1" aria-hidden="true">
        ${picture(serviceImage[contractor.services[0]], "", { sizes: "(max-width: 680px) 100vw, 150px" })}
      </a>
      <div class="contractor-body">
        <div>
          <h3><a href="${href}">${esc(contractor.name)}</a></h3>
          <p>${esc(contractor.title)} · ${esc(contractor.city)}</p>
        </div>
        ${Rating(contractor)}
        <p>${esc(contractor.blurb)}</p>
        <div class="tag-row">${contractor.tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>
        <div class="card-actions">
          <a class="primary" href="${href}">${copy.card.view}</a>
          <button class="ghost" type="button" data-contact="${contractor.id}">${icon("mail")}${copy.card.contact}</button>
          ${SaveButton(contractor)}
        </div>
      </div>
    </article>
  `;
}

function ContractorMiniCard(contractor) {
  return `
    <article class="mini-contractor">
      ${picture(serviceImage[contractor.services[0]], "", { sizes: "(max-width: 680px) 100vw, 96px" })}
      <div>
        <h3>${esc(contractor.name)}</h3>
        <p>${esc(contractor.title)} · ${esc(contractor.city)}</p>
        <span>${icon("star")}${contractor.rating.toFixed(1)} · ${contractor.reviews} reviews</span>
      </div>
      <a class="ghost compact" href="${hrefFor("profile", contractor.id)}" aria-label="${copy.card.view}: ${esc(contractor.name)}">${copy.card.view}</a>
    </article>
  `;
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

function HomePage() {
  return `
    <main id="main" tabindex="-1">
      <section class="home-hero">
        <div class="home-hero-copy">
          <p class="eyebrow">${copy.hero.eyebrow}</p>
          <h1>${copy.hero.title}</h1>
          <p>${copy.hero.copy}</p>
        </div>
        <div class="home-hero-media">
          ${picture("hero", copy.hero.imageAlt, { eager: true, sizes: "(max-width: 980px) 100vw, 390px" })}
        </div>
      </section>
      ${ServiceTiles()}
      ${ExpertBand()}
      ${ProjectIdeas()}
      ${HowItWorks()}
      ${PhotoCta()}
      ${FaqSection()}
      ${FeaturedContractors()}
    </main>
  `;
}

function ServiceTiles() {
  return `
    <nav class="quick-services" aria-label="${copy.home.serviceMatch}">
      ${serviceKeys
        .map(
          (key) => `
            <a class="quick-service" href="${hrefFor("search", key)}">
              ${icon(serviceIcons[key])}
              <span>${serviceLabel(key)}</span>
            </a>`,
        )
        .join("")}
    </nav>
  `;
}

function ExpertBand() {
  return `
    <section class="expert-band">
      <div class="expert-copy">
        <p class="eyebrow">${copy.home.howEyebrow}</p>
        <h2>${copy.home.expertTitle}</h2>
        <p>${copy.home.expertCopy}</p>
        <div class="stats-row compact-stats">
          ${copy.home.facts.map(([value, label]) => `<div><strong>${value}</strong><span>${label}</span></div>`).join("")}
        </div>
      </div>
      <aside class="expert-card">
        <div class="expert-portrait">${picture("advisor", copy.home.expertName, { sizes: "180px" })}</div>
        <h3>${copy.home.expertName}</h3>
        <p>${copy.home.expertRole}</p>
      </aside>
    </section>
  `;
}

function ProjectIdeas() {
  const featured = ["kitchen", "bathroom", "addition"];
  return `
    <section class="section-shell compact-section">
      <div class="section-head inline">
        <div>
          <p class="eyebrow">${copy.home.ideasEyebrow}</p>
          <h2>${copy.home.ideasTitle}</h2>
        </div>
        <a class="ghost" href="#community">${copy.home.ideasCta}</a>
      </div>
      <div class="project-reference-grid">
        ${featured
          .map(
            (key) => `
              <a class="reference-card" href="${hrefFor("community", key)}">
                ${picture(serviceImage[key], "", { sizes: "(max-width: 680px) 100vw, (max-width: 980px) 50vw, 340px" })}
                <div>
                  <h3>${serviceLabel(key)}</h3>
                  <p>${copy.serviceIdeas[key]}</p>
                </div>
              </a>`,
          )
          .join("")}
      </div>
    </section>
  `;
}

function HowItWorks() {
  return `
    <section class="section-shell compact-section">
      <div class="section-head">
        <p class="eyebrow">${copy.home.stepsEyebrow}</p>
        <h2>${copy.home.stepsTitle}</h2>
      </div>
      <ol class="steps-grid">
        ${copy.home.steps
          .map(
            ([title, body], index) => `
              <li class="step-card">
                <span aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
                <h3>${title}</h3>
                <p>${body}</p>
              </li>`,
          )
          .join("")}
      </ol>
    </section>
  `;
}

function PhotoCta() {
  return `
    <section class="photo-cta">
      ${picture("addition", "", { sizes: "(max-width: 1080px) 100vw, 1040px" })}
      <div>
        <h2>${copy.home.ctaTitle}</h2>
        <p>${copy.home.ctaCopy}</p>
        <a class="primary" href="#search">${copy.home.ctaButton}</a>
      </div>
    </section>
  `;
}

function FaqSection() {
  return `
    <section class="faq-home">
      <div class="section-head">
        <p class="eyebrow">${copy.home.faqEyebrow}</p>
        <h2>${copy.home.faqTitle}</h2>
      </div>
      <div class="faq-list">
        ${copy.home.faqItems.map(([question, answer]) => `<details><summary>${question}</summary><p>${answer}</p></details>`).join("")}
      </div>
    </section>
  `;
}

function FeaturedContractors() {
  return `
    <section class="section-shell compact-section">
      <div class="section-head inline">
        <div>
          <p class="eyebrow">${copy.home.contractorsEyebrow}</p>
          <h2>${copy.home.contractorsTitle}</h2>
        </div>
        <a class="ghost" href="#search">${copy.home.viewAll}</a>
      </div>
      ${SampleNotice()}
      <div class="home-contractor-list">
        ${contractors.slice(0, 3).map(ContractorMiniCard).join("")}
      </div>
    </section>
  `;
}

function SearchBox() {
  const errorId = "postal-error";
  return `
    <form class="search-box toolbar" data-form="search" role="search" novalidate>
      <label>
        ${icon("search")}
        <span class="sr-only">${copy.search.servicePlaceholder}</span>
        <select name="service">
          <option value="">${copy.search.servicePlaceholder}</option>
          ${serviceKeys.map((key) => `<option value="${key}"${state.service === key ? " selected" : ""}>${serviceLabel(key)}</option>`).join("")}
        </select>
      </label>
      <label>
        ${icon("pin")}
        <span class="sr-only">${copy.search.postal}</span>
        <input name="postal" value="${esc(state.postal)}" placeholder="${copy.search.postal}" autocomplete="postal-code" maxlength="7"${state.postalError ? ` aria-invalid="true" aria-describedby="${errorId}"` : ""} />
      </label>
      <button class="search-submit" type="submit">${copy.search.button}</button>
    </form>
    ${state.postalError ? `<p class="field-error" id="${errorId}">${state.postalError}</p>` : ""}
  `;
}

function filteredContractors(postal) {
  let results = contractors.filter((contractor) => !state.service || contractor.services.includes(state.service));
  if (state.sort === "highest") results = [...results].sort((a, b) => b.rating - a.rating);
  if (state.sort === "most-reviewed") results = [...results].sort((a, b) => b.reviews - a.reviews);
  if (postal.city) {
    results = [...results].sort((a, b) => Number(b.city === postal.city) - Number(a.city === postal.city));
  }
  return results;
}

function SearchPage() {
  const postal = parsePostal(state.postal);
  const results = filteredContractors(postal);
  const sortOptions = [
    ["recommended", copy.search.recommended],
    ["highest", copy.search.highest],
    ["most-reviewed", copy.search.mostReviewed],
  ];
  const nearby = postal.city && results.some((item) => item.city === postal.city) ? ` ${copy.search.nearFirst(postal.city)}` : "";
  return `
    <main class="page-shell" id="main" tabindex="-1">
      <section class="page-title">
        <p class="eyebrow">${copy.search.eyebrow}</p>
        <h1>${copy.search.title}</h1>
        <p>${copy.search.copy}</p>
        ${SearchBox()}
      </section>
      <section class="results-layout">
        <aside class="filters">
          <h2>${copy.search.filters}</h2>
          <label>
            ${copy.search.service}
            <select class="field" data-action="filter-service">
              <option value="">${copy.search.all}</option>
              ${serviceKeys.map((key) => `<option value="${key}"${state.service === key ? " selected" : ""}>${serviceLabel(key)}</option>`).join("")}
            </select>
          </label>
          <label>
            ${copy.search.sort}
            <select class="field" data-action="sort">
              ${sortOptions.map(([key, label]) => `<option value="${key}"${state.sort === key ? " selected" : ""}>${label}</option>`).join("")}
            </select>
          </label>
        </aside>
        <div class="results-stack">
          <p class="results-meta" aria-live="polite"><strong>${results.length}</strong> ${results.length === 1 ? copy.search.resultsOne : copy.search.resultsMany}.${esc(nearby)}</p>
          ${postal.fsa && !postal.inArea ? `<p class="notice">${esc(copy.search.outsideArea(postal.value))}</p>` : ""}
          ${SampleNotice()}
          ${
            results.length
              ? results.map(ContractorCard).join("")
              : `<div class="empty-state"><p>${copy.search.empty}</p><button class="ghost" type="button" data-action="clear-filters">${copy.search.clear}</button></div>`
          }
        </div>
      </section>
    </main>
  `;
}

function ProfilePage() {
  const contractor = contractorById(state.param);
  const tabs = ["projects", "reviews", "about", "faq"];
  return `
    <main class="page-shell" id="main" tabindex="-1">
      <section class="profile-hero">
        <div class="profile-image">
          ${picture(serviceImage[contractor.services[0]], `${contractor.name} project`, { eager: true, sizes: "(max-width: 980px) 100vw, 560px" })}
        </div>
        <div class="profile-summary">
          <p class="eyebrow">${esc(contractor.city)}</p>
          <h1>${esc(contractor.name)}</h1>
          <p class="profile-title">${esc(contractor.title)}</p>
          <p>${esc(contractor.blurb)}</p>
          <div class="profile-stats">
            <span><b>${contractor.rating.toFixed(1)}</b>${copy.profile.rating}</span>
            <span><b>${contractor.reviews}</b>${copy.profile.reviewCount}</span>
            <span><b>${contractor.services.length}</b>${copy.profile.projectCount}</span>
          </div>
          <div class="tag-row">${contractor.tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>
          <div class="card-actions">
            <button class="primary" type="button" data-contact="${contractor.id}">${copy.profile.contact}</button>
            ${SaveButton(contractor)}
          </div>
        </div>
      </section>
      ${SampleNotice()}
      <div class="tabs" role="group" aria-label="${esc(contractor.name)}">
        ${tabs.map((tab) => `<button type="button" class="${state.profileTab === tab ? "active" : ""}" aria-pressed="${state.profileTab === tab}" data-profile-tab="${tab}">${copy.profile[tab]}</button>`).join("")}
      </div>
      ${ProfilePanel(contractor)}
    </main>
  `;
}

function ProfilePanel(contractor) {
  if (state.profileTab === "about") {
    return `
      <section class="content-panel about-panel">
        <h2>${copy.profile.introTitle}</h2>
        <p>${esc(contractor.blurb)} ${copy.profile.introCopy}</p>
        <dl>
          <div><dt>${copy.profile.servicesTitle}</dt><dd>${contractor.services.map(serviceLabel).join(", ")}</dd></div>
          <div><dt>${copy.profile.areaTitle}</dt><dd>${esc(contractor.city)}</dd></div>
        </dl>
      </section>
    `;
  }
  if (state.profileTab === "faq") {
    return `
      <section class="content-panel faq-list">
        ${copy.profile.faqItems.map(([question, answer]) => `<details open><summary>${question}</summary><p>${answer}</p></details>`).join("")}
      </section>
    `;
  }
  if (state.profileTab === "reviews") {
    return `
      <section class="content-panel empty-panel">
        <div class="stars" aria-hidden="true">${icon("star")}${icon("star")}${icon("star")}${icon("star")}${icon("star")}</div>
        <h2>${copy.profile.reviewsEmptyTitle}</h2>
        <p>${copy.profile.reviewsEmpty}</p>
      </section>
    `;
  }
  return `
    <section class="project-grid">
      ${contractor.services
        .map(
          (key) => `
            <article class="project-card">
              ${picture(serviceImage[key], "", { className: "project-image", sizes: "(max-width: 680px) 100vw, 340px" })}
              <h3>${serviceLabel(key)}</h3>
              <p>${copy.profile.projectCopy}</p>
            </article>`,
        )
        .join("")}
    </section>
  `;
}

function AuthPage() {
  const isLogin = state.route === "login";
  const passwordType = state.passwordVisible ? "text" : "password";
  const legalLinks = `<a class="text-link" href="#terms" target="_blank" rel="noopener">${copy.auth.terms}</a> ${copy.auth.and} <a class="text-link" href="#privacy" target="_blank" rel="noopener">${copy.auth.privacy}</a>`;
  return `
    <main class="auth-page auth-screen" id="main" tabindex="-1">
      <a class="auth-back" href="#home" aria-label="${copy.auth.back}">${icon("arrow")}</a>
      <section class="auth-panel auth-card">
        <img class="auth-logo-mark" src="./src/assets/logo-mark.png" width="92" height="82" alt="${copy.brandAlt}" />
        <h1>${isLogin ? copy.auth.loginTitle : copy.auth.registerTitle}</h1>
        ${state.firebaseStatus === "unavailable" ? `<p class="auth-notice">${copy.auth.configuredRequired}</p>` : ""}
        <form class="auth-form" data-form="auth">
          ${
            isLogin
              ? ""
              : `<label class="sr-only" for="auth-name">${copy.auth.name}</label>
                 <input class="auth-field" id="auth-name" name="name" placeholder="${copy.auth.name}" autocomplete="name" required />`
          }
          <label class="sr-only" for="auth-email">${copy.auth.email}</label>
          <input class="auth-field" id="auth-email" name="email" type="email" placeholder="${copy.auth.email}" autocomplete="email" required />
          <div class="password-field">
            <label class="sr-only" for="auth-password">${copy.auth.password}</label>
            <input id="auth-password" name="password" type="${passwordType}" placeholder="${copy.auth.password}" autocomplete="${isLogin ? "current-password" : "new-password"}" minlength="6" required />
            <button type="button" data-action="toggle-password" aria-pressed="${state.passwordVisible}" aria-label="${state.passwordVisible ? copy.auth.hidePassword : copy.auth.showPassword}">${icon("eye")}</button>
          </div>
          ${
            isLogin
              ? `<div class="auth-meta-row">
                  <label><input type="checkbox" name="remember" checked /> <span>${copy.auth.remember}</span></label>
                  <button class="link-button" type="button" data-action="reset-password">${copy.auth.forgot}</button>
                </div>`
              : `<label class="sr-only" for="auth-confirm">${copy.auth.confirmPassword}</label>
                 <input class="auth-field" id="auth-confirm" name="confirm" type="${passwordType}" placeholder="${copy.auth.confirmPassword}" autocomplete="new-password" minlength="6" required />
                 <label class="check-row auth-agree"><input type="checkbox" name="agree" required /><span>${copy.auth.agreePrefix} ${legalLinks}</span></label>`
          }
          <button class="primary auth-submit" type="submit">${isLogin ? copy.auth.login : copy.auth.register}</button>
        </form>
        <div class="auth-divider"></div>
        <button class="google-button" type="button" data-action="google-login"><span aria-hidden="true">G</span>${copy.auth.google}</button>
        <p class="auth-switch">
          ${isLogin ? copy.auth.noAccount : copy.auth.hasAccount}
          <a href="#${isLogin ? "register" : "login"}">${isLogin ? copy.auth.freeSignup : copy.auth.login}</a>
        </p>
        ${isLogin ? `<p class="auth-terms">${copy.auth.termsHint} ${legalLinks}.</p>` : ""}
      </section>
      <aside class="auth-illustration">${picture("auth", copy.auth.illustrationAlt, { sizes: "(max-width: 980px) 100vw, 540px" })}</aside>
    </main>
  `;
}

function AccountPage() {
  const user = state.authUser;
  if (!user) {
    return `<main class="page-shell" id="main" tabindex="-1"><p class="loading-state">${copy.account.loading}</p></main>`;
  }
  const tabs = ["saved", "messages", "profile"];
  const name = displayName(user);
  const titles = { saved: copy.account.savedTitle, messages: copy.account.messagesTitle, profile: copy.account.profile };
  return `
    <main class="page-shell account-layout" id="main" tabindex="-1">
      <aside class="account-sidebar">
        ${
          user.photoURL
            ? `<img class="account-avatar image-avatar" src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer" width="70" height="70" />`
            : `<div class="account-avatar" aria-hidden="true">${esc(name.trim().charAt(0).toUpperCase() || "T")}</div>`
        }
        <h1>${esc(name)}</h1>
        <p>${copy.account.signedInAs} · ${copy.account.owner}</p>
        <p class="account-email">${esc(user.email || "")}</p>
        ${tabs.map((tab) => `<button type="button" class="${state.accountTab === tab ? "active" : ""}" aria-pressed="${state.accountTab === tab}" data-account-tab="${tab}">${copy.account[tab]}</button>`).join("")}
        <button class="account-signout" type="button" data-action="logout">${copy.account.signOut}</button>
      </aside>
      <section class="account-content">
        ${needsEmailVerification(user) ? VerifyBanner() : ""}
        <h2>${titles[state.accountTab]}</h2>
        ${AccountPanel()}
      </section>
    </main>
  `;
}

function VerifyBanner() {
  return `
    <div class="notice verify-banner">
      <div>
        <strong>${copy.account.verifyTitle}</strong>
        <p>${copy.account.verifyCopy}</p>
      </div>
      <div class="card-actions">
        <button class="ghost compact" type="button" data-action="resend-verification">${copy.account.verifyResend}</button>
        <button class="ghost compact" type="button" data-action="refresh-verification">${copy.account.verifyRefresh}</button>
      </div>
    </div>
  `;
}

function AccountPanel() {
  const user = state.authUser;
  if (state.accountTab === "messages") {
    if (state.inquiriesStatus === "loading" || state.inquiriesStatus === "idle") {
      return `<div class="content-panel"><p>${copy.account.messagesLoading}</p></div>`;
    }
    if (state.inquiriesStatus === "error") return `<div class="content-panel"><p>${copy.account.messagesFailed}</p></div>`;
    if (!state.inquiries.length) {
      return `<div class="content-panel empty-panel"><p>${copy.account.messagesEmpty}</p><a class="ghost" href="#search">${copy.account.browse}</a></div>`;
    }
    return `
      <ul class="inquiry-list">
        ${state.inquiries
          .map(
            (item) => `
              <li class="content-panel inquiry-item">
                <div class="inquiry-head">
                  <strong>${copy.account.requestTo} ${esc(item.contractorName)}</strong>
                  <span class="status-pill">${copy.account.statusNew}</span>
                </div>
                <p class="inquiry-meta">${esc([serviceLabel(item.service), formatDate(item.createdAt?.toDate?.())].filter(Boolean).join(" · "))}</p>
                <p>${esc(item.message)}</p>
              </li>`,
          )
          .join("")}
      </ul>
    `;
  }
  if (state.accountTab === "profile") {
    return `
      <form class="content-panel form-stack" data-form="profile">
        <label class="field-label">${copy.account.name}<input class="field" name="name" value="${esc(displayName(user))}" autocomplete="name" required /></label>
        <label class="field-label">${copy.account.email}<input class="field" value="${esc(user.email || "")}" disabled /></label>
        <label class="field-label">${copy.account.provider}<input class="field" value="${esc(state.userProfile?.provider || providerLabel(user))}" disabled /></label>
        <button class="primary" type="submit">${copy.account.saveProfile}</button>
      </form>
    `;
  }
  const saved = contractors.filter((item) => state.saved.has(item.id));
  if (!saved.length) {
    return `<div class="content-panel empty-panel"><p>${copy.account.savedEmpty}</p><a class="ghost" href="#search">${copy.account.browse}</a></div>`;
  }
  return `<div class="contractor-grid compact-grid">${saved.map(ContractorCard).join("")}</div>`;
}

function sortedPosts() {
  const list = state.communityCategory ? posts.filter((post) => post.category === state.communityCategory) : [...posts];
  if (state.communitySort === "quick") return list.sort((a, b) => a.minutes - b.minutes || b.date.localeCompare(a.date));
  return list.sort((a, b) => b.date.localeCompare(a.date));
}

function CommunityPage() {
  const list = sortedPosts();
  const totalPages = Math.max(1, Math.ceil(list.length / COMMUNITY_PAGE_SIZE));
  state.communityPage = Math.min(Math.max(state.communityPage, 1), totalPages);
  const pagePosts = list.slice((state.communityPage - 1) * COMMUNITY_PAGE_SIZE, state.communityPage * COMMUNITY_PAGE_SIZE);
  const featured = postById("cafe-before-opening");
  const categoryLink = (key, label) => {
    const active = state.communityCategory === key;
    return `<a href="${key ? hrefFor("community", key) : "#community"}"${active ? ' class="active" aria-current="page"' : ""}><span>${label}</span>${icon("chevron")}</a>`;
  };
  return `
    <main class="community-page" id="main" tabindex="-1">
      <aside class="community-sidebar">
        <nav class="community-panel" aria-label="${copy.community.categoriesTitle}">
          <h2>${copy.community.categoriesTitle}</h2>
          ${categoryLink("", copy.community.allCategories)}
          ${serviceKeys.map((key) => categoryLink(key, serviceLabel(key))).join("")}
        </nav>
        <section class="community-panel featured-panel">
          <h2>${copy.community.featuredTitle}</h2>
          <a href="${hrefFor("article", featured.id)}">
            ${picture(postImageKey(featured), "", { sizes: "220px" })}
            <strong>${esc(featured.title)}</strong>
          </a>
          <p>${esc(featured.excerpt)}</p>
        </section>
      </aside>
      <section class="community-feed">
        <div class="community-feed-head">
          <div>
            <p class="eyebrow">${state.communityCategory ? serviceLabel(state.communityCategory) : copy.community.eyebrow}</p>
            <h1>${copy.community.listTitle}</h1>
          </div>
          <select class="field" data-action="community-sort" aria-label="${copy.community.sortLabel}">
            <option value="latest"${state.communitySort === "latest" ? " selected" : ""}>${copy.community.sortLatest}</option>
            <option value="quick"${state.communitySort === "quick" ? " selected" : ""}>${copy.community.sortQuick}</option>
          </select>
        </div>
        <div class="community-list">
          ${pagePosts.length ? pagePosts.map(CommunityListCard).join("") : `<div class="empty-state">${copy.community.empty}</div>`}
        </div>
        ${
          totalPages > 1
            ? `<nav class="pagination" aria-label="${copy.community.pagination}">
                <button type="button" data-community-step="-1" ${state.communityPage === 1 ? "disabled" : ""}>${copy.community.previous}</button>
                ${Array.from({ length: totalPages }, (_, index) => index + 1)
                  .map((page) => `<button type="button" class="${state.communityPage === page ? "active" : ""}" ${state.communityPage === page ? 'aria-current="page"' : ""} data-community-page="${page}">${page}</button>`)
                  .join("")}
                <button type="button" data-community-step="1" ${state.communityPage === totalPages ? "disabled" : ""}>${copy.community.next}</button>
              </nav>`
            : ""
        }
      </section>
    </main>
  `;
}

function CommunityListCard(post) {
  const href = hrefFor("article", post.id);
  return `
    <article class="community-list-card">
      <a class="community-thumb" href="${href}" tabindex="-1" aria-hidden="true">
        ${picture(postImageKey(post), "", { sizes: "(max-width: 680px) 100vw, 300px" })}
      </a>
      <div>
        <h2 class="article-card-title"><a href="${href}">${esc(post.title)}</a></h2>
        <p>${esc(post.excerpt)}</p>
        <div class="article-meta">
          <span>${serviceLabel(post.category)}</span>
          <span>${formatDate(post.date)}</span>
          <span>${post.minutes} ${copy.community.minutes}</span>
        </div>
        <a class="link-button article-read" href="${href}" aria-label="${copy.community.readMore}: ${esc(post.title)}">${copy.community.readMore}</a>
      </div>
    </article>
  `;
}

function ArticlePage() {
  const post = postById(state.param);
  const sameCategory = posts.filter((item) => item.id !== post.id && item.category === post.category);
  const others = posts.filter((item) => item.id !== post.id && item.category !== post.category);
  const related = [...sameCategory, ...others].slice(0, 5);
  return `
    <main class="article-page" id="main" tabindex="-1">
      <article class="article-shell">
        <nav class="article-breadcrumb" aria-label="Breadcrumb">
          <a href="#home">${copy.community.breadcrumbHome}</a>
          <span aria-hidden="true">/</span>
          <a href="#community">${copy.community.listTitle}</a>
          <span aria-hidden="true">/</span>
          <a href="${hrefFor("community", post.category)}">${serviceLabel(post.category)}</a>
        </nav>
        <header class="article-header">
          <h1>${esc(post.title)}</h1>
          <div class="article-meta centered">
            <span>${copy.community.author}</span>
            <span>${formatDate(post.date)}</span>
            <span>${post.minutes} ${copy.community.minutes}</span>
          </div>
        </header>
        <p class="article-lede">${esc(post.excerpt)}</p>
        ${picture(postImageKey(post), "", { className: "article-hero-image", eager: true, sizes: "(max-width: 980px) 100vw, 820px" })}
        ${post.sections
          .map(
            ([heading, body]) => `
              <section class="article-section">
                <h2>${esc(heading)}</h2>
                <p>${esc(body)}</p>
              </section>`,
          )
          .join("")}
        <div class="article-tags">
          <a href="${hrefFor("community", post.category)}">${serviceLabel(post.category)}</a>
          <span>${copy.community.tag}</span>
        </div>
      </article>
      <aside class="related-rail">
        <h2>${copy.community.relatedTitle}</h2>
        ${related
          .map(
            (item, index) => `
              <a class="related-card" href="${hrefFor("article", item.id)}">
                ${index === 0 ? picture(postImageKey(item), "", { sizes: "220px" }) : ""}
                <span aria-hidden="true">${index + 1}</span>
                <strong>${esc(item.title)}</strong>
              </a>`,
          )
          .join("")}
      </aside>
    </main>
  `;
}

function JoinPage() {
  return `
    <main class="auth-page" id="main" tabindex="-1">
      <section class="auth-panel join-panel">
        <p class="eyebrow">${copy.join.eyebrow}</p>
        <h1>${copy.join.title}</h1>
        <form class="form-stack join-form" data-form="join">
          <label class="field-label">${copy.join.company}<input class="field" name="company" autocomplete="organization" maxlength="120" required /></label>
          <label class="field-label">${copy.join.contactName}<input class="field" name="contactName" autocomplete="name" maxlength="100" required /></label>
          <label class="field-label">${copy.join.email}<input class="field" name="email" type="email" autocomplete="email" maxlength="200" required /></label>
          <label class="field-label">${copy.join.phone}<input class="field" name="phone" type="tel" autocomplete="tel" maxlength="40" required /></label>
          <label class="field-label">${copy.join.city}<input class="field" name="city" autocomplete="address-level2" maxlength="80" required /></label>
          <label class="field-label">${copy.join.service}
            <select class="field" name="service" required>
              ${serviceKeys.map((key) => `<option value="${key}">${serviceLabel(key)}</option>`).join("")}
            </select>
          </label>
          <label class="field-label">${copy.join.intro}<textarea class="field" name="intro" maxlength="2000"></textarea></label>
          <button class="primary wide" type="submit">${copy.join.submit}</button>
        </form>
      </section>
      <aside class="auth-image">${picture("hero", "", { sizes: "(max-width: 980px) 100vw, 560px" })}</aside>
    </main>
  `;
}

function InfoPage(key) {
  const page = copy.info[key];
  let body = "";
  if (key === "contact") {
    body = `
      <form class="content-panel form-stack info-form" data-form="contact">
        <label class="field-label">${page.name}<input class="field" name="name" autocomplete="name" maxlength="100" required /></label>
        <label class="field-label">${page.email}<input class="field" name="email" type="email" autocomplete="email" maxlength="200" required /></label>
        <label class="field-label">${page.message}<textarea class="field" name="message" maxlength="4000" required></textarea></label>
        <button class="primary" type="submit">${page.submit}</button>
      </form>`;
  } else if (page.sections) {
    body = `
      <article class="content-panel legal-text">
        <p class="legal-updated">${page.updated}</p>
        ${page.sections
          .map(([heading, paragraphs]) => `<section><h2>${heading}</h2>${paragraphs.length > 1 ? `<ul>${paragraphs.map((item) => `<li>${item}</li>`).join("")}</ul>` : `<p>${paragraphs[0]}</p>`}</section>`)
          .join("")}
        <p><a class="text-link" href="#contact">${copy.info.contact.title}</a></p>
      </article>`;
  } else {
    body = `
      <section class="info-grid">
        ${page.items
          .map(
            (item, index) => `
              <article class="content-panel info-card">
                <span>${String(index + 1).padStart(2, "0")}</span>
                <p>${item}</p>
              </article>`,
          )
          .join("")}
      </section>`;
  }
  return `
    <main class="page-shell info-page" id="main" tabindex="-1">
      <section class="page-title">
        <p class="eyebrow">${page.eyebrow}</p>
        <h1>${page.title}</h1>
        <p>${page.copy}</p>
      </section>
      ${body}
    </main>
  `;
}

function NotFoundPage() {
  return `
    <main class="page-shell info-page" id="main" tabindex="-1">
      <section class="page-title">
        <p class="eyebrow">${copy.notFound.eyebrow}</p>
        <h1>${copy.notFound.title}</h1>
        <p>${copy.notFound.copy}</p>
        <div class="card-actions">
          <a class="primary" href="#home">${copy.notFound.home}</a>
          <a class="ghost" href="#search">${copy.nav.findContractors}</a>
          <a class="ghost" href="#community">${copy.nav.guides}</a>
        </div>
      </section>
    </main>
  `;
}

function InquiryDialog(contractor) {
  const user = state.authUser;
  const defaultService = contractor.services.includes(state.service) ? state.service : contractor.services[0];
  return `
    <dialog class="inquiry-dialog" aria-labelledby="inquiry-title">
      <form class="form-stack" data-form="inquiry" data-contractor="${contractor.id}">
        <div class="dialog-head">
          <h2 id="inquiry-title">${esc(copy.inquiry.title(contractor.name))}</h2>
          <button class="icon-only" type="button" data-action="close-dialog" aria-label="${copy.inquiry.close}">${icon("close")}</button>
        </div>
        <p class="dialog-copy">${copy.inquiry.copy}</p>
        <label class="field-label">${copy.inquiry.name}<input class="field" name="name" autocomplete="name" maxlength="100" value="${esc(user ? displayName(user) : "")}" required /></label>
        <label class="field-label">${copy.inquiry.email}<input class="field" name="email" type="email" autocomplete="email" maxlength="200" value="${esc(user?.email || "")}" required /></label>
        <div class="field-pair">
          <label class="field-label">${copy.inquiry.phone}<input class="field" name="phone" type="tel" autocomplete="tel" maxlength="40" /></label>
          <label class="field-label">${copy.inquiry.postal}<input class="field" name="postal" autocomplete="postal-code" maxlength="7" value="${esc(state.postal)}" /></label>
        </div>
        <label class="field-label">${copy.inquiry.service}
          <select class="field" name="service">
            ${serviceKeys.map((key) => `<option value="${key}"${key === defaultService ? " selected" : ""}>${serviceLabel(key)}</option>`).join("")}
          </select>
        </label>
        <label class="field-label">${copy.inquiry.message}<textarea class="field" name="message" maxlength="4000" placeholder="${copy.inquiry.messagePlaceholder}" required></textarea></label>
        <div class="dialog-actions">
          <button class="ghost" type="button" data-action="close-dialog">${copy.inquiry.cancel}</button>
          <button class="primary" type="submit">${copy.inquiry.submit}</button>
        </div>
      </form>
    </dialog>
  `;
}

// ---------------------------------------------------------------------------
// Data: profiles, saved contractors, requests
// ---------------------------------------------------------------------------

async function saveUserProfile(user, extra = {}) {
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
    console.error("Could not save profile", error);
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
    console.error("Could not load profile", error);
    return null;
  }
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

// Moves contractors saved while signed out into the account.
async function mergeSavedAfterLogin(profile) {
  const remote = (profile?.savedContractors || []).filter((id) => contractorById(id));
  const local = readLocalSaved();
  state.saved = new Set([...remote, ...local]);
  const unsynced = local.filter((id) => !remote.includes(id));
  if (!unsynced.length) writeLocalSaved([]);
  else if (await updateRemoteSaved("arrayUnion", unsynced)) writeLocalSaved([]);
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
    writeLocalSaved([...next]);
  }
  toast(adding ? copy.card.savedToast : copy.card.removedToast);
}

async function loadInquiries() {
  const user = state.authUser;
  state.inquiriesStatus = "loading";
  try {
    const firebase = await requireFirebase();
    const snapshot = await firebase.getDocs(firebase.query(firebase.collection(firebase.db, "inquiries"), firebase.where("uid", "==", user.uid)));
    state.inquiries = snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    state.inquiriesStatus = "ready";
  } catch (error) {
    console.error("Could not load requests", error);
    state.inquiriesStatus = "error";
  }
  if (state.authUser?.uid === user.uid) render();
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

async function sendForm(form, collectionName, buildPayload, successMessage) {
  form.querySelectorAll("input, textarea").forEach((field) => {
    field.value = field.value.trim();
  });
  if (!form.reportValidity()) return false;
  const button = form.querySelector('[type="submit"]');
  setBusy(button, true, copy.inquiry.sending);
  try {
    const firebase = await requireFirebase();
    const payload = { ...buildPayload(formValues(form)), source: "web", createdAt: firebase.serverTimestamp() };
    if (state.authUser) payload.uid = state.authUser.uid;
    await firebase.addDoc(firebase.collection(firebase.db, collectionName), payload);
    form.reset();
    toast(successMessage);
    return true;
  } catch (error) {
    console.error(`Could not send ${collectionName}`, error);
    toast(copy.errors.sendFailed);
    return false;
  } finally {
    setBusy(button, false);
  }
}

// ---------------------------------------------------------------------------
// Inquiry dialog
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
      toast(copy.auth.registerSuccess);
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
    // Call the popup synchronously when Firebase is already loaded so browsers
    // treat it as part of the click and do not block it.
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
    toast(copy.auth.resetSent);
  } catch (error) {
    toast(error?.code === "auth/user-not-found" ? copy.auth.resetSent : authErrorMessage(error));
  }
}

async function logout() {
  try {
    const firebase = await requireFirebase();
    await firebase.signOut(firebase.auth);
    state.authUser = null;
    state.userProfile = null;
    state.saved = new Set(readLocalSaved());
    state.inquiries = [];
    state.inquiriesStatus = "idle";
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
    toast(copy.account.verifySent);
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
    state.userProfile = await saveUserProfile(state.authUser, { name });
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
  const form = button.closest("form");
  form.querySelectorAll('[name="password"], [name="confirm"]').forEach((field) => {
    field.type = state.passwordVisible ? "text" : "password";
  });
  button.setAttribute("aria-pressed", String(state.passwordVisible));
  button.setAttribute("aria-label", state.passwordVisible ? copy.auth.hidePassword : copy.auth.showPassword);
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

  if (element.tagName === "A") {
    const href = element.getAttribute("href") || "";
    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (!href.startsWith("#") || element.target === "_blank" || !plainClick) return;
    if (href === (window.location.hash || "#home")) {
      event.preventDefault();
      applyRoute();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      linkNavigation = true;
    }
    return;
  }

  if (element.dataset.save) return void toggleSave(element.dataset.save);
  if (element.dataset.contact) return void openInquiry(element.dataset.contact, element);

  if (element.dataset.profileTab) {
    state.profileTab = element.dataset.profileTab;
    return void render();
  }
  if (element.dataset.accountTab) {
    state.accountTab = element.dataset.accountTab;
    if (state.accountTab === "messages" && state.inquiriesStatus === "error") state.inquiriesStatus = "idle";
    return void render();
  }
  if (element.dataset.communityPage) {
    state.communityPage = Number(element.dataset.communityPage) || 1;
    render();
    return void document.querySelector(".community-feed")?.scrollIntoView({ block: "start" });
  }
  if (element.dataset.communityStep) {
    state.communityPage += Number(element.dataset.communityStep) || 0;
    render();
    return void document.querySelector(".community-feed")?.scrollIntoView({ block: "start" });
  }

  switch (action) {
    case "toggle-menu":
      state.menuOpen = !state.menuOpen;
      render();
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
    case "clear-filters":
      state.postal = "";
      state.postalError = "";
      navigate("search");
      break;
    default:
      break;
  }
});

app.addEventListener("change", (event) => {
  const field = event.target;
  const { action } = field.dataset;
  if (action === "filter-service") {
    const service = serviceKeys.includes(field.value) ? field.value : "";
    state.service = service;
    const toolbarSelect = app.querySelector('form[data-form="search"] [name="service"]');
    if (toolbarSelect) toolbarSelect.value = service;
    replaceRoute("search", service);
    render();
  } else if (action === "sort") {
    state.sort = field.value;
    render();
  } else if (action === "community-sort") {
    state.communitySort = field.value === "quick" ? "quick" : "latest";
    state.communityPage = 1;
    render();
  }
});

app.addEventListener("submit", (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.form;

  if (kind === "search") {
    const values = formValues(form);
    const postal = parsePostal(values.postal);
    if (postal.invalid) {
      state.postalError = copy.search.postalInvalid;
      render();
      app.querySelector('form[data-form="search"] [name="postal"]')?.focus();
      return;
    }
    state.postal = postal.value;
    state.postalError = "";
    const service = serviceKeys.includes(values.service) ? values.service : "";
    // Clear the typed value so the re-render shows the formatted postal code.
    form.querySelector('[name="postal"]').value = postal.value;
    form.querySelector('[name="postal"]').defaultValue = postal.value;
    navigate("search", service);
  } else if (kind === "auth") {
    if (form.reportValidity()) submitAuth(form);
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
      copy.join.submitted,
    );
  } else if (kind === "contact") {
    sendForm(
      form,
      "contactMessages",
      (values) => ({ name: values.name, email: values.email, message: values.message }),
      copy.info.contact.sent,
    );
  }
});

window.addEventListener("hashchange", onHashChange);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

applyRoute();

firebasePromise.then((firebase) => {
  state.firebaseStatus = firebase ? "ready" : "unavailable";
  if (!firebase) {
    state.authReady = true;
    render();
    return;
  }

  let signedInUid = null;
  firebase.onAuthStateChanged(firebase.auth, async (user) => {
    if (registration) await registration;
    const uid = user?.uid || null;
    if (uid !== signedInUid) {
      signedInUid = uid;
      state.inquiries = [];
      state.inquiriesStatus = "idle";
    }
    state.authUser = user;
    if (user) {
      const profile = await loadUserProfile(user);
      if (firebase.auth.currentUser?.uid !== uid) return;
      if (profile) {
        state.userProfile = profile;
        await mergeSavedAfterLogin(profile);
      }
    } else {
      state.userProfile = null;
      state.saved = new Set(readLocalSaved());
    }
    state.authReady = true;
    render();
  });
});
