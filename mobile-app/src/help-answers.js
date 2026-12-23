// The Help answers as the app gives them, on the Help screen and in the
// assistant's replies put together on the phone (see screens/pages.js and
// screens/assistant.js): the website's, but for two. The website's answer
// about the assistant describes where its button is on the website, and its
// answer about deleting an account starts with the Contact page, where in
// the app Delete account comes first and says what it does.
import { copy } from "./web/content.js";

const inTheApp = {
  assistant: "Yes. Choose Ask at the top of any screen. It answers questions from our guides, asks about your project the way a contractor would, and fills in your request for you to check and send. An AI model writes its answers, so check anything important with a professional.",
  delete: "In the app, go to Account → Profile → Delete account. Your sign-in and profile are deleted at once, and within 30 days we remove the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and the requests you sent while logged in. You can also ask through the Contact page.",
};

// [question, answer] by key, as copy.help.items.
export const helpItems = Object.fromEntries(Object.entries(copy.help.items).map(([key, [question, answer]]) => [key, [question, inTheApp[key] || answer]]));
