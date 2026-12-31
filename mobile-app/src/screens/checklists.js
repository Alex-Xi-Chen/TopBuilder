// Checklists: the first page of their tab, with the six lists and how far each is, and a
// list on a page of its own, where a press anywhere on a row ticks it. Only a tick chooses
// the list in use and writes anything, never a look (see ../stores/checklists.js).
import React, { useCallback, useState } from "react";
import { AppState, Platform, Share, StyleSheet, View } from "react-native";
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
import { colors } from "../theme";
import { ask, Bar, Button, Group, NotThere, Progress, Row, Screen, SmallPrint, Vignette } from "../ui";
import { checklists as lists, stageNames } from "../web/checklists";
import { copy } from "../web/content";
import { serviceKeys } from "../web/data";

const GUIDES = 4; // at the end of a list

export function ChecklistsScreen() {
  // Until the phone has told its ticks (`ready`) nothing is said of them.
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
              <Bar done={done} total={total} />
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
  // Whoever leaves the list has left the phone's page for sharing before.
  useFocusEffect(useCallback(() => () => void (sharing = null), []));
  const [trial, setTrial] = useState(said.join(" | "));
  show = setTrial;

  function press(id) {
    if (wasBeside()) {
      if (CLOSING[service] && shares === 1) setTimeout(() => shareList(service), CLOSING[service]);
      return note("press -");
    }
    note("press +");
    checklists.toggle(service, id);
    tick();
  }

  const clear = () =>
    ask(copy.checklists.reset, `${copy.services[service]}: ${howFar({ done, total })}`, [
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
    <>
    <Screen>
      <View style={styles.head}>
        <Progress
          done={ready ? done : undefined}
          total={total}
          label={texts.checklists.title(copy.serviceShort[service])}
          words={ready ? undefined : texts.home.checklistLoading}
        />
        <SmallPrint>{intro}</SmallPrint>
      </View>
      {stages.map((items, stage) => {
        const own = progress(checks, service, stage);
        return (
          <Group key={stageNames[stage]} title={stageNames[stage]} action={ready ? [texts.checklists.stage(own.done, own.total)] : null}>
            {items.map((text, index) => {
              const id = checkId(service, stage, index);
              return <CheckRow key={id} checked={checks.has(id)} onPressIn={pressBegins} onPressOut={() => note("up")} onToggle={() => press(id)}>{text}</CheckRow>;
            })}
          </Group>
        );
      })}
      <Button variant="secondary" disabled={!ready || !done} onPress={clear}>{copy.checklists.reset}</Button>
      <Group title={copy.checklists.related}>
        {guidesOf(service).slice(0, GUIDES).map(({ id, title }) => (
          <Row key={id} title={title} onPress={() => open.guide(id)} />
        ))}
      </Group>
      <Button block onPress={() => open.request(service)}>{copy.nav.match}</Button>
    </Screen>
    {trial ? <View pointerEvents="none" style={styles.trial}><SmallPrint>{trial}</SmallPrint></View> : null}
    </>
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
  const message = [copy.services[service], "", ...stages, texts.checklists.from(service)].join("\n");
  const page = (sharing = goesOn ? {} : null);
  shares += 1;
  const share = shares;
  note(`share ${share}`);
  const closed = (answer) => {
    note(`told ${share} ${answer?.action || answer?.message}${answer?.activityType ? ` ${answer.activityType}` : ""}${sharing === page ? "" : " (not waited for)"}`);
    if (sharing === page) sharing = null;
  };
  if (TWICE[service] && shares === 1) setTimeout(() => shareList(service), TWICE[service]);
  Share.share({ message }).then(closed, closed);
}

// From iOS 26 on a press beside that page goes on to what lies there. On a list that is a row
// nearly everywhere, and nobody means to tick it then, or to take its tick away. So a press on
// a row counts for nothing if the page was open, as far as the phone had told, when the finger
// went down. A quick press closes the page: the next one counts, also if the phone never tells.
// A slow one leaves it open. (The web build does as these phones do, so that the check can try
// it.)
// For one run of the simulators: what was pressed when, and what the phone told of its page.
const said = [];
let first = 0;
let show = () => {};
function note(what) {
  first ||= Date.now();
  said.push(`${((Date.now() - first) / 1000).toFixed(2)} ${what}`);
  show(said.join(" | "));
}
AppState.addEventListener("change", (state) => note(state));
let shares = 0;
// On these lists the app itself asks for the page once more: so many ms after the first time,
// as a finger does that presses the button twice, or after the press that closes the page.
const TWICE = Platform.OS === "ios" ? { bathroom: 120 } : {};
const CLOSING = Platform.OS === "ios" ? { kitchen: 150, basement: 400 } : {};

const goesOn = Platform.OS === "web" || (Platform.OS === "ios" && parseInt(Platform.Version, 10) >= 26);
const QUICK = 500;
let sharing = null; // the page that is open, one for each time the button is pressed
let beside = 0; // when the finger went down that is on a row beside it, or else 0

function pressBegins() {
  beside = sharing ? Date.now() : 0;
  note(sharing ? "down, open" : "down");
}

function wasBeside() {
  if (beside && Date.now() - beside < QUICK) sharing = null;
  return beside > 0;
}

const styles = StyleSheet.create({
  trial: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 6, backgroundColor: colors.paper },
  // Wide enough for its lines, and no wider: in the narrowest window the words still have
  // room beside it (see Pictured in ui.js).
  drawing: { width: 88 },
  head: { gap: 10 },
});
