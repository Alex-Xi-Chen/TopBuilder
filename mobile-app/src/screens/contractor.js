// A contractor's public profile, as on the website (LiveProfilePage in
// src/main.js), with its text: the business details staff approved, and the
// reviews homeowners have published, with their average. Account → Reviews
// opens it with { uid }: a homeowner's job card from the contractor's name, and
// a contractor's "Your public profile". reviewsData.loadProfile reads it (see
// reviews-data.js): only an active contractor with a name is shown; any other
// is not available here, as the website does not find it. Requests go to
// TopBuilder, which matches each project with a contractor, so the bar at the
// foot of the screen opens Get matched, with the website's note to name the
// contractor in the request.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { copy } from "../web/content";
import { summarize, toMillis } from "../web/reviews";
import { useApp } from "../app-context";
import { onReturnToForeground } from "../foreground";
import { plain, ScoreBars, Stars } from "../review-parts";
import { colors, fonts, radius, space, type } from "../theme";
import { Button, H2, H3, P, Screen } from "../ui";
import { formatMonth, serviceLabel } from "./shared";

// The app's own words: the website shows its page for an address it does not know.
const missingText = "This profile is not available.";

// Only the top screen of a stack is drawn, so a profile left for How it works,
// Ask or another tab is drawn from scratch when it is back on top. The
// profiles loaded since the app started are kept here, by contractor id, with
// when each came: one opened again is shown at once, where it was (see
// params.scrollY), as the website shows a profile opened again, and once it
// is more than PROFILE_FRESH old, it is loaded again, quietly: it stays on
// screen until the new one comes. As on the website, a profile that could not
// be loaded, or whose reviews could not, is loaded again, showing that it is
// loading; so is one no longer available. They are public, the same for
// everyone, so they stay when someone else signs in.
const profiles = new Map();
const PROFILE_FRESH = 60000;
// Loads are numbered in the order they begin: what a load brings is kept only
// if no load begun after it has come back first.
let loads = 0;

// `profile` as loadProfile gave it, or { status: "error" } when the load
// failed; what it shows is kept, and a contractor no longer available is
// forgotten. A failure leaves what was kept: the next time the profile is
// opened, it is shown and loaded again.
function keepProfile(uid, profile, loadedAt, load) {
  if ((profiles.get(uid)?.load ?? 0) > load) return;
  if (profile.status === "ready" && !profile.reviewsError) profiles.set(uid, { profile, loadedAt, load });
  else if (profile.status === "missing") profiles.set(uid, { profile: null, loadedAt, load });
}

// What the screen shows: `profile` is what loadProfile gave ({ status "ready"
// or "missing", contractor, reviews, reviewsError }), { status: "error" } when
// the load failed, or null until the first load comes. `loadedAt`: when it
// came. `reloading`: a quiet load is on its way (see load).
const loading = { profile: null, loadedAt: 0, reloading: false };
function shownFirst(uid) {
  const kept = profiles.get(uid);
  return kept?.profile ? { profile: kept.profile, loadedAt: kept.loadedAt, reloading: false } : loading;
}

// Whether a profile on screen is to be loaded again: once it is old, or when
// its reviews could not be loaded.
const stale = ({ profile, loadedAt }) => profile.reviewsError === true || Date.now() - loadedAt > PROFILE_FRESH;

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

export function ContractorScreen({ params }) {
  const { nav, reviewsData, toast } = useApp();
  const live = copy.liveReviews;
  const uid = params?.uid;
  const scrollRef = useRef(null);
  const [shown, setShown] = useState(() => shownFirst(uid));
  // The latest of `shown`, for what happens between redraws.
  const shownNow = useRef(shown);
  const [pulling, setPulling] = useState(false);
  // This screen's newest load: what any other brings is not shown.
  const newest = useRef(0);
  const mounted = useRef(true);
  // How far the profile is scrolled. As on WriteReviewScreen, the offset is
  // kept in the params, a moment after it stops moving and as How it works or
  // Get matched opens, and gone back to when the profile is drawn again.
  const offset = useRef(params?.scrollY || 0);
  const restoring = useRef(offset.current > 0);
  const keeping = useRef(null);

  const show = useCallback((next) => {
    shownNow.current = next;
    setShown(next);
  }, []);

  // Loads the profile; resolves once the load is over. A quiet load keeps the
  // profile on screen until the new one comes, and, as the website does when
  // it refreshes an open profile, keeps it when the new one could not be
  // loaded, or its reviews could not; a contractor no longer available comes
  // down at once. Pull-to-refresh (`asked`) then says so. Any other load
  // shows that it is loading.
  const load = useCallback(
    async ({ quiet = false, asked = false } = {}) => {
      const id = (loads += 1);
      newest.current = id;
      const before = shownNow.current;
      const keep = quiet && before.profile?.status === "ready";
      show(keep ? { ...before, reloading: true } : loading);
      let profile;
      try {
        profile = await reviewsData.loadProfile(uid);
      } catch (error) {
        console.warn("Could not load the profile", uid, error?.code || error);
        profile = { status: "error" };
      }
      const loadedAt = Date.now();
      keepProfile(uid, profile, loadedAt, id);
      if (!mounted.current || newest.current !== id) return;
      if (keep && (profile.status === "error" || profile.reviewsError)) {
        show({ ...shownNow.current, reloading: false });
        if (asked) toast(profile.status === "error" ? live.failed : live.reviewsFailed);
        return;
      }
      show({ profile, loadedAt, reloading: false });
    },
    [uid, reviewsData, show, toast],
  );

  // Opened: the profile kept from before is shown (see profiles), and loaded
  // again once it is old; without one, it is loaded.
  useEffect(() => {
    mounted.current = true;
    const opened = shownNow.current;
    if (!opened.profile) load();
    else if (stale(opened)) load({ quiet: true });
    return () => {
      mounted.current = false;
      clearTimeout(keeping.current);
    };
  }, [load]);

  // Back in the foreground (see foreground.js), as when opened again: reviews
  // may have been published meanwhile. A profile that could not be loaded is
  // tried again.
  useEffect(
    () =>
      onReturnToForeground(AppState, () => {
        const now = shownNow.current;
        if (now.profile?.status === "error") load();
        else if (now.profile?.status === "ready" && stale(now)) load({ quiet: true });
      }),
    [load],
  );

  function pull() {
    setPulling(true);
    load({ quiet: true, asked: true }).finally(() => {
      if (mounted.current) setPulling(false);
    });
  }

  function scrolled(event) {
    offset.current = event.nativeEvent.contentOffset.y;
    clearTimeout(keeping.current);
    keeping.current = setTimeout(() => nav.setParams({ scrollY: offset.current }), 300);
  }
  function keepPlace() {
    clearTimeout(keeping.current);
    nav.setParams({ scrollY: offset.current });
  }
  // Drawn again: back to where it was, once the profile is drawn. Not when it
  // could not be loaded, or is no longer available.
  function sized() {
    const status = shownNow.current.profile?.status;
    if (!restoring.current || !status) return;
    restoring.current = false;
    if (status === "ready") scrollRef.current?.scrollTo({ y: offset.current, animated: false });
  }
  function openHow() {
    keepPlace();
    nav.push("how", { section: "reviews" });
  }
  function request() {
    keepPlace();
    nav.openTab("match");
  }

  const { profile } = shown;
  let body;
  if (!profile) {
    body = <P style={{ color: colors.ink3 }}>{live.loading}</P>;
  } else if (profile.status === "error") {
    body = (
      <View style={styles.empty}>
        <P>{live.failed}</P>
        <Button variant="secondary" onPress={() => load()}>{live.retry}</Button>
      </View>
    );
  } else if (profile.status !== "ready") {
    body = (
      <View style={styles.empty}>
        <P>{missingText}</P>
        <Button variant="secondary" onPress={nav.back}>Back</Button>
      </View>
    );
  } else {
    body = <ContractorProfile uid={uid} profile={profile} reloading={shown.reloading} onRetry={() => load({ quiet: true })} onHow={openHow} />;
  }

  // The scroll view has the pull-to-refresh control whatever it shows, so
  // that the screen keeps one shape (see AccountScreen).
  return (
    <View style={styles.page}>
      <Screen
        scrollRef={scrollRef}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.ink3} colors={[colors.ink]} />}
        onScroll={scrolled}
        onScrollEndDrag={scrolled}
        onMomentumScrollEnd={scrolled}
        scrollEventThrottle={100}
        onContentSizeChange={sized}
      >
        {body}
      </Screen>
      {profile?.status === "ready" ? <RequestBar name={profile.contractor.name} onRequest={request} /> : null}
    </View>
  );
}

// The profile, from top to bottom: the contractor, the average of the
// reviews and of each area, the intro, the services and area, how reviews
// work, and the reviews, newest first. `reloading` while a quiet load is on
// its way, which `onRetry` starts when the reviews could not be loaded.
// `onHow` opens How it works at its reviews step.
function ContractorProfile({ uid, profile, reloading, onRetry, onHow }) {
  const live = copy.liveReviews;
  const { contractor, reviews, reviewsError } = profile;
  // Null when there is nothing to average, and when the list could not be
  // loaded: then nothing but the "could not be loaded" line is shown.
  const summary = reviewsError ? null : summarize(reviews, copy.reviews.categories.length);
  const average = summary ? summary.rating.toFixed(1) : "";
  const services = contractor.services.map(serviceLabel).filter(Boolean).join(", ");
  // The paragraphs staff typed, split at line breaks.
  const intro = contractor.intro.split(/\n+/).map((text) => text.trim()).filter(Boolean);
  let list;
  if (reviewsError) {
    list = (
      <View style={styles.empty}>
        <P>{live.reviewsFailed}</P>
        <Button variant="secondary" busy={reloading} onPress={onRetry}>{live.retry}</Button>
      </View>
    );
  } else if (summary) {
    list = <View style={styles.list}>{reviews.map((review) => <ProfileReview key={review.id} review={review} />)}</View>;
  } else {
    list = (
      <View style={styles.empty}>
        <P>{live.noReviews}</P>
      </View>
    );
  }
  return (
    <>
      <View style={styles.head}>
        <View style={[styles.monogram, { backgroundColor: toneOf(uid) }]} aria-hidden>
          <Text style={styles.monogramText} maxFontSizeMultiplier={1.4}>{initials(contractor.name)}</Text>
        </View>
        <Text style={[type.h1, styles.name]} accessibilityRole="header">{contractor.name}</Text>
      </View>
      {summary ? (
        <View style={styles.summary}>
          <View style={styles.total}>
            {/* Read as one: the average out of 5. */}
            <View style={styles.average} accessible accessibilityRole="image" accessibilityLabel={copy.reviews.outOfFive(average)}>
              <View style={styles.averageRow} aria-hidden>
                <Stars value={summary.rating} size={22} />
                <Text style={styles.averageText}>{average}</Text>
              </View>
            </View>
            <Text style={styles.count}>{live.reviewCount(summary.count)}</Text>
          </View>
          <View style={styles.breakdown}>
            <Text style={styles.miniTitle} accessibilityRole="header">{copy.reviews.breakdown}</Text>
            <ScoreBars labels={copy.reviews.categories} scores={summary.scores} />
          </View>
        </View>
      ) : null}
      {intro.length ? <View style={styles.intro}>{intro.map((text, index) => <P key={index}>{text}</P>)}</View> : null}
      {services || contractor.area ? (
        <View style={styles.facts}>
          {services ? <Fact label={live.servicesLabel} value={services} /> : null}
          {contractor.area ? <Fact label={live.areaLabel} value={contractor.area} /> : null}
        </View>
      ) : null}
      <View style={styles.how}>
        <H3>{copy.reviews.howTitle}</H3>
        <Text style={styles.howText}>{copy.reviews.howText}</Text>
        <Pressable onPress={onHow} accessibilityRole="link" style={({ pressed }) => [styles.howLink, pressed && { opacity: 0.6 }]}>
          <Text style={styles.howLinkText}>{copy.reviews.howLink}</Text>
        </Pressable>
      </View>
      <View style={styles.reviews}>
        <H2>{live.reviewsTitle}</H2>
        {list}
      </View>
    </>
  );
}

function Fact({ label, value }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

// One review, as the website's ReviewCard on a profile: its stars and text,
// then who wrote it (the name staff entered for the job: a first name and a
// last initial), the service, left out when the app does not know it, and the
// month it was written. Staff can change a review by hand: anything but text
// is shown as nothing.
function ProfileReview({ review }) {
  const text = plain(review.text);
  const name = plain(review.authorDisplay);
  const details = [serviceLabel(review.service), formatMonth(toMillis(review.createdAt))].filter(Boolean).join("  ·  ");
  return (
    <View style={styles.review}>
      <Stars value={review.rating} />
      {text ? <Text style={styles.reviewText}>{text}</Text> : null}
      {name || details ? (
        <Text style={styles.by}>
          {name ? <Text style={styles.byName}>{name}</Text> : null}
          {name && details ? "  ·  " : ""}
          {details}
        </Text>
      ) : null}
    </View>
  );
}

// At the foot of the screen, under the profile as it scrolls: requests go to
// TopBuilder, so the button opens Get matched, and the note says to name the
// contractor in the request.
function RequestBar({ name, onRequest }) {
  const live = copy.liveReviews;
  return (
    <View style={styles.bar}>
      <View style={styles.barInner}>
        <Button block onPress={onRequest}>{live.request}</Button>
        <Text style={type.small}>{live.requestNote(name)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  empty: { gap: 14, alignItems: "flex-start", padding: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.line2, borderRadius: radius.lg },
  head: { flexDirection: "row", alignItems: "center", gap: 16, paddingTop: 8 },
  monogram: { width: 64, height: 64, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  monogramText: { fontFamily: fonts.display, fontSize: 22, color: colors.ink, letterSpacing: -0.4 },
  name: { flex: 1 },
  summary: { gap: 20 },
  total: { gap: 4 },
  average: { alignSelf: "flex-start" },
  averageRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  averageText: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: colors.ink },
  count: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink2 },
  breakdown: { gap: 10 },
  miniTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: colors.ink },
  intro: { gap: 14 },
  facts: { gap: 16, borderTopWidth: 3, borderTopColor: colors.ink, paddingTop: 18 },
  fact: { gap: 4 },
  factLabel: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.ink3 },
  factValue: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 23, color: colors.ink },
  how: { gap: 10, padding: 18, borderRadius: radius.lg, backgroundColor: colors.sheet },
  howText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink2 },
  // At least 44 points tall to touch: the room above and below its words
  // reaches into the box's gap and padding, short of the text above.
  howLink: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginTop: -6, marginBottom: -10 },
  howLinkText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink, textDecorationLine: "underline", textDecorationColor: colors.brandDeep },
  reviews: { gap: 14 },
  list: { borderBottomWidth: 1, borderBottomColor: colors.line2 },
  review: { gap: 10, paddingVertical: 20, borderTopWidth: 1, borderTopColor: colors.line2 },
  reviewText: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 25, color: colors.ink },
  by: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink3 },
  byName: { fontFamily: fonts.bold, color: colors.ink },
  bar: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.paper },
  barInner: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: space.page, paddingVertical: 12, gap: 8 },
});
