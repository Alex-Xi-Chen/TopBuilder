import React from "react";
import { Share, StyleSheet, View } from "react-native";
import { copy } from "../web/content";
import { guides } from "../web/guides";
import { checklists, stageNames } from "../web/checklists";
import { serviceKeys } from "../web/data";
import { useApp } from "../app-context";
import { colors, LARGE_TEXT_SCALE, type } from "../theme";
import { Actions, ask, Button, Check, Chip, ChipRow, H2, H3, ListLink, PageHead, Progress, Screen, SidePanel, Text, Vignette } from "../ui";
import { checkId } from "./shared";

// How wide the drawing is that stands beside the type of project.
const ART = 96;

export function ChecklistsScreen({ route }) {
  const app = useApp();
  const { nav } = app;
  const service = serviceKeys.includes(route.params?.service) ? route.params.service : app.currentList || "home";
  const list = checklists[service];
  const { done, total } = app.progress(service);
  const related = guides.filter((guide) => guide.category === service).slice(0, 4);

  function choose(key) {
    app.setCurrentList(key);
    nav.setParams({ service: key });
  }

  // The web prints the list; on a phone it is shared as text instead.
  function shareList() {
    const lines = [copy.services[service], ""];
    list.stages.forEach((items, stage) => {
      lines.push(stageNames[stage]);
      items.forEach((text, index) => lines.push(`${app.checks.has(checkId(service, stage, index)) ? "[x]" : "[ ]"} ${text}`));
      lines.push("");
    });
    lines.push("From the TopBuilder checklists: https://topbuilderhome.com/#checklists/" + service);
    Share.share({ message: lines.join("\n") }).catch(() => {});
  }

  function clearTicks() {
    if (!done) return;
    ask(copy.checklists.reset, `${copy.services[service]}: ${copy.checklists.progress(done, total)}`, [
      { text: "Cancel", style: "cancel" },
      {
        text: copy.checklists.reset,
        style: "destructive",
        onPress: () => {
          app.resetChecks(service);
          app.toast(copy.checklists.resetDone);
        },
      },
    ]);
  }

  return (
    <Screen>
      <PageHead title={copy.checklists.title} lead={copy.checklists.lead} />
      <ChipRow>
        {serviceKeys.map((key) => (
          <Chip key={key} active={key === service} onPress={() => choose(key)}>{copy.serviceShort[key]}</Chip>
        ))}
      </ChipRow>
      <View style={styles.top}>
        <Vignette service={service} style={styles.art} />
        <View style={{ flex: 1, gap: 6 }}>
          <H2 beside={ART + 14}>{copy.services[service]}</H2>
        </View>
      </View>
      <Text style={type.body}>{list.intro}</Text>
      <Progress done={done} total={total} label={copy.services[service]} />
      <Actions>
        <Button variant="secondary" size="sm" icon="share-outline" onPress={shareList}>Share</Button>
        <Button variant="quiet" size="sm" onPress={clearTicks} disabled={!done}>{copy.checklists.reset}</Button>
      </Actions>
      {list.stages.map((items, stage) => (
        <View key={stageNames[stage]} style={styles.stage}>
          <View style={styles.stageHead}>
            <View style={styles.stageNumber}><Text style={styles.stageNumberText} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{stage + 1}</Text></View>
            <H3>{stageNames[stage]}</H3>
          </View>
          <View style={{ gap: 14 }}>
            {items.map((text, index) => {
              const id = checkId(service, stage, index);
              return <Check key={id} checked={app.checks.has(id)} onToggle={() => app.toggleCheck(service, id)}>{text}</Check>;
            })}
          </View>
        </View>
      ))}
      <SidePanel style={{ marginTop: 12 }}>
        <H3>{copy.checklists.related}</H3>
        <View>
          {related.map((guide) => (
            <ListLink key={guide.id} title={guide.title} summary={guide.summary} onPress={() => nav.push("guide", { id: guide.id })} />
          ))}
        </View>
        <Button onPress={() => nav.openTab("match", { service })}>{copy.nav.match}</Button>
      </SidePanel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 4 },
  art: { width: ART },
  stage: { gap: 14, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.line },
  stageHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  stageNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
  stageNumberText: { fontWeight: "700", fontSize: 15, color: colors.paper },
});
