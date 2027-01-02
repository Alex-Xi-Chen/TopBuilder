// What the groups of the browser check share: the phone's connection, with the
// switches a step may use on it, and the helpers that press and read. `page` is
// Playwright's page with the app open on it.
"use strict";

const assert = require("node:assert/strict");
// The signs of the icons' font by the names that Icon (src/ui.js) is given.
const signs = require("@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json");
// The app's own text and rules: ES modules, which Node loads with require.
const { texts } = require("../../src/app-copy.js");
const { serviceAddress } = require("../../src/assistant-service.js");
const { colors } = require("../../src/colors.js");
const { moderationCopy } = require("../../src/moderation.js");
const { titles } = require("../../src/nav/routes.js");
const { writeCopy } = require("../../src/review-writing.js");
const { copy } = require("../../src/web/content.js");
const { AUTH, FIRESTORE, jobPlan, PASSWORD, titleOf } = require("./data.cjs");

const live = copy.liveReviews;

// ---------------------------------------------------------- the connection

const LOCAL = new Set(["127.0.0.1", "localhost"]);
const SITE = new Set(["topbuilderhome.com", "www.topbuilderhome.com"]);
// The picture by which Firestore's full client finds out whether there is any
// network, once its channel has failed.
const NETWORK_TEST = "https://www.google.com/images/cleardot.gif";
// Where a test build asks the assistant service.
const ASSISTANT = new URL(serviceAddress("127.0.0.1")).host;

// Kinds of requests, for the switches below.
const toFirestore = (request, url) => url.host === FIRESTORE;
const toAuth = (request, url) => url.host === AUTH;
const toAssistant = (request, url) => url.host === ASSISTANT;
// Firestore lite's reads, each a request of its own: those for the requests a
// person has sent and those for their account's record (loadInquiries and
// loadUserProfile in src/services.js), and those for the reviews, with the jobs
// and contractors they need (src/reviews-data.js).
const liteRead = (request, url) => toFirestore(request, url) && /:(batchGet|runQuery)$/.test(url.pathname);
const forRequests = (request, url) => liteRead(request, url) && bodyOf(request).includes('"inquiries"');
const forProfile = (request, url) => liteRead(request, url) && bodyOf(request).includes("/documents/users/");
const forReviews = (request, url) => liteRead(request, url) && !forRequests(request, url) && !forProfile(request, url);

// Every request of the page goes through here. Only 127.0.0.1 is reached: a
// request for anywhere else is stopped, and is one of the `problems` that fail
// the step (all but NETWORK_TEST, which is no mistake of the app's). The
// website, which the app asks for the time (siteTime in src/reviews-store.js),
// is answered here, and what the app asks the assistant service goes to
// `assistant`, the group's own stand-in. Resolves to what a step can do to the
// connection, nothing at first:
//
//   net.fail     which requests fail, as without a connection: one of the kinds
//                above, or any other test of (request, url)
//   net.hold     which requests wait, in `net.held`, until net.letGo(), or
//                net.letGo(1) for the first of them only
//   net.watch    sees each request, which goes on once this has resolved
//   net.answers  while it is a list, gets each response that comes. The
//                assistant's carry the stand-in's own port, so toAssistant does
//                not know them: `assistant.received` is the thing to read
//   net.reads    the lite reads on their way (see readsSettled)
//
// The website obeys only net.fail: what is held or watched goes on afterwards,
// which here would be to the real one.
async function connect(context, { assistant, problems }) {
  const net = { fail: null, hold: null, held: [], watch: null, answers: null, reads: new Set() };

  function goOn(handled) {
    const request = handled.request();
    const url = new URL(request.url());
    const asked = toAssistant(request, url);
    if (asked) url.port = assistant.port;
    // The page may be gone by now.
    return handled.continue(asked ? { url: url.href } : {}).catch(() => {});
  }
  net.letGo = async (count = net.held.length) => {
    for (const handled of net.held.splice(0, count)) await goOn(handled);
  };

  const stopped = (method, { origin, pathname }) => problems.push(`A request for another host, stopped: ${method} ${origin}${pathname}`);

  async function route(handled) {
    const request = handled.request();
    const url = new URL(request.url());
    // The website may be read. Whatever is sent to it is stopped like the rest.
    const site = SITE.has(url.hostname) && ["GET", "HEAD"].includes(request.method());
    if (!site && !LOCAL.has(url.hostname)) {
      if (request.method() !== "GET" || url.origin + url.pathname !== NETWORK_TEST) stopped(request.method(), url);
      return handled.abort("blockedbyclient");
    }
    if (net.fail?.(request, url)) return handled.abort("connectionrefused");
    if (site) {
      return handled.fulfill({ status: 200, headers: { date: new Date().toUTCString(), "access-control-allow-origin": "*", "access-control-expose-headers": "date" }, body: "" });
    }
    if (net.hold?.(request, url)) {
      net.held.push(handled);
      return undefined;
    }
    if (net.watch) await net.watch(request, url);
    return goOn(handled);
  }

  await context.route("**/*", (handled) => route(handled).catch((error) => problems.push(error)));
  // A WebSocket does not come through there.
  await context.routeWebSocket((url) => !LOCAL.has(url.hostname), (socket) => {
    stopped("WebSocket", new URL(socket.url()));
    return socket.close();
  });
  context.on("request", (request) => liteRead(request, new URL(request.url())) && net.reads.add(request));
  context.on("requestfinished", (request) => net.reads.delete(request));
  context.on("requestfailed", (request) => net.reads.delete(request));
  context.on("response", (response) => net.answers?.push(response));
  return net;
}

// A request's body as sent: Firestore's channel sends its messages form-encoded.
function bodyOf(request) {
  const raw = request.postData() || "";
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

// The account a request to the emulators was made for: the user_id of the ID
// token it carries (the Auth emulator's are not signed), or null. Lite puts
// the token of whoever is signed in on each request as it sends it.
function accountOf(request) {
  const token = (request.headers().authorization || "").replace(/^Bearer /, "");
  try {
    return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).user_id || null;
  } catch {
    return null;
  }
}

// ------------------------------------------------- waiting and pictures

async function until(condition, { timeout = 15000, what = "the page" } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await condition()) return;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}.`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

// Until no lite read has been on its way for `calm` ms.
async function readsSettled(net, calm = 1000) {
  let since = Date.now();
  await until(() => {
    if (net.reads.size) since = Date.now();
    return Date.now() - since >= calm;
  }, { timeout: 40000, what: "the reads to end" });
}

// Runs in each page before the app does. Then __given(element) are the props that the
// app gave the part which drew an element (a View, a Text or the like), its styles in one:
// React keeps them with the element. A phone gets the same ones. They hold what the web
// build leaves out, and say it as a phone understands it, before a browser has worked
// anything out.
function showProps() {
  const [ELEMENT, PART] = [5, 11]; // React's tags for an element of the page and for such a part
  const flat = (style) => (Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style || {});
  const kept = (element, name) => element[Object.keys(element).find((key) => key.startsWith(name))];
  globalThis.__given = (element) => {
    // React has everything twice, as it is drawn and as it was before that, and the element
    // may lead to either. The props kept with the element are those that are drawn.
    const either = kept(element, "__reactFiber$");
    let part = [either, either?.alternate].find((one) => one?.memoizedProps === kept(element, "__reactProps$"))?.return;
    while (part && ![ELEMENT, PART].includes(part.tag)) part = part.return;
    return part?.tag === PART ? { ...part.memoizedProps, style: flat(part.memoizedProps.style) } : { style: {} };
  };
}

// The icons are signs of a font, from a part of Unicode that is nobody's: a screen
// reader would say such a sign, or something strange for it, as a word of the
// button it stands in. So no spoken name has one, and every name is the words that
// can be read, or the label given (see Icon in src/ui.js). What the browser gives
// to a screen reader, of all that is to be seen, stands in its aria snapshot.
async function iconsAreSilent(page) {
  const spoken = await page.locator("body").ariaSnapshot();
  assert.deepEqual(spoken.split("\n").filter((line) => /[\u{E000}-\u{F8FF}]/u.test(line)), [], "an icon is read out");
}

// The icons in a part of a page, from the first to the last: each one's name, its size and its
// colour. One may stand in a text, as a tick does in large text (Point in src/ui.js).
const iconNames = Object.fromEntries(Object.entries(signs).map(([name, sign]) => [sign, name]));
const icons = async (part) => {
  const drawn = await part.locator('[dir="auto"], [dir="auto"] *').evaluateAll((all) =>
    all.filter(({ textContent }) => /^[\u{E000}-\u{F8FF}]$/u.test(textContent)).map((icon) => {
      const { fontSize, color } = getComputedStyle(icon);
      return [icon.textContent.codePointAt(0), parseFloat(fontSize), color];
    }));
  return drawn.map(([sign, size, color]) => ({ name: iconNames[sign], size, color }));
};
const iconSizes = async (part) => (await icons(part)).map(({ size }) => size);

// A line whose parts go under each other when they do not fit side by side
// (flexWrap) never does so on a phone while only one of them can both grow and
// shrink. Yoga, which lays out a phone's pages, takes that one for 0 points wide to
// begin with (singleFlexChild in its CalculateLayout.cpp), so that the line is never
// full, and the words end up one letter below the other. With a second part that can
// shrink it measures them all. A browser always measures. So this goes by the styles as
// the parts were given them.
async function linesWrap(page) {
  const stuck = await page.evaluate(() => {
    const styleOf = (element) => __given(element).style;
    const grows = ({ flex = 0, flexGrow = Math.max(flex, 0) }) => flexGrow > 0;
    const shrinks = ({ flex = 0, flexShrink = Math.max(-flex, 0) }) => flexShrink > 0;
    const wraps = (line) => {
      if (styleOf(line).flexWrap !== "wrap") return false; // then the styles cannot be read here
      const parts = [...line.children].map(styleOf).filter(({ position }) => position !== "absolute");
      const flexible = parts.filter((part) => grows(part) || shrinks(part));
      return parts.length < 2 || flexible.length !== 1 || !(grows(flexible[0]) && shrinks(flexible[0]));
    };
    return [...document.querySelectorAll("#root *")]
      .filter((element) => getComputedStyle(element).flexWrap === "wrap" && !wraps(element))
      .map((line) => line.textContent.slice(0, 80));
  });
  assert.deepEqual(stuck, [], "a line that does not wrap on a phone");
}

// The tick of 1.2.0, by its style, is lower than 44 points. The forms not yet rebuilt still
// have it: it stays as it was, and goes with them.
const OLD_TICK = { gap: 12, paddingVertical: 2 };

// What a picture of the web build does not show, as its text grows only while a step has it
// so (withTextSize) and never shrinks, or what is easily overlooked in one. Asked of all that
// the app draws on the page in front, also further down than the picture goes, and in a
// message or a question over it:
//
//   cut     a text without the sliver of room beneath it, without which an iPhone can
//           leave out its last line (withRoom in src/theme.js)
//   breaks  a heading, or what a button, a row or a choice says first, that may grow with
//           the phone's text size until a word no longer fits on a line and breaks in the
//           middle (WholeWords in src/ui.js). A row's second line may, and so may a link
//   broken  one of the same with a word in two lines at the text size it has now, as its line
//           has less room than the app reckoned with. For this they are all set in the widest
//           of the app's fonts, by which it reckons (wholeWords in src/theme.js), as this
//           machine has another font than a phone. And they may get narrower than their longest
//           word, as on a phone: a browser would let the word stick out
//   beyond  a text, an icon or what is pressed that reaches beyond the side of its page or of
//           the box around it, where it is cut off. Not in a line that can be moved sideways,
//           and not a word that only a browser would have stick out: a phone breaks one that is
//           longer than its line, such as an address in large text
//   fixed   what is pressed, has words, and a height of its own that does not grow
//   pale    a text with less contrast than 4.5 to 1 to what it stands on, or the words that
//           stand in a field while it is empty
//   low     what is pressed and is less than 44 points tall, counting the room around it
//           that takes a press as well (hitSlop). Not a link within a sentence
//   spoken  a text with an icon in it and no label: a phone reads the icon out with the words,
//           though it says of itself that it is hidden
//   uneven  an icon within a text that is not told how large it is and how high the text's
//           lines are. A phone lets it grow with the text, whatever size it has been given, as
//           React Native hears in there only of maxFontSizeMultiplier, not of allowFontScaling.
//           And on iOS all lines are as high as the first sign in the text says
async function fitsAPhone(page) {
  // (A browser fetches a font with the first text that has it, and the page may have none.)
  await page.evaluate(() => document.fonts.load("17px Archivo-Bold"));
  const look = () => page.evaluate((OLD_TICK) => {
    const pages = [...document.querySelectorAll('[data-testid^="screen-"], [role="alert"], [role="alertdialog"]')].filter((part) => !part.closest('[aria-hidden="true"]'));
    const drawn = (selector, places = pages) =>
      [...new Set(places.flatMap((place) => [place, ...place.querySelectorAll("*")]))].filter((element) => element.matches(selector) && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    const textsIn = (...places) => drawn('[dir="auto"]:not(input, textarea)', places).filter((text) => text.textContent.trim());
    const inWords = (text) => /\p{L}/u.test(text.textContent);
    const isOldTick = (element) => Object.entries(OLD_TICK).every(([key, value]) => __given(element).style[key] === value);
    const isIcon = (element) => /^[\u{E000}-\u{F8FF}]+$/u.test(element.textContent.trim());
    // An icon alone has no name that can be read: then what it stands in.
    const nameOf = (element) => {
      const words = (element.ariaLabel || element.textContent || element.placeholder).trim();
      return /^[\u{E000}-\u{F8FF}]+$/u.test(words) ? `an icon in ${nameOf(element.parentElement)}` : words.slice(0, 60);
    };
    const withIcon = textsIn(...pages).filter((text) => [...text.children].some(isIcon));
    const isTold = (icon, text) => __given(icon).maxFontSizeMultiplier === 1 && Math.abs(__given(icon).style.lineHeight - parseFloat(getComputedStyle(text).lineHeight)) < 0.1;

    const headings = drawn('[role="heading"]').flatMap((heading) => textsIn(heading).filter(inWords));
    const buttons = drawn('[role="button"], [role="radio"]').flatMap((button) => textsIn(button).filter(inWords).slice(0, 1));
    const pressed = drawn('[role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"]').filter((part) => getComputedStyle(part).display !== "inline");
    const heightOf = (part) => {
      const { hitSlop: around = 0 } = __given(part);
      const { top = 0, bottom = 0 } = typeof around === "number" ? { top: around, bottom: around } : around || {};
      return part.getBoundingClientRect().height + top + bottom;
    };

    // Colours, [red, green, blue, how much of it], laid over each other down to the first
    // that hides what is beneath; under them all the page is white.
    const color = (css) => (css[0] === "#" ? css.match(/\w\w/g).map((part) => parseInt(part, 16)) : css.match(/[\d.]+/g).map(Number));
    const over = ([r, g, b, much = 1], ground) => [r, g, b].map((part, index) => part * much + ground[index] * (1 - much));
    const groundOf = (element) => (element ? over(color(getComputedStyle(element).backgroundColor), groundOf(element.parentElement)) : [255, 255, 255]);
    const muchOf = (element) => (element ? getComputedStyle(element).opacity * muchOf(element.parentElement) : 1);
    const light = (parts) => {
      const [r, g, b] = parts.map((part) => (part <= 0.04045 * 255 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (element, ink = getComputedStyle(element).color) => {
      const [r, g, b, much = 1] = color(ink);
      const ground = groundOf(element);
      const both = [light(ground), light(over([r, g, b, much * muchOf(element)], ground))];
      return (Math.max(...both) + 0.05) / (Math.min(...both) + 0.05);
    };
    // Each text within a text by itself: a link has a colour of its own.
    const written = textsIn(...pages).filter((text) => /[\p{L}\p{N}]/u.test(text.textContent)).flatMap((text) => [text, ...text.querySelectorAll("*")]).filter((part) => [...part.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim()));
    // The words of an empty field have a colour of their own, by what the app gave: the
    // browser tells it only while there are such words. Without one iOS takes a pale grey.
    const fields = drawn("input, textarea");
    const inkOfEmpty = (field) => __given(field).placeholderTextColor ?? (field.placeholder ? "rgba(60, 60, 67, 0.3)" : undefined);
    const inks = [...[...written, ...fields].map((part) => [part, contrast(part)]), ...fields.map((field) => [field, contrast(field, inkOfEmpty(field))])];

    // A word has a box in each line that it stands in.
    const inTwoLines = (text) => {
      const [nodes, word] = [document.createTreeWalker(text, NodeFilter.SHOW_TEXT), document.createRange()];
      while (nodes.nextNode()) {
        for (const { 0: { length }, index } of nodes.currentNode.data.matchAll(/[^\s-]+/g)) {
          word.setStart(nodes.currentNode, index);
          word.setEnd(nodes.currentNode, index + length);
          if (new Set([...word.getClientRects()].map(({ top }) => top)).size > 1) return true;
        }
      }
      return false;
    };
    // What the answer is while these texts may get narrower than their longest word, or while
    // they have the widest font as well.
    const narrow = "min-width: 0 !important";
    const widest = `${narrow}; font-family: Archivo-Bold !important; font-weight: normal !important`;
    const whileThey = (are, texts, ask) => {
      const styles = texts.map((text) => text.style.cssText);
      for (const text of texts) text.style.cssText += `; ${are}`;
      const answer = ask(texts);
      texts.forEach((text, index) => (text.style.cssText = styles[index]));
      return answer;
    };
    // On a phone a text gets as narrow as its line asks for if it has one of these. Any other
    // stays as wide as it is, and so does an icon, which is one too.
    const givesWay = (text) => ["flex", "flexShrink"].some((key) => __given(text).style[key]);
    const isCutOff = (part) => {
      const { left, right } = part.getBoundingClientRect();
      const reachesOut = (from, to) => left < from - 0.5 || right > to + 0.5;
      for (let box = part.parentElement; box; box = box.parentElement) {
        const { overflowX } = getComputedStyle(box);
        if (["auto", "scroll"].includes(overflowX)) return false;
        const sides = box.getBoundingClientRect();
        if (overflowX !== "visible" && reachesOut(sides.left, sides.right)) return true;
      }
      return reachesOut(0, innerWidth);
    };

    const found = {
      cut: textsIn(...pages).filter((text) => Math.round((parseFloat(getComputedStyle(text).paddingBottom) % 1) * 1000) !== 10).map(nameOf),
      // (A word of three letters fits at any size.)
      breaks: [...headings, ...buttons].filter((text) => /\p{L}{4}/u.test(text.textContent) && !(__given(text).maxFontSizeMultiplier >= 1)).map(nameOf),
      broken: whileThey(widest, [...headings, ...buttons], (texts) => texts.filter(inTwoLines)).map(nameOf),
      beyond: whileThey(narrow, drawn('[dir="auto"]').filter(givesWay), () => [...drawn('[dir="auto"]'), ...pressed].filter(isCutOff)).map(nameOf),
      fixed: pressed.filter((part) => inWords(part) && ["height", "maxHeight"].some((key) => typeof __given(part).style[key] === "number")).map(nameOf),
      pale: inks.filter(([, much]) => !(much >= 4.5)).map(([part, much]) => `${much.toFixed(2)}: ${nameOf(part)}`),
      low: pressed.filter((part) => heightOf(part) < 43.99 && !isOldTick(part)).map((part) => `${heightOf(part).toFixed(1)}: ${nameOf(part)}`),
      spoken: withIcon.filter((text) => !text.ariaLabel).map(nameOf),
      uneven: withIcon.filter((text) => [...text.children].some((part) => isIcon(part) && !isTold(part, text))).map(nameOf),
    };
    if (!written.length) found.unread = ["no text at all"];
    if (![...document.fonts].some(({ family, status }) => /^"?Archivo-Bold"?$/.test(family) && status === "loaded")) found.unread = ["the widest font is not there"];
    return Object.fromEntries(Object.entries(found).filter(([, names]) => names.length).map(([kind, names]) => [kind, [...new Set(names)]]));
  }, OLD_TICK);
  // What has just been pressed is paler for a moment.
  const end = Date.now() + 1000;
  let found = await look();
  while (Object.keys(found).length && Date.now() < end) {
    await page.waitForTimeout(100);
    found = await look();
  }
  const told = Object.entries(found).map(([kind, names]) => `${kind}: ${names.slice(0, 8).join(" | ")}${names.length > 8 ? ` | and ${names.length - 8} more` : ""}`);
  assert.ok(!told.length, ["it does not fit a phone (see fitsAPhone)", ...told].join("\n"));
}

// The words of a page that an iPhone breaks in the middle, as they are longer than their line.
// This asks all of its texts, fitsAPhone only the headings and what is pressed. A word may be
// broken after a hyphen, and an address where the app lets it (addressToShow in src/format.js).
// While this is asked the texts are laid out as on a phone. They get as narrow as their line,
// where a browser lets a long word stick out of it. And they are as wide as in an iPhone's own
// letters, which are narrower than those of this machine: `words` are that wide there, in parts
// of the font's size. (In a simulator's picture they take 222 points at a size of 36.43. 25
// lines were measured so, and these words came out widest next to this machine's.) Archivo and
// the icons are the app's own fonts, and the same here and there.
const IPHONE = { words: "that cannot be", wide: 222 / 36.43 };
const brokenWords = (screen) =>
  screen.evaluate((page, { words, wide }) => {
    const pen = new OffscreenCanvas(1, 1).getContext("2d");
    const sizeOf = ({ fontFamily, fontSize }) => {
      if (/^"?(Archivo|ionicons)/.test(fontFamily)) return fontSize;
      pen.font = `100px ${fontFamily}`;
      const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = pen.measureText(words);
      return `${(parseFloat(fontSize) * wide * 100) / (left + right)}px`;
    };
    const texts = [...page.querySelectorAll("[dir=auto], [dir=auto] *")];
    const styles = texts.map((text) => text.style.cssText);
    const sizes = texts.map((text) => sizeOf(getComputedStyle(text)));
    texts.forEach((text, index) => (text.style.cssText += `; min-width: 0 !important; font-size: ${sizes[index]} !important`));
    const [nodes, word, broken] = [document.createTreeWalker(page, NodeFilter.SHOW_TEXT), document.createRange(), []];
    while (nodes.nextNode()) {
      for (const { 0: letters, index } of nodes.currentNode.data.matchAll(/[^\s\u200B-]+/g)) {
        word.setStart(nodes.currentNode, index);
        word.setEnd(nodes.currentNode, index + letters.length);
        if (new Set([...word.getClientRects()].map(({ top }) => top)).size > 1) broken.push(letters);
      }
    }
    texts.forEach((text, index) => (text.style.cssText = styles[index]));
    return broken;
  }, IPHONE);

// The texts with an address that may break (wholeAddress in src/theme.js), each as it is spoken
// and as it is shown, without the sign that a point has in large text.
const mayBreak = (screen) =>
  screen.locator("[dir=auto]").evaluateAll((all) => all.filter((text) => text.textContent.includes("\u200B")).map((text) => [text.closest("[aria-label]")?.ariaLabel, text.textContent.replace(/^•\s|\u200B/g, "")]));

// Has the app draw its texts `size` times as large as they are, as on a phone whose person
// wants them so, for as long as `work` takes (see src/text-size.js).
async function withTextSize(page, size, work) {
  const set = (to) => page.evaluate((given) => globalThis.__app.textSize(given), to);
  await set(size);
  try {
    await work();
  } finally {
    await set(null);
  }
}

// `work` in windows of these widths, one after the other, each as tall as `heights` says for
// it, or as a phone. Then the window is as before.
async function inWindows(page, widths, work, heights = {}) {
  const before = page.viewportSize();
  try {
    for (const width of widths) {
      await page.setViewportSize({ width, height: heights[width] ?? before.height });
      // The window takes this size a little later, and the app lays its page out anew after that.
      await page.waitForFunction((wide) => document.documentElement.clientWidth === wide, width);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await work(width);
    }
  } finally {
    await page.setViewportSize(before);
  }
}

// Takes one phone's screenshots, numbered in the order taken: `${place}-01-…`.
// Each waits until the toast is gone (up to 7 s), unless it shows the toast.
// What is in the picture is also asked for what a picture of the web build does not
// show: icons that are read out, lines that would not wrap on a phone, and the rest
// of what a phone needs (see fitsAPhone). What is wrong there goes to `problems`: it
// fails the step, which goes on, so that the next ones have what it leaves them.
function camera(page, place, problems) {
  let count = 0;
  return async (name, { toast: keep = false } = {}) => {
    if (!keep) await page.getByRole("alert").first().waitFor({ state: "detached", timeout: 8000 }).catch(() => {});
    count += 1;
    await page.screenshot({ path: `${place}-${String(count).padStart(2, "0")}-${name}.png` });
    if (name.startsWith("failed-")) return;
    for (const ask of [iconsAreSilent, linesWrap, fitsAPhone]) await ask(page).catch((error) => problems.push(`In the picture "${name}": ${error.message}`));
  };
}

// The colour on the screen at a point, as src/colors.js writes it: what is drawn there in the
// end, whichever part it belongs to.
async function colorAt(page, x, y) {
  const picture = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return page.evaluate(async (png) => {
    const point = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (sign) => sign.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(1, 1).getContext("2d");
    canvas.drawImage(point, 0, 0);
    return `#${[...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
  }, picture.toString("base64"));
}

// The colours of the bar and of the page under it, beside all that stands in the two.
const grounds = async (page) => [await colorAt(page, 4, 4), await colorAt(page, 4, 400)];

// A colour of src/colors.js as the browser writes the one that a text has.
const rgb = (color) => `rgb(${color.match(/\w\w/g).map((part) => parseInt(part, 16)).join(", ")})`;

// Scrolls the screen so that `locator` is near its top, for a screenshot: a
// little lower, so that the top of a box around it shows too.
async function toTop(locator) {
  await locator.evaluate((element) => {
    element.scrollIntoView({ block: "start" });
    for (let box = element.parentElement; box; box = box.parentElement) {
      if (box.scrollHeight > box.clientHeight && getComputedStyle(box).overflowY !== "visible") {
        box.scrollTop -= 32;
        break;
      }
    }
  });
  await locator.page().waitForTimeout(250);
}

// The part of a page that scrolls, or would if it were longer: the page itself, or what is in
// it. Then how far down it stands, and how much there still is below.
const scroller = (screen) =>
  screen.evaluateHandle((element) => {
    const boxes = [element, ...element.querySelectorAll("*")].filter((box) => ["auto", "scroll"].includes(getComputedStyle(box).overflowY));
    return boxes.find((box) => box.scrollHeight > box.clientHeight + 1) ?? boxes[0] ?? element;
  });
const offset = async (screen) => (await scroller(screen)).evaluate((box) => box.scrollTop);
const left = async (screen) => (await scroller(screen)).evaluate((box) => box.scrollHeight - box.clientHeight - box.scrollTop);
// A page that has moved comes to rest: the web build tells the app of it a tenth of a second
// later. It would tell 0 for a page that is covered by then, and take the keyboard from a field
// that has been opened meanwhile, as if somebody dragged the page: the letters typed after that
// are lost. Waited for by the page's own clock, which a busy machine holds up with the rest, and
// from when the page is next drawn: only then does it move, and while another page draws a model
// of the 3D tour that can be most of a second later.
const rest = (page) => page.evaluate(() => new Promise((rested) => requestAnimationFrame(() => setTimeout(rested, 150))));
// Scrolls a page so far down, or to its end if that comes before, and gives the place.
async function scrollTo(screen, y) {
  await (await scroller(screen)).evaluate((box, to) => void (box.scrollTop = to), y);
  await rest(screen.page());
  return offset(screen);
}

// ---------------------------------------------------- reading the screen

// The screen of a page (its route's name, see src/nav/routes.js), for
// page.locator(). Pages stay in the document while another lies over them, in
// the tabs that are not shown, and under the sheet: hidden from VoiceOver, and
// from getByRole, but not from getByText and getByLabel. Look for those in here.
const shown = (name) => `[data-testid="screen-${name}"]:not([aria-hidden="true"] *)`;
const on = (page, name) => page.locator(shown(name));

// Where the person is, as src/nav/decide.js sees it: { tab, stack, sheet }, the
// page in front last.
const view = (page) => page.evaluate(() => globalThis.__app.view());

// Waits until the person is there, by the names of the pages, and gives the page in front.
async function isAt(page, tab, stack, sheet = null) {
  let is;
  const names = (all) => all && all.map(({ name }) => name);
  await until(async () => {
    is = await view(page);
    return JSON.stringify([is.tab, names(is.stack), names(is.sheet)]) === JSON.stringify([tab, stack, sheet]);
  }, { timeout: 5000 }).catch(() => assert.deepEqual([is.tab, names(is.stack), names(is.sheet)], [tab, stack, sheet]));
  return (is.sheet || is.stack).at(-1);
}

// The screen of the page in front.
async function inFront(page) {
  const { stack, sheet } = await view(page);
  return page.locator(shown((sheet || stack).at(-1).name));
}

// What stands still around the page in front, from the page itself: `bar`,
// where the bar at its top ends; `tabs`, where the tab bar begins (over the
// sheet there is none, and the screen ends there); `button`, where the button
// fixed at the page's foot begins, or null without one.
const measure = (page) =>
  page.evaluate(() => {
    const inView = (selector) => [...document.querySelectorAll(selector)].filter((element) => !element.closest('[aria-hidden="true"]') && element.getClientRects().length);
    // The bar is the largest box around its title that is not yet the page. The web
    // build's search field takes the title's place while it is open.
    let bar = inView('[aria-level="1"], [role="search"]')[0];
    while (bar.parentElement.getBoundingClientRect().height < 120) bar = bar.parentElement;
    const topOf = (element) => element && element.getBoundingClientRect().top;
    return {
      bar: bar.getBoundingClientRect().bottom,
      tabs: topOf(inView('[data-testid="tab-Home"]')[0]?.closest('[role="tablist"]')) ?? innerHeight,
      button: topOf(inView('[data-testid="fixed-button"]')[0]) ?? null,
    };
  });

// Waits until the bar over the page in front has this title.
async function bar(page, title) {
  let is;
  const read = () => page.locator('[aria-level="1"]:not([aria-hidden="true"] *)').allInnerTexts();
  await until(async () => String((is = await read())) === title, { timeout: 5000 }).catch(() => assert.deepEqual(is, [title], "the title in the bar"));
}

// For how many of `total` things a bar is filled (Bar in src/ui.js). And that it looks as every
// bar of the app does: flat, with round ends, the orange on a ground of grey-blue.
const filled = (line, total) => line.evaluate((all, count) => Math.round((count * all.firstElementChild.getBoundingClientRect().width) / all.clientWidth), total);
async function looksLikeABar(line) {
  const look = await line.evaluate((all) =>
    [all, all.firstElementChild].map((part) => {
      const { height, borderTopWidth, borderTopLeftRadius, backgroundColor } = getComputedStyle(part);
      return [height, borderTopWidth, borderTopLeftRadius, backgroundColor];
    }));
  assert.deepEqual(look, [["6px", "0px", "3px", rgb(colors.track)], ["6px", "0px", "3px", rgb(colors.brand)]], "the bar");
}

// Whether `locator` is on the screen, between the bars and above a fixed button.
async function onScreen(locator) {
  const box = await locator.boundingBox();
  if (!box) return false;
  const { bar, tabs, button } = await measure(locator.page());
  return box.y >= bar && box.y + box.height <= Math.min(tabs, button ?? tabs);
}

// Waits until `box` is at the top of its page: as far below the bar as the first part of a
// page is, where one begins that was opened for this card.
const isAtTheTop = (page, box) =>
  until(async () => {
    const place = await box.boundingBox();
    return place && Math.abs(place.y - (await measure(page)).bar - 20) < 2;
  }, { timeout: 5000, what: "the card at the top of the page" });

// How far a part is from the two sides of the window. And that it is so far: the app follows
// another window a moment later.
const sides = async (part) => {
  const { x, width } = await part.boundingBox();
  return [x, part.page().viewportSize().width - x - width];
};
async function standsAt(part, wanted, what) {
  let is;
  await until(async () => String((is = await sides(part))) === String(wanted), { timeout: 3000 }).catch(() => assert.deepEqual(is, wanted, `${what} in a window of ${part.page().viewportSize().width}`));
}

// How far each line of a text, or of the words on a button, stands from the middle of the
// screen, by its first and its last word: a space at the end of a line counts for the browser.
const offMiddle = (part) =>
  part.evaluate((element) => {
    const [nodes, word, lines] = [document.createTreeWalker(element, NodeFilter.SHOW_TEXT), document.createRange(), {}];
    while (nodes.nextNode()) {
      for (const { 0: { length }, index } of nodes.currentNode.data.matchAll(/\S+/g)) {
        word.setStart(nodes.currentNode, index);
        word.setEnd(nodes.currentNode, index + length);
        const { top, left, right } = word.getBoundingClientRect();
        lines[top] = [Math.min(left, lines[top]?.[0] ?? left), right];
      }
    }
    return Object.values(lines).map(([left, right]) => Math.abs((left + right) / 2 - innerWidth / 2));
  });
// What stands where there is nothing to show (Nothing in src/ui.js): a sentence in the middle,
// 40 points below the bar, in the colour of a row's second line, and beneath it, in the middle
// too, the button for what can be done about it, if there is one.
async function standsAlone(page, sentence, way) {
  const front = await inFront(page);
  const words = front.getByText(sentence, { exact: true });
  const button = front.getByRole("button", { name: way, exact: true });
  for (const part of way ? [words, button] : [words]) assert.ok((await offMiddle(part)).every((off) => off < 1), `in the middle: ${await part.innerText()}`);
  const [above, below] = [await words.boundingBox(), way && (await button.boundingBox())];
  assert.equal(above.y - (await measure(page)).bar, 40, "below the bar");
  if (way) assert.ok(below.y >= above.y + above.height + 12, "one beneath the other");
  assert.equal(await words.evaluate((element) => getComputedStyle(element).color), rgb(colors.ink3));
}

// The text of the page in front, by lines, without the bars, and without its icons,
// which are signs of a font, and the signs where an address may break, which nobody sees
// (addressToShow in src/format.js). It is read at once, or there are no lines: the page may
// have been left since it was the one in front, and would be waited for in vain.
const lines = async (page) => (await (await inFront(page)).allInnerTexts()).join("\n").split("\n").map((line) => line.replace(/[\u{E000}-\u{F8FF}\u200B]/gu, "").trim()).filter(Boolean);

// Waits until the page in front says exactly this, line by line.
async function says(page, ...parts) {
  const wanted = parts.flat();
  let is;
  await until(async () => (is = await lines(page)).join("\n") === wanted.join("\n"), { timeout: 10000 }).catch((error) => {
    assert.deepEqual(is, wanted);
    throw error;
  });
}

// Whether the page in front shows `text` anywhere, on the screen or scrolled out of it.
const pageShows = async (page, text) => (await (await inFront(page)).innerText()).includes(text);

// Whether the app has `text` on any page, also on one that nobody sees now: it
// may lie under another, or in a tab that is not shown.
const appHolds = (page, text) => page.evaluate((wanted) => document.body.textContent.includes(wanted), text);

// A date as the app shows it (formatDate in src/format.js), in the browser's time zone.
const day = (page, ms) => page.evaluate((time) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric" }).format(new Date(time)), ms);

// A value the app keeps on the phone (src/storage.js).
const fromStorage = (page, key) => page.evaluate((name) => JSON.parse(localStorage.getItem(name) || "null"), key);

const literally = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A tab, and a row of Account's first screen, each with or without its badge.
const appTab = (page, name) => page.getByRole("tab", { name: new RegExp(`^${literally(name)}(,|$)`) });
const accountRow = (page, name) => on(page, "Account").getByRole("button", { name: new RegExp(`^${literally(name)}(,|$)`) });
// Their name with the badge, as toWrite in src/review-parts.js says it (that
// file draws, so Node does not load it).
const withBadge = (name, n) => `${name}, ${n === 1 ? "1 review to write" : `${n} reviews to write`}`;
// The bar's way back, which is a link in the web build; its name says where to,
// if that page has a title. And "Close", on every page of the sheet.
const back = (page) => page.getByRole("link", { name: /^(.+, back|Go back)$/ });
const close = (page) => page.getByRole("button", { name: "Close", exact: true }).and(page.getByTestId("close"));
// The field in the bar that searches the page in front, by the words that stand in it while
// it is empty. An iPhone always shows it. The web build has a button in its place, and the
// field once that has been pressed: then with "Close" beside it or, as long as something is
// typed, "Clear text". It goes, and what was typed with it, when another page opens.
async function searchField(page, words) {
  const field = page.getByPlaceholder(words, { exact: true });
  if (!(await field.count())) await page.getByRole("button", { name: "Search", exact: true }).click();
  await field.waitFor();
  return field;
}
const dialog = (page, title) => page.getByRole("alertdialog", { name: title, exact: true });
// Report under each review the viewer did not write, whoever wrote it.
const reportButtons = (scope) => scope.getByRole("button", { name: new RegExp(`^${literally(moderationCopy.reportLabel("NAME")).replace("NAME", ".+")}$`) });
const writeButton = (page, jobId) => page.getByRole("button", { name: `${copy.reviews.write}: ${titleOf(jobId)}`, exact: true });

// A job's card on Reviews: the largest box around its title that has no other heading.
const card = (page, jobId) => page.getByRole("heading", { name: titleOf(jobId), exact: true }).locator('xpath=ancestor::div[count(.//*[@role="heading"])=1][last()]');

// Waits for the short message, which VoiceOver says as well.
async function toast(page, text) {
  const shows = page.getByRole("alert").filter({ hasText: text });
  await shows.first().waitFor({ timeout: 10000 });
  assert.equal((await shows.first().innerText()).trim(), text);
  assert.equal(await page.evaluate(() => globalThis.__app.said().at(-1)), text, "what VoiceOver was told last");
}

const groupTitles = [copy.reviews.waitingTitle, live.sentTitle, copy.reviews.publishedTitle, live.closedTitle, live.upcomingTitle];

// The groups on Reviews, in the order shown, each with its jobs' ids.
async function groupsShown(page) {
  const titles = new Map(Object.keys(jobPlan).map((id) => [titleOf(id), id]));
  const groups = [];
  for (const line of await lines(page)) {
    if (groupTitles.includes(line)) groups.push([line, []]);
    else if (titles.has(line) && groups.length) groups[groups.length - 1][1].push(titles.get(line));
  }
  return groups;
}

// -------------------------------------------------------- moving around

// The first screen of the Account tab, from any page with the tabs. A tab not
// shown opens at the page it was left on; pressed while shown, it goes back to
// its first screen. So it is pressed twice.
async function openAccount(page) {
  const tab = appTab(page, copy.nav.account);
  await tab.click();
  await tab.click();
  await back(page).waitFor({ state: "detached" });
}

// One of the three pages that Account's first screen leads to.
async function openPart(page, name) {
  await openAccount(page);
  await accountRow(page, titles[name]).click();
  await isAt(page, "AccountTab", ["Account", name]);
}

// The first page of Checklists, whatever is open there: that tab, and pressed once more if it
// shows another page.
async function goToLists(page) {
  await appTab(page, copy.nav.checklists).click();
  if ((await view(page)).stack.length > 1) await appTab(page, copy.nav.checklists).click();
  await isAt(page, "ChecklistsTab", ["Checklists"]);
}

// The app goes to the background and is back on the screen: the web build's
// AppState follows the page's visibility.
const awayAndBack = (page) =>
  page.evaluate(() => {
    for (const state of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
      document.dispatchEvent(new Event("visibilitychange"));
    }
    delete document.visibilityState;
  });

// The scroll view that a screen is, or has in it, found from the element that React drew for
// it. In the browser: its `props` are the latest it got.
const scrollView = async (screen) =>
  (await scroller(screen)).evaluateHandle((element) => {
    let part = element[Object.keys(element).find((key) => key.startsWith("__reactFiber$"))];
    while (part && !(part.stateNode?.props && part.stateNode.getScrollResponder)) part = part.return;
    if (!part) throw new Error("Nothing can be scrolled on this page.");
    return part.stateNode;
  });

// Tells the page that it has been moved to `y`, or has come to rest there, as a phone would: by
// one of the events of a scroll view, most of which the web build does not know. It stays where
// it is.
const tellScroll = async (screen, event, y) =>
  (await scrollView(screen)).evaluate(({ props }, [name, to]) => props[name]({ nativeEvent: { contentOffset: { x: 0, y: to } } }), [event, y]);

// Pulls the page in front down. The web build knows no such gesture, so this
// calls what a phone would, and waits until the page has been drawn after it, not
// for what comes of it. And whether the page still shows that it is loading.
const pullDown = async (page) =>
  (await scrollView(await inFront(page))).evaluate(({ props }) => {
    if (!props.refreshControl) throw new Error("There is nothing to pull down on this page.");
    props.refreshControl.props.onRefresh();
    return new Promise((drawn) => requestAnimationFrame(() => setTimeout(drawn)));
  });
const isPulled = async (page) => (await scrollView(await inFront(page))).evaluate(({ props }) => props.refreshControl.props.refreshing);

// The web build tells a part how large it is, and once more only when that has changed. A phone
// tells it of every new place as well: this does so for all that is on the page in front.
const tellPlaces = async (page) =>
  (await inFront(page)).evaluate((screen) => {
    for (const part of screen.querySelectorAll("*")) {
      const [own, around] = [part, part.parentElement].map((box) => box.getBoundingClientRect());
      __given(part).onLayout?.({ nativeEvent: { layout: { x: own.left - around.left, y: own.top - around.top, width: own.width, height: own.height } } });
    }
  });

// Logs in from the page in front, which has a button for it.
async function logIn(page, person) {
  await (await inFront(page)).getByRole("button", { name: copy.auth.login, exact: true }).click();
  const form = page.locator(shown("LogIn"));
  await form.getByLabel(copy.auth.email, { exact: true }).fill(person.email);
  await form.getByLabel(copy.auth.password, { exact: true }).fill(PASSWORD);
  await form.getByRole("button", { name: copy.auth.login, exact: true }).click();
  await form.waitFor({ state: "detached" });
}

// From Account, until their name stands there.
async function signIn(page, person) {
  await openAccount(page);
  await logIn(page, person);
  await on(page, "Account").getByRole("heading", { name: person.name, exact: true }).waitFor();
}

// Fills in Create your account, which is open, and gives its button.
async function newAccount(page, name, email) {
  const form = on(page, "CreateAccount");
  const typed = { [copy.auth.name]: name, [copy.auth.email]: email, [copy.auth.password]: PASSWORD, [copy.auth.confirmPassword]: PASSWORD };
  for (const [label, text] of Object.entries(typed)) await form.getByLabel(label, { exact: true }).fill(text);
  // The box itself: the middle of its label is the link to the Terms. A tick
  // from before stays, as what was typed does.
  const agree = form.getByRole("checkbox");
  if ((await agree.getAttribute("aria-checked")) !== "true") await agree.click({ position: { x: 12, y: 12 } });
  return form.getByRole("button", { name: copy.auth.register, exact: true });
}

// Log out asks first.
async function signOut(page) {
  await openAccount(page);
  await accountRow(page, copy.account.signOut).click();
  await dialog(page, texts.account.logOutTitle).getByRole("button", { name: copy.account.signOut, exact: true }).click();
  await accountRow(page, copy.auth.login).waitFor();
}

// The type of project that is chosen on the first page of the request, by its name, if one is.
// The web build does not say which; a phone is told.
const typeChosen = (page) =>
  on(page, "RequestProject").getByRole("radio").evaluateAll(
    (all, types) => all.filter((one) => __given(one).accessibilityState?.checked).map((one) => one.innerText.split("\n")[0]).find((name) => types.includes(name)),
    Object.values(copy.services),
  );

async function openReviews(page) {
  await openPart(page, "Reviews");
  await until(async () => {
    const listed = await lines(page);
    return !listed.includes(live.reviewsLoading) && (listed.includes(copy.reviews.empty) || listed.includes(live.loadFailed) || listed.some((line) => groupTitles.includes(line)));
  }, { what: "Reviews to load" });
}

async function fillReview(page, side, { rating, scores, text }) {
  const areas = side === "homeowner" ? copy.reviews.categories : copy.reviews.clientCategories;
  const star = (group, n) => page.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name: copy.reviews.stars(n), exact: true });
  await star(copy.reviews.overall, rating).click();
  for (const [index, area] of areas.entries()) await star(area, scores[index]).click();
  await page.getByRole("textbox", { name: side === "homeowner" ? copy.reviews.text : live.clientText, exact: true }).fill(text);
  const agree = page.getByRole("checkbox", { name: writeCopy.agree, exact: true });
  // The box itself: the middle of its label is the link to the Terms.
  if ((await agree.getAttribute("aria-checked")) !== "true") await agree.click({ position: { x: 12, y: 12 } });
}

const sendReview = (page) => page.getByRole("button", { name: live.send, exact: true }).click();

// -------------------------------------------------- lists that load again

// What the app writes down when one of the two lists could not be loaded.
const notLoaded = (page, list, options) =>
  page.waitForEvent("console", { predicate: (message) => message.text().startsWith(`Could not load ${list}`), ...options });
// `begin` makes a list load, in vain.
const loadsInVain = (page, list, begin) => Promise.all([notLoaded(page, list), begin()]);

// Until nothing brings the requests any more by itself: the one more that
// follows a failure two seconds later has failed too.
async function leftAtThat(page) {
  for (let more = 0; more < 4; more += 1) {
    if (!(await notLoaded(page, "requests", { timeout: 3000 }).catch(() => null))) return;
  }
  throw new Error("The requests are loaded again and again.");
}

// What was held never arrives.
async function lose(net) {
  net.hold = null;
  for (const handled of net.held.splice(0)) await handled.abort("connectionrefused");
}

// `begin` makes a list load again, which is held for a moment: meanwhile the
// page goes on saying `text`. Then it may come.
async function quietly({ page, net }, kind, text, begin) {
  net.hold = kind;
  try {
    await begin();
    await until(() => net.held.length > 0, { what: "the list to load again" });
    await page.waitForTimeout(300);
    assert.ok(await pageShows(page, text), `it goes on saying "${text}"`);
  } finally {
    net.hold = null;
    await net.letGo();
  }
}

// Counts how often the page asks for each of the two lists from now on.
function countLoads(page) {
  const loads = { requests: 0, reviews: 0 };
  page.on("request", (sent) => {
    const url = new URL(sent.url());
    if (forRequests(sent, url)) loads.requests += 1;
    if (forReviews(sent, url) && bodyOf(sent).includes('"homeownerUid"')) loads.reviews += 1;
  });
  return loads;
}

// The phone's clock goes forward, until the app is loaded again.
const passTime = (page, ms) =>
  page.evaluate((more) => {
    const { now } = Date;
    Date.now = () => now() + more;
  }, ms);

// What the app would wait for `ms` it waits for half a second, until it is
// loaded again.
const hurry = (page, ms) =>
  page.evaluate((long) => {
    const { setTimeout: wait } = window;
    window.setTimeout = (run, time, ...rest) => wait(run, time === long ? 500 : time, ...rest);
  }, ms);

module.exports = {
  accountOf, accountRow, appHolds, appTab, awayAndBack, back, bar, bodyOf, brokenWords, camera, card, close, colorAt, connect, countLoads, day, dialog, filled, fillReview, forProfile,
  forRequests, forReviews, fromStorage, goToLists, grounds, groupsShown, hurry, icons, iconSizes, inFront, inWindows, isAt, isAtTheTop, isPulled, left, leftAtThat, lines, liteRead,
  loadsInVain, logIn, looksLikeABar, lose, mayBreak, measure, newAccount, notLoaded, offset, on, onScreen, openAccount, openPart, openReviews, pageShows, passTime, pullDown, quietly, readsSettled,
  reportButtons, rest, rgb, says, scrollTo, scrollView, searchField, sendReview, shown, showProps, sides, signIn, signOut, standsAlone, standsAt, tellPlaces, tellScroll, toast, toAssistant,
  toAuth, toFirestore, toTop, typeChosen, until, view, withBadge, withTextSize, writeButton,
};
