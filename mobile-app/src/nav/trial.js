// Temporary: the trial of the tab bar and of the bars on simulators, which goes
// once both are decided. Says which variant the app is to show. A test build on
// an iPhone or iPad reads it from the arguments it is started with, which iOS
// files among its settings; every other build shows what it shows without them.
import { Platform, Settings } from "react-native";
import { emulatorHost } from "../test-build";

const said = (name) => (emulatorHost && Platform.OS === "ios" ? Settings.get(name) : undefined);

export const trial = {
  // The tab bar: iOS's own ("native") or the library's ("plain").
  tabs: said("TryTabs"),
  // The bars at the top: "clear" as iOS draws them, with iOS's "hard" edge,
  // "solid" in the page's colour, or "paper", the same as a background colour of
  // the bar on the pages with a large title too.
  bars: said("TryBars"),
  // What keeps Ask's input above iOS's own tab bar: "own", a safe-area provider
  // inside the tab, or "screens", the safe-area view of react-native-screens.
  inset: said("TryInset"),
  // How a link shows a tab from the top: with a new "route" for the tab, or by
  // resetting the "stack" inside it.
  link: said("TryLink"),
};

// So that the phone's log says which variant the pictures show.
if (emulatorHost && Platform.OS === "ios") console.error(`Trial: ${JSON.stringify(trial)}`);
