// Guides: the first page of their tab with the search in its bar, the six guides of a type of
// project, and a guide. What the search finds is in ../guide-search.js.
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { texts } from "../app-copy";
import { countText, guidesOf, searchGuides, startHere } from "../guide-search";
import { useSearch, useTitleOnceGone } from "../nav/header";
import { open } from "../nav/open";
import { useTextSize } from "../text-size";
import { colors, markSize, radius, type } from "../theme";
import { announce, Beside, Button, Group, Heading, Icon, PageTitle, Photo, Row, Screen, SmallPrint, Text, Tile, Tiles } from "../ui";
import { copy } from "../web/content";
import { serviceImage, serviceKeys } from "../web/data";
import { guides, guidesUpdated } from "../web/guides";

const guideOf = (id) => guides.find((guide) => guide.id === id);
const checklistRow = (service) => <Row title={copy.guides.nextChecklist(copy.serviceShort[service].toLowerCase())} onPress={() => open.checklist(service)} />;

export function GuidesScreen() {
  const { typed, clear, page } = useSearch(copy.guides.search);
  return (
    <Screen wide {...page} contentStyle={styles.page}>
      {typed.trim() ? <Found typed={typed} onClear={clear} /> : (
        <>
          <Group title={copy.guides.featured}>
            {startHere.map((id) => (
              <Row key={id} title={guideOf(id).title} onPress={() => open.guide(id)} />
            ))}
          </Group>
          <View style={styles.types}>
            <Heading>{texts.guides.byProject}</Heading>
            <Tiles>
              {serviceKeys.map((service) => {
                const many = guidesOf(service).length;
                return <Tile key={service} service={service} detail={copy.guides.count(many, many)} onPress={() => open.guideType(service)} />;
              })}
            </Tiles>
          </View>
          <SmallPrint>{texts.guides.note}</SmallPrint>
        </>
      )}
    </Screen>
  );
}

// What the search has found, in the place of all else on the page. VoiceOver says how much
// that is once nobody has typed for half a second: it says every letter too, and would be
// cut off by the next one.
function Found({ typed, onClear }) {
  const found = searchGuides(typed);
  const count = countText(found.length);
  useEffect(() => {
    const timer = setTimeout(() => announce(count), 500);
    return () => clearTimeout(timer);
  }, [typed, count]);
  return (
    <View style={styles.found}>
      <Text style={type.second}>{count}</Text>
      {found.length ? (
        <Group>
          {found.map(({ id, title, summary, category }) => {
            const short = copy.serviceShort[category];
            return (
              <Row key={id} title={title} detail={summary} label={[title, summary, short].join(", ")} onPress={() => open.guide(id)}>
                <Text style={type.small}>{short}</Text>
              </Row>
            );
          })}
        </Group>
      ) : (
        <>
          <Text style={type.body}>{copy.guides.empty}</Text>
          <Button variant="secondary" onPress={onClear}>{copy.guides.clear}</Button>
        </>
      )}
    </View>
  );
}

export function GuideTypeScreen({ route }) {
  const { service } = route.params || {};
  const list = guidesOf(service);
  if (!list.length) return <NotThere />;
  return (
    <Screen>
      <Group>
        {list.map(({ id, title, summary }) => (
          <Row key={id} title={title} detail={summary} onPress={() => open.guide(id)} />
        ))}
      </Group>
      <Group>{checklistRow(service)}</Group>
    </Screen>
  );
}

export function GuideScreen({ route }) {
  const guide = guideOf(route.params?.id);
  return guide ? <Guide guide={guide} /> : <NotThere />;
}

function Guide({ guide: { id, title, summary, category, sections, takeaways } }) {
  const onTitle = useTitleOnceGone(title);
  const others = guidesOf(category).filter((other) => other.id !== id);
  const tick = markSize(20, useTextSize());
  return (
    <Screen>
      <PageTitle onLayout={onTitle}>{title}</PageTitle>
      <Text style={type.lead}>{summary}</Text>
      <Photo name={serviceImage[category]} />
      {sections.map(([heading, body]) => (
        <View key={heading} style={styles.section}>
          <Heading>{heading}</Heading>
          <Text style={type.body}>{body}</Text>
        </View>
      ))}
      <View style={styles.points}>
        <Heading>{copy.guides.takeaways}</Heading>
        {takeaways.map((point) => (
          <View key={point} style={styles.point}>
            <Beside look={type.body}><Icon name="checkmark" size={tick} color={colors.ink} /></Beside>
            <Text style={[type.body, styles.pointWords]}>{point}</Text>
          </View>
        ))}
      </View>
      <SmallPrint>{texts.guides.noteOf(guidesUpdated)}</SmallPrint>
      <Button block onPress={() => open.request(category)}>{copy.nav.match}</Button>
      <Group>{checklistRow(category)}</Group>
      <Group title={copy.guides.more(copy.serviceShort[category].toLowerCase())}>
        {others.map((other) => (
          <Row key={other.id} title={other.title} onPress={() => open.guide(other.id)} />
        ))}
      </Group>
    </Screen>
  );
}

// No link in the app leads to a guide or a type of project that there is not.
function NotThere() {
  return (
    <Screen>
      <PageTitle>{copy.notFound.title}</PageTitle>
      <Text style={type.lead}>{copy.notFound.lead}</Text>
      <Button onPress={() => open.tab("GuidesTab")}>{copy.nav.guides}</Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 24 },
  types: { gap: 8 },
  found: { gap: 12 },
  section: { gap: 6 },
  points: { gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: colors.sheet },
  point: { flexDirection: "row", gap: 10 },
  pointWords: { flex: 1 },
});
