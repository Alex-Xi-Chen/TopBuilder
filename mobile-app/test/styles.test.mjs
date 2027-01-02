// What the app's styles may not use. The browser check cannot find it, because
// the web build has what a phone no longer has, and rounds nothing as a phone does.
// Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const app = new URL("../", import.meta.url);
const files = ["App.js", ...fs.readdirSync(new URL("src/", app), { recursive: true }).filter((file) => file.endsWith(".js")).map((file) => `src/${file}`)];
const read = (file) => fs.readFileSync(new URL(file, app), "utf8");
const using = (words) => files.filter((file) => words.test(read(file)));
const parts = read("src/ui.js");

// The theme names the font files, which Metro packs into the app; here their
// paths are enough.
globalThis.require = (path) => path;
const { roomBeneath, withRoom } = await import("../src/theme.js");

// React Native 0.86 has dropped it, so that on a phone `...StyleSheet.absoluteFillObject`
// adds nothing, without an error: what should lie over a page stands in the middle of it.
test("no style is made of absoluteFillObject: absoluteFill has taken its place", () => {
  assert.ok(files.includes("src/screens/tour.js"));
  assert.deepEqual(using(/absoluteFillObject/), []);
});

// How much room an iPhone gives a text whose lines need `lines` points, which begins
// `top` points down its page and has `padding` beneath it. React Native measures the
// lines and rounds that to the next whole pixel (RCTTextLayoutManager.mm). Then Yoga
// puts both edges on whole pixels (PixelGrid.cpp). One that misses its pixel by more
// than a ten thousandth goes to the one above it on the page; only if the height was no
// whole number of pixels does the lower edge go to the one below, and the text gets a
// pixel more. All of it in 32-bit numbers, and no such number holds a third of a point,
// a 3x screen's pixel. So on a long page, or for a long text, the room can be too low,
// by the last digit of such a number or by a whole pixel, and iOS then leaves out the
// last line. (Seen on iPhones 17 from 0.00012 points on; 0.00006 was still enough room.)
const near = (at) => Math.abs(at - Math.round(at)) < 0.0001;
const measured = (lines, pixels) => Math.fround(Math.ceil(lines * pixels) / pixels);
function room(lines, top, pixels, padding) {
  const edge = (place, down) => {
    const at = place * pixels;
    return Math.fround((near(at) ? Math.round(at) : down ? Math.ceil(at) : Math.floor(at)) / pixels);
  };
  const height = Math.fround(measured(lines, pixels) + padding);
  return Math.fround(edge(top + height, !near(height * pixels)) - edge(top, false)) - padding;
}

// The texts that lose a line on pages of texts of 1 to 40 lines, one below the other:
// at every text size of iOS, with every line height of the app, on 2x and 3x screens.
const TEXT_SIZES = [0.823, 0.882, 0.941, 1, 1.118, 1.235, 1.353, 1.786, 2.143, 2.643, 3.143, 3.571];
function lost({ paddingBottom: padding }) {
  const found = [];
  for (const pixels of [2, 3]) {
    for (const size of TEXT_SIZES) {
      for (let lineHeight = 14; lineHeight <= 46; lineHeight += 1) {
        let top = 0;
        for (let count = 0; count < 80; count += 1) {
          const lines = (1 + ((count * 7) % 40)) * lineHeight * size;
          if (room(lines, top, pixels, padding) < lines) found.push(`${lines.toFixed(2)} points from ${top.toFixed(2)} at ${pixels}x`);
          top = Math.fround(top + measured(lines, pixels) + padding + 16);
        }
      }
    }
  }
  return found;
}

test("a text has room for all its lines, wherever it lies, however long and large it is", () => {
  // Both ways were seen on iPhones 17: the checklist's row "Hold back the final payment
  // until the list is complete" ended after "is com", and Home's first paragraph, at an
  // accessibility size and with lines a hundredth of a point lower, after "are free t".
  assert.equal(room(2 * 25, Math.fround(2020.33333), 3, 0), 50 - 2 ** -13);
  assert.equal(room(11 * 24.99 * 2.143, Math.fround(311.33331), 3, 0), 589); // of 589.09
  assert.notDeepEqual(lost({ paddingBottom: 0 }), []);
  assert.deepEqual(lost(roomBeneath()), []);
  // It comes on top of what the text's style has, however that says it.
  const { paddingBottom: sliver } = roomBeneath();
  assert.deepEqual([{ padding: 4 }, { paddingVertical: 4 }, { padding: 8, paddingVertical: 4 }, { paddingVertical: 8, paddingBottom: 4 }].map(roomBeneath), Array(4).fill({ paddingBottom: 4 + sliver }));
});

test("every text has that room", () => {
  // What a phone gets, for a style of any shape: a style, a list of styles with lists in
  // it, or none. What it has beneath already stays, and the rest of it too.
  const got = (style) => Object.assign({}, ...[withRoom(style)].flat(Infinity));
  const { paddingBottom: sliver } = roomBeneath();
  assert.deepEqual([undefined, null, false, {}, [false, undefined, [null]]].map(got), Array(5).fill({ paddingBottom: sliver }));
  assert.deepEqual(got({ color: "red", paddingBottom: 16 }), { color: "red", paddingBottom: 16 + sliver });
  assert.deepEqual(got([{ fontSize: 17, paddingBottom: 1 }, [false, [{ paddingBottom: 16 }]]]), { fontSize: 17, paddingBottom: 16 + sliver });
  assert.deepEqual(using(/import \{[^}]*\bText\b[^}]*\} from "react-native"/), ["src/ui.js"]);
  assert.deepEqual(using(/Animated\.Text/), []);
  assert.deepEqual(parts.match(/<PlainText[^>]*>/g), ['<PlainText lineBreakStrategyIOS="standard" {...rest} style={withRoom(useGrown(style, rest.maxFontSizeMultiplier))} />']);
});

// Its lines grow with the phone's text size and the height does not: sooner or later
// they do not fit any more.
test("no text has a height of its own", () => {
  const texts = /<(?:Text|P|H2|H3|Small|SmallPrint|Heading|PageTitle|WholeWords)\b[^>]*? style=\{([^}]*)\}/g;
  const fixed = files.flatMap((file) => {
    const source = read(file);
    const names = [...source.matchAll(texts)].flatMap(([, style]) => style.match(/(?<=styles\.)\w+/g) ?? []);
    return names.filter((name) => new RegExp(`^  ${name}: \\{[^}]*\\b(height|maxHeight): `, "m").test(source)).map((name) => `${name} in ${file}`);
  });
  assert.deepEqual(fixed, []);
});

// Its lines get lower too: with the smallest text size of iOS they have 0.823 of their
// height, and nothing stops them. A part that is as tall as its words and the room around
// them is then too small to be touched, so every part that is pressed says how tall it is
// at the least. (The browser check asks for 44 points as well, but there text never gets
// smaller.)
test("what is pressed is tall enough with small text too", () => {
  const least = (file, name) => Number(read(file).match(new RegExp(`^  ${name}: \\{[^}]*\\bminHeight: (\\d+)`, "m"))?.[1] ?? 0);
  assert.deepEqual(Object.fromEntries(["button", "buttonSmall", "linkAlone", "row"].map((name) => [name, least("src/ui.js", name)])), { button: 50, buttonSmall: 44, linkAlone: 44, row: 52 });
  assert.deepEqual(Object.fromEntries(["input", "tick", "tickRow"].map((name) => [name, least("src/fields.js", name)])), { input: 50, tick: 44, tickRow: 52 });
  assert.deepEqual([least("src/screens/home.js", "match"), least("src/screens/tour.js", "card")], [64, 52], "the orange block, and the way into the tour");
  assert.deepEqual(["field", "suggestion"].map((name) => least("src/screens/ask.js", name)), [44, 44]);
});

// Ask's field and the button to send stand in one capsule. Its edge is that of a field, in its
// width and its colour, and the field in it has none of its own.
test("the capsule around Ask's field has the edge of a form's fields", () => {
  const edge = (file, name) => read(file).match(new RegExp(`^  ${name}: \\{[^}]*`, "m"))[0].match(/\bborder\w*(?:Width|Color): [\w.]+/g);
  assert.deepEqual(edge("src/fields.js", "input"), ["borderWidth: 1", "borderColor: colors.field"]);
  assert.deepEqual(edge("src/screens/ask.js", "capsule"), edge("src/fields.js", "input"));
  assert.equal(edge("src/screens/ask.js", "field"), null);
});

// How far a page's words stand from its sides goes by the width of the phone (usePageMargin in
// src/ui.js). With a number of its own, a page or a part that reaches from side to side is
// right on one width and wrong on the others.
test("no page has a margin of its own", () => {
  const isOurs = (file) => !file.startsWith("src/web/"); // the website's own
  // Out to the sides: by the page's margin, or by what is worked out (a star's room to be touched).
  assert.deepEqual(using(/\bmargin(Horizontal|Left|Right|Start|End)?: -(?!margin\b|\()/).filter(isOurs), []);
  // In from them: the styles of what a page holds, and of what is as wide as that.
  const inset = /\bpadding(Horizontal|Left|Right|Start|End)?: \d/;
  const fixed = files.filter(isOurs).flatMap((file) => {
    const source = read(file);
    const given = [...source.matchAll(/\bcontent(?:Container)?Style=\{(.*)\}/g)].map(([, style]) => style);
    const names = given.flatMap((style) => style.match(/(?<=styles\.)\w+/g) ?? []);
    const styles = [...source.matchAll(/^  (\w+): \{([^}]*)\}/gm)].filter(([, name, style]) => names.includes(name) || /maxWidth: (760|PAGE_WIDTH)/.test(style));
    return [...given.map((style) => ["a page's own", style]), ...styles.map(([, name, style]) => [name, style])].filter(([, style]) => inset.test(style)).map(([name]) => `${name} in ${file}`);
  });
  assert.deepEqual(fixed, []);
});

// The web build has no text size of its own. The browser check gives it one, and sees only
// what asks for it there: what asks the window by itself stays as it is for the check, whatever
// becomes of it on a phone. (`fontScale` may be the name of what useTextSize gives.)
test("the phone's text size is asked for in one place", () => {
  const read = /\.fontScale\b|[{,]\s*fontScale\s*[}:=,]|["'`]fontScale\b|getFontScale/; // off something, out of it, by its name
  const ways = [
    "const { width, fontScale } = useWindowDimensions();",
    "const {\n  fontScale: size,\n} = Dimensions.get(\"window\");",
    "const screen = useWindowDimensions();\n  return screen.width > 300 ? screen.fontScale : 1;",
    "useWindowDimensions()?.fontScale",
    "Dimensions.addEventListener(\"change\", ({ window: { fontScale } }) => fontScale);",
    "PixelRatio.getFontScale()",
  ];
  assert.deepEqual(ways.filter((way) => !read.test(way)), []);
  assert.deepEqual(using(read), ["src/text-size.js"]);
});

// An icon is a sign of a font, and would be read out with the words of the row or
// button it stands in. The part Icon hides it from VoiceOver and TalkBack, keeps its size
// within a text too, and gives it the room a text has.
test("icons are drawn by the part Icon and by nothing else", () => {
  assert.deepEqual(using(/vector-icons/), ["src/ui.js"]);
  assert.deepEqual(parts.match(/<Ionicons[^>]*>/g), ["<Ionicons aria-hidden accessible={false} maxFontSizeMultiplier={1} {...rest} style={withRoom(style)} />"]);
});

// A font the app does not load is another font everywhere, in a browser one with
// serifs, and nobody is told. (The page of the 3D tour brings its own.)
test("Archivo is named in the theme and nowhere else", () => {
  assert.deepEqual(using(/Archivo-/), ["src/theme.js"]);
});
