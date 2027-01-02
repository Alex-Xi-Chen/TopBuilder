// What src/trial.js has noted. A finger goes through it, to the page.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { noted, shown, trial } from "./trial";
import { Text } from "./ui";

export function TrialView() {
  const [, redraw] = useState(0);
  useEffect(() => {
    trial.tell = redraw;
  }, []);
  if (!shown) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", right: 4, bottom: 90, width: 150, maxHeight: 200, overflow: "hidden" }}>
      <Text testID="trial-log" maxFontSizeMultiplier={1} style={{ fontSize: 4, lineHeight: 5 }}>{noted()}</Text>
    </View>
  );
}
