// The 3D tour: six example rooms, each drawn by the website's own viewer in a frame of its
// own (../tour-view.js), and the card that leads to it from Home and from How it works.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { texts } from "../app-copy";
import { open } from "../nav/open";
import { colors, LARGE_TEXT_SCALE, radius, type } from "../theme";
import { TourView } from "../tour-view";
import { Actions, Beside, Button, Group, PAGE_WIDTH, Screen, SmallPrint, Text, WholeWords } from "../ui";
import { copy } from "../web/content";

// Every room the viewer can build. The kitchen is the one the website shows on its How it
// works page (exampleTour in src/main.js). The other five it shows only on the demo's
// contractor profiles, with notes about those (made-up) projects; here they are examples, so
// they keep the viewer's own notes.
const kitchen = { scene: "kitchen", seed: "topbuilder-example", palette: { wood: "#dbb98d", metal: "#2b2f33", tile: "#ece6da", paint: "#f3efe6" } };
const rooms = Object.entries(texts.tour.rooms).map(([scene, name]) =>
  scene === "kitchen" ? { scene, name, lead: copy.how.tourLead, spec: kitchen } : { scene, name, lead: texts.tour.leads[scene], spec: { scene, seed: `topbuilder-example-${scene}` } },
);

const poster = require("../../assets/tour-poster.webp");

// The way into the tour, with the example kitchen's picture: on Home, and where How it
// works speaks of it. In a window as wide as an iPad's the picture is a small one and stands
// beside the words: as wide as the page it would be as tall as half the screen.
const WIDE = 600;
const PICTURE = 300;
export function TourCard() {
  const beside = useWindowDimensions().width >= WIDE;
  const [title] = copy.home.featuresLink.tour;
  const { tourNote } = texts.home;
  return (
    <Pressable onPress={() => open.tour()} accessibilityRole="button" accessibilityLabel={`${title}, ${tourNote}`} style={({ pressed }) => [styles.card, beside && styles.cardWide, pressed && styles.cardPressed]}>
      <View style={beside && styles.cardSide}>
        <View style={styles.cardPicture}>
          <Image source={poster} style={styles.poster} resizeMode="cover" accessibilityIgnoresInvertColors />
        </View>
      </View>
      <View style={[styles.cardWords, beside && styles.cardWordsWide]}>
        <WholeWords less={2 * 16 + (beside ? PICTURE : 0)} style={styles.cardTitle}>{title}</WholeWords>
        <Text style={type.second}>{tourNote}</Text>
      </View>
    </Pressable>
  );
}

// The box that the model is drawn in ends this far above the tab bar while the page stands at
// its top, unless that left it less than a model can be seen well in.
const ABOVE_TABS = 12;
const LEAST = 300;

// Hands on the height of a view each time that it changes. A 0 is none: the web build tells
// that of a page which another one covers.
const heightTo = (tell) => ({ nativeEvent: { layout } }) => layout.height && tell(layout.height);

export function TourScreen({ route }) {
  const navigation = useNavigation();
  const { width, height } = useWindowDimensions();
  const room = rooms.find(({ scene }) => scene === route.params?.scene) || rooms[0];
  const [status, setStatus] = useState("loading"); // loading, ready, unsupported, failed
  // The room's own, which its model tells once it is built. They stay while that is built
  // again, so that the page stays where it was scrolled to. Those of another room go at once,
  // and for the same reason leave their place empty, as high as they were, until the new ones
  // are there or none can come.
  const [notes, setNotes] = useState([]);
  const [notesHeight, setNotesHeight] = useState(0);

  // While a finger is on the model, the page does not scroll, so the drag turns the model. (One
  // that could not be drawn has nothing to turn: then its box moves the page like the rest.)
  // The box hears of a finger that is lifted, and of one that a swipe back takes from it. It
  // hears no more of one on a model that is taken away: so the page moves again also once it
  // is left, and once its model has failed.
  const [holding, setHolding] = useState(false);

  // The model runs only while the page is in view, and starts again after that.
  const inView = useIsFocused();
  useEffect(() => {
    if (inView) return;
    setStatus("loading");
    setHolding(false);
  }, [inView]);

  const choose = (scene) => {
    if (scene === room.scene) return;
    setNotes([]);
    setStatus("loading");
    navigation.setParams({ scene });
  };

  const onMessage = useCallback((message) => {
    if (message.type === "ready") {
      setNotes(message.hotspots || []);
      setStatus("ready");
    } else if (message.type === "unsupported" || message.type === "failed") {
      setStatus(message.type);
      setHolding(false);
    }
  }, []);
  const broken = status === "unsupported" || status === "failed";

  // The viewer's buttons stand at the foot of the model's box, and whoever does not see them
  // does not know of them. So the box is only as tall as there is room above the tab bar:
  // `seen` is how high the page is between its bars, and `top` is where the box begins in it,
  // beneath a sentence of two lines or of four. Both are measured, as no bar has the same
  // height on all phones, and a phone may first tell the page's height without its bar.
  const box = useRef(null);
  const [top, setTop] = useState(Infinity);
  const [seen, setSeen] = useState(0);
  useLayoutEffect(() => {
    const { offsetTop } = box.current;
    if (offsetTop) setTop(offsetTop); // 0 while another page covers this one, in the web build
  });
  const most = Math.round(Math.min(Math.min(width, PAGE_WIDTH) * 1.2, height * 0.62));
  const free = Math.floor(seen - top) - ABOVE_TABS;
  const stageHeight = free < LEAST ? most : Math.min(most, free);

  return (
    <Screen scrollEnabled={!holding} onLayout={heightTo(setSeen)}>
      <View style={styles.rooms}>
        {rooms.map(({ scene, name }) => {
          const chosen = scene === room.scene;
          return (
            <Pressable key={scene} onPress={() => choose(scene)} accessibilityRole="button" aria-selected={chosen} style={({ pressed }) => [styles.room, chosen ? styles.roomChosen : pressed && styles.roomPressed]}>
              <WholeWords less={2 * 16} style={[styles.roomName, chosen && styles.roomNameChosen]}>{name}</WholeWords>
            </Pressable>
          );
        })}
      </View>
      <SmallPrint>{room.lead}</SmallPrint>
      <View
        ref={box}
        style={[styles.stage, { height: stageHeight }]}
        onTouchStart={() => setHolding(!broken)}
        onTouchEnd={() => setHolding(false)}
        onTouchCancel={() => setHolding(false)}
      >
        {broken ? (
          room.scene !== "kitchen" ? null : <Image source={poster} style={styles.poster} resizeMode="cover" accessibilityLabel={copy.tour.poster} accessibilityIgnoresInvertColors />
        ) : inView ? (
          <TourView key={room.scene} spec={room.spec} onMessage={onMessage} style={StyleSheet.absoluteFill} />
        ) : null}
        {status === "loading" ? (
          <View style={styles.cover} pointerEvents="none">
            <Text style={styles.status} accessibilityLiveRegion="polite">{copy.tour.loading}</Text>
          </View>
        ) : null}
        {broken ? (
          <View style={styles.broken} accessibilityRole="alert">
            <Text style={styles.status}>{texts.tour[status]}</Text>
            {status === "failed" ? (
              <Actions style={styles.again}>
                <Button size="sm" variant="secondary" onPress={() => setStatus("loading")}>{copy.liveReviews.retry}</Button>
              </Actions>
            ) : null}
          </View>
        ) : null}
      </View>
      {notes.length ? (
        <View onLayout={heightTo(setNotesHeight)}>
          <Group>
            {notes.map(({ id, title, text }, index) => (
              <View key={id} style={styles.note} accessible accessibilityLabel={`${index + 1}, ${title}, ${text}`}>
                {/* The number that stands at the place in the model. */}
                <Beside look={type.row}>
                  <View style={styles.number}><Text style={styles.numberText} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{index + 1}</Text></View>
                </Beside>
                <View style={styles.noteWords}>
                  <Text style={styles.noteTitle}>{title}</Text>
                  <Text style={type.second}>{text}</Text>
                </View>
              </View>
            ))}
          </Group>
        </View>
      ) : notesHeight && !broken ? (
        <View style={{ height: notesHeight }} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // White with the hair of a line that a group of rows has.
  card: { minHeight: 52, overflow: "hidden", borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper },
  cardWide: { flexDirection: "row", alignItems: "center" },
  cardPressed: { backgroundColor: colors.sheet },
  cardSide: { width: PICTURE },
  cardPicture: { width: "100%", aspectRatio: 1.9, backgroundColor: colors.sheet },
  cardWords: { gap: 2, paddingHorizontal: 16, paddingVertical: 12 },
  cardWordsWide: { flex: 1 },
  cardTitle: { ...type.row, fontWeight: "600" },
  // The picture fills its box, as Photo's does (see ui.js). Without a width
  // and height of its own, an Image takes its file's size, whatever its
  // edges are pinned to, so absoluteFill alone left it its own size.
  poster: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  rooms: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  room: { minHeight: 44, maxWidth: "100%", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: colors.line2, borderRadius: 22, backgroundColor: colors.paper },
  roomChosen: { borderColor: colors.ink, backgroundColor: colors.ink },
  roomPressed: { backgroundColor: colors.sheet2 },
  roomName: { ...type.second, fontWeight: "600", color: colors.ink },
  roomNameChosen: { color: colors.paper },
  stage: { width: "100%", overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line2, borderRadius: radius.lg, backgroundColor: colors.paper },
  cover: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: colors.paper },
  status: { ...type.second, textAlign: "center", color: colors.ink2 },
  broken: { position: "absolute", top: 0, left: 0, right: 0, gap: 12, padding: 16, backgroundColor: "rgba(255, 255, 255, 0.94)" },
  again: { justifyContent: "center" },
  note: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  number: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  numberText: { ...type.small, fontSize: 12, fontWeight: "700", lineHeight: 16, color: colors.ink },
  noteWords: { flex: 1, gap: 2 },
  noteTitle: { ...type.row, fontWeight: "600" },
});
