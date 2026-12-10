import React, { useCallback, useState } from "react";
import { Image, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { copy } from "../web/content";
import { useApp } from "../app-context";
import { colors, fonts, radius } from "../theme";
import { Button, H2, PageHead, Screen, Small } from "../ui";
import { TourView } from "../tour-view";

// The example kitchen shown on the website's How it works page (exampleTour in src/main.js).
export const exampleTour = { scene: "kitchen", seed: "topbuilder-example", palette: { wood: "#dbb98d", metal: "#2b2f33", tile: "#ece6da", paint: "#f3efe6" } };

const poster = require("../../assets/tour-poster.webp");

// The picture and start button, as on the website, where a page offers the tour.
export function TourCard() {
  const { nav } = useApp();
  return (
    <View style={{ gap: 12 }}>
      <H2 style={{ fontSize: 20 }}>{copy.how.tourTitle}</H2>
      <Small>{copy.how.tourLead}</Small>
      <View style={[styles.stage, { aspectRatio: 16 / 10 }]}>
        <Image source={poster} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={copy.tour.poster} />
        <View style={styles.posterButton}>
          {/* The button sizes itself to its text and sits at the start; this wrapper centres it. */}
          <View>
            <Button icon="cube-outline" onPress={() => nav.push("tour")}>{copy.tour.start}</Button>
          </View>
        </View>
      </View>
    </View>
  );
}

export function TourScreen() {
  const { width, height } = useWindowDimensions();
  const [status, setStatus] = useState("loading"); // loading, ready, unsupported, failed
  const [notes, setNotes] = useState([]);
  const [attempt, setAttempt] = useState(0);
  // While a finger is on the model, the page does not scroll, so the drag turns the model.
  const [holding, setHolding] = useState(false);

  const onMessage = useCallback((message) => {
    if (message.type === "ready") {
      setNotes(message.hotspots || []);
      setStatus("ready");
    } else if (message.type === "unsupported" || message.type === "failed") {
      setStatus(message.type);
    }
  }, []);

  const stageHeight = Math.round(Math.min(Math.min(width, 760) * 1.2, height * 0.62));
  const broken = status === "unsupported" || status === "failed";

  return (
    <Screen scrollEnabled={!holding}>
      <PageHead title={copy.how.tourTitle} lead={copy.how.tourLead} />
      <View
        style={[styles.stage, { height: stageHeight }]}
        onTouchStart={() => setHolding(true)}
        onTouchEnd={() => setHolding(false)}
        onTouchCancel={() => setHolding(false)}
      >
        {broken ? (
          <Image source={poster} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={copy.tour.poster} />
        ) : (
          <TourView key={attempt} spec={exampleTour} onMessage={onMessage} style={StyleSheet.absoluteFill} />
        )}
        {status === "loading" ? (
          <View style={styles.cover} pointerEvents="none">
            <Text style={styles.status} accessibilityRole="text" accessibilityLiveRegion="polite">{copy.tour.loading}</Text>
          </View>
        ) : null}
        {broken ? (
          <View style={styles.error} accessibilityRole="alert">
            <Text style={styles.status}>{status === "unsupported" ? "This phone cannot show the 3D tour." : "The 3D tour could not be started."}</Text>
            {status === "failed" ? (
              <Button size="sm" variant="secondary" onPress={() => { setStatus("loading"); setAttempt((n) => n + 1); }}>Try again</Button>
            ) : null}
          </View>
        ) : null}
      </View>
      {notes.length ? (
        <View style={styles.notes}>
          {notes.map((note, index) => (
            <View key={note.id} style={styles.note}>
              <View style={styles.noteNumber}><Text style={styles.noteNumberText}>{index + 1}</Text></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.noteTitle}>{note.title}</Text>
                <Text style={styles.noteText}>{note.text}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { width: "100%", overflow: "hidden", borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, backgroundColor: colors.sheet },
  posterButton: { position: "absolute", left: 0, right: 0, bottom: 18, alignItems: "center" },
  cover: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: colors.sheet },
  status: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink2, textAlign: "center" },
  error: { position: "absolute", top: 0, left: 0, right: 0, gap: 10, alignItems: "center", padding: 16, backgroundColor: "rgba(255,255,255,0.94)", borderBottomWidth: 1.5, borderColor: colors.ink },
  notes: { gap: 12 },
  note: { flexDirection: "row", gap: 10 },
  noteNumber: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", marginTop: 1 },
  noteNumberText: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  noteTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  noteText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink2 },
});
