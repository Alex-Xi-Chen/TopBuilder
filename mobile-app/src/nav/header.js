// The bars at the top of the pages: the theme of the navigation, the large
// titles that shrink into the bar, the title of a page that moves into it, the
// search field in it, and the buttons at its right end, such as the sheet's "Close".
// On a phone the system draws the bars; in the web build, which the checks use, the
// library draws its own.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet } from "react-native";
import { HeaderBackButton, useHeaderHeight } from "@react-navigation/elements";
import { DefaultTheme, StackActions, useNavigation, useRoute } from "@react-navigation/native";
import { texts } from "../app-copy";
import { useKeyboardInset } from "../keyboard";
import { colors, fonts, type } from "../theme";
import { announce, Icon, Text, watchPlace } from "../ui";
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

// For a page that is opened from another: no line beneath its bar as long as it rests at its
// top, as on the first screens, and iOS's thin one as soon as it is scrolled. In spite of its
// name the option asks for no large title: it takes the line out of the look that iOS gives
// the bar over the top of a page, and out of no other. iOS knows that a page is there only if
// it begins with its ScrollView.
export const noLineAtTop = { headerLargeTitleShadowVisible: false };

// The title begins large above the page and shrinks into the bar as the page is
// scrolled. The page has to begin with its ScrollView for that: with any view
// around it the title stays large and lies over the page's words. Such a page
// begins at the very top of the screen, beneath its bar. Behind the small title
// lies the page's colour, or the words of the page can be read through it.
// Nothing lies behind the large one: with a colour there it is not to be seen
// from iOS 26 on.
export const largeTitle = (color) => ({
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
  useLayoutEffect(() => navigation.setOptions({ headerTitle: gone ? title : "" }), [navigation, gone, title]);
  return useCallback(({ nativeEvent: { layout } }) => look({ end: layout.y + layout.height }), [look]);
}

// The search field in a page's bar, below its title and always in sight. It keeps its text
// by itself and tells `onChange(text)` of each change. `ref` gets its functions:
// cancelSearch() empties and closes it, and tells; clearText() would tell nobody. The
// Search key closes the keyboard: iOS leaves that to the app. iOS corrects no word that is
// typed here, unlike in the app's own fields.
//
// An iPhone takes the title out of its bar while a search is open: `onOpen(true)` is called
// once somebody has pressed the field, and `onOpen(false)` after Cancel, when the title is
// back. An iPad has room for both, and no Cancel: it ends a search by itself, once its keyboard
// is closed and nothing is typed. Where its title went and came back with that the page was
// left anywhere but at its place. So there it stays.
export const searchOptions = ({ placeholder, onChange, onOpen = () => {}, ref }) => ({
  ref,
  placeholder,
  placement: "stacked", // or from iOS 26 on it may stand at the foot of the screen
  hideWhenScrolling: false,
  ...(Platform.isPad && { hideNavigationBar: false }),
  autoCapitalize: "none",
  onFocus: () => onOpen(true),
  onCancelButtonPress: () => onOpen(false),
  onChangeText: ({ nativeEvent }) => onChange(nativeEvent.text),
  onSearchButtonPress: () => ref.current?.blur(),
});

// How long iOS may take to bring an iPad's large title back into the bar after a search (see
// useSearch). On the simulators it took a tenth of a second at most.
const TITLE_BACK = 250;

// For a page that shows what its search finds in the place of all else. Gives what is
// `typed`, what empties the field (`clear`), and what goes to the page's Screen (`page`):
// it begins at its top at every letter, dragging it closes the keyboard, and its end can be
// brought above that. The search goes with the page: a link that opens it anew has none.
//
// An iPad's page that was scrolled has a small title, and what is found begins right beneath
// that. Once the field is empty the large one comes back into the bar as the page goes to its
// top, and iOS moves the page down by as much again. So it slides to its top once more after
// that.
export function useSearch(placeholder) {
  const navigation = useNavigation();
  const barHeight = useHeaderHeight();
  const bottom = useKeyboardInset();
  const field = useRef(null);
  const scrollRef = useRef(null);
  const [typed, setTyped] = useState("");
  const before = useRef(typed);
  const [isOpen, setOpen] = useState(false);
  const searching = Platform.isPad ? typed !== "" : isOpen;
  useLayoutEffect(() => {
    const options = { placeholder, onChange: setTyped, onOpen: setOpen, ref: field };
    navigation.setOptions({ headerSearchBarOptions: searchOptions(options) });
  }, [navigation, placeholder]);
  useEffect(() => {
    scrollRef.current?.scrollToTop({ animated: false });
    const emptied = before.current && !typed;
    before.current = typed;
    if (!emptied || !Platform.isPad) return undefined;
    const timer = setTimeout(() => scrollRef.current?.scrollToTop(), TITLE_BACK);
    return () => clearTimeout(timer);
  }, [typed]);
  return {
    typed,
    clear: () => field.current?.cancelSearch(),
    page: { scrollRef, searchBar: searching ? barHeight : undefined, keyboardDismissMode: "on-drag", contentInset: { bottom }, scrollIndicatorInsets: { bottom } },
  };
}

// Has VoiceOver say what a search has come to (`outcome`, nothing for ""), such as how much it
// has found, once nobody has typed for half a second: it says every letter too, and would be
// cut off by the next one.
export function useOutcome(typed, outcome) {
  useEffect(() => {
    if (!outcome) return undefined;
    const timer = setTimeout(() => announce(outcome), 500);
    return () => clearTimeout(timer);
  }, [typed, outcome]);
}

// A button at the right end of a bar, as options of its page: iOS's own on an iPhone or
// iPad, where a button that is not its own can hang the app with VoiceOver on. It shows its
// `label`, or a sign with that for a name: `symbol` is iOS's, `icon` the one for elsewhere.
// It is made once and never changes while the page is open, or a press could be lost: what
// may have changed by then `onPress` finds out when it is pressed.
export function barButton({ label, symbol, icon, testID, onPress }) {
  if (Platform.OS === "ios") {
    const items = [{ type: "button", label, icon: symbol && { type: "sfSymbol", name: symbol }, onPress }];
    return { unstable_headerRightItems: () => items };
  }
  return {
    headerRight: () => (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={[styles.button, icon && styles.sign]}>
        {icon ? <Icon name={icon} size={24} color={colors.ink} /> : <Text style={styles.buttonText}>{label}</Text>}
      </Pressable>
    ),
  };
}

// "Close" on every page of the sheet.
export const close = barButton({ label: texts.sheet.close, testID: "close", onPress: () => open.close() });

const styles = StyleSheet.create({
  button: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", marginRight: 16 },
  buttonText: { ...type.row, fontWeight: "600" },
  sign: { marginRight: 6 }, // it stands in the middle of its 44 points, 10 of them beside it
});
