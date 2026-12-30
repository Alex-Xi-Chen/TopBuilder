// The app's look: the colours (colors.js), and its type. Titles are in Archivo,
// the brand's font; everything else is in the phone's own, at the sizes that
// iPhone apps have, and grows with the phone's text size.
import { colors } from "./colors.js";

export { colors };

// Corners: of a tick's box, of buttons and fields, and of groups of rows, cards and
// pictures.
export const radius = { sm: 6, md: 12, lg: 14 };

export const space = { page: 20, gap: 16 };

// Archivo, as on the web, in the weights the app needs. Each file is a separate
// family because iOS cannot pick weights out of one variable font. So a style with
// one of them has no fontWeight; one without a fontFamily is in the phone's font.
export const fontFiles = {
  "Archivo-Bold": require("../assets/fonts/Archivo-Bold.ttf"),
  "Archivo-Display": require("../assets/fonts/Archivo-Display.ttf"),
};

export const fonts = {
  bold: "Archivo-Bold",
  display: "Archivo-Display",
};

// Every line height in the app goes through here. It takes a hundredth of a point
// off, or an iPhone with a 3x screen can lose the last line of a text: React Native
// rounds where a text begins and ends to whole pixels, in 32-bit numbers, and one
// that lies over point 2048 of a long page, say, can get a frame 0.0001 too low.
// Lines of whole points fill the frame and then do not fit. These leave it some
// room, and it stays as tall as it was (test/styles.test.mjs works it out).
export const leading = (points) => points - 0.01;

const body = { fontSize: 17, lineHeight: leading(25), color: colors.ink };
const row = { ...body, lineHeight: leading(22) };
const pageTitle = { fontFamily: fonts.bold, fontSize: 28, lineHeight: leading(33), letterSpacing: -0.3, color: colors.ink };
const heading = { fontSize: 20, fontWeight: "600", lineHeight: leading(25), color: colors.ink };

export const type = {
  pageTitle, // of a guide, a contractor, a form's last page
  heading,
  row,
  body,
  second: { fontSize: 15, lineHeight: leading(20), color: colors.ink3 }, // a row's second line
  small: { fontSize: 13, lineHeight: leading(18), color: colors.ink3 }, // small print
  label: { fontSize: 15, fontWeight: "600", lineHeight: leading(20), color: colors.ink }, // over a field
  // As today's screens call them, until each is rebuilt.
  display: pageTitle,
  h1: pageTitle,
  h2: heading,
  h3: { ...row, fontWeight: "600" },
  lead: { ...body, color: colors.ink2 },
};

// The phone's text size, as React Native gives it (useWindowDimensions()
// .fontScale, by which it multiplies every text's size), beyond which a few
// layouts change for the accessibility text sizes: iOS's largest standard
// size is 1.353 and its first accessibility size 1.786; Android's sizes go up
// to 1.3, and since Android 14 on from 1.5 to 2. A row of label, bar and
// score, or a bar fixed at the foot of a screen, cannot hold such text.
export const LARGE_TEXT_SCALE = 1.4;

// How wide letters are at most, in parts of the font's size: those of Archivo Bold,
// as the phone's own font is narrower. Any other sign counts as a small letter.
const WIDTHS = [
  [/[mwMW]/, 1.03],
  [/[A-HJ-Z&]/, 0.87],
  [/[frt()]/, 0.42],
  [/[iIjl.,:;'’!|]/, 0.33],
];
const widthOf = (word) => [...word].reduce((sum, letter) => sum + (WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? 0.68), 0);

// How far a heading may grow with the phone's text size (its
// maxFontSizeMultiplier): until its longest word takes the whole line of `room`
// points. Beyond that a phone breaks the word in the middle, without a hyphen.
export function wholeWords(text, fontSize, room) {
  const longest = Math.max(...text.split(/[\s-]+/).map(widthOf));
  return Math.max(1, room / (longest * fontSize));
}
