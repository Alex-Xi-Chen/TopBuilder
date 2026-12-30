// The bars at the top of the pages: the theme of the navigation, the large
// titles that shrink into the bar, and the sheet's "Close". On a phone the
// system draws the bars; in the web build, which the checks use, the library
// draws its own.
import { Platform, Pressable, StyleSheet } from "react-native";
import { HeaderBackButton } from "@react-navigation/elements";
import { DefaultTheme, StackActions } from "@react-navigation/native";
import { texts } from "../app-copy";
import { colors, fonts, type } from "../theme";
import { Text } from "../ui";
import { open } from "./open";

const web = Platform.OS === "web";

// Small titles and the bars' buttons are in the phone's own font, as in its own
// apps; large titles (`heavy`) in the brand's.
export const theme = {
  dark: false,
  colors: { primary: colors.ink, background: colors.paper, card: colors.paper, text: colors.ink, border: colors.line, notification: colors.brand },
  fonts: { ...DefaultTheme.fonts, heavy: { fontFamily: fonts.display, fontWeight: "normal" } },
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

// What a page stands on: white, or the pale `colors.sheet` under white groups.
// Its bar gets the same colour, always, so the two are given here in one.
export const ground = (color) => ({ contentStyle: { backgroundColor: color }, headerStyle: { backgroundColor: color } });

// The title begins large above the page and shrinks into the bar as the page is
// scrolled. The page has to begin with its ScrollView for that. Behind the small
// title lies the page's colour, or the words of the page can be read through it.
// Nothing lies behind the large one: with a colour there it is not to be seen
// from iOS 26 on.
export const largeTitle = (color = theme.colors.card) => ({
  headerLargeTitleEnabled: true,
  headerLargeStyle: { backgroundColor: "transparent" },
  ...ground(color),
});

// "Close" on every page of the sheet: iOS's own button on an iPhone or iPad,
// where a button that is not its own can hang the app with VoiceOver on. Its
// options never change while the sheet is open, or a press could be lost.
const closeItems = [{ type: "button", label: texts.sheet.close, onPress: () => open.close() }];
export const close =
  Platform.OS === "ios"
    ? { unstable_headerRightItems: () => closeItems }
    : {
        headerRight: () => (
          <Pressable onPress={() => open.close()} accessibilityRole="button" testID="close" style={styles.close}>
            <Text style={styles.closeText}>{texts.sheet.close}</Text>
          </Pressable>
        ),
      };

const styles = StyleSheet.create({
  close: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", marginRight: 16 },
  closeText: { ...type.row, fontWeight: "600" },
});
