// Home: the person's own renovation. What it shows, and the words, are worked out in
// home-view.js; here they are drawn, and pressed.
import React, { useCallback, useContext, useRef, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { BegunRequest } from "../app-context";
import { texts } from "../app-copy";
import { homeView } from "../home-view";
import { open } from "../nav/open";
import { useReviews } from "../reviews-store";
import { account, checklists, messages, requests } from "../stores";
import { useStore } from "../stores/use-store";
import { useTextSize } from "../text-size";
import { colors, LARGE_TEXT_SCALE, radius, type } from "../theme";
import { Bar, Button, Group, HouseDrawing, Icon, Row, Screen, Text, WholeWords } from "../ui";
import { copy } from "../web/content";
import { guides } from "../web/guides";
import { TourCard } from "./tour";

const { home } = texts;
const guideTitle = (id) => guides.find((guide) => guide.id === id).title;

export function HomeScreen() {
  const known = useStore(account.store, ({ ready }) => ready);
  const uid = useStore(account.store, ({ uid: id }) => id);
  const sent = useStore(requests.store);
  const lists = useStore(checklists.store);
  const { reviews, sending, unsent, now, reloadReviews } = useReviews();
  const fontScale = useTextSize();
  const view = homeView({
    now,
    account: { ready: known, uid },
    requests: sent,
    reviews: { ...reviews, sending },
    unsent,
    lists,
    request: useContext(BegunRequest),
    send: "", // until Task 14 gives the request a store of its own
    largeText: fontScale > LARGE_TEXT_SCALE,
  });

  // Each time Home comes into view: the requests again if they are old or could not be
  // loaded, and the reviews if they could not. Both without a word, and not while Home
  // is loading them already: `trying` counts its loads of the reviews.
  const latest = useRef(null);
  latest.current = { status: reviews.status, reloadReviews };
  const trying = useRef(0);
  async function tryReviews() {
    trying.current += 1;
    try {
      return await latest.current.reloadReviews({ quiet: true });
    } finally {
      trying.current -= 1;
    }
  }
  useFocusEffect(
    useCallback(() => {
      requests.seen();
      if (latest.current.status === "error" && !trying.current) tryReviews();
    }, []),
  );

  // The person asks for them: by pulling the page down, or with Try again for what is
  // missing. What is there stays until it has come, and if it does not, one message says so.
  const [pulled, setPulled] = useState(false);
  const [pressed, setPressed] = useState(false);
  async function reload(setWaiting, missing = "both") {
    setWaiting(true);
    const came = await Promise.all([
      missing === "reviews" || requests.pull({ tell: false }),
      missing === "requests" || tryReviews(),
    ]);
    if (came.includes(false)) messages.say(home.notRefreshed);
    setWaiting(false);
  }
  const problem = view.problem ? (
    <View style={styles.problem}>
      <Text style={[type.row, styles.problemText]}>{home.notLoaded[view.problem]}</Text>
      <View style={styles.shrinks}>
        <Button size="sm" variant="secondary" busy={pressed} onPress={() => reload(setPressed, view.problem)}>{copy.liveReviews.retry}</Button>
      </View>
    </View>
  ) : null;
  const ofReviews = view.problem !== "requests" && problem;
  const ofRequests = view.problem === "requests" && problem;

  return (
    <Screen
      wide
      contentStyle={styles.page}
      refreshControl={<RefreshControl refreshing={pulled} onRefresh={() => reload(setPulled)} tintColor={colors.ink3} colors={[colors.ink]} />}
    >
      {view.account === "loading" ? <Text style={type.second}>{copy.account.loading}</Text> : null}
      {view.drawing ? <HouseDrawing style={styles.house} /> : null}
      {view.lead ? <Text style={type.body}>{home.lead}</Text> : null}

      {view.todo.length || ofReviews ? (
        <Group title={view.todo.length ? home.toDo : ""} action={view.todoMore ? [home.seeAllOf(view.todoMore), () => open.reviews()] : null}>
          {view.todo.map(({ jobId, title, detail }) => (
            <Row key={jobId} left={<Icon name="star-outline" size={22} color={colors.ink} />} title={title} detail={detail} onPress={() => open.writeReview(jobId)} opens={false} />
          ))}
          {ofReviews}
        </Group>
      ) : null}

      <GetMatched {...view.block} />

      {view.requests || ofRequests ? (
        <Group title={copy.account.messagesTitle} action={[home.seeAll, () => open.requests()]}>
          {view.requests === "loading" ? <Loading>{copy.account.messagesLoading}</Loading> : view.requests?.map(({ id, title, detail, status }) => (
            <Row key={id} title={title} detail={detail} value={status} onPress={() => open.requests(id)} />
          ))}
          {ofRequests}
        </Group>
      ) : null}

      <Group title={home.checklist}>
        <YourChecklist list={view.checklist} />
      </Group>

      <Group title={copy.nav.guides} action={[home.seeAll, () => open.tab("GuidesTab")]}>
        {view.guides.map((id) => (
          <Row key={id} title={guideTitle(id)} onPress={() => open.guide(id)} />
        ))}
      </Group>

      <TourCard />
    </Screen>
  );
}

// The way to the request's form, the only orange block on Home.
function GetMatched({ title, detail }) {
  return (
    <Pressable
      onPress={() => open.request()}
      accessibilityRole="button"
      accessibilityLabel={[title, detail].filter(Boolean).join(", ")}
      style={({ pressed }) => [styles.match, pressed && styles.matchPressed]}
    >
      <WholeWords less={2 * 16} style={styles.matchTitle}>{title}</WholeWords>
      {detail ? <Text style={styles.matchDetail}>{detail}</Text> : null}
    </Pressable>
  );
}

function YourChecklist({ list }) {
  if (list === "loading") return <Loading>{home.checklistLoading}</Loading>;
  if (!list) return <Row title={home.start} detail={home.startNote} onPress={() => open.tab("ChecklistsTab")} />;
  const { service, title, done, total, state, next } = list;
  return (
    <Row title={title} value={state} label={[title, state, next].filter(Boolean).join(", ")} onPress={() => open.checklist(service)}>
      <View style={styles.progress}>
        {done ? <Bar done={done} total={total} /> : null}
        {next ? <Text style={type.second}>{next}</Text> : null}
      </View>
    </Row>
  );
}

// In a group whose rows are on their way: as tall as a row with two lines, so that as
// little as possible moves when they come.
function Loading({ children }) {
  return (
    <View style={styles.loading}>
      <Text style={type.second}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 24 },
  // No wider, so that the orange block is on the first screen of the smallest iPhone too.
  house: { width: "100%", maxWidth: 300, alignSelf: "center" },
  match: { minHeight: 64, justifyContent: "center", gap: 4, padding: 16, borderRadius: radius.lg, backgroundColor: colors.brand },
  matchPressed: { backgroundColor: colors.brandDeep },
  matchTitle: type.heading,
  matchDetail: { ...type.second, color: colors.ink },
  progress: { gap: 8 },
  loading: { minHeight: 68, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 12 },
  // The button stands beside the words where there is room for both.
  problem: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  problemText: { flexGrow: 1, flexShrink: 1 },
  shrinks: { flexShrink: 1 },
});
