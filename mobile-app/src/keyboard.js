// How much of a page the phone's keyboard covers, for a part that stands at the page's foot
// and has to stand right on the keyboard while that is open, such as Ask's field.
//
// On an iPhone or iPad nothing makes room for the keyboard by itself: it slides up over the
// app. (Android makes the app's window smaller, and the web build has no keyboard.)
import { createContext, useContext, useRef } from "react";
import { Dimensions, Keyboard, Platform, useWindowDimensions } from "react-native";
import { TabBarLayoutContext } from "@react-navigation/bottom-tabs";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createStore } from "./stores/store";
import { useStore } from "./stores/use-store";
import { emulatorHost } from "./test-build";

// Where the keyboard stands in the app's window while it is open, { screenY, height }, else
// null. iOS tells it before the keyboard moves, and how long that takes: what goes by it is
// moved along with the keyboard.
const standing = createStore(null);
function goes(to, event) {
  const { screenY, height } = standing.get() || {};
  if (to?.screenY === screenY && to?.height === height) return;
  Keyboard.scheduleLayoutAnimation(event);
  standing.set(to);
}
if (Platform.OS === "ios") {
  // Also when it changes its height, as for the emoji. One that is split or floats, as an
  // iPad's can, covers nothing at the foot: of that iOS says that the keyboard hides.
  Keyboard.addListener("keyboardWillShow", (event) => goes(event.endCoordinates, event));
  Keyboard.addListener("keyboardWillHide", (event) => goes(null, event));
}

// For the browser check: __app.keyboard(300) says that one of this height is open, and
// __app.keyboard(0) that it is closed.
if (emulatorHost) {
  const say = (height) => standing.set(height ? { screenY: Dimensions.get("window").height - height, height } : null);
  globalThis.__app = { ...globalThis.__app, keyboard: say };
}

// How high the open keyboard stands above the window's lower end, 0 while it is closed. (With
// a keyboard of its own an iPad shows just a bar there, the rest would be below the screen.)
export function useKeyboardHeight() {
  const { height: end } = useWindowDimensions();
  const keyboard = useStore(standing);
  return keyboard && keyboard.screenY + keyboard.height > end - 1 ? Math.max(0, end - keyboard.screenY) : 0;
}

// How far above the window's lower end the sheet ends, for its pages (see SheetScreen in
// nav/navigator.js).
export const SheetFoot = createContext(0);

// What a page leaves free below the part that stands at its foot: as much of it as the
// keyboard covers, or the room for the bar by which an iPhone is left. A page of a tab ends
// where the tab bar begins, which has that room in itself and stays where it is, beneath the
// keyboard.
//
// Only the page in front has to do with the keyboard. One that is left while it is open, for
// a guide or the sheet, stays as it is until the keyboard has closed: it goes together with
// that page.
export function useFootRoom() {
  const inFront = useIsFocused();
  const keyboard = useKeyboardHeight();
  const lifted = useRef(false);
  lifted.current = keyboard > 0 && (inFront || lifted.current);
  const { bottom } = useSafeAreaInsets();
  const tabBar = useContext(TabBarLayoutContext);
  const sheet = useContext(SheetFoot);
  return Math.max(0, Math.max(lifted.current ? keyboard : 0, bottom) - (tabBar?.height ?? sheet));
}
