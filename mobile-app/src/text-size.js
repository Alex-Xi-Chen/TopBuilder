// How large the person has text on the phone: every Text is that many times its own size, 1
// on a phone as it comes. React Native sees to the texts. Whatever has to follow them asks
// for it here, such as the size of an icon beside words, or whether tiles still stand two and
// two.
//
// The web build, in which the app is checked, has no such size, and no text of it grows. So a
// test build can be given one: __app.textSize(2), and __app.textSize(null) takes it back. Then
// its texts grow as a phone lets them (useGrown, for Text in ui.js). What stands in a field, and
// the words in the bars, do not.
import { StyleSheet, useWindowDimensions } from "react-native";
import { createStore } from "./stores/store";
import { useStore } from "./stores/use-store";
import { emulatorHost } from "./test-build";

const given = createStore(null);
if (emulatorHost) globalThis.__app = { ...globalThis.__app, textSize: given.set };

export function useTextSize() {
  const { fontScale } = useWindowDimensions();
  return useStore(given) ?? fontScale;
}

// The style of a text, as large as a test build was told to have it, but no larger than
// `most`, the text's maxFontSizeMultiplier. Without that, and in the app itself, it is the
// style as it was: a phone multiplies by itself.
export const useGrown = !emulatorHost ? (style) => style : (style, most) => {
  const size = useStore(given);
  if (size === null) return style;
  const times = Math.min(size, most || Infinity);
  const { fontSize, lineHeight } = StyleSheet.flatten(style) || {};
  return [style, fontSize && { fontSize: fontSize * times }, lineHeight && { lineHeight: lineHeight * times }];
};
