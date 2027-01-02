// Your requests: those sent from this account, each on a card of its own, newest first. When
// they load is known in stores/requests.js, what their words are in format.js.
import React, { useCallback, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { texts } from "../app-copy";
import { plain, requestParts, requestWords } from "../format";
import { open } from "../nav/open";
import { account, requests } from "../stores";
import { useStore } from "../stores/use-store";
import { useTextSize } from "../text-size";
import { colors, type, wholeAddress } from "../theme";
import { goodNews, Group, Heading, Nothing, Row, Screen, Text, useLine, usePull } from "../ui";
import { copy } from "../web/content";
import { MATCH_ID } from "../web/data";
import { LoggedOut } from "./account";

// `requestId`: the page opens at the card of that request, as from its row on Home.
export function RequestsScreen({ route }) {
  const { requestId } = route.params || {};
  const ready = useStore(account.store, (now) => now.ready);
  const { uid, status, items } = useStore(requests.store);
  const scrollRef = useRef(null);
  const refreshControl = usePull(() => requests.pull());
  useFocusEffect(useCallback(() => requests.seen(), []));
  const openHere = ({ nativeEvent: { layout } }) => scrollRef.current?.openAt(layout.y);

  let page;
  if (!ready) page = <Nothing>{copy.account.loading}</Nothing>;
  else if (!uid) page = <LoggedOut />;
  else if (status === "failed") page = <Nothing action={[copy.liveReviews.retry, requests.again]}>{copy.account.messagesFailed}</Nothing>;
  else if (status !== "ready") page = <Nothing>{copy.account.messagesLoading}</Nothing>;
  else if (!items.length) page = <Nothing action={[copy.account.messagesEmptyButton, () => open.request()]}>{copy.account.messagesEmpty}</Nothing>;
  else {
    page = items.map((item) => (
      <View key={item.id} onLayout={item.id === requestId ? openHere : undefined}>
        <Request request={item} />
      </View>
    ));
  }
  return (
    <Screen scrollRef={scrollRef} refreshControl={refreshControl}>
      {page}
    </Screen>
  );
}

// What somebody wrote, and beneath it what they chose, a row for each. (Staff may have written a
// second line of the same name.) An older version of the app and of the website sent requests to
// one contractor.
function Request({ request }) {
  const { title, sent, status, answered } = requestWords(request);
  const { words, facts } = requestParts(request.message);
  const contractor = request.contractorId === MATCH_ID ? "" : plain(request.contractorName);
  return (
    <Group>
      <View style={styles.card}>
        <View style={styles.first}>
          <Heading style={styles.title}>{title}</Heading>
          {status ? <Text style={[styles.status, answered && goodNews]}>{status}</Text> : null}
        </View>
        {contractor ? <Text style={type.second}>{copy.account.requestTo(contractor)}</Text> : null}
        {sent ? <Text style={type.second}>{sent}</Text> : null}
        {answered ? <Answer email={plain(request.email)} /> : null}
        <Text style={styles.message}>{words}</Text>
      </View>
      {facts.map(([name, value], index) => <Row key={index} title={name} value={value} />)}
    </Group>
  );
}

// Where the answer is, as the app shows none: answers come by email.
function Answer({ email }) {
  const words = texts.account.answer(email);
  const [size, line] = [useTextSize(), useLine()];
  return (
    <Text accessibilityLabel={words} style={styles.answer}>
      {wholeAddress(words, styles.answer.fontSize * size, line - 2 * styles.card.padding)}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4, padding: 16 },
  // How it stands is beside the type of project, or beneath it where there is no room for both.
  first: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4 },
  title: { flexGrow: 1, flexShrink: 1 },
  status: { ...type.second, flexShrink: 1, fontWeight: "600", color: colors.ink2 },
  answer: { ...type.second, color: colors.ink },
  message: { ...type.body, marginTop: 4 },
});
