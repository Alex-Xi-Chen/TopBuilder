// The short message that says what has just happened (stores/messages.js), just
// under the phone's status bar: up there nothing that is fixed at the foot of a
// page, nor the keyboard, lies over it. It lets touches through, as it covers a part
// of the bar for a few seconds.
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

// `place`: "tabs" or "sheet". iOS begins the sheet below the status bar by itself.
export function MessageBar({ place }) {
  const text = useStore(messages.store, (now) => now.text);
  const inFront = useIsFocused();
  const { top } = useSafeAreaInsets();
  if (!text || !inFront) return null;
  return (
    <View style={[styles.place, { top: place === "sheet" && Platform.OS === "ios" ? 8 : top + 8 }]} pointerEvents="none">
      <View style={styles.bar} accessibilityRole="alert">
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // (So near to the edge it covers the whole of iOS's back arrow, which begins 10 points from it.)
  place: { position: "absolute", left: 0, right: 0, paddingHorizontal: 8, alignItems: "center" },
  bar: { width: "100%", maxWidth: 560, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.lg, backgroundColor: colors.ink },
  text: { ...type.second, color: colors.paper, textAlign: "center" },
});
