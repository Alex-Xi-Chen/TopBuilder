// Checklists: the first page of their tab, with the six lists and how far each is, and a
// list on a page of its own, where a press anywhere on a row ticks it. Only a tick chooses
// the list in use and writes anything, never a look (see ../stores/checklists.js).
import React, { useCallback } from "react";
import { Platform, Share, StyleSheet, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { texts } from "../app-copy";
import { CheckRow } from "../fields";
import { checkId, howFar } from "../format";
import { guidesOf } from "../guide-search";
import { tick } from "../haptics";
import { open } from "../nav/open";
import { checklists, messages } from "../stores";
import { progress } from "../stores/checklists";
import { useStore } from "../stores/use-store";
import { ask, Bar, Button, Group, NotThere, Progress, Row, Screen, SmallPrint, Vignette } from "../ui";
import { checklists as lists, stageNames } from "../web/checklists";
import { copy } from "../web/content";
import { serviceKeys } from "../web/data";

const GUIDES = 4; // at the end of a list

export function ChecklistsScreen() {
  // Until the phone has told its ticks (`ready`) nothing is said of them. And a bar stands
  // where something is ticked only: for somebody new six empty ones, one below the other,
  // would say nothing beside "Not started".
  const { ready, checks } = useStore(checklists.store);
  return (
    <Screen wide>
      <Group note={texts.checklists.note}>
        {serviceKeys.map((service) => {
          const { done, total } = progress(checks, service);
          return (
            <Row
              key={service}
              left={<Vignette bare service={service} style={styles.drawing} />}
              title={copy.serviceShort[service]}
              detail={ready ? howFar({ done, total }) : ""}
              onPress={() => open.checklist(service)}
            >
              {ready && done ? <Bar done={done} total={total} /> : null}
            </Row>
          );
        })}
      </Group>
    </Screen>
  );
}

export function ChecklistScreen({ route }) {
  const { service } = route.params || {};
  if (!serviceKeys.includes(service)) return <NotThere action={[copy.nav.checklists, () => open.tab("ChecklistsTab")]} />;
  return <Checklist service={service} />;
}

function Checklist({ service }) {
  const { ready, checks } = useStore(checklists.store);
  const { done, total } = progress(checks, service);
  const { intro, stages } = lists[service];
  const title = texts.checklists.title(copy.serviceShort[service]);
  // Whoever leaves the list has left the phone's page for sharing before.
  useFocusEffect(useCallback(() => () => void (sharing = null), []));

  function press(id) {
    if (wasBeside()) return;
    checklists.toggle(service, id);
    tick();
  }

  const clear = () =>
    ask(texts.checklists.clearTitle, texts.checklists.clear(title, howFar({ done, total })), [
      { text: texts.question.cancel, style: "cancel" },
      {
        text: copy.checklists.reset,
        style: "destructive",
        onPress: () => {
          checklists.clear(service);
          messages.say(copy.checklists.resetDone);
        },
      },
    ]);

  return (
    <Screen>
      <View style={styles.head}>
        {/* Here the bar stands from the start, or the first tick would move all the rows. */}
        <Progress done={ready ? done : undefined} total={total} label={title} words={ready ? undefined : texts.home.checklistLoading} />
        <SmallPrint>{intro}</SmallPrint>
      </View>
      {stages.map((items, stage) => {
        const own = progress(checks, service, stage);
        return (
          <Group key={stageNames[stage]} title={stageNames[stage]} action={ready ? [texts.checklists.stage(own.done, own.total)] : null}>
            {items.map((text, index) => {
              const id = checkId(service, stage, index);
              return <CheckRow key={id} checked={checks.has(id)} onPressIn={pressBegins} onToggle={() => press(id)}>{text}</CheckRow>;
            })}
          </Group>
        );
      })}
      <Button variant="secondary" danger disabled={!ready || !done} onPress={clear}>{copy.checklists.reset}</Button>
      <Group title={copy.checklists.related}>
        {guidesOf(service).slice(0, GUIDES).map(({ id, title }) => (
          <Row key={id} title={title} onPress={() => open.guide(id)} />
        ))}
      </Group>
      <Button block onPress={() => open.request(service)}>{copy.nav.match}</Button>
    </Screen>
  );
}

// Hands a list to the phone's own page for sharing, as text, with its ticks of this moment:
// what the button in its bar does. (The web prints the list.) Whoever closes that page
// without having shared gets no message, nor when the phone could not open it.
export function shareList(service) {
  const { checks } = checklists.store.get();
  const stages = lists[service].stages.flatMap((items, stage) => [
    stageNames[stage],
    ...items.map((text, index) => `${checks.has(checkId(service, stage, index)) ? "[x]" : "[ ]"} ${text}`),
    "",
  ]);
  const message = [texts.checklists.title(copy.serviceShort[service]), "", ...stages, texts.checklists.from(service)].join("\n");
  const page = (sharing = goesOn ? {} : null);
  const told = () => closed(page);
  Share.share({ message }).then(told, told);
}

// From iOS 26 on a press beside that page goes on to what lies there. On a list that is a row
// nearly everywhere, and nobody means to tick it then, or to take its tick away. So a press on
// a row counts for nothing if the page was open, as far as the phone had told, when the finger
// went down. A quick press closes the page, and the phone tells so about half a second later;
// a slow one leaves it open. Should the phone ever not tell, the page counts as closed a
// second after a quick press, or the rows would stay dead. (The web build does as these phones
// do, so that the check can try it.)
const goesOn = Platform.OS === "web" || (Platform.OS === "ios" && parseInt(Platform.Version, 10) >= 26);
const QUICK = 500;
const CLOSES = 1000;
let sharing = null; // the page that is open, not the same twice: the next can open while the last still closes
let beside = null; // the page beside which the finger on a row went down
let since = 0; // and when it did

function closed(page) {
  if (sharing === page) sharing = null;
}

function pressBegins() {
  beside = sharing;
  since = Date.now();
}

function wasBeside() {
  if (beside && Date.now() - since < QUICK) setTimeout(closed, CLOSES, beside);
  return beside !== null;
}

const styles = StyleSheet.create({
  // Wide enough for its lines, and no wider: in the narrowest window the words still have
  // room beside it (see Pictured in ui.js).
  drawing: { width: 88 },
  head: { gap: 10 },
});
