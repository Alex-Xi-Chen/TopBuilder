// The bars at the top of the pages: the theme of the navigation, the large
// titles that shrink into the bar, and the sheet's "Close". On a phone the
// system draws the bars; in the web build, which the checks use, the library
// draws its own.
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { HeaderBackButton } from "@react-navigation/elements";
import { DefaultTheme, StackActions } from "@react-navigation/native";
import { colors, fonts, type } from "../theme";
import { open } from "./open";
import { trial } from "./trial";

const web = Platform.OS === "web";

// Small titles and the bars' buttons are in the phone's own font, as in its own
// apps; large titles (`heavy`) in the brand's.
export const theme = {
  dark: false,
  colors: { primary: colors.ink, background: colors.paper, card: colors.paper, text: colors.ink, border: colors.line, notification: colors.brand },
  fonts: { ...DefaultTheme.fonts, heavy: { fontFamily: fonts.display, fontWeight: "normal" } },
};

// iOS 26 brought bars of glass, and a page that stays where it is under a sheet.
export const glass = Platform.OS === "ios" && parseInt(Platform.Version, 10) >= 26;

// The second trial, on the pages with a large title only: iOS's "edge", with
// nothing behind the large title and the page's colour behind the small one;
// the "chrome" blur that the app has below iOS 26, on every system; and a "strip"
// in the page's colour that navigator.js draws over iOS's harder edge.
export const seeThrough = false;
export const strip = glass && trial.bars === "strip";
const edge = { headerTransparent: undefined, headerBlurEffect: undefined, headerStyle: { backgroundColor: colors.paper }, headerLargeStyle: { backgroundColor: "transparent" } };
const looks = {
  edge,
  // The third trial: over a dark part of a page the clock turned white by itself
  // on iOS 26.5, and could not be seen on that bar. Here iOS's harder edge lies
  // under it ("crisp"), or navigator.js says that the clock is dark ("ink").
  crisp: { ...edge, ...(glass && { scrollEdgeEffects: { top: "hard" } }) },
  ink: edge,
  chrome: { headerTransparent: true, headerBlurEffect: "systemChromeMaterial", headerLargeStyle: { backgroundColor: "transparent" } },
  strip: glass ? { scrollEdgeEffects: { top: "hard" } } : null,
};

// What every stack's bar has. The web build's back link is the library's own,
// but it closes the page it stands on: the library's closes one page for each
// press, and two presses in the same moment would close two. (A phone's own
// back button does not.)
export const bar = ({ navigation, route }) => ({
  headerBackButtonDisplayMode: "minimal",
  ...(web && {
    headerLeft: (props) => {
      const { key, routes } = navigation.getState();
      if (routes[0].key === route.key) return null; // in the sheet, a link to the tabs would show here
      return <HeaderBackButton {...props} onPress={() => navigation.dispatch({ ...StackActions.pop(), source: route.key, target: key })} />;
    },
  }),
});

// The title begins large above the page and shrinks into the bar as the page is
// scrolled. The page has to begin with its ScrollView for that. From iOS 26 on
// the bar may have no background of its own, or the title is not to be seen;
// before that the text of the page shows through the small title without these.
export const largeTitle = {
  headerLargeTitleEnabled: true,
  ...(Platform.OS === "ios" &&
    !glass && {
      headerTransparent: true,
      headerBlurEffect: "systemChromeMaterial",
      headerLargeStyle: { backgroundColor: "transparent" },
    }),
  ...looks[trial.bars],
};

// "Close" on every page of the sheet: iOS's own button on an iPhone or iPad,
// where a button that is not its own can hang the app with VoiceOver on. Its
// options never change while the sheet is open, or a press could be lost.
const closeItems = [{ type: "button", label: "Close", onPress: () => open.close() }];
export const close =
  Platform.OS === "ios"
    ? { unstable_headerRightItems: () => closeItems }
    : {
        headerRight: () => (
          <Pressable onPress={() => open.close()} accessibilityRole="button" testID="close" style={styles.close}>
            <Text style={type.label}>Close</Text>
          </Pressable>
        ),
      };

const styles = StyleSheet.create({
  close: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", marginRight: 16 },
});
