import React from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { copy } from "../web/content";
import { guides } from "../web/guides";
import { checklists, stageNames } from "../web/checklists";
import { serviceKeys } from "../web/data";
import { houseSection } from "../web/drawing";
import { WEBSITE, useApp } from "../app-context";
import { colors, fonts, radius, space, type } from "../theme";
import { Actions, Button, Check, Chip, ChipRow, Faq, FeatureArt, H2, H3, HouseDrawing, LinkText, ListLink, P, Photo, Progress, Screen, Steps, Tag } from "../ui";
import { checkId, serviceImage } from "./shared";

const houseSvg = houseSection(() => "#", (service) => copy.services[service]);
const guideById = (id) => guides.find((guide) => guide.id === id);

export function HomeScreen() {
  const app = useApp();
  const { nav } = app;
  const featured = guideById("contractor-estimates");
  const more = ["whole-home-budget", "permit-timeline", "bathroom-waterproofing", "basement-moisture"].map(guideById);
  const preview = app.currentList || "kitchen";
  const first = checklists[preview].stages[0];
  const { done, total } = app.progress(preview);

  // What each of the three features links to in the app, or on the website
  // where the feature runs only there (the 3D tour and the assistant).
  const featureAction = {
    reviews: () => nav.push("how", { section: "reviews" }),
    tour: () => Linking.openURL(`${WEBSITE}#how/compare`),
    assistant: () => Linking.openURL(WEBSITE),
  };
  const featureLabel = { reviews: copy.home.featuresLink.reviews[0], tour: "Try the 3D tour on the website", assistant: "Open the assistant on the website" };

  return (
    <Screen contentStyle={{ paddingHorizontal: 0, gap: 0, paddingBottom: 0 }}>
      <View style={styles.hero}>
        <Text style={type.display} accessibilityRole="header">{copy.home.title}</Text>
        <Text style={type.lead}>{copy.home.lead}</Text>
        <Actions>
          <Button onPress={() => nav.openTab("match")}>{copy.home.primary}</Button>
          <Button variant="secondary" onPress={() => nav.openTab("guides")}>{copy.home.secondary}</Button>
        </Actions>
        <View style={styles.sheetWrap}>
          <View style={styles.sheetShadow} />
          <View style={styles.sheetFrame}>
            <HouseDrawing svg={houseSvg} />
          </View>
        </View>
        <Text style={type.small}>{copy.home.drawingCaption}</Text>
        <View style={styles.schedule}>
          {serviceKeys.map((key, index) => (
            <Pressable
              key={key}
              onPress={() => nav.openTab("match", { service: key })}
              accessibilityRole="link"
              style={({ pressed }) => [styles.scheduleRow, index > 0 && styles.scheduleDivider, pressed && { backgroundColor: colors.brandWash }]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.scheduleTitle}>{copy.services[key]}</Text>
                <Text style={type.small}>{copy.serviceBlurb[key]}</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={colors.ink} />
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <H2>{copy.home.stepsTitle}</H2>
        <Steps items={copy.home.steps} />
        <Button variant="secondary" onPress={() => nav.push("how")}>{copy.home.stepsMore}</Button>
        <H2 style={{ marginTop: 16 }}>{copy.home.featuresTitle}</H2>
        {copy.home.features.map(([kind, title, text]) => {
          const [standing, label] = copy.home.featureStatus[kind];
          return (
            <View key={kind} style={styles.feature}>
              <FeatureArt kind={kind} style={styles.featureArt} />
              <H3>{title}</H3>
              <View style={styles.status}>
                <View style={[styles.statusDot, standing === "open" ? styles.statusOpen : styles.statusSoon]} />
                <Text style={styles.statusText}>{label}</Text>
              </View>
              <P style={{ color: colors.ink2 }}>{text}</P>
              <LinkText onPress={featureAction[kind]}>{featureLabel[kind]}</LinkText>
            </View>
          );
        })}
      </View>

      <View style={[styles.section, styles.sectionSheet]}>
        <H2>{copy.home.guidesTitle}</H2>
        <Text style={type.lead}>{copy.home.guidesLead}</Text>
        <Pressable style={styles.featureCard} onPress={() => nav.push("guide", { id: featured.id })} accessibilityRole="link">
          <Photo name={serviceImage[featured.category]} style={{ borderRadius: 0, borderBottomWidth: 1, borderColor: colors.line }} />
          <View style={{ padding: 18, gap: 8 }}>
            <Tag>{copy.guides.featured}</Tag>
            <H3>{featured.title}</H3>
            <P style={{ color: colors.ink2 }}>{featured.summary}</P>
          </View>
        </Pressable>
        <View>
          {more.map((guide) => (
            <ListLink key={guide.id} title={guide.title} summary={guide.summary} tag={copy.serviceShort[guide.category]} onPress={() => nav.push("guide", { id: guide.id })} />
          ))}
        </View>
        <Button variant="secondary" onPress={() => nav.openTab("guides")}>{copy.home.guidesAll(guides.length)}</Button>
      </View>

      <View style={styles.section}>
        <H2>{copy.home.checklistTitle}</H2>
        <Text style={type.lead}>{copy.home.checklistLead}</Text>
        <ChipRow>
          {serviceKeys.map((key) => (
            <Chip key={key} active={preview === key} onPress={() => app.setCurrentList(key)}>{copy.serviceShort[key]}</Chip>
          ))}
        </ChipRow>
        <View style={styles.checklistCard}>
          <H3>{`${copy.services[preview]}: ${stageNames[0].toLowerCase()}`}</H3>
          {first.map((text, index) => {
            const id = checkId(preview, 0, index);
            return <Check key={id} checked={app.checks.has(id)} onToggle={() => app.toggleCheck(preview, id)}>{text}</Check>;
          })}
          <Progress done={done} total={total} label={copy.services[preview]} />
          <LinkText onPress={() => nav.openTab("checklists", { service: preview })}>{copy.home.checklistOpen}</LinkText>
        </View>
      </View>

      <View style={[styles.section, styles.sectionInk]}>
        <Text style={[type.h2, { color: colors.paper }]} accessibilityRole="header">{copy.home.prosTitle}</Text>
        <Text style={[type.lead, { color: colors.inkSoft }]}>{copy.home.prosLead}</Text>
        <View style={{ gap: 10 }}>
          {copy.pros.benefits.map(([title]) => (
            <View key={title} style={styles.inkItem}>
              <Ionicons name="checkmark" size={20} color={colors.brand} />
              <Text style={styles.inkItemText}>{title}</Text>
            </View>
          ))}
        </View>
        <Button onInk onPress={() => nav.push("pros")}>{copy.home.prosButton}</Button>
      </View>

      <View style={styles.section}>
        <H2>{copy.home.faqTitle}</H2>
        <Faq items={copy.home.faqKeys.map((key) => copy.help.items[key])} />
        <LinkText onPress={() => nav.push("help")}>{copy.home.faqMore}</LinkText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { padding: space.page, paddingTop: 24, gap: 18 },
  // The web frame's hard offset shadow, drawn as a block behind the frame.
  sheetWrap: { marginTop: 8, marginRight: 8, marginBottom: 8 },
  sheetShadow: { position: "absolute", top: 8, left: 8, right: -8, bottom: -8, borderRadius: radius.lg, backgroundColor: colors.sheet2 },
  sheetFrame: { borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.sheet },
  schedule: { borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, overflow: "hidden" },
  scheduleRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: colors.paper },
  scheduleDivider: { borderTopWidth: 1, borderTopColor: colors.line2 },
  scheduleTitle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  section: { paddingHorizontal: space.page, paddingVertical: 40, gap: 18 },
  sectionSheet: { backgroundColor: colors.sheet },
  sectionInk: { backgroundColor: colors.ink },
  feature: { gap: 10, paddingTop: 4 },
  featureArt: { width: 168, borderWidth: 1, borderColor: colors.line },
  status: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusDot: { width: 9, height: 9, borderRadius: 5 },
  statusOpen: { backgroundColor: colors.ok },
  statusSoon: { backgroundColor: colors.line2 },
  statusText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink2 },
  featureCard: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.paper },
  checklistCard: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 20, gap: 14, backgroundColor: colors.paper },
  inkItem: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  inkItemText: { flex: 1, fontFamily: fonts.medium, fontSize: 16, lineHeight: 23, color: colors.paper },
});
