// The app's look: the colours (colors.js), and its type. Titles are in Archivo,
// the brand's font; everything else is in the phone's own, at the sizes that
// iPhone apps have, and grows with the phone's text size.
import { colors } from "./colors.js";
import { addressToShow } from "./format.js";

export { colors };

// Corners: of a tick's box, of buttons and fields, and of groups of rows, cards and
// pictures.
export const radius = { sm: 6, md: 12, lg: 14 };

// What a page leaves free at its sides, in a window `width` points wide: just what iOS
// leaves beside a large title, so that the page's lines begin where its title does
// (seen on iPhones 375, 402 and 440 points wide and on an iPad).
export const pageMargin = (width) => (width < 414 ? 16 : 20);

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

// A sliver of room beneath every text (Text in ui.js), on top of what its style has
// there. Without it an iPhone with a 3x screen can lose a text's last line. React Native
// makes a text's box just as high as its lines, in whole pixels, and Yoga, which lays out
// the page, reckons with 32-bit numbers, which cannot hold a third of a point: on a long
// page, or for a long text, the box comes out too low now and then, by a ten thousandth
// of a point or by a whole pixel, and iOS leaves out the line that does not fit. A box
// that is no whole number of pixels high Yoga makes a pixel higher instead
// (test/styles.test.mjs works it out). An icon is a text of one line and gets the same,
// though no phone was seen to lose one.
export const roomBeneath = ({ padding = 0, paddingVertical = padding, paddingBottom = paddingVertical } = {}) => ({ paddingBottom: paddingBottom + 0.01 });
// The style of a text, a list of styles or none, with that room.
export const withRoom = (style) => [style, roomBeneath(Object.assign({}, ...[style].flat(Infinity)))];

const body = { fontSize: 17, lineHeight: 25, color: colors.ink };
const row = { ...body, lineHeight: 22 };
const pageTitle = { fontFamily: fonts.bold, fontSize: 28, lineHeight: 33, letterSpacing: -0.3, color: colors.ink };
const heading = { fontSize: 20, fontWeight: "600", lineHeight: 25, color: colors.ink };

export const type = {
  pageTitle, // of a guide, a contractor, a form's last page
  heading,
  row,
  body,
  second: { fontSize: 15, lineHeight: 20, color: colors.ink3 }, // a row's second line
  small: { fontSize: 13, lineHeight: 18, color: colors.ink3 }, // small print
  label: { fontSize: 15, fontWeight: "600", lineHeight: 20, color: colors.ink }, // over a field
  // As today's screens call them, until each is rebuilt.
  display: pageTitle,
  h1: pageTitle,
  h2: heading,
  h3: { ...row, fontWeight: "600" },
  lead: { ...body, color: colors.ink2 },
};

// The phone's text size (useTextSize in text-size.js), beyond which a few
// layouts change for the accessibility text sizes: iOS's largest standard
// size is 1.353 and its first accessibility size 1.786; Android's sizes go up
// to 1.3, and since Android 14 on from 1.5 to 2. A row of label, bar and
// score, or a bar fixed at the foot of a screen, cannot hold such text.
export const LARGE_TEXT_SCALE = 1.4;

// The size of a mark beside words, such as a row's chevron: an icon does not grow with
// them by itself. Beyond that it would take the room that they need more.
export const markSize = (size, fontScale) => size * Math.min(fontScale, 1.6);

// How wide letters are at most, in parts of the font's size: those of Archivo Bold,
// as the phone's own font is narrower. Any other sign counts as a small letter.
const WIDTHS = [
  [/[mwMW]/, 1.03],
  [/[A-HJ-Z&]/, 0.87],
  [/[frt()]/, 0.42],
  [/[iIjl.,:;'’!|]/, 0.33],
];
const widthOf = (word) => [...word].reduce((sum, letter) => sum + (WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? 0.68), 0);

// How many points the longest word of a text takes at most. (A word that may break at some
// place has the sign U+200B there, which has no width.)
export const longestWord = (text, fontSize) => fontSize * Math.max(...text.split(/[\s\u200B-]+/).map(widthOf));

// How far a heading may grow with the phone's text size (its
// maxFontSizeMultiplier): until its longest word takes the whole line of `room`
// points. Beyond that a phone breaks the word in the middle, without a hyphen.
export const wholeWords = (text, fontSize, room) => Math.max(1, room / longestWord(text, fontSize));

// A text with an address in it, as it is drawn: in the phone's own font, in letters that are
// `fontSize` points large on that phone, on a line of `room` points. An address goes to the next
// line as a whole, as every word does. Only where it is longer than a line may it break, after
// its "@" and its dots: then this has signs there that are for the eye alone (addressToShow),
// and the text itself is what is spoken. (The letters of the phone's font are at most 0.87 times
// as wide as those that longestWord knows.)
export const wholeAddress = (text, fontSize, room) => (longestWord(text, 0.87 * fontSize) > room ? addressToShow(text) : text);
