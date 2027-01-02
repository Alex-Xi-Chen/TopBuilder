// Everything that opens or closes a page. A screen calls one of the functions
// of `open` and never dispatches a navigation action itself: decide.js knows
// what is to happen, by where the person is, and this module does it. (Until
// every screen is rebuilt, old-names.js gives today's screens their old way in.)
import { Keyboard, Platform } from "react-native";
import { CommonActions, createNavigationContainerRef, StackActions } from "@react-navigation/native";
import { auth } from "../firebase";
import { reportMessage } from "../moderation";
import { emulatorHost } from "../test-build";
import { decide, viewOf } from "./decide";
import { fromWebsite, lastPages, pages, requestPages, sheetPages, tabs } from "./routes";

export const navigationRef = createNavigationContainerRef();

// How long a sheet takes to slide away. The library sends no event for a sheet
// that is closed from here, so whatever has to wait for it waits this long. In
// the web build it is gone at once. (A page that slides in takes less.)
export const SLIDE = Platform.OS === "web" ? 0 : 700;

const root = () => navigationRef.getRootState();
const sheetRoute = () => root()?.routes.find((route) => route.name === "Sheet");
const tabsRoute = () => root()?.routes.find((route) => route.name === "Tabs");
const openTab = () => tabsRoute().state.routes[tabsRoute().state.index];
const inFront = () => (sheetRoute() || openTab()).state?.routes.at(-1);

// Every action names the stack it is meant for (`target`): without one the
// library takes the page in front, whichever that is. A sheet opened in this
// very moment has no stack yet, and then nothing happens.
const dispatch = (action, target) => navigationRef.dispatch({ ...action, target });
function inSheet(action) {
  const stack = sheetRoute()?.state?.key;
  if (stack) dispatch(action, stack);
}

// What decide() says, done.
const actions = {
  nothing() {},
  push({ page: { name, params } }) {
    dispatch(StackActions.push(name, params), openTab().state?.key);
  },
  // Also right after another sheet was closed: iOS takes no press while that
  // one slides away, and a sheet asked for meanwhile waits its turn.
  openSheet({ pages: list }) {
    navigationRef.dispatch(StackActions.push("Sheet", { state: { routes: list } }));
  },
  pushInSheet({ page: { name, params } }) {
    inSheet(StackActions.push(name, params));
  },
  // A page that is not in the sheet takes the place of the one on top.
  backInSheet({ name }) {
    inSheet(StackActions.popTo(name, undefined, { merge: true }));
  },
  replaceInSheet({ page: { name, params } }) {
    inSheet(StackActions.replace(name, params));
  },
  closeSheet() {
    if (sheetRoute()) dispatch(StackActions.popTo("Tabs"), root().key);
  },
  leaveSheet(action) {
    actions.closeSheet();
    actions.push(action);
  },
  // The tab gets a new route, so that it starts from the top: new pages in its
  // old stack would slide in like one more page.
  showTab({ tab, page }) {
    actions.closeSheet();
    const { key, routes } = tabsRoute().state;
    const index = tabs.findIndex((item) => item.tab === tab);
    const list = [{ name: tabs[index].first }, ...(page ? [page] : [])];
    const anew = { name: tab, state: { index: list.length - 1, routes: list } };
    dispatch(CommonActions.reset({ index, routes: routes.map((route) => (route.name === tab ? anew : route)) }), key);
  },
};

// A page that is asked for while it is there already, in front or beneath the sheet, is not
// opened once more. One that shows a certain part of itself, as How it works does a step,
// hands in here what goes there again, by its route's key. Gives the function that ends it.
const asked = new Map();
export function onAskedAgain(key, goThere) {
  asked.set(key, goThere);
  return () => void asked.delete(key);
}

// A name that is in no table is a mistake in the app: while the app is built or
// tested it stops there, and a released app writes it down and does nothing.
export function unknown(name) {
  const text = `No page is called "${name}"`;
  if (emulatorHost || __DEV__) throw new Error(text);
  console.error(text);
}

function go(target) {
  const wrong = [
    ...(target.tab && !tabs.some(({ tab }) => tab === target.tab) ? [target.tab] : []),
    ...(target.page && !pages.includes(target.page.name) ? [target.page.name] : []),
    ...(target.sheet || []).map(({ name }) => name).filter((name) => !sheetPages.includes(name)),
  ];
  if (wrong.length) {
    unknown(wrong[0]);
    return;
  }
  // An open keyboard closes for good. iOS closes it with its page by itself, but opens it
  // again on the way back, and there what stands on it goes up only once that page is the one
  // in front. (A search in a bar is iOS's own field: this does not reach it.)
  Keyboard.dismiss();
  const action = decide(viewOf(root()), target);
  actions[action.do](action);
  if (action.do === "nothing" || action.do === "closeSheet") asked.get(inFront()?.key)?.();
}
const openPage = (name, params) => go({ page: { name, params } });
const openForm = (name, params) => go({ sheet: [{ name, params }] });

// Until Task 14 the request's draft is held by App.js, which hands in here what
// makes it ready each time the form is opened: `prepare(service)`.
let prepareRequest = () => {};
export const onRequest = (prepare) => {
  prepareRequest = prepare;
};

export const open = {
  request(service = "") {
    prepareRequest(service);
    openForm("RequestProject");
  },
  // Until Task 14 one page holds the whole form, at the step of its draft.
  requestAt(name) {
    if (requestPages.includes(name)) openForm("RequestProject");
    else unknown(name);
  },
  // Not for someone who is signed in already.
  logIn() {
    if (!auth.currentUser) openForm("LogIn");
  },
  createAccount() {
    if (!auth.currentUser) openForm("CreateAccount");
  },
  contact: () => openForm("Contact"),
  // Until Task 15 a report is a Contact message that begins with these lines.
  report: (reviewId) => openForm("Contact", { message: reportMessage(reviewId) }),
  writeReview: (jobId) => openForm("WriteReview", { jobId }),
  // Until Task 15 the application stands at the end of this page.
  apply: () => openPage("ForContractors"),

  guide: (id) => openPage("Guide", { id }),
  guideType: (service) => openPage("GuideType", { service }),
  checklist: (service) => openPage("Checklist", { service }),
  contractor: (uid) => openPage("Contractor", { uid }),
  tour: (scene) => openPage("Tour", { scene }),
  requests: (requestId) => openPage("Requests", { requestId }),
  reviews: () => openPage("Reviews"),
  profile: () => openPage("Profile"),
  help: () => openPage("Help"),
  // At one of its steps, by the step's id, or at its top.
  how: (section) => openPage("How", { section: section || undefined }),
  forContractors: () => openPage("ForContractors"),
  howWeReview: () => openPage("HowWeReview"),
  about: () => openPage("About"),
  privacy: () => openPage("Privacy"),
  terms: () => openPage("Terms"),
  ask: () => go({ ask: true }),
  // A tab from the top, with `page` ({ name, params }) on its first screen if given.
  tab: (tab, page) => go({ tab, page }),
  // A page name of the website, as it comes with the shared texts and with the
  // assistant's links.
  website(target) {
    const [name, ...args] = fromWebsite(target) || [];
    if (name) open[name](...args);
    else unknown(target);
  },

  // In the sheet: one page back, which from its first page means out of it.
  back() {
    if (sheetRoute()?.state?.index > 0) inSheet(StackActions.pop());
    else actions.closeSheet();
  },
  // The last page of a form in the place of all its pages. Nothing asks for one
  // before Tasks 14 and 15 build them: today's forms show their end themselves.
  last(name, params) {
    if (lastPages[name]) inSheet(CommonActions.reset({ index: 0, routes: [{ name, params }] }));
    else unknown(name);
  },
  // Resolves when the sheet is gone.
  close() {
    const wait = sheetRoute() ? SLIDE : 0;
    actions.closeSheet();
    return new Promise((resolve) => setTimeout(resolve, wait));
  },
  // Every tab at its first screen, Account shown. The screen that holds the
  // tabs stays the same one, or the whole app would slide in like a new page.
  // Where there are no tabs, as on the logo while the app opens, they will begin
  // like that anyway.
  startAgain() {
    const stack = tabsRoute()?.state?.key;
    if (!stack) return;
    actions.closeSheet();
    dispatch(CommonActions.reset({ index: tabs.length - 1, routes: tabs.map(({ tab }) => ({ name: tab })) }), stack);
  },
};

// For the checks: where the app says it is, and the functions that move it, for
// what no button does yet and for names that are wrong.
if (emulatorHost) globalThis.__app = { ...globalThis.__app, view: () => viewOf(root()), open };
