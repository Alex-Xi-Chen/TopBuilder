// The colours and the type (src/colors.js, src/theme.js): what can be read and
// seen, the sizes and fonts, and that the words of a heading stay whole, and an
// address in a text as long as it can. (That no text loses a line is in
// styles.test.mjs. What the screens make of the colours and of such words, the
// browser check asks: fitsAPhone in app-check/page.cjs.) Nothing here needs the
// emulator; it runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { colors } from "../src/colors.js";
import { copy } from "../src/web/content.js";
import { guides } from "../src/web/guides.js";

// The theme names the font files, which Metro packs into the app; here their
// paths are enough.
globalThis.require = (path) => new URL(path, new URL("../src/", import.meta.url));
const { colors: passedOn, fontFiles, fonts, markSize, pageMargin, type, wholeAddress, wholeWords } = await import("../src/theme.js");

// The contrast of two colours as WCAG 2 works it out, from 1 to 21.
function contrast(...pair) {
  const light = pair.map((color) => {
    const [r, g, b] = color.match(/[0-9a-f]{2}/gi).map((part) => {
      const value = parseInt(part, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });
  return (Math.max(...light) + 0.05) / (Math.min(...light) + 0.05);
}

// What of `pairs`, each [the ground, what stands on it], has less than `least`.
const tooPale = (least, pairs) =>
  pairs.flatMap(([on, names]) => names.filter((name) => !(contrast(colors[name], colors[on]) >= least)).map((name) => `${name} on ${on}: ${contrast(colors[name], colors[on]).toFixed(2)}`));

test("every text can be read on what it stands on", () => {
  assert.equal(contrast("#000000", "#ffffff"), 21);
  const texts = ["ink", "ink2", "ink3", "link", "danger", "ok"];
  assert.deepEqual(
    tooPale(4.5, [
      ["paper", texts],
      ["sheet", texts], // the pale ground, and a row while it is pressed
      ["brand", ["ink"]], // the main button,
      ["brandDeep", ["ink"]], // and while it is pressed
      ["sheet2", ["ink", "danger", "ink3"]], // the second button, and any button that cannot be pressed now
      ["brandWash", ["ink"]], // notices
      ["okWash", ["ink"]],
      ["ink", ["paper"]], // the short message
    ]),
    [],
  );
});

// The line around a field, and around the circle that waits for a tick. (The tick itself is as
// dark on its orange as the words of the main button, above.) A bar is not here: neither its
// orange nor what it lies on stands out from white so far, and they need not, as the words that
// say the same stand beside every bar. Of the stars nothing but the orange tells how many there
// are: so they have a dark line around them.
test("marks can be seen", () => {
  assert.deepEqual(tooPale(3, [["paper", ["field"]], ["sheet", ["field"]]]), []);
});

test("the theme has the design's sizes and fonts", () => {
  assert.equal(passedOn, colors);
  const looks = ({ fontSize, fontWeight = "normal", fontFamily }) => [fontSize, fontFamily || `the phone's own, ${fontWeight}`];
  assert.deepEqual(Object.fromEntries(["pageTitle", "heading", "row", "body", "second", "small"].map((name) => [name, looks(type[name])])), {
    pageTitle: [28, "Archivo-Bold"],
    heading: [20, "the phone's own, 600"],
    row: [17, "the phone's own, normal"],
    body: [17, "the phone's own, normal"],
    second: [15, "the phone's own, normal"],
    small: [13, "the phone's own, normal"],
  });
  // Archivo's weights are files of their own: asked for a bolder one of a family,
  // iOS would find none.
  for (const [name, style] of Object.entries(type)) assert.ok(!(style.fontFamily && style.fontWeight), name);
  for (const family of Object.values(fonts)) assert.ok(fs.existsSync(fontFiles[family]), family);
});

test("a page begins where iOS begins the large title above it", () => {
  assert.deepEqual([320, 375, 413, 413.9].map(pageMargin), [16, 16, 16, 16]);
  assert.deepEqual([414, 440, 820, 1180].map(pageMargin), [20, 20, 20, 20]);
});

test("a mark beside a row's words grows with them, as far as there is room", () => {
  assert.deepEqual([0.823, 1, 1.353, 1.6, 1.786, 3.571].map((scale) => Number(markSize(18, scale).toFixed(1))), [14.8, 18, 24.4, 28.8, 28.8, 28.8]);
});

// The letters of Archivo Bold, the widest font of the headings, in thousandths of
// its size (its file's advance widths); other signs count as wide ones.
const letters = {
  a: 656, b: 667, c: 648, d: 667, e: 660, f: 381, g: 667, h: 659, i: 282, j: 280, k: 631, l: 282, m: 999, n: 659, o: 676, p: 667, q: 667, r: 415, s: 612, t: 401, u: 659, v: 603, w: 897, x: 638, y: 603, z: 572,
  A: 806, B: 798, C: 820, D: 819, E: 757, F: 693, G: 888, H: 847, I: 328, J: 652, K: 812, L: 652, M: 980, N: 847, O: 884, P: 754, Q: 884, R: 811, S: 753, T: 722, U: 836, V: 775, W: 1061, X: 798, Y: 780, Z: 734,
  ".": 318, ",": 318, ":": 333, "'": 254, "’": 285,
};

test("a heading grows with the phone's text size as long as its words stay whole", () => {
  const headings = [...guides.flatMap(({ title, sections }) => [title, ...sections.map(([heading]) => heading)]), ...copy.how.steps.map(({ title }) => title), copy.home.title, copy.home.prosTitle];
  const width = (word) => [...word].reduce((sum, letter) => sum + (letters[letter] ?? 700), 0) / 1000;
  const size = type.pageTitle.fontSize;
  for (const room of [240, 280, 335]) {
    for (const heading of headings) {
      const longest = Math.max(...heading.split(/[\s-]+/).map(width));
      const most = wholeWords(heading, size, room);
      assert.ok(longest * size * most <= room, `${heading}, in ${room} points`);
      // And not much smaller than need be.
      assert.ok(most > 0.85 * (room / (longest * size)), `${heading}, in ${room} points: ${most}`);
    }
  }
  assert.ok(wholeWords("Kitchen guides", size, 335) > 2.143); // at the second of the accessibility sizes nothing holds it back
  assert.equal(wholeWords("Donaudampfschifffahrtsgesellschaft", size, 335), 1); // never smaller than it is without them
  // A word that may break at a place, which a sign without a width marks, is two.
  assert.equal(wholeWords("Donaudampfschiff\u200Bfahrtsgesellschaft", size, 335), wholeWords("Donaudampfschiff fahrtsgesellschaft", size, 335));
});

test("an address stays whole where a line has room for it, and breaks after its @ and its dots where none has", () => {
  const text = "Write to anna.tester@example.test. We answer.";
  const broken = "Write to anna.\u200Btester@\u200Bexample.\u200Btest. We answer.";
  // In letters of 15 points it takes 191 at most. (In a card of an iPhone SE a line has 311.)
  assert.deepEqual([[15, 311], [15, 180], [30, 311], [30, 420]].map(([size, room]) => wholeAddress(text, size, room)), [text, broken, broken, text]);
  // It goes by the longest word, and nothing but an address has such places.
  assert.equal(wholeAddress("Our responsibilities", 60, 200), "Our responsibilities");
});
