// Ask: the conversation with the assistant, in its tab and in the request's sheet. What of it
// leaves the phone, and what the answers become, has tests of its own in test/ask.test.mjs;
// here it is asked of the screens, with the group's own stand-in for the service, which
// writes down what it receives. A group of the browser check: see run.cjs. The phone's
// keyboard, which the web build does not have, is looked at on simulators: see
// ../simulator/flows/ask.yaml. Here a step says that one is open (see src/keyboard.js).
"use strict";

const assert = require("node:assert/strict");
const { colors } = require("../../src/colors.js");
const { copy } = require("../../src/web/content.js");
const { guides } = require("../../src/web/guides.js");
const {
  appHolds, appTab, back, bar, close, grounds, inWindows, isAt, left, lines, measure, offset, on, rest, says, scrollTo, signIn, signOut, toast, toAssistant, typeChosen,
  until, withTextSize,
} = require("./page.cjs");

const text = copy.assistant;
const NOTE = "AI answers can be wrong. Leave out personal details.";
const MODEL = "An AI model writes these answers from our guides.";
const permits = "Do I need a permit to finish my basement?";
const titleOf = (id) => guides.find((guide) => guide.id === id).title;
const fromGuide = text.fromGuide(titleOf("permit-timeline"));
// What the page says as the conversation begins, line by line.
const begins = [NOTE, MODEL, text.intro, ...text.starters];
// An answer that arrives in many pieces and is longer than a screen.
const long = (name) => ({ text: `${name}: ${Array.from({ length: 150 }, (_, n) => `word ${n}`).join(", ")}.`, sources: [] });

const ask = (page) => on(page, "Ask");
const form = (page) => on(page, "RequestProject");
const field = (page) => ask(page).getByRole("textbox", { name: text.placeholder, exact: true });
const sendButton = (page) => ask(page).getByRole("button", { name: text.send, exact: true });
const button = (page, name) => ask(page).getByRole("button", { name, exact: true }).last();
const link = (page, name) => ask(page).getByRole("link", { name, exact: true }).last();
const said = (page, words) => ask(page).getByText(words, { exact: true }).last();
const writing = (page) => ask(page).getByLabel(text.typing, { exact: true });
// What VoiceOver was told from now on.
const told = (page) => page.evaluate(() => globalThis.__app.said().splice(0));

// The app opened again, at Ask, where the conversation begins anew: the phone keeps nothing of it.
async function anew(page) {
  await page.reload();
  await openTab(page);
}
async function openTab(page) {
  await appTab(page, "Ask").click();
  await isAt(page, "AskTab", ["Ask"]);
}
// The conversation in the sheet, over the page that is open: from the request, as a person gets there.
async function openInSheet(page) {
  await page.evaluate(() => globalThis.__app.open.request());
  await form(page).getByRole("link", { name: text.launcher, exact: true }).click();
  await until(async () => (await page.getByTestId("screen-Ask").count()) > 0 && (await ask(page).count()) === 1, { what: "Ask in the sheet" });
}

// Types something and sends it with the keyboard's own key.
async function say(page, words) {
  await field(page).fill(words);
  await field(page).press("Enter");
}
// Until the answer is there, and what stands in it.
async function answered(page) {
  await writing(page).waitFor({ state: "detached" });
  await rest(page);
}
// Something asked, with what the service is to say, and answered.
async function asks(page, assistant, words, answer) {
  if (answer) assistant.next("/chat", answer);
  await say(page, words);
  if (answer?.text) await said(page, answer.text.split("\n")[0]).waitFor();
  await answered(page);
}
const presses = async (page, name) => {
  await button(page, name).click();
  await answered(page);
};
// Something asked whose answer stops in the middle, until what this gives is called.
async function halfAnswered(page, assistant, words, answer) {
  const goOn = assistant.next("/chat", { ...answer, half: true });
  await say(page, words);
  let length = 0;
  await until(async () => {
    const before = length;
    length = (await writing(page).innerText()).length;
    return length > answer.text.length / 3 && length === before;
  }, { what: "the first half of the answer" });
  return goOn;
}

// Writes down what stands of an answer from now on, each time the page is drawn. What this
// gives ends that, and gives all of it, each beginning of the answer once.
async function watching(page) {
  await page.evaluate((label) => {
    const seen = (globalThis.__seen = new Set());
    const look = () => {
      if (globalThis.__seen !== seen) return;
      for (const part of document.querySelectorAll(`[aria-label="${label}"]`)) seen.add(part.innerText);
      requestAnimationFrame(look);
    };
    look();
  }, text.typing);
  return () =>
    page.evaluate(() => {
      const seen = [...globalThis.__seen];
      globalThis.__seen = null;
      return seen;
    });
}
// Until the end of the conversation is in sight, and stays there.
async function isAtEnd(page) {
  await until(async () => (await left(ask(page))) < 2, { timeout: 5000, what: "the end of the conversation" });
  await rest(page);
  assert.ok((await left(ask(page))) < 2, "it stays at the end");
}
// Moves the conversation as a finger or a wheel does, by so many points.
async function wheel(page, y) {
  const { x, y: top, width, height } = await ask(page).boundingBox();
  await page.mouse.move(x + width / 2, top + height / 2);
  await page.mouse.wheel(0, y);
  // It takes a moment to get there.
  for (let at; at !== (at = await offset(ask(page))); ) await rest(page);
}
// What a phone says as a finger takes hold of the conversation, as it lets it go, so that it
// will run on by so many points, and once it rests. The web build says none of it, so this is
// whether the page listens. What it makes of that is held by test/following.test.mjs.
const finger = (page, name, by = 0) =>
  ask(page).evaluate((element, [name, by]) => {
    const box = [...element.querySelectorAll("*")].find((one) => __given(one)[name]);
    const { scrollTop: y, scrollHeight, clientHeight } = box;
    __given(box)[name]({ nativeEvent: { contentOffset: { x: 0, y }, targetContentOffset: { x: 0, y: y + by }, contentSize: { height: scrollHeight }, layoutMeasurement: { height: clientHeight } } });
  }, [name, by]);
// Has the keyboard stand at the foot of the screen, so and so high, or closes it with 0. Gives
// whether iOS would be told to move along with it what changes next.
const keyboard = (page, height) => page.evaluate((to) => globalThis.__app.keyboard(to), height);
// Has the sheet stand in the middle of the window, with so much free above and below it and at
// its sides, and the page beneath in sight around it, as on an iPad that is held on its side.
// By itself the web build's fills the window, and nothing is drawn beneath it.
const inTheMiddle = (page, above, beside) =>
  ask(page).evaluate((element, inset) => {
    while (!element.parentElement.querySelector('[data-testid="tab-Home"]')) element = element.parentElement;
    Object.assign(element.style, inset);
    element.previousElementSibling.style.display = "flex";
  }, { top: `${above}px`, bottom: `${above}px`, left: `${beside}px`, right: `${beside}px` });

module.exports = {
  people: ["homeowner"],
  steps: [
    ["an answer arrives as it is written, with its guides, and Back returns to it", async ({ page, assistant, shot }) => {
      await openTab(page);
      await bar(page, "Ask");
      await says(page, begins);
      assert.deepEqual(await grounds(page), [colors.sheet, colors.sheet]);
      assert.equal(await sendButton(page).isDisabled(), true, "there is nothing to send");
      await shot("begins");
      // The field takes 600 characters, as on the website.
      await field(page).fill("x".repeat(600));
      await field(page).press("x");
      assert.equal((await field(page).inputValue()).length, 600);
      // Where large text leaves no room for all of that, it is the greeting one sees first.
      await page.reload();
      await appTab(page, "Ask").waitFor();
      await withTextSize(page, 2, async () => {
        await openTab(page);
        await rest(page);
        assert.equal(await offset(ask(page)), 0, "it begins at its top");
        assert.ok((await left(ask(page))) > 100, "there is more of it");
        await shot("begins-large");
      });
      await anew(page);

      const before = assistant.received.length;
      const whole = long("An answer in pieces");
      const stop = await watching(page);
      const goOn = await halfAnswered(page, assistant, "How long does a kitchen take?", { ...whole, sources: ["permit-timeline", "kitchen-layout"] });
      await isAtEnd(page);
      // One question at a time: what is typed meanwhile waits in the field, which keeps the keyboard.
      assert.equal(await field(page).evaluate((element) => element === document.activeElement), true);
      await say(page, "And a bathroom?");
      assert.equal(await sendButton(page).isDisabled(), true);
      assert.equal(await field(page).inputValue(), "And a bathroom?");
      await shot("being-written");
      goOn();
      await said(page, whole.text).waitFor();
      await answered(page);
      const grown = (await stop()).filter((words) => words !== "…");
      assert.ok(grown.length > 5, `it grew in ${grown.length} steps`);
      for (const words of grown) assert.ok(whole.text.startsWith(words), `a beginning of the answer: ${words.slice(-60)}`);
      assert.deepEqual(assistant.received.slice(before), [{ path: "/chat", body: { messages: [{ role: "user", content: "How long does a kitchen take?" }] } }]);
      await isAtEnd(page);
      await field(page).fill("");
      const links = ["permit-timeline", "kitchen-layout"].map((id) => text.readGuide(titleOf(id)));
      await says(page, NOTE, MODEL, text.intro, "How long does a kitchen take?", whole.text, links, text.starters[0]);
      await shot("answer");

      const at = await offset(ask(page));
      await link(page, links[1]).click();
      await isAt(page, "AskTab", ["Ask", "Guide"]);
      await on(page, "Guide").getByRole("heading", { name: titleOf("kitchen-layout"), exact: true }).waitFor();
      await back(page).click();
      await isAt(page, "AskTab", ["Ask"]);
      await said(page, whole.text).waitFor();
      assert.equal(await offset(ask(page)), at, "the conversation is where it was left");
    }],

    ["left and opened again, the answer is there and the unsent text too", async ({ page, assistant, shot }) => {
      await anew(page);
      await says(page, begins);
      // Asked, something else begun, and left before the answer came.
      const go = assistant.next("/chat", "hold");
      const before = assistant.received.length;
      await say(page, "What does a dumpster cost?");
      await until(() => assistant.received.length > before, { what: "the question to be asked" });
      await field(page).fill("And where may it st");
      await shot("waiting");
      await told(page);
      await appTab(page, "Home").click();
      await isAt(page, "HomeTab", ["Home"]);
      go();
      await until(() => appHolds(page, "This is its last sentence."), { what: "the answer, which goes on without the screen" });
      await page.waitForTimeout(300);
      assert.deepEqual(await told(page), [], "nothing is read out of a page that is not there");
      await openTab(page);
      const answer = ask(page).getByText(/^This is a test answer: .+ This is its last sentence\.$/);
      await answer.waitFor();
      assert.equal(await writing(page).count(), 0);
      assert.equal(await field(page).inputValue(), "And where may it st");
      await isAtEnd(page);
      await shot("come-back");

      // In the request's sheet stands the same, and what is typed there is in the tab too.
      await openInSheet(page);
      await answer.waitFor();
      assert.equal(await field(page).inputValue(), "And where may it st");
      await isAtEnd(page);
      await field(page).fill("And where may it stand?");
      await shot("in-the-sheet");
      const second = assistant.next("/chat", "hold");
      await field(page).press("Enter");
      await until(() => assistant.received.length === before + 2, { what: "the next question" });
      assert.equal(await field(page).inputValue(), "");
      await field(page).fill("Than");
      await close(page).click();
      await isAt(page, "AskTab", ["Ask"]);
      await writing(page).waitFor();
      assert.equal(await field(page).inputValue(), "Than");
      second();
      await until(async () => (await answer.count()) === 2, { what: "the second answer" });
      await isAtEnd(page);
      assert.deepEqual(assistant.received.at(-1).body.messages.filter(({ role }) => role === "user").map(({ content }) => content), ["What does a dumpster cost?", "And where may it stand?"]);
    }],

    ["an answer is read out by the Ask that is seen, once, and by no other", async ({ page, assistant }) => {
      await anew(page);
      await told(page);
      await asks(page, assistant, "A first question?", { text: "A short answer.\n\n- With one thing\n- And another", sources: [] });
      assert.deepEqual(await told(page), ["A short answer. With one thing And another"]);
      await asks(page, assistant, "A second question?", long("A long answer"));
      const [beginning, ...more] = await told(page);
      assert.deepEqual(more, []);
      assert.match(beginning, /^A long answer: word 0, .{150,180}$/);
      // The tab's lies beneath the sheet's, with the same conversation.
      await openInSheet(page);
      await asks(page, assistant, "A third question?", { text: "An answer in the sheet.", sources: ["permit-timeline"] });
      assert.deepEqual(await told(page), ["An answer in the sheet."]);
      await close(page).click();
      await isAt(page, "AskTab", ["Ask"]);
      // Under a guide, nobody sees it.
      const go = assistant.next("/chat", "hold");
      await say(page, "A fourth question?");
      await link(page, text.readGuide(titleOf("permit-timeline"))).click();
      await isAt(page, "AskTab", ["Ask", "Guide"]);
      go();
      await until(() => appHolds(page, "This is its last sentence."), { what: "the answer beneath the guide" });
      await page.waitForTimeout(300);
      assert.deepEqual(await told(page), []);
      await back(page).click();
      await isAt(page, "AskTab", ["Ask"]);
      await isAtEnd(page);
      assert.deepEqual(await told(page), []);
    }],

    ["it follows an answer that grows only from the end, and sending goes there", async ({ page, assistant, shot }) => {
      await anew(page);
      await asks(page, assistant, "A first question?", long("The first answer"));
      await asks(page, assistant, "A second question?", long("The second answer"));
      await isAtEnd(page);
      // Who reads further up is left there, while the answer grows and when it has ended.
      let goOn = await halfAnswered(page, assistant, "A third question?", long("The third answer"));
      await isAtEnd(page);
      await wheel(page, -700);
      let [place, below] = [await offset(ask(page)), await left(ask(page))];
      assert.ok(below > 600 && below < 800, `${below} points above the end`);
      goOn();
      await answered(page);
      assert.equal(await offset(ask(page)), place);
      assert.ok((await left(ask(page))) > below + 200, "the answer has grown beneath");
      await shot("read-meanwhile");
      // So is who leaves for another tab from there, and comes back once the answer has come.
      goOn = assistant.next("/chat", "hold");
      await say(page, "A fourth question?");
      await isAtEnd(page); // sending goes there from anywhere
      await wheel(page, -900);
      place = await offset(ask(page));
      await appTab(page, copy.nav.guides).click();
      await isAt(page, "GuidesTab", ["Guides"]);
      goOn();
      await until(() => appHolds(page, "This is its last sentence."), { what: "the answer" });
      await openTab(page);
      await rest(page);
      assert.equal(await offset(ask(page)), place);
      // Back at the end, it goes along again. So it does a few points above it.
      goOn = await halfAnswered(page, assistant, "A fifth question?", long("The fifth answer"));
      await isAtEnd(page);
      await wheel(page, -500);
      await wheel(page, 480);
      below = await left(ask(page));
      assert.ok(below > 5 && below < 35, `${below} points above the end`);
      goOn();
      await answered(page);
      await isAtEnd(page);
      // The keyboard takes nobody away from where they are.
      await wheel(page, -400);
      place = await offset(ask(page));
      await keyboard(page, 300);
      await rest(page);
      assert.equal(await offset(ask(page)), place);
      await keyboard(page, 0);
      await rest(page);
      assert.equal(await offset(ask(page)), place);
    }],

    ["the conversation stands still under a finger, and who flicks it up is let go", async ({ page, assistant }) => {
      await anew(page);
      await asks(page, assistant, "A first question?", long("The first answer"));
      // What has come under the finger is made up for as the finger leaves the end.
      let goOn = await halfAnswered(page, assistant, "A second question?", long("The second answer"));
      await isAtEnd(page);
      let place = await offset(ask(page));
      await finger(page, "onScrollBeginDrag");
      goOn();
      await answered(page);
      assert.equal(await offset(ask(page)), place);
      await finger(page, "onScrollEndDrag");
      await isAtEnd(page);
      // A flick is one from the moment the finger leaves, before the page has gone anywhere.
      goOn = await halfAnswered(page, assistant, "A third question?", long("The third answer"));
      await isAtEnd(page);
      place = await offset(ask(page));
      await finger(page, "onScrollBeginDrag");
      await finger(page, "onScrollEndDrag", -300);
      goOn();
      await answered(page);
      assert.equal(await offset(ask(page)), place);
      // After a small move one is still at the end. What moves the page up once that has come to
      // rest, be it by a few points, is no finger: VoiceOver may be reading there.
      goOn = await halfAnswered(page, assistant, "A fourth question?", long("The fourth answer"));
      await isAtEnd(page);
      await finger(page, "onScrollBeginDrag");
      await finger(page, "onScrollEndDrag", -20);
      await wheel(page, -20);
      await finger(page, "onMomentumScrollEnd");
      await wheel(page, -10);
      place = await offset(ask(page));
      goOn();
      await answered(page);
      assert.equal(await offset(ask(page)), place);
    }],

    ["with the accessibility text sizes what one says closes the keyboard, and with no other", async ({ page, shot }) => {
      // On an iPhone no line of the answer would be in sight above it. That it is open is told
      // here by the focus. (A suggestion is pressed without the mouse, which would take the
      // focus from the field by itself.)
      const isOpen = () => field(page).evaluate((element) => element === document.activeElement);
      const choose = (name) => button(page, name).evaluate((element) => element.click());
      // iOS's largest size but for those, and the first of those.
      for (const [size, stays] of [[1.353, true], [1.786, false]]) {
        for (const where of ["tab", "sheet"]) {
          await anew(page);
          if (where === "sheet") await openInSheet(page);
          const is = async (wanted, when) => assert.equal(await isOpen(), wanted, `${when}, in the ${where}, with text ${size} times as large`);
          await withTextSize(page, size, async () => {
            await say(page, "How long does a kitchen take?");
            await said(page, "How long does a kitchen take?").waitFor();
            await is(stays, "a question");
            await answered(page);
            await is(stays, "its answer");
            if (!stays) await shot(`large-answer-in-the-${where}`);
            await field(page).click();
            await choose(text.starters[0]);
            await said(page, text.starters[0]).waitFor();
            await is(stays, "a suggestion");
            // Who opens it again meanwhile keeps it: a reply takes it from nobody.
            await field(page).click();
            await said(page, text.askType).waitFor();
            await is(true, "opened while a reply was on its way");
            await choose("Kitchen");
            await said(page, text.askPostal).waitFor();
            await field(page).click();
            await say(page, "M4K");
            await said(page, "M4K").waitFor();
            await is(stays, "what a question of the request is answered with");
          });
        }
      }
    }],

    ["the links under an answer open where they belong, from the tab and from the sheet", async ({ page, assistant, shot }) => {
      await anew(page);
      // The phone answers the first two by itself: it has the checklists, and the way to the team.
      await asks(page, assistant, "kitchen remodel");
      await asks(page, assistant, "How can I reach you?");
      await asks(page, assistant, permits, { text: "For most of it, yes. Three things come first:\n\n- The drawings\n- The permit\n- A contractor: press Get matched at the top.", sources: ["permit-timeline"] });
      await isAtEnd(page);
      // A list's lines stand beside their dots.
      const list = await lines(page);
      assert.deepEqual(list.slice(list.indexOf("•"), list.lastIndexOf("•") + 2), ["•", "The drawings", "•", "The permit", "•", "A contractor: press Get matched at the top."]);
      await shot("links");
      const links = [
        [text.readGuide(titleOf("permit-timeline")), "Guide"],
        [text.openChecklist("kitchen"), "Checklist"],
        [text.contact, "Contact"],
        [copy.nav.match, "RequestProject"],
      ];
      // In the tab: on top of the conversation, or in the sheet over it. And back to where it was.
      for (const [name, opens] of links) {
        await link(page, name).scrollIntoViewIfNeeded();
        await rest(page);
        const at = await offset(ask(page));
        await link(page, name).click();
        if (["Guide", "Checklist"].includes(opens)) {
          await isAt(page, "AskTab", ["Ask", opens]);
          await back(page).click();
        } else {
          await isAt(page, "AskTab", ["Ask"], [opens]);
          await close(page).click();
        }
        await isAt(page, "AskTab", ["Ask"]);
        await rest(page);
        assert.equal(await offset(ask(page)), at, name);
      }
      // In the request's sheet: a page closes it and opens in the tab beneath, a form stays in it.
      for (const [name, opens] of links) {
        await appTab(page, "Home").click();
        await openInSheet(page);
        await isAt(page, "HomeTab", ["Home"], ["RequestProject", "Ask"]);
        await link(page, name).click();
        if (["Guide", "Checklist"].includes(opens)) {
          await isAt(page, "HomeTab", ["Home", opens]);
          await back(page).click();
          await isAt(page, "HomeTab", ["Home"]);
          continue;
        }
        await isAt(page, "HomeTab", ["Home"], opens === "Contact" ? ["RequestProject", "Ask", "Contact"] : ["RequestProject"]);
        if (opens === "Contact") {
          await back(page).click();
          await isAt(page, "HomeTab", ["Home"], ["RequestProject", "Ask"]);
          await link(page, name).waitFor();
        }
        await close(page).click();
        await isAt(page, "HomeTab", ["Home"]);
      }
    }],

    ["the answers to the request's questions reach nobody", async ({ page, assistant, shot }) => {
      await anew(page);
      const before = assistant.received.length;
      const nobody = () => assert.equal(assistant.received.length, before, "nothing was sent");
      await presses(page, text.starters[0]);
      await presses(page, "Kitchen");
      await said(page, text.askPostal).waitFor();
      await say(page, "My house is on Birchmount Road in Scarborough");
      await said(page, text.postalRetry).waitFor();
      nobody();
      await shot("question-asked-again");
      await say(page, "M4K");
      await said(page, text.askTimeline).waitFor();
      await say(page, "When our tenants have moved out of the basement");
      await answered(page);
      await button(page, "As soon as possible").waitFor();
      nobody();
      await presses(page, "As soon as possible");
      await said(page, text.askBudget).waitFor();
      // With its mark it is a question, and sent: by itself, without a word of all that.
      await asks(page, assistant, "Do I need a permit for this?", { text: "For most of it, yes.", sources: ["permit-timeline"] });
      assert.deepEqual(assistant.received.slice(before), [{ path: "/chat", body: { messages: [{ role: "user", content: "Do I need a permit for this?" }] } }]);
      await ask(page).getByText(text.askBudget).last().waitFor();
      await isAtEnd(page);
      await shot("question-in-between");
      await presses(page, "$25,000 to $75,000");
      await say(page, "New cabinets and a longer counter at 12 Elm Street");
      await button(page, text.useDraft).waitFor();
      assert.equal(assistant.received.length, before + 1);
      const ready = ["Here is the request as I would send it. Check it over; you can change any of it in the form.", "Project", "Kitchen remodel", "Postal code", "M4K", "Start", "As soon as possible", "Budget", "$25,000 to $75,000", "New cabinets and a longer counter at 12 Elm Street.", "Use this request", "Start over"];
      assert.deepEqual((await lines(page)).slice(-ready.length), ready);
      await isAtEnd(page);
      await shot("request-ready");

      // In the form, which knows how to reach the person by itself, and the conversation says so.
      await button(page, text.useDraft).click();
      await isAt(page, "AskTab", ["Ask"], ["RequestProject"]);
      await toast(page, text.filledToast);
      assert.equal(await form(page).getByLabel(copy.match.description, { exact: true }).inputValue(), "New cabinets and a longer counter at 12 Elm Street.");
      await form(page).getByRole("button", { name: copy.match.back, exact: true }).click();
      assert.equal(await form(page).getByLabel(copy.match.postal, { exact: true }).inputValue(), "M4K");
      assert.equal(await typeChosen(page), copy.services.kitchen);
      await close(page).click();
      await isAt(page, "AskTab", ["Ask"]);
      await said(page, text.filled).waitFor();

      // Neither does any of it go along with what is asked later, or with the next request.
      await asks(page, assistant, "Is a counter of stone worth it for a kitchen that is used every day?", { text: "It lasts, and it is heavy.", sources: [] });
      assistant.next("/draft", { draft: {} });
      await asks(page, assistant, "Help me describe my project");
      assert.deepEqual(assistant.received.slice(before).map(({ path }) => path), ["/chat", "/chat", "/draft"]);
      for (const { body } of assistant.received.slice(before)) {
        assert.deepEqual(Object.keys(body), ["messages"]);
        assert.doesNotMatch(JSON.stringify(body), /Birchmount|tenants|Elm Street|M4K|25,000|cabinets|As soon|Kitchen/);
      }
    }],

    ["a request that is used leaves in the form what it does not know, and Start over asks again", async ({ page, assistant, shot }) => {
      await anew(page);
      const typed = (label) => form(page).getByLabel(label, { exact: true });
      const chosen = (name) => form(page).getByRole("radio", { name, exact: true }).evaluate((one) => __given(one).accessibilityState.checked);
      const turns = async (name) => {
        await form(page).getByRole("button", { name, exact: true }).click();
        await rest(page);
      };
      // Somebody has filled in the form already, to its last page.
      const contact = [[copy.match.name, "Jo Test"], [copy.match.email, "jo@example.test"], [copy.match.phone, "416 555 0100"]];
      await page.evaluate(() => globalThis.__app.open.request("bathroom"));
      await typed(copy.match.postal).fill("M5V");
      await turns(copy.match.next);
      await typed(copy.match.description).fill("A new tub, and a window that opens.");
      await turns(copy.match.next);
      for (const [label, words] of contact) await typed(label).fill(words);
      await close(page).click();
      await isAt(page, "AskTab", ["Ask"]);

      // Then asks for help after all: with another type, without the postal code, with another
      // start than a new form has, and with a budget.
      const [, [, start]] = copy.match.timelines;
      const budget = "$25,000 to $75,000";
      for (const name of [text.starters[0], "Kitchen", text.skip, start, budget]) await presses(page, name);
      await field(page).fill("New cabinets and a longer counter");
      await sendButton(page).click();
      await button(page, text.useDraft).click();
      await isAt(page, "AskTab", ["Ask"], ["RequestProject"]);
      assert.deepEqual([await typed(copy.match.description).inputValue(), await chosen(budget)], ["New cabinets and a longer counter.", true]);
      await turns(copy.match.next);
      for (const [label, words] of contact) assert.equal(await typed(label).inputValue(), words, label);
      await shot("contact-stays");
      await turns(copy.match.back);
      await turns(copy.match.back);
      assert.deepEqual([await typeChosen(page), await typed(copy.match.postal).inputValue(), await chosen(start)], [copy.services.kitchen, "M5V", true]);
      await close(page).click();
      await isAt(page, "AskTab", ["Ask"]);

      // While an answer is on its way it takes no press, as little as the button to send does,
      // and looks like it. The request can be used all the same.
      const go = assistant.next("/chat", "hold");
      await say(page, "Do I need a permit for this?");
      await writing(page).waitFor();
      assert.deepEqual([await button(page, text.restart).isDisabled(), await button(page, text.useDraft).isDisabled()], [true, false]);
      await shot("start-over-waits");
      go();
      await answered(page);
      assert.equal(await button(page, text.restart).isDisabled(), false);
      await presses(page, text.restart);
      const again = [text.restart, text.askType, ...Object.values(copy.serviceShort)];
      assert.deepEqual((await lines(page)).slice(-again.length), again);
    }],

    ["another account begins a new conversation, without what was typed or is on its way", async ({ page, people, assistant, shot }) => {
      await anew(page);
      await asks(page, assistant, "A question before the log-in?", { text: "An answer before the log-in.", sources: [] });
      // Who logs in is the same person: it stays.
      await signIn(page, people.homeowner);
      await openTab(page);
      await said(page, "An answer before the log-in.").waitFor();
      const go = assistant.next("/chat", "hold");
      const before = assistant.received.length;
      await say(page, "What does a kitchen cost?");
      await until(() => assistant.received.length > before, { what: "the question to be asked" });
      await field(page).fill("My name is");
      await signOut(page);
      await openTab(page);
      await says(page, begins);
      assert.equal(await field(page).inputValue(), "");
      go();
      await page.waitForTimeout(600);
      await says(page, begins);
      for (const words of ["before the log-in", "What does a kitchen cost?", "This is a test answer"]) assert.equal(await appHolds(page, words), false, words);
      await asks(page, assistant, "A question of somebody else?", { text: "An answer for somebody else.", sources: [] });
      assert.deepEqual(assistant.received.at(-1).body, { messages: [{ role: "user", content: "A question of somebody else?" }] });
      await shot("somebody-else");
    }],

    ["without the service the phone answers and says why", async ({ page, assistant, net, shot }) => {
      await anew(page);
      let before = assistant.received.length;
      assistant.next("/chat", { status: 503, error: "unavailable" });
      await asks(page, assistant, permits);
      await ask(page).getByText(fromGuide, { exact: false }).last().waitFor();
      assert.equal(await said(page, text.offline).count(), 1, "says why");
      assert.equal(assistant.received.length, before + 1);
      await isAtEnd(page);
      await shot("without-the-service");
      // It rests for a while, and has said why.
      await asks(page, assistant, "What is a zorbing gusset?");
      await said(page, text.noAnswer).waitFor();
      assert.equal(assistant.received.length, before + 1);
      assert.equal(await ask(page).getByText(text.offline, { exact: true }).count() + (await ask(page).getByText(text.offlineNone, { exact: true }).count()), 1, "once");

      // Without a connection, and when that breaks in the middle: what has arrived is kept.
      await anew(page);
      before = assistant.received.length;
      net.fail = toAssistant;
      try {
        await asks(page, assistant, "What is a zorbing gusset?");
      } finally {
        net.fail = null;
      }
      await said(page, text.noAnswer).waitFor();
      await said(page, text.offlineNone).waitFor();
      assert.equal(assistant.received.length, before);
      await anew(page);
      assistant.next("/chat", "cut");
      await asks(page, assistant, permits);
      await said(page, "This is a test answer: every question that a check asks gets it from the stand-in.").waitFor();
      assert.equal(await ask(page).getByText(text.offline, { exact: true }).count(), 0);
    }],

    ["the line about AI answers stays below the bar while the conversation moves, in the tab and in the sheet", async ({ page, assistant, shot }) => {
      await anew(page);
      await asks(page, assistant, "A first question?", long("The first answer"));
      await asks(page, assistant, "A second question?", long("The second answer"));
      const line = () => said(page, NOTE);
      // Right below the bar, whole, and nothing lies over it.
      async function stands() {
        const [{ bar: top }, box, { width }] = [await measure(page), await line().boundingBox(), page.viewportSize()];
        assert.ok(box.y >= top && box.y <= top + 16, `it stands at ${box.y}, the bar ends at ${top}`);
        assert.ok(box.x >= 0 && box.x + box.width <= width, "from side to side it is whole");
        const seen = await line().evaluate((element) => {
          const { x, y, width: wide, height } = element.getBoundingClientRect();
          return [0.1, 0.5, 0.9].every((part) => element.contains(document.elementFromPoint(x + wide / 2, y + height * part)));
        });
        assert.ok(seen, "in front of the conversation");
        return box;
      }
      for (const open of [openTab, openInSheet]) {
        await open(page);
        const place = await stands();
        const far = (await offset(ask(page))) + (await left(ask(page)));
        assert.ok(far > 600, "the conversation is long");
        for (const y of [0, 200, 300, far]) {
          await scrollTo(ask(page), y);
          assert.deepEqual(await stands(), place, `after ${y} points`);
        }
        await scrollTo(ask(page), 300);
        await shot(open === openTab ? "line-in-the-tab" : "line-in-the-sheet");
        // It grows with the phone's text size, up to 1.4 times; the note beneath it grows with the rest.
        await withTextSize(page, 2, async () => {
          const size = (words) => said(page, words).evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
          assert.deepEqual([await size(NOTE), await size(MODEL)].map((points) => Math.round(points * 10) / 10), [18.2, 26]);
          await inWindows(page, [390, 320], async (width) => {
            await stands();
            await scrollTo(ask(page), 0);
            await shot(`${open === openTab ? "tab" : "sheet"}-large-${width}`);
          }, { 320: 568 });
        });
      }
      await close(page).click();
    }],

    ["the last message can be read above the input", async ({ page, assistant, shot }) => {
      await anew(page);
      await asks(page, assistant, "A first question?", long("The first answer"));
      // The field and the button to send stand on what is at the foot: the tab bar, the end of the
      // sheet, or the keyboard, and above them, whole, the last thing in the conversation.
      async function stand(foot) {
        await isAtEnd(page);
        const [input, send, last] = await Promise.all([field(page), sendButton(page), button(page, text.starters[0])].map((part) => part.boundingBox()));
        const end = foot ?? (await measure(page)).tabs;
        const gap = end - (input.y + input.height);
        assert.ok(gap >= 6 && gap <= 16, `between the field and what it stands on there are ${gap} points`);
        assert.ok(Math.min(input.height, send.height, send.width) >= 44, "both are large enough to be touched");
        const { width } = page.viewportSize();
        assert.ok(send.y >= input.y && send.y + send.height <= input.y + input.height && send.x >= input.x + input.width && send.x + send.width <= width - 16, "the button stands beside the field");
        const { bar: top } = await measure(page);
        assert.ok(last.y > top && last.y + last.height <= input.y, `the last thing ends at ${last.y + last.height}, the field begins at ${input.y}`);
      }
      const sizes = { 320: 568, 820: 1180 };
      for (const open of [openTab, openInSheet]) {
        await open(page);
        const where = open === openTab ? "tab" : "sheet";
        await inWindows(page, [390, 320, 820], async (width) => {
          await stand();
          await shot(`input-${where}-${width}`);
          // With the keyboard: from the place of the last message, which stays in view, and back.
          const { height } = page.viewportSize();
          await keyboard(page, 260);
          try {
            await stand(height - 260);
            await shot(`keyboard-${where}-${width}`);
          } finally {
            await keyboard(page, 0);
          }
          await stand();
        }, sizes);
      }
      // Where the sheet ends above the foot of the screen, the keyboard covers less of it. And
      // the page beneath, the same conversation in its tab, has nothing to do with it.
      await inWindows(page, [1180], async () => {
        await inTheMiddle(page, 50, 230);
        const beneath = () => page.getByTestId("screen-Ask").first().locator("input").boundingBox();
        await stand(820 - 50);
        const place = await beneath();
        assert.ok(place.width > 600 && place.y > 600, "the field beneath stands on the tabs");
        await keyboard(page, 400);
        try {
          await stand(820 - 400);
          assert.deepEqual(await beneath(), place);
          await shot("keyboard-sheet-in-the-middle");
          await keyboard(page, 40); // no more than a bar, as with a keyboard of one's own
          await stand(820 - 50);
        } finally {
          await keyboard(page, 0);
        }
      }, { 1180: 820 });
      await close(page).click();
      // What changes next is moved as the keyboard is only where that is the field: in Ask, and
      // where Ask was left with the keyboard open. Anywhere else it would be something that has
      // nothing to do with it, such as the page of Guides, which gets longer as a search ends.
      const moves = async (height = 260) => [await keyboard(page, height), await keyboard(page, 0)];
      assert.deepEqual(await moves(), [true, true], "in Ask");
      // (All that an iPad shows with a keyboard of its own is a bar, lower than the tabs.)
      assert.deepEqual(await moves(40), [false, false], "in Ask, by a bar that does not reach the field");
      await keyboard(page, 260);
      await appTab(page, "Guides").click();
      await isAt(page, "GuidesTab", ["Guides"]);
      assert.equal(await keyboard(page, 0), true, "as Ask is left");
      assert.deepEqual(await moves(), [false, false], "on Guides");
      await page.evaluate(() => globalThis.__app.open.request());
      await form(page).waitFor();
      assert.deepEqual(await moves(), [false, false], "in the form");
      await close(page).click();
    }],
  ],
};
