// A contractor's public profile, as on the website (LiveProfilePage in
// src/main.js), with its text: the business details staff approved, and the
// reviews homeowners have published, with their average. Reviews opens it with
// { uid }: a homeowner's job card from the contractor's name, and a contractor's
// "Your public profile". reviewsData.loadProfile reads it (see reviews-data.js):
// only an active contractor with a name is shown; any other is not available
// here, as the website does not find it. Requests go to TopBuilder, which matches
// each project with a contractor, so "Send a request" opens its form, with the
// website's note to name the contractor in the request.
import React, { useCallback, useRef, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { texts } from "../app-copy";
import { useApp } from "../app-context";
import { onReturnToForeground } from "../foreground";
import { formatMonth, plain, serviceLabel } from "../format";
import { moderationCopy } from "../moderation";
import { useTitleOnceGone } from "../nav/header";
import { open } from "../nav/open";
import { ReportButton, ScoreBars, Stars, useReportOrBlock } from "../review-parts";
import { messages } from "../stores";
import { useTextSize } from "../text-size";
import { colors, fonts, LARGE_TEXT_SCALE, longestWord, radius, type } from "../theme";
import { BottomBar, Button, Group, Heading, Nothing, PageTitle, Row, Screen, Text, useLine, usePull } from "../ui";
import { copy } from "../web/content";
import { summarize, toMillis } from "../web/reviews";

const live = copy.liveReviews;

// The profiles loaded since the app started are kept here, by contractor id:
// one opened again is shown at once, and loaded again, quietly: it stays on
// screen until the new one comes. The website loads one again only once it is
// a minute old, as it listens meanwhile for the reviews published; the app
// does not listen, so it loads a profile each time it comes into view (after
// How it works, say, which lies over it meanwhile) and when the app is back in
// the foreground, as the design has it (on focus, on return to the foreground,
// on pull-to-refresh).
// A profile that could not be loaded, or whose reviews could not, is not
// kept, and neither is one no longer available: opened again, it shows that
// it is loading. They are public, the same for everyone, so they stay when
// someone else signs in.
const profiles = new Map();
// Loads are numbered in the order they begin: what a load brings is kept only
// if no load begun after it has come back first.
let loads = 0;

// `profile` as loadProfile gave it, or { status: "error" } when the load
// failed; what it shows is kept, and a contractor no longer available is
// forgotten. A failure leaves what was kept: the next time the profile is
// opened, it is shown and loaded again.
function keepProfile(uid, profile, load) {
  if ((profiles.get(uid)?.load ?? 0) > load) return;
  if (profile.status === "ready" && !profile.reviewsError) profiles.set(uid, { profile, load });
  else if (profile.status === "missing") profiles.set(uid, { profile: null, load });
}

// What the screen shows: `profile` is what loadProfile gave ({ status "ready"
// or "missing", contractor, reviews, reviewsError }), { status: "error" } when
// the load failed, or null until the first load comes. `reloading`: a quiet
// load is on its way (see load).
const loading = { profile: null, reloading: false };
function shownFirst(uid) {
  const kept = profiles.get(uid);
  return kept?.profile ? { profile: kept.profile, reloading: false } : loading;
}

// How wide the monogram is, and how far from it the name stands. With large text, and where the
// longest word of the name has no room beside the monogram, the name is beneath it.
const MONOGRAM = 64;
const GAP = 16;

// The contractor's initials, as the website's monogram shows them: the first
// letters of the first two words of the name, once anything but A to Z, digits
// and spaces is left out.
const initials = (name) =>
  name
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

// A colour of its own for each contractor, the same on every visit: the
// website's (the monogram's .tone-0 to .tone-5 in src/styles.css).
const tones = ["#dfe9f5", "#ffe2a8", "#dcecdb", "#f6dccf", "#e6e0f3", "#d6ecec"];
const toneOf = (uid) => tones[[...uid].reduce((sum, char) => sum + char.charCodeAt(0), 0) % tones.length];

export function ContractorScreen({ route }) {
  const { uid } = route.params || {};
  const { reviewsData } = useApp();
  const navigation = useNavigation();
  const [shown, setShown] = useState(() => shownFirst(uid));
  // The latest of `shown`, for what happens between redraws.
  const shownNow = useRef(shown);
  // This screen's newest load: what any other brings is not shown.
  const newest = useRef(0);

  const show = useCallback((next) => {
    shownNow.current = next;
    setShown(next);
  }, []);

  // Loads the profile; resolves once the load is over. A quiet load keeps
  // what is on screen until the new one comes, with Try again busy, if shown.
  // As the website does when it refreshes an open profile, it also keeps a
  // profile when the new one could not be loaded, or its reviews could not
  // (and a profile that could not be loaded when it still cannot); a
  // contractor no longer available comes down at once. A load the person
  // asked for (`asked`: pull-to-refresh, Try again) then says so while the
  // profile is in view, as nothing else on screen changes. A load with nothing
  // on screen yet shows that it is loading.
  const load = useCallback(
    async ({ quiet = false, asked = false } = {}) => {
      const id = (loads += 1);
      newest.current = id;
      const before = shownNow.current;
      const keep = quiet && before.profile !== null;
      show(keep ? { ...before, reloading: true } : loading);
      let profile;
      try {
        profile = await reviewsData.loadProfile(uid);
      } catch (error) {
        console.warn("Could not load the profile", uid, error?.code || error);
        profile = { status: "error" };
      }
      keepProfile(uid, profile, id);
      if (newest.current !== id) return;
      if (keep && (profile.status === "error" || (profile.reviewsError && before.profile.status === "ready"))) {
        show({ ...shownNow.current, reloading: false });
        if (asked && navigation.isFocused()) messages.say(profile.status === "error" ? live.failed : live.reviewsFailed);
        return;
      }
      show({ profile, reloading: false });
    },
    [uid, reviewsData, navigation, show],
  );

  // In view, and back in the foreground while it is (see foreground.js):
  // loaded, quietly, as reviews may have been published meanwhile; the profile
  // kept from before (see profiles) is on screen until the new one comes.
  useFocusEffect(
    useCallback(() => {
      load({ quiet: true });
      return onReturnToForeground(AppState, () => load({ quiet: true }));
    }, [load]),
  );

  // Pulled down, or Try again, on the profile or on its reviews: the screen stays as it is
  // until the new one comes, and says so if that fails too (see load).
  const again = () => load({ quiet: true, asked: true });
  const refreshControl = usePull(again);

  const { profile, reloading } = shown;
  const ready = profile?.status === "ready";
  const name = ready ? profile.contractor.name : "";
  const onHead = useTitleOnceGone(name);
  let page;
  if (!profile) page = <Nothing>{live.loading}</Nothing>;
  else if (ready) page = <Profile uid={uid} profile={profile} reloading={reloading} onRetry={again} onHead={onHead} />;
  else if (profile.status === "error") page = <Nothing action={[live.retry, again]} busy={reloading}>{live.failed}</Nothing>;
  else page = <Nothing>{texts.contractor.missing}</Nothing>;
  const request = (
    <BottomBar line={live.requestNote(name)}>
      <Button block onPress={() => open.request()}>{live.request}</Button>
    </BottomBar>
  );
  return (
    <Screen contentStyle={styles.page} refreshControl={refreshControl} bottom={ready ? request : null}>
      {page}
    </Screen>
  );
}

// The profile, from top to bottom: the contractor, the average of the
// reviews and of each area, the intro, the services and area, how reviews
// work, and the reviews, newest first. `reloading` while a quiet load is on
// its way, which `onRetry` starts when the reviews could not be loaded.
// `onHead` is the `onLayout` of the part with the name, for the title in the bar.
function Profile({ uid, profile, reloading, onRetry, onHead }) {
  const { contractor, reviews, reviewsError } = profile;
  const room = useLine() - MONOGRAM - GAP;
  const beneath = useTextSize() > LARGE_TEXT_SCALE || longestWord(contractor.name, type.pageTitle.fontSize) > room;
  const { hidden, canReport, reportOrBlock } = useReportOrBlock();
  // Null when there is nothing to average, and when the list could not be
  // loaded: then nothing but the "could not be loaded" line is shown. The
  // reviews of people blocked on this phone count too, though each is shown
  // as one line: the average and the count are the profile's public figures.
  const summary = reviewsError ? null : summarize(reviews, copy.reviews.categories.length);
  const services = contractor.services.map(serviceLabel).filter(Boolean).join(", ");
  // The paragraphs staff typed, split at line breaks.
  const intro = contractor.intro.split(/\n+/).map((text) => text.trim()).filter(Boolean);
  let list;
  if (reviewsError) {
    list = (
      <View style={styles.words}>
        <Text style={type.body}>{live.reviewsFailed}</Text>
        <Button variant="secondary" busy={reloading} onPress={onRetry}>{live.retry}</Button>
      </View>
    );
  } else if (summary) {
    list = reviews.map((review) =>
      hidden(review) ? (
        <Text key={review.id} style={[type.second, styles.words]}>{moderationCopy.hidden}</Text>
      ) : (
        <Review key={review.id} review={review} onReport={canReport(review) ? () => reportOrBlock(review.id, review) : undefined} />
      ),
    );
  } else {
    list = <Text style={[type.body, styles.words]}>{live.noReviews}</Text>;
  }
  return (
    <>
      <View style={[styles.head, beneath && styles.headBeneath]} onLayout={onHead}>
        <View style={[styles.monogram, { backgroundColor: toneOf(uid) }]} aria-hidden>
          <Text style={styles.monogramText} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{initials(contractor.name)}</Text>
        </View>
        <PageTitle style={!beneath && styles.name} beside={beneath ? 0 : MONOGRAM + GAP}>{contractor.name}</PageTitle>
      </View>
      {summary ? <Scores summary={summary} /> : null}
      {intro.length ? <View style={styles.intro}>{intro.map((text, index) => <Text key={index} style={type.body}>{text}</Text>)}</View> : null}
      {services || contractor.area ? (
        <Group>
          {services ? <Row title={live.servicesLabel} value={services} /> : null}
          {contractor.area ? <Row title={live.areaLabel} value={contractor.area} /> : null}
        </Group>
      ) : null}
      <Group title={copy.reviews.howTitle}>
        <Text style={[type.body, styles.words]}>{copy.reviews.howText}</Text>
        <Row title={copy.reviews.howLink} onPress={() => open.how("reviews")} />
      </Group>
      <Group title={live.reviewsTitle}>{list}</Group>
    </>
  );
}

// What the reviews come to: their average, how many they are, and the average of each area.
function Scores({ summary }) {
  const average = summary.rating.toFixed(1);
  return (
    <Group>
      <View style={styles.scores}>
        <View style={styles.total}>
          {/* Read as one: the average out of 5. */}
          <View style={styles.average} accessible accessibilityRole="image" accessibilityLabel={copy.reviews.outOfFive(average)}>
            <View style={styles.averageLine} aria-hidden>
              <Stars value={summary.rating} size={22} />
              <Text style={styles.averageText}>{average}</Text>
            </View>
          </View>
          <Text style={type.second}>{live.reviewCount(summary.count)}</Text>
        </View>
        <Heading style={type.h3}>{copy.reviews.breakdown}</Heading>
        <ScoreBars labels={copy.reviews.categories} scores={summary.scores} />
      </View>
    </Group>
  );
}

// A part of what a review says aloud, as a sentence of its own.
const sentence = (part) => (/[.!?…]$/.test(part) ? part : `${part}.`);

// One review, as the website's ReviewCard on a profile: its stars and text,
// then who wrote it (the name staff entered for the job: a first name and a
// last initial), the service, left out when the app does not know it, and the
// month it was written. Staff can change a review by hand: anything but text
// is shown as nothing. VoiceOver and TalkBack read it as one, in that order.
// `onReport`, on a review the viewer did not write, adds Report under it (see
// useReportOrBlock), beside that one element rather than in it, so that
// VoiceOver and TalkBack reach it on its own.
function Review({ review, onReport }) {
  const text = plain(review.text);
  const name = plain(review.authorDisplay);
  const service = serviceLabel(review.service);
  const month = formatMonth(toMillis(review.createdAt));
  const details = [service, month].filter(Boolean).join("  ·  ");
  const spoken = [copy.reviews.stars(review.rating), text, [name, service, month].filter(Boolean).join(", ")].filter(Boolean).map(sentence).join(" ");
  return (
    <View style={styles.review}>
      <View accessible accessibilityLabel={spoken}>
        <View style={styles.said} aria-hidden>
          <Stars value={review.rating} />
          {text ? <Text style={type.body}>{text}</Text> : null}
          {name || details ? (
            <Text style={type.second}>
              {name ? <Text style={styles.by}>{name}</Text> : null}
              {name && details ? "  ·  " : ""}
              {details}
            </Text>
          ) : null}
        </View>
      </View>
      {onReport ? <ReportButton name={name} onPress={onReport} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 28 },
  head: { flexDirection: "row", alignItems: "center", gap: GAP },
  headBeneath: { flexDirection: "column", alignItems: "flex-start" },
  monogram: { width: MONOGRAM, height: MONOGRAM, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line2, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  monogramText: { fontFamily: fonts.display, fontSize: 22, color: colors.ink, letterSpacing: -0.4 },
  name: { flex: 1 },
  scores: { gap: 12, padding: 16 },
  total: { gap: 4 },
  average: { alignSelf: "flex-start" },
  averageLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  averageText: { fontSize: 28, fontWeight: "700", lineHeight: 33, color: colors.ink },
  intro: { gap: 12 },
  words: { gap: 12, padding: 16 },
  review: { gap: 10, padding: 16 },
  said: { gap: 10 },
  by: { fontWeight: "600", color: colors.ink },
});
