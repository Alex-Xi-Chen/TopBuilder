// The short message that says what has just happened (stores/messages.js), just
// under the phone's status bar: up there nothing that is fixed at the foot of a
// page, nor the keyboard, lies over it. It lets touches through, as it covers a part
// of the bar while it is there.
//
// A native sheet covers everything that is drawn beneath it, so the message is drawn
// over the tabs and again in the sheet, and only the one in front shows. The store
// has it said aloud, once. So this is not a live region as well, or TalkBack would
// say it twice, and it never takes VoiceOver's focus.
import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { messages } from "./stores";
import { useStore } from "./stores/use-store";
import { colors, radius, type } from "./theme";
import { Text } from "./ui";

const iOS = Platform.OS === "ios" ? parseInt(Platform.Version, 10) : 0;
const round = iOS >= 26; // what the bars' buttons are since then

// What it leaves free at its sides. Before iOS 26 so little that it covers the whole back arrow,
// whose tip is 9.5 points from the edge. Since then the arrow stands in a round button further
// in, and a sheet's corners are so round that a message as near to the edge would all but touch
// them.
const MARGIN = iOS && !round ? 8 : 12;

// `place`: "tabs" or "sheet". iOS begins the sheet below the status bar by itself. In the tabs
// the round buttons begin right where the status bar ends, and would look out above a message
// that stands lower: it covers them whole, with the line that iOS 27 draws around them.
export function MessageBar({ place }) {
  const text = useStore(messages.store, (now) => now.text);
  const inFront = useIsFocused();
  const { top } = useSafeAreaInsets();
  if (!text || !inFront) return null;
  const covers = round && place === "tabs";
  const begins = covers ? top - 1 : iOS && place === "sheet" ? 8 : top + 8;
  return (
    <View style={[styles.place, { top: begins }]} pointerEvents="none">
      <View style={[styles.bar, covers && styles.overButtons]} accessibilityRole="alert">
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", left: 0, right: 0, paddingHorizontal: MARGIN, alignItems: "center" },
  bar: { width: "100%", maxWidth: 560, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.lg, backgroundColor: colors.ink },
  overButtons: { minHeight: 46, justifyContent: "center" }, // 44, and a point above and below
  text: { ...type.second, color: colors.paper, textAlign: "center" },
});
