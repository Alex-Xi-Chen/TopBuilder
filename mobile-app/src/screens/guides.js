import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { copy } from "../web/content";
import { guides, guidesUpdated } from "../web/guides";
import { serviceKeys } from "../web/data";
import { useApp } from "../app-context";
import { colors, fonts, leading, radius, type } from "../theme";
import { Actions, Button, Chip, ChipRow, H2, H3, ListLink, P, PageHead, Photo, Screen, Vignette } from "../ui";
import { serviceImage } from "./shared";

function matchingGuides(queryText, category) {
  const words = queryText.toLowerCase().split(/\s+/).filter(Boolean);
  return guides.filter((guide) => {
    if (category && guide.category !== category) return false;
    if (!words.length) return true;
    const text = `${guide.title} ${guide.summary} ${copy.services[guide.category]} ${guide.sections.map(([heading]) => heading).join(" ")}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function GuidesScreen({ route }) {
  const { nav } = useApp();
  const category = route.params?.service || "";
  // The page's own: a link that opens the guides anew shows them without an old search.
  const [queryText, setQuery] = useState("");
  const list = useMemo(() => matchingGuides(queryText, category), [queryText, category]);
  const searching = queryText.trim().length > 0;
  const groups = serviceKeys.filter((key) => list.some((guide) => guide.category === key));

  return (
    <Screen>
      <PageHead title={copy.guides.title} lead={copy.guides.lead} />
      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.ink3} />
        <TextInput
          value={queryText}
          onChangeText={setQuery}
          placeholder={copy.guides.search}
          placeholderTextColor={colors.ink3}
          style={styles.searchInput}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={copy.guides.search}
          clearButtonMode="while-editing"
        />
      </View>
      <ChipRow>
        <Chip active={!category} onPress={() => nav.setParams({ service: "" })}>{copy.guides.all}</Chip>
        {serviceKeys.map((key) => (
          <Chip key={key} active={category === key} onPress={() => nav.setParams({ service: key })}>{copy.serviceShort[key]}</Chip>
        ))}
      </ChipRow>
      <Text style={styles.count} accessibilityLiveRegion="polite">{copy.guides.count(list.length, guides.length)}</Text>
      {!list.length ? (
        <View style={styles.empty}>
          <P>{copy.guides.empty}</P>
          <Button variant="secondary" onPress={() => setQuery("")}>{copy.guides.clear}</Button>
        </View>
      ) : searching ? (
        <View>
          {list.map((guide) => (
            <ListLink key={guide.id} title={guide.title} summary={guide.summary} tag={copy.serviceShort[guide.category]} onPress={() => nav.push("guide", { id: guide.id })} />
          ))}
        </View>
      ) : (
        groups.map((key) => (
          <View key={key} style={styles.group}>
            <View style={styles.groupHead}>
              <Vignette service={key} style={styles.groupArt} />
              <View style={{ flex: 1, gap: 4 }}>
                <H3>{copy.services[key]}</H3>
                <Text style={type.small}>{copy.serviceBlurb[key]}</Text>
              </View>
            </View>
            <View>
              {list
                .filter((guide) => guide.category === key)
                .map((guide) => (
                  <ListLink key={guide.id} title={guide.title} summary={guide.summary} onPress={() => nav.push("guide", { id: guide.id })} />
                ))}
            </View>
            <Pressable onPress={() => nav.openTab("checklists", { service: key })} style={styles.groupLink} accessibilityRole="link">
              <Ionicons name="checkbox-outline" size={18} color={colors.ink} />
              <Text style={styles.groupLinkText}>{copy.guides.nextChecklist(copy.serviceShort[key].toLowerCase())}</Text>
            </Pressable>
          </View>
        ))
      )}
    </Screen>
  );
}

export function GuideScreen({ route }) {
  const { nav } = useApp();
  const guide = guides.find((item) => item.id === route.params?.id);
  if (!guide) {
    return (
      <Screen>
        <PageHead title={copy.notFound.title} lead={copy.notFound.lead} />
        <Button onPress={() => nav.openTab("guides")}>{copy.nav.guides}</Button>
      </Screen>
    );
  }
  const short = copy.serviceShort[guide.category].toLowerCase();
  const sameType = guides.filter((item) => item.category === guide.category);
  const more = sameType.filter((item) => item.id !== guide.id);

  return (
    <Screen>
      <Pressable onPress={() => nav.openTab("guides", { service: guide.category })} accessibilityRole="link" style={styles.crumbs}>
        <Text style={styles.crumbText}>{copy.guides.breadcrumb}</Text>
        <Ionicons name="chevron-forward" size={14} color={colors.ink3} />
        <Text style={styles.crumbText}>{copy.services[guide.category]}</Text>
      </Pressable>
      <Text style={type.h1} accessibilityRole="header">{guide.title}</Text>
      <Text style={styles.meta}>{`${copy.guides.minutes(guide.minutes)}  ·  ${copy.guides.updated(guidesUpdated)}`}</Text>
      <Text style={type.lead}>{guide.summary}</Text>
      <Photo name={serviceImage[guide.category]} />
      <View style={styles.toc}>
        <Text style={styles.tocTitle}>{copy.guides.toc}</Text>
        {guide.sections.map(([heading], index) => (
          <Text key={heading} style={styles.tocItem}>{`${index + 1}. ${heading}`}</Text>
        ))}
      </View>
      {guide.sections.map(([heading, body]) => (
        <View key={heading} style={{ gap: 8 }}>
          <H2 style={{ fontSize: 21, lineHeight: leading(26) }}>{heading}</H2>
          <P style={{ fontSize: 17, lineHeight: leading(27) }}>{body}</P>
        </View>
      ))}
      <View style={styles.takeaways}>
        <H3>{copy.guides.takeaways}</H3>
        {guide.takeaways.map((text) => (
          <View key={text} style={styles.takeaway}>
            <Ionicons name="checkmark" size={20} color={colors.ink} />
            <P style={{ flex: 1 }}>{text}</P>
          </View>
        ))}
      </View>
      <View style={{ gap: 14 }}>
        <H2>{copy.guides.nextTitle}</H2>
        <Actions>
          <Button onPress={() => nav.openTab("match", { service: guide.category })}>{copy.guides.nextMatch}</Button>
          <Button variant="secondary" onPress={() => nav.openTab("checklists", { service: guide.category })}>{copy.guides.nextChecklist(short)}</Button>
        </Actions>
      </View>
      {more.length ? (
        <View style={{ gap: 4 }}>
          <H3>{copy.guides.more(short)}</H3>
          {more.map((item) => (
            <ListLink key={item.id} compact title={item.title} onPress={() => nav.replace("guide", { id: item.id })} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderWidth: 1.5, borderColor: colors.field, borderRadius: radius.md, paddingHorizontal: 14 },
  searchInput: { flex: 1, minHeight: 48, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  count: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink2 },
  empty: { gap: 14, alignItems: "flex-start", padding: 20, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.sheet },
  group: { gap: 6, paddingTop: 8 },
  groupHead: { flexDirection: "row", gap: 14, alignItems: "center", paddingBottom: 8, borderBottomWidth: 2, borderBottomColor: colors.ink },
  groupArt: { width: 96 },
  groupLink: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12 },
  groupLinkText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink, textDecorationLine: "underline", textDecorationColor: colors.brandDeep },
  crumbs: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4 },
  crumbText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink2 },
  meta: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink3 },
  toc: { borderLeftWidth: 3, borderLeftColor: colors.brand, paddingLeft: 14, gap: 6 },
  tocTitle: { fontFamily: fonts.semibold, fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: colors.ink3 },
  tocItem: { fontFamily: fonts.medium, fontSize: 15, lineHeight: leading(21), color: colors.ink2 },
  takeaways: { gap: 12, padding: 20, borderRadius: radius.lg, backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.line },
  takeaway: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
});
