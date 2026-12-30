import React, { useCallback, useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { copy } from "../web/content";
import { useApp } from "../app-context";
import { texts } from "../app-copy";
import { open } from "../nav/open";
import { colors, LARGE_TEXT_SCALE, radius, type } from "../theme";
import { Button, Chip, ChipRow, PageHead, Screen, Text, WholeWords } from "../ui";
import { TourView } from "../tour-view";

// The example kitchen shown on the website's How it works page (exampleTour in src/main.js).
export const exampleTour = { scene: "kitchen", seed: "topbuilder-example", palette: { wood: "#dbb98d", metal: "#2b2f33", tile: "#ece6da", paint: "#f3efe6" } };

// Every room the viewer can build. The website shows the other five only on
// the demo's contractor profiles, with notes about those (made-up) projects;
// here they are examples, so they keep the viewer's own notes from tour.js.
const tryIt = " Turn the model, step inside, or switch to before.";
export const rooms = [
  { scene: "kitchen", label: "Kitchen", lead: copy.how.tourLead, spec: exampleTour },
  { scene: "bathroom", label: "Bathroom", lead: `An example bathroom: the tub came out and a walk-in shower with no step went in.${tryIt}` },
  { scene: "basement", label: "Basement", lead: `An example basement: a larger window, one tidy bulkhead, and a warm floor turned storage into a family room.${tryIt}` },
  { scene: "addition", label: "Addition", lead: `An example rear addition: the old back wall opened onto a new room with a wall of glass.${tryIt}` },
  { scene: "cafe", label: "Café", lead: `An example café: a narrow shop fitted with a counter by the door, bench seating, and an accessible washroom.${tryIt}` },
  { scene: "home", label: "Whole floor", lead: `An example main floor: two walls came out, so the kitchen, dining room, and living room became one space.${tryIt}` },
].map((room) => ({ ...room, spec: room.spec || { scene: room.scene, seed: `topbuilder-example-${room.scene}` } }));

const poster = require("../../assets/tour-poster.webp");

// The way into the tour, with the example kitchen's picture: on Home, and where How it
// works speaks of it.
export function TourCard() {
  const [title] = copy.home.featuresLink.tour;
  const { tourNote } = texts.home;
  return (
    <Pressable onPress={() => open.tour()} accessibilityRole="button" accessibilityLabel={`${title}, ${tourNote}`} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      <View style={styles.cardPicture}>
        <Image source={poster} style={styles.poster} resizeMode="cover" accessibilityIgnoresInvertColors />
      </View>
      <View style={styles.cardWords}>
        <WholeWords less={2 * 16} style={styles.cardTitle}>{title}</WholeWords>
        <Text style={type.second}>{tourNote}</Text>
      </View>
    </Pressable>
  );
}

export function TourScreen({ route }) {
  const { nav } = useApp();
  const { width, height } = useWindowDimensions();
  const room = rooms.find((item) => item.scene === route.params?.scene) || rooms[0];
  const [status, setStatus] = useState("loading"); // loading, ready, unsupported, failed
  const [notes, setNotes] = useState([]);
  const [attempt, setAttempt] = useState(0);
  // While a finger is on the model, the page does not scroll, so the drag turns the model.
  const [holding, setHolding] = useState(false);
  // The model runs only while the page is in view, and starts again after that.
  const inView = useIsFocused();
  useEffect(() => {
    if (inView) return;
    setNotes([]);
    setStatus("loading");
  }, [inView]);

  const choose = (scene) => {
    if (scene === room.scene) return;
    setNotes([]);
    setStatus("loading");
    nav.setParams({ scene });
  };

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
      <PageHead title={copy.how.tourTitle} lead={room.lead} />
      <ChipRow>
        {rooms.map((item) => (
          <Chip key={item.scene} active={item.scene === room.scene} onPress={() => choose(item.scene)}>{item.label}</Chip>
        ))}
      </ChipRow>
      <View
        style={[styles.stage, { height: stageHeight }]}
        onTouchStart={() => setHolding(true)}
        onTouchEnd={() => setHolding(false)}
        onTouchCancel={() => setHolding(false)}
      >
        {broken ? (
          room.scene !== "kitchen" ? null : <Image source={poster} style={styles.poster} resizeMode="cover" accessibilityLabel={copy.tour.poster} accessibilityIgnoresInvertColors />
        ) : inView ? (
          <TourView key={`${room.scene}-${attempt}`} spec={room.spec} onMessage={onMessage} style={StyleSheet.absoluteFill} />
        ) : null}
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
              <View style={styles.noteNumber}><Text style={styles.noteNumberText} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{index + 1}</Text></View>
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
  // White with the hair of a line that a group of rows has.
  card: { minHeight: 52, overflow: "hidden", borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper },
  cardPressed: { backgroundColor: colors.sheet },
  cardPicture: { width: "100%", aspectRatio: 1.9, backgroundColor: colors.sheet },
  cardWords: { gap: 2, paddingHorizontal: 16, paddingVertical: 12 },
  cardTitle: { ...type.row, fontWeight: "600" },
  // The picture fills its box, as Photo's does (see ui.js). Without a width
  // and height of its own, an Image takes its file's size, whatever its
  // edges are pinned to, so absoluteFill alone left it its own size.
  poster: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  stage: { width: "100%", overflow: "hidden", borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, backgroundColor: colors.sheet },
  cover: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: colors.sheet },
  status: { fontWeight: "600", fontSize: 15, color: colors.ink2, textAlign: "center" },
  error: { position: "absolute", top: 0, left: 0, right: 0, gap: 10, alignItems: "center", padding: 16, backgroundColor: "rgba(255,255,255,0.94)", borderBottomWidth: 1.5, borderColor: colors.ink },
  notes: { gap: 12 },
  note: { flexDirection: "row", gap: 10 },
  noteNumber: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", marginTop: 1 },
  noteNumberText: { fontWeight: "700", fontSize: 12, color: colors.ink },
  noteTitle: { fontWeight: "600", fontSize: 16, color: colors.ink },
  noteText: { fontSize: 15, lineHeight: 22, color: colors.ink2 },
});
