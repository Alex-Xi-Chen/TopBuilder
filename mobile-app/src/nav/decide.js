// The rules for moving around: what happens when something is to be opened, by
// where the person is. One function that knows neither React nor the library,
// so that a test can go through every case. open.js asks it and does what it
// says; no screen decides for itself.
import { inBoth, lastPages, requestPages, tabs } from "./routes.js";

// Log in and Create your account take each other's place in the sheet, so that
// Back leads to the form under them and not from the one to the other.
const pair = { LogIn: "CreateAccount", CreateAccount: "LogIn" };

// The same page: the same name and the same parameters. One that is undefined
// counts as left out, because that is how a screen forgets a parameter.
const given = (params) => JSON.stringify(Object.entries(params || {}).filter(([, value]) => value !== undefined).sort());
const same = (a, b) => a.name === b.name && given(a.params) === given(b.params);

const pagesOf = (stack) => stack.routes.map(({ name, params }) => ({ name, params }));

// Where the person is, from the library's state: the open tab, the pages in its
// stack, and those in the sheet or null, the page in front always last. What
// has not been drawn yet has no state of its own: a tab that was never shown is
// at its first screen, and a sheet that opens in this very moment holds the
// pages it was opened with. So a second press in the same moment already finds
// what the first one opened.
export function viewOf(root) {
  const named = (name) => root?.routes.find((route) => route.name === name);
  const all = named("Tabs")?.state;
  const open = all ? all.routes[all.index] : { name: tabs[0].tab };
  const sheet = named("Sheet");
  return {
    tab: open.name,
    stack: open.state ? pagesOf(open.state) : [{ name: tabs.find(({ tab }) => tab === open.name).first, params: undefined }],
    sheet: sheet ? pagesOf(sheet.state || sheet.params.state) : null,
  };
}

// `target` is what is asked for: { page } in the tab the person is in, { sheet:
// [page, …] } a form with the pages before it (the last one is shown), { ask:
// true } the assistant, { tab, page? } a tab from the top, with one page on it
// if given. A page is { name, params }.
export function decide({ stack, sheet }, target) {
  if (target.tab) return { do: "showTab", tab: target.tab, ...(target.page && { page: target.page }) };
  if (!sheet) {
    if (target.ask) return { do: "showTab", tab: "AskTab" };
    if (target.sheet) return { do: "openSheet", pages: target.sheet };
    return same(stack.at(-1), target.page) ? { do: "nothing" } : { do: "push", page: target.page };
  }

  // The sheet is open. Forms, the legal pages and the assistant open inside it;
  // everything else closes it and opens in the tab beneath, unless it is what
  // the sheet uncovers there.
  const page = target.ask ? { name: "Ask", params: undefined } : target.sheet?.at(-1) || target.page;
  if (target.page && !inBoth.includes(page.name)) return same(stack.at(-1), page) ? { do: "closeSheet" } : { do: "leaveSheet", page };
  const top = sheet.at(-1);
  if (same(top, page)) return { do: "nothing" };
  if (pair[top.name] === page.name || lastPages[top.name] === page.name) return { do: "replaceInSheet", page };
  // A form that is in the sheet already, or the conversation, is gone back to.
  // A legal page is not: opened from a form, it lies on that form, so that Back
  // returns there. A page of the request takes the place of the assistant that
  // the request was filled in with.
  if (!target.page && sheet.some((under) => same(under, page))) return { do: "backInSheet", name: page.name };
  if (top.name === "Ask" && requestPages.includes(page.name)) return { do: "backInSheet", name: page.name };
  return { do: "pushInSheet", page };
}
