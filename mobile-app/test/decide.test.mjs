// What happens when something is to be opened (src/nav/decide.js): one test for
// each case of the rules for moving around, by where the person is and what is
// asked for. Nothing here needs the emulator; it runs with the other app tests:
// npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, viewOf } from "../src/nav/decide.js";

const page = (name, params) => ({ name, params });
const guide = page("Guide", { id: "permit-timeline" });
const home = { tab: "HomeTab", stack: [page("Home")], sheet: null };
const on = (...pages) => ({ ...home, stack: [page("Home"), ...pages] });
const sheet = (...pages) => ({ ...home, sheet: pages });

// Name, where the person is, what is asked for, what happens.
const cases = [
  ["a page opens in the tab one is in", home, { page: guide }, { do: "push", page: guide }],
  ["the page on top is not opened twice", on(guide), { page: guide }, { do: "nothing" }],
  ["a page open further back opens again on top", on(guide, page("Help")), { page: guide }, { do: "push", page: guide }],
  ["a form opens the sheet, the pages before it behind it", home, { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "openSheet", pages: [page("RequestProject"), page("RequestDetails")] }],
  ["the form on top is not opened twice", sheet(page("Contact")), { sheet: [page("Contact")] }, { do: "nothing" }],
  ["from a form, another form opens inside the sheet", sheet(page("RequestContact")), { sheet: [page("LogIn")] }, { do: "pushInSheet", page: page("LogIn") }],
  ["a form already in the sheet is gone back to", sheet(page("Contact"), page("Privacy")), { sheet: [page("Contact")] }, { do: "backInSheet", name: "Contact" }],
  ["the next page of the request opens on the one before", sheet(page("RequestProject")), { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "pushInSheet", page: page("RequestDetails") }],
  ["Get matched in the request's own assistant goes back to the form", sheet(page("RequestProject"), page("RequestDetails"), page("Ask")), { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "backInSheet", name: "RequestDetails" }],
  ["Use this request on page 1 puts Details in the assistant's place", sheet(page("RequestProject"), page("Ask")), { sheet: [page("RequestProject"), page("RequestDetails")] }, { do: "backInSheet", name: "RequestDetails" }],
  ["Log in and Create your account replace each other", sheet(page("RequestContact"), page("LogIn")), { sheet: [page("CreateAccount")] }, { do: "replaceInSheet", page: page("CreateAccount") }],
  ["another one, from the last page, takes its place", sheet(page("ContactSent")), { sheet: [page("Contact")] }, { do: "replaceInSheet", page: page("Contact") }],
  ["the account offered on the last page opens on it", sheet(page("RequestSent")), { sheet: [page("CreateAccount")] }, { do: "pushInSheet", page: page("CreateAccount") }],
  ["the Terms open inside the sheet", sheet(page("LogIn")), { page: page("Terms") }, { do: "pushInSheet", page: page("Terms") }],
  ["a guide closes the sheet and opens beneath it", sheet(page("RequestSent")), { page: guide }, { do: "leaveSheet", page: guide }],
  ["a guide that is on top beneath the sheet is only uncovered", { ...sheet(page("RequestProject"), page("Ask")), stack: [page("Home"), guide] }, { page: guide }, { do: "closeSheet" }],
  ["Ask is its tab", home, { ask: true }, { do: "showTab", tab: "AskTab" }],
  ["Ask opens inside the sheet", sheet(page("RequestDetails")), { ask: true }, { do: "pushInSheet", page: page("Ask") }],
  ["a tab's first screen, also of the tab one is in", home, { tab: "HomeTab" }, { do: "showTab", tab: "HomeTab" }],
  ["a tab with one page on it", sheet(page("RequestSent")), { tab: "ChecklistsTab", page: page("Checklist", { service: "kitchen" }) }, { do: "showTab", tab: "ChecklistsTab", page: page("Checklist", { service: "kitchen" }) }],
  // Only the request's own pages take the assistant's place. What an answer in
  // the sheet leads to opens on the conversation, so that Back returns to it.
  ["the Privacy Policy, from an answer in the sheet, opens on the conversation", sheet(page("RequestProject"), page("Ask")), { page: page("Privacy") }, { do: "pushInSheet", page: page("Privacy") }],
  ["another form, from an answer in the sheet, opens on the conversation", sheet(page("RequestProject"), page("Ask")), { sheet: [page("Contact")] }, { do: "pushInSheet", page: page("Contact") }],
  // Back returns to the form that a legal page was opened from, also when the
  // same page already lies further back.
  ["the Terms, from the form they led to, open on that form", sheet(page("LogIn"), page("Terms"), page("Contact")), { page: page("Terms") }, { do: "pushInSheet", page: page("Terms") }],
  ["the assistant's conversation further back in the sheet is gone back to", sheet(page("RequestProject"), page("Ask"), page("Contact")), { ask: true }, { do: "backInSheet", name: "Ask" }],
  ["the form of another review is not taken for the one that is open", sheet(page("WriteReview", { jobId: "a" })), { sheet: [page("WriteReview", { jobId: "b" })] }, { do: "pushInSheet", page: page("WriteReview", { jobId: "b" }) }],
];

for (const [name, view, target, action] of cases) test(name, () => assert.deepEqual(decide(view, target), action));

test("no parameters and empty parameters are the same page", () => {
  for (const [shown, wanted] of [[undefined, {}], [{}, undefined], [undefined, { section: undefined }], [{ section: undefined }, {}]]) {
    assert.deepEqual(decide(on(page("How", shown)), { page: page("How", wanted) }), { do: "nothing" });
  }
  assert.deepEqual(decide(on(page("How")), { page: page("How", { section: "reviews" }) }), { do: "push", page: page("How", { section: "reviews" }) });
});

// The states as the library keeps them: every route with a key, the parts that
// have not been drawn yet without a state of their own.
const drawn = (name, ...routes) => ({ key: `${name}-1`, name, state: { key: `stack-${name}`, index: routes.length - 1, routes: routes.map((route) => ({ key: `${route.name}-1`, ...route })) } });

test("viewOf reads the open tab's stack", () => {
  const tabs = [drawn("HomeTab", { name: "Home" }, { name: "Guide", params: { id: "a" } }), drawn("GuidesTab", { name: "Guides" }, { name: "GuideType", params: { service: "kitchen" } }), { key: "ChecklistsTab-1", name: "ChecklistsTab" }];
  const root = (index) => ({ index: 0, routes: [{ key: "Tabs-1", name: "Tabs", state: { key: "tab-1", index, routes: tabs } }] });
  assert.deepEqual(viewOf(root(0)), { tab: "HomeTab", stack: [page("Home"), page("Guide", { id: "a" })], sheet: null });
  assert.deepEqual(viewOf(root(1)), { tab: "GuidesTab", stack: [page("Guides"), page("GuideType", { service: "kitchen" })], sheet: null });
  // A tab shown for the first time has no stack of its own until it is drawn.
  assert.deepEqual(viewOf(root(2)), { tab: "ChecklistsTab", stack: [page("Checklists")], sheet: null });
});

test("viewOf reads a sheet that was just opened from its parameters", () => {
  const tabs = { key: "Tabs-1", name: "Tabs", state: { key: "tab-1", index: 0, routes: [drawn("HomeTab", { name: "Home" })] } };
  const pages = [{ name: "RequestProject" }, { name: "RequestDetails" }];
  const opened = { key: "Sheet-1", name: "Sheet", params: { state: { routes: pages } } };
  assert.deepEqual(viewOf({ index: 1, routes: [tabs, opened] }), { ...home, sheet: [page("RequestProject"), page("RequestDetails")] });
  // Once it is drawn, its own state counts, not what it was opened with.
  const state = drawn("Sheet", { name: "RequestProject" }).state;
  assert.deepEqual(viewOf({ index: 1, routes: [tabs, { ...opened, state }] }), { ...home, sheet: [page("RequestProject")] });
});

test("a second press in the same moment finds the page that the first one opened", () => {
  const tabs = { key: "Tabs-1", name: "Tabs", state: { key: "tab-1", index: 0, routes: [drawn("HomeTab", { name: "Home" })] } };
  const opened = { key: "Sheet-1", name: "Sheet", params: { state: { routes: [{ name: "LogIn", params: {} }] } } };
  assert.deepEqual(decide(viewOf({ index: 1, routes: [tabs, opened] }), { sheet: [page("LogIn")] }), { do: "nothing" });
});
