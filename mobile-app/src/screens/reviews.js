// Account → Reviews: the user's finished jobs, grouped by where their reviews
// stand, as on the website (LiveReviewsPanel and LiveReviewCard in
// src/main.js), with its text. The store (reviews-store.js) loads them; a
// contractor who is also a homeowner sees both kinds of job.
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { copy } from "../web/content";
import { onPublicProfile, otherSide, reviewDeadline, toMillis } from "../web/reviews";
import { useApp } from "../app-context";
import { clientRatingOf, liveStage } from "../reviews-data";
import { ClientRatingCard, NoReview, plain, ReviewPair, ReviewSide } from "../review-parts";
import { STALE_AFTER } from "../reviews-store";
import { colors, fonts, radius, type } from "../theme";
import { Button, Card, ListLink, Notice, P } from "../ui";
import { formatDate, serviceKeys } from "./shared";

const order = ["write", "sent", "published", "closed", "upcoming"];

// "" for anything but the app's own keys: a job's service is typed by staff in
// the console, so it can be any text, even "constructor", which every object has.
const serviceLabel = (key) => (serviceKeys.includes(key) ? copy.services[key] : "");

// Pull-to-refresh on Account while Reviews is shown: the list stays until the
// new one comes, under the spinner.
export function useReviewsRefresh() {
  const { reloadReviews } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    reloadReviews({ quiet: true }).finally(() => setRefreshing(false));
  }, [reloadReviews]);
  return { refreshing, onRefresh };
}

export function ReviewsPanel() {
  const { nav, reviews, reloadReviews } = useApp();
  const live = copy.liveReviews;

  // Each time the tab is shown (not each time `reviews` changes): loaded again
  // if the last load failed, or quietly once what it shows is old.
  useEffect(() => {
    if (reviews.status === "error") reloadReviews();
    else if (reviews.status === "ready" && Date.now() - reviews.loadedAt > STALE_AFTER) reloadReviews({ quiet: true });
  }, []);

  if (reviews.status === "error") {
    return (
      <View style={styles.empty}>
        <P>{live.loadFailed}</P>
        <Button variant="secondary" onPress={() => reloadReviews()}>{live.retry}</Button>
      </View>
    );
  }
  if (reviews.status !== "ready") return <P style={{ color: colors.ink3 }}>{live.reviewsLoading}</P>;

  const { isContractor, items, uid } = reviews;
  const profile = isContractor ? <ListLink title={live.yourProfile} onPress={() => nav.push("contractor", { uid })} compact /> : null;
  if (!items.length) {
    return (
      <View style={styles.panel}>
        {profile}
        <View style={styles.empty}><P>{copy.reviews.empty}</P></View>
      </View>
    );
  }
  const now = Date.now();
  const groups = Object.fromEntries(order.map((stage) => [stage, []]));
  items.forEach((item) => groups[liveStage(item, now)].push(item));
  const titles = { write: copy.reviews.waitingTitle, sent: live.sentTitle, published: copy.reviews.publishedTitle, closed: live.closedTitle, upcoming: live.upcomingTitle };
  const homeownerItems = items.filter((item) => item.role === "homeowner");
  // Someone with jobs on both sides is told on each card which side they were on.
  const bothRoles = isContractor && homeownerItems.length > 0 && homeownerItems.length < items.length;
  return (
    <View style={styles.panel}>
      {profile}
      {homeownerItems.length ? <ClientRatingCard rating={clientRatingOf(items)} note={live.clientRatingNote} none={live.clientRatingNone} /> : null}
      {order
        .filter((stage) => groups[stage].length)
        .map((stage) => (
          <View key={stage} style={styles.group}>
            <Text style={type.h3} accessibilityRole="header">{titles[stage]}</Text>
            {groups[stage].map((item) => <JobCard key={item.job.id} item={item} stage={stage} now={now} roleLabel={bothRoles} />)}
          </View>
        ))}
    </View>
  );
}

function JobCard({ item, stage, now, roleLabel }) {
  const { nav } = useApp();
  const live = copy.liveReviews;
  const { job, role, own, other } = item;
  const homeowner = role === "homeowner";
  // The other side of the job, by the name staff entered for it. Without one
  // it is left out, and the sentences say "the contractor" or "the client".
  const named = plain(homeowner ? job.contractorName : job.homeownerDisplay);
  const name = named || (homeowner ? "the contractor" : "the client");
  const opening = (sentence) => (named ? sentence : sentence.charAt(0).toUpperCase() + sentence.slice(1));
  const deadline = formatDate(reviewDeadline(job));
  const completed = formatDate(toMillis(job.completedAt));
  const title = plain(job.title);
  const label = roleLabel ? (homeowner ? "Your contractor" : "Your client") : "";
  // A service staff typed wrong is left out, not shown as an empty gap.
  const meta = [serviceLabel(job.service), stage === "upcoming" ? "" : copy.reviews.completed(completed)].filter(Boolean).join("  ·  ");
  const mine = <ReviewSide label={copy.reviews.youWrote} review={own} side={role} />;
  const theirs = other.state === "visible" ? <ReviewSide label={opening(copy.reviews.theyWrote(name))} review={other.review} side={otherSide(role)} theirs /> : null;

  let body;
  if (stage === "write") {
    body = (
      <>
        {other.state === "hidden" ? (
          <Notice icon="eye-off-outline">{opening(live.theyWroteHidden(name, deadline))}</Notice>
        ) : (
          <Notice icon="time-outline">{live.deadline(deadline)}</Notice>
        )}
        <Button onPress={() => nav.push("writeReview", { jobId: job.id })}>{copy.reviews.write}</Button>
      </>
    );
  } else if (stage === "sent") {
    body = (
      <>
        <Notice tone="ok" icon="checkmark-circle-outline">{live.sent(name, deadline)}</Notice>
        <ReviewPair>{mine}</ReviewPair>
      </>
    );
  } else if (stage === "published") {
    // Only once the homeowner's own review is on the profile: paired, which a
    // device clock behind the server's cannot hide, or visible by now.
    const onProfile = homeowner && onPublicProfile(own, now);
    body = (
      <>
        <ReviewPair>
          {mine}
          {theirs || <NoReview label={opening(copy.reviews.theyWrote(name))} text={opening(live.didNotReview(name))} />}
        </ReviewPair>
        {onProfile ? <Text style={type.small}>{live.onProfile}</Text> : null}
      </>
    );
  } else if (stage === "closed") {
    body = (
      <>
        <P>{live.closed(deadline)}</P>
        {theirs ? <ReviewPair>{theirs}</ReviewPair> : null}
      </>
    );
  } else {
    body = <P>{live.upcoming(completed)}</P>;
  }

  return (
    <Card style={styles.card}>
      {title ? <Text style={styles.title} accessibilityRole="header">{title}</Text> : null}
      <View style={styles.meta}>
        {named ? <Party label={label} name={named} uid={homeowner ? plain(job.contractorUid) : ""} /> : null}
        {meta ? <Text style={styles.metaText}>{meta}</Text> : null}
      </View>
      {body}
    </Card>
  );
}

// The other party: a homeowner's contractor links to their profile; a
// contractor's client is plain text, as a homeowner has no profile, and so is
// a contractor whose uid staff left out or typed as something other than text.
function Party({ label, name, uid }) {
  const { nav } = useApp();
  const words = (
    <>
      {label ? <Text style={styles.partyLabel}>{`${label}: `}</Text> : null}
      <Text style={uid ? styles.partyLink : styles.partyName}>{name}</Text>
    </>
  );
  if (!uid) return <Text style={styles.party}>{words}</Text>;
  return (
    <Pressable onPress={() => nav.push("contractor", { uid })} accessibilityRole="link" hitSlop={{ top: 12, bottom: 12 }} style={styles.partyPress}>
      <Text style={styles.party}>{words}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 24 },
  group: { gap: 14 },
  empty: { gap: 14, alignItems: "flex-start", padding: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.line2, borderRadius: radius.lg },
  card: { gap: 12, padding: 16 },
  title: { fontFamily: fonts.semibold, fontSize: 19, lineHeight: 25, color: colors.ink },
  meta: { gap: 4 },
  metaText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink3 },
  party: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, color: colors.ink },
  partyPress: { alignSelf: "flex-start" },
  partyLabel: { fontFamily: fonts.regular, color: colors.ink2 },
  partyName: { fontFamily: fonts.semibold, color: colors.ink },
  partyLink: { fontFamily: fonts.semibold, color: colors.ink, textDecorationLine: "underline", textDecorationColor: colors.brandDeep },
});
