// For one run on the simulators, in a test build only: texts of two lines at
// heights where a frame should come out a hair too short, and the ground
// `sheet` under a large title. Goes again with the next commit.
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { createStore } from "../stores/store";
import { Button, Screen } from "../ui";
import { colors, fonts } from "../theme";

export const trialBadges = createStore({});

// Each text begins 28 points above a power of two and a number of thirds, and is
// drawn further up: the layout knows nothing of a transform. Below it stands the
// height that its frame got.
const powers = [512, 1024, 2048, 4096];
const lines = [25, 24.99];
const HEIGHT = 74;

function Lines({ top, at, left, lineHeight }) {
  const [height, setHeight] = useState(0);
  return (
    <>
      <Text style={[styles.lines, { top, left, lineHeight, transform: [{ translateY: at - top }] }]} onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>
        first second
      </Text>
      <Text style={[styles.told, { top: at + 52, left }]}>{height.toFixed(5)}</Text>
    </>
  );
}

export function TrialScreen() {
  return (
    <Screen>
      {powers.map((power, row) =>
        lines.map((lineHeight, half) =>
          [0, 1, 2].map((thirds) => (
            <Lines key={`${power} ${lineHeight} ${thirds}`} top={power - 28 + thirds / 3} at={12 + row * HEIGHT} left={6 + (half * 3 + thirds) * 61} lineHeight={lineHeight} />
          )),
        ),
      )}
      <View style={{ height: powers.length * HEIGHT }} />
      <Button onPress={() => trialBadges.set({ Home: 1, Guides: 12, Checklists: 100 })}>Badges</Button>
      {Array.from({ length: 8 }, (_, group) => (
        <View key={group} style={styles.group}>
          {Array.from({ length: 5 }, (_, row) => (
            <Text key={row} style={styles.row}>{`Row ${group * 5 + row + 1}: words that must not show behind the small title`}</Text>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lines: { position: "absolute", width: 60, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  told: { position: "absolute", width: 60, fontSize: 9, color: colors.ink },
  group: { borderRadius: 14, backgroundColor: colors.paper },
  row: { minHeight: 52, padding: 14, fontSize: 17, color: colors.ink },
});
