// What src/trial.js has noted, and a button that closes the search field's keyboard.
import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { noted, shown, trial } from "./trial";
import { Text } from "./ui";

export function TrialView() {
  const [, redraw] = useState(0);
  useEffect(() => {
    trial.tell = redraw;
  }, []);
  if (!shown) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 440, top: 430, width: 370, maxHeight: 400, overflow: "hidden", backgroundColor: "#ffffff" }}>
      <Pressable onPress={() => trial.blur()} testID="trial-blur" accessibilityRole="button" accessibilityLabel="trial-blur" style={{ minHeight: 44 }}>
        <Text>trial-blur</Text>
      </Pressable>
      <Text testID="trial-log" maxFontSizeMultiplier={1} style={{ fontSize: 9 }}>{noted()}</Text>
    </View>
  );
}
