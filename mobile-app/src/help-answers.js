// The Help answers as the app gives them, on the Help screen and in the
// assistant's replies put together on the phone (see screens/pages.js and
// ask.js): the website's, but for two. The website's answer
// about the assistant describes where its button is on the website, and its
// answer about deleting an account starts with the Contact page, where in
// the app Delete account comes first and says what it does. And the search of
// the Help screen.
import { folded, hasWordsOf } from "./search.js";
import { copy } from "./web/content.js";

const inTheApp = {
  assistant: "Yes. Open the Ask tab. It answers questions from our guides, asks about your project the way a contractor would, and fills in your request for you to check and send. An AI model writes its answers, so check anything important with a professional.",
  delete: "In the app, go to Account → Profile → Delete account. Your sign-in and profile are deleted at once, and within 30 days we remove the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and the requests you sent while logged in. You can also ask through the Contact page.",
};

// [question, answer] by key, as copy.help.items.
export const helpItems = Object.fromEntries(Object.entries(copy.help.items).map(([key, [question, answer]]) => [key, [question, inTheApp[key] || answer]]));

const searched = Object.fromEntries(Object.entries(helpItems).map(([key, item]) => [key, folded(item.join(" "))]));

// Help's groups, each [its title, the keys of its questions], with the questions alone that
// have every word of `query`, be it in the answer; without a word, all of them. A group
// without any is left out.
export function searchHelp(query) {
  const fits = hasWordsOf(query);
  return copy.help.groups.map(([title, keys]) => [title, keys.filter((key) => fits(searched[key]))]).filter(([, keys]) => keys.length);
}
