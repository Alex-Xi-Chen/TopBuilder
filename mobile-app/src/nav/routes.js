// The app's pages by name: where each of them opens, its title, and what the
// page names of the website, which come with the shared texts and with the
// assistant's links, mean here. React Navigation shows the first page for a
// name it does not know, or nothing, without a word, so open.js checks every
// name against these tables. No React in here: the tests load it as it is.
import { copy } from "../web/content.js";
import { serviceKeys } from "../web/data.js";
import { guides } from "../web/guides.js";

// The tabs in their order. A tab and its first screen must not have the same
// name. `icon` and `iconOn` (for the tab one is in) are Ionicons; `symbol` is
// Apple's symbol for the same thing, for the iPhone's own tab bar.
export const tabs = [
  { tab: "HomeTab", first: "Home", label: "Home", icon: "home-outline", iconOn: "home", symbol: "house" },
  { tab: "GuidesTab", first: "Guides", label: copy.nav.guides, icon: "book-outline", iconOn: "book", symbol: "book" },
  { tab: "ChecklistsTab", first: "Checklists", label: copy.nav.checklists, icon: "checkbox-outline", iconOn: "checkbox", symbol: "checklist" },
  { tab: "AskTab", first: "Ask", label: "Ask", icon: "chatbubble-ellipses-outline", iconOn: "chatbubble-ellipses", symbol: "ellipsis.bubble" },
  { tab: "AccountTab", first: "Account", label: copy.nav.account, icon: "person-outline", iconOn: "person", symbol: "person" },
];

// These open in the tab the person is in, on top of what is there.
export const pages = [
  "GuideType", // { service }
  "Guide", // { id }
  "Checklist", // { service }
  "Contractor", // { uid }
  "Tour", // { scene? }
  "Requests", // { requestId? }
  "Reviews", // { jobId? }
  "Profile",
  "Help",
  "How", // { section? }
  "ForContractors",
  "HowWeReview",
  "About",
  "Privacy",
  "Terms",
];

// And these in the sheet, which slides up over the tabs.
export const sheetPages = [
  "RequestProject",
  "RequestDetails",
  "RequestContact",
  "RequestSent",
  "LogIn",
  "CreateAccount",
  "WriteReview", // { jobId }
  "Contact",
  "Report", // { review }
  "ContactSent",
  "Apply",
  "ApplySent",
  "Ask",
  "Privacy",
  "Terms",
];

// Inside the sheet while it is open, else in the tabs.
export const inBoth = ["Ask", "Privacy", "Terms"];

// The request's form, in the order of its steps.
export const requestPages = ["RequestProject", "RequestDetails", "RequestContact"];

// The last page of a form, which takes the form's place, and the page where
// another one starts.
export const lastPages = { RequestSent: "RequestProject", ContactSent: "Contact", ApplySent: "Apply" };

// The titles in the bars. A type's guides and checklist, a guide and a
// contractor carry names of their own.
export const titles = {
  Home: "Your renovation",
  Guides: "Guides",
  Checklists: "Checklists",
  Ask: "Ask",
  Account: "Account",
  Tour: "3D tour",
  Requests: "Your requests",
  Reviews: "Reviews",
  Profile: "Profile",
  Help: "Help centre",
  How: "How it works",
  ForContractors: "For contractors",
  HowWeReview: "How we review contractors",
  About: "About TopBuilder",
  Privacy: "Privacy Policy",
  Terms: "Terms of Service",
  RequestProject: "Get matched",
  RequestDetails: "Details",
  RequestContact: "Contact",
  RequestSent: "Request sent",
  LogIn: "Log in",
  CreateAccount: "Create your account",
  WriteReview: "Write your review",
  Contact: "Contact us",
  Report: "Report a review",
  ContactSent: "Message sent",
  Apply: "Apply to join",
  ApplySent: "Application sent",
};

const website = new Map([
  ["guides", ["tab", "GuidesTab"]],
  ["checklists", ["tab", "ChecklistsTab"]],
  ["match", ["request", ""]],
  ["how", ["how", ""]],
  ["review", ["howWeReview"]],
  ["pros", ["forContractors"]],
  ["help", ["help"]],
  ["about", ["about"]],
  ["contact", ["contact"]],
  ["privacy", ["privacy"]],
  ["terms", ["terms"]],
]);

// With a part after the slash: the function, and whether the part is known.
const websiteParts = new Map([
  ["guide", ["guide", (id) => guides.some((guide) => guide.id === id)]],
  ["checklist", ["checklist", (type) => serviceKeys.includes(type)]],
  ["match", ["request", (type) => serviceKeys.includes(type)]],
  ["how", ["how", (section) => copy.how.steps.some((step) => step.id === section)]],
]);

// What a page name of the website ("guides", "guide/permit-timeline",
// "how/reviews") opens here: the name of a function of `open` (open.js) and
// what it is called with, or null for a name that means nothing.
export function fromWebsite(target) {
  const [, name, part] = /^([^/]*)\/?(.*)$/.exec(target ?? "");
  if (!part) return website.get(name) || null;
  const [does, known] = websiteParts.get(name) || [];
  return known?.(part) ? [does, part] : null;
}
