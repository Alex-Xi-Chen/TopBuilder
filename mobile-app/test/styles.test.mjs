// What the app's styles may not use. The browser check cannot find it, because
// the web build has what a phone no longer has, and rounds nothing as a phone does.
// Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const app = new URL("../", import.meta.url);
const files = ["App.js", ...fs.readdirSync(new URL("src/", app), { recursive: true }).filter((file) => file.endsWith(".js")).map((file) => `src/${file}`)];
const using = (words) => files.filter((file) => words.test(fs.readFileSync(new URL(file, app), "utf8")));

// The theme names the font files, which Metro packs into the app; here their
// paths are enough.
globalThis.require = (path) => path;
const { leading } = await import("../src/theme.js");

// React Native 0.86 has dropped it, so that on a phone `...StyleSheet.absoluteFillObject`
// adds nothing, without an error: what should lie over a page stands in the middle of it.
test("no style is made of absoluteFillObject: absoluteFill has taken its place", () => {
  assert.ok(files.includes("src/screens/tour.js"));
  assert.deepEqual(using(/absoluteFillObject/), []);
});

// How tall the frame of a text becomes on an iPhone whose lines need `lines` points,
// with its top at `top`: React Native rounds what it measured up to whole pixels
// (RCTTextLayoutManager.mm), and then the places of top and bottom, each to a 32-bit
// number (yoga's PixelGrid.cpp). A 3x screen's thirds of a point do not fit into
// such a number, and what is lost changes at each power of two, so a text that lies
// over one can get a frame that is too low. iOS then leaves out the last line. (Seen
// on iPhones 17 from 0.00012 on; 0.00006 was still enough room.)
function frame(top, lines, pixels) {
  const place = (value) => Math.fround(Math.round(value * pixels) / pixels);
  return Math.fround(place(top + Math.ceil(lines * pixels) / pixels) - place(top));
}

// Where a text of up to 60 lines, each `height` points, finds no room for all of them.
const lost = (height) =>
  [2, 3].flatMap((pixels) =>
    [256, 512, 1024, 2048, 4096, 8192, 16384].flatMap((power) =>
      Array.from({ length: 60 * pixels }, (_, at) => [1 + Math.floor(at / pixels), power - 12 + (at % pixels) / pixels])
        .filter(([lines, top]) => frame(top, lines * height, pixels) < lines * height)
        .map(([lines, top]) => `${lines} lines from ${top.toFixed(2)} at ${pixels}x`),
    ),
  );

test("a text has room for all its lines, wherever it lies on a long page", () => {
  // The checklist's row "Hold back the final payment until the list is complete", which
  // on iPhones 17 ended after "is com".
  assert.equal(frame(2020 + 1 / 3, 2 * 25, 3), 50 - 2 ** -13);
  assert.equal(frame(2020 + 1 / 3, 2 * leading(25), 3), 50 - 2 ** -13);
  for (let height = 14; height <= 46; height += 1) {
    assert.notDeepEqual(lost(height), [], `lines of ${height}`);
    assert.deepEqual(lost(leading(height)), [], `lines of ${height}, led`);
  }
});

// An icon is a sign of a font, and would be read out with the words of the row or
// button it stands in. The part Icon hides it from VoiceOver and TalkBack.
test("icons are drawn by the part Icon and by nothing else", () => {
  assert.deepEqual(using(/vector-icons/), ["src/ui.js"]);
  assert.deepEqual(fs.readFileSync(new URL("src/ui.js", app), "utf8").match(/<Ionicons[^>]*>/g), ["<Ionicons aria-hidden accessible={false} {...props} />"]);
});

test("every line height goes through leading()", () => {
  assert.deepEqual(using(/lineHeight:(?! leading\()/), []);
  assert.ok(using(/lineHeight: leading\(/).length > 5);
});
