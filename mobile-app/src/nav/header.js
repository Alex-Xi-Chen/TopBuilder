// The bars at the top of the pages: the theme of the navigation, the large
// titles that shrink into the bar, the title of a page that moves into it, the
// search field in it, and the sheet's "Close". On a phone the system draws the
// bars; in the web build, which the checks use, the library draws its own.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet } from "react-native";
import { HeaderBackButton } from "@react-navigation/elements";
import { DefaultTheme, StackActions, useNavigation, useRoute } from "@react-navigation/native";
import { texts } from "../app-copy";
import { colors, fonts, type } from "../theme";
import { Text, watchPlace } from "../ui";
import { open } from "./open";

const web = Platform.OS === "web";

// Small titles and the bars' buttons are in the phone's own font, as in its own
// apps; large titles (`heavy`) in the brand's.
export const theme = {
  dark: false,
  colors: { primary: colors.ink, background: colors.paper, card: colors.paper, text: colors.ink, border: colors.line, notification: colors.brand },
  fonts: { ...DefaultTheme.fonts, heavy: { fontFamily: fonts.display, fontWeight: "normal" } },
};

// The pages whose own title moves into the bar (useTitleOnceGone), by their routes' keys.
const named = new Map();

// What every stack's bar has. The way back shows no words, and VoiceOver says the title
// of the page it leads to: iOS takes that from the bar there, which may be empty, so for a
// page that has its title itself it is given here.
//
// The web build's back link is the library's own, but it closes the page it stands on: the
// library's closes one page for each press, and two presses in the same moment would close
// two. (A phone's own back button does not.)
export const bar = ({ navigation, route }) => {
  const { key, routes } = navigation.getState();
  const before = routes[routes.findIndex((one) => one.key === route.key) - 1];
  return {
    headerBackButtonDisplayMode: "minimal",
    ...(named.has(before?.key) && { headerBackTitle: named.get(before.key) }),
    ...(web && {
      headerLeft: (props) => {
        if (routes[0].key === route.key) return null; // in the sheet, a link to the tabs would show here
        return <HeaderBackButton {...props} onPress={() => navigation.dispatch({ ...StackActions.pop(), source: route.key, target: key })} />;
      },
    }),
  };
};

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

// For a page that begins with a title of its own, such as a guide's. Its bar is empty as
// long as that title can be read below it, and shows it once the last line has gone up
// behind the bar: on a page too short for that, never. Gives the `onLayout` of what goes:
// the title, or the part of the page that holds it, which has to stand in the page itself
// (Screen) and in nothing else there.
export function useTitleOnceGone(title) {
  const navigation = useNavigation();
  const { key } = useRoute();
  const at = useRef({ place: 0, end: Infinity }).current;
  const [gone, setGone] = useState(false);
  const look = useCallback((news) => {
    Object.assign(at, news);
    setGone(at.place >= at.end);
  }, [at]);
  useEffect(() => watchPlace(key, (place) => look({ place })), [key, look]);
  useEffect(() => {
    named.set(key, title);
    return () => void named.delete(key);
  }, [key, title]);
  useLayoutEffect(() => navigation.setOptions({ headerTitle: gone ? title : "" }), [navigation, gone, title]);
  return useCallback(({ nativeEvent: { layout } }) => look({ end: layout.y + layout.height }), [look]);
}

// The search field in a page's bar, below its title and always in sight. It keeps its text
// by itself and tells `onChange(text)` of each change. `ref` gets its functions:
// cancelSearch() empties and closes it, and tells; clearText() would tell nobody. The
// Search key closes the keyboard: iOS leaves that to the app. `onOpen(true)` is called once
// somebody has pressed the field, when iOS takes the title out of the bar, and
// `onOpen(false)` after Cancel, when it puts it back. That iOS corrects what is typed
// cannot be switched off here.
export const searchOptions = ({ placeholder, onChange, onOpen = () => {}, ref }) => ({
  ref,
  placeholder,
  placement: "stacked", // or from iOS 26 on it may stand at the foot of the screen
  hideWhenScrolling: false,
  autoCapitalize: "none",
  onFocus: () => onOpen(true),
  onCancelButtonPress: () => onOpen(false),
  onChangeText: ({ nativeEvent }) => onChange(nativeEvent.text),
  onSearchButtonPress: () => ref.current?.blur(),
});

// For a page that shows what its search finds in the place of all else. Gives what is
// `typed`, what empties the field (`clear`), and what goes to the page's Screen (`page`):
// it begins at its top at every letter, and dragging it closes the keyboard. The search
// goes with the page: a link that opens it anew has none.
export function useSearch(placeholder) {
  const navigation = useNavigation();
  const field = useRef(null);
  const scrollRef = useRef(null);
  const [typed, setTyped] = useState("");
  const [searching, setSearching] = useState(false);
  useLayoutEffect(() => {
    navigation.setOptions({ headerSearchBarOptions: searchOptions({ placeholder, onChange: setTyped, onOpen: setSearching, ref: field }) });
  }, [navigation, placeholder]);
  useEffect(() => scrollRef.current?.scrollToTop({ animated: false }), [typed]);
  return { typed, clear: () => field.current?.cancelSearch(), page: { scrollRef, searching, keyboardDismissMode: "on-drag" } };
}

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
