// Account → Reviews: the user's finished jobs, grouped by where their reviews
// stand, as on the website (LiveReviewsPanel and LiveReviewCard in
// src/main.js), with its text, and the screen that writes a review
// (LiveReviewForm). The store (reviews-store.js) loads the jobs and keeps what
// is being written; a contractor who is also a homeowner sees both kinds of job.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import { copy } from "../web/content";
import { onPublicProfile, otherSide, reviewDeadline, toMillis } from "../web/reviews";
import { useApp } from "../app-context";
import { clientRatingOf, liveStage } from "../reviews-data";
import { ClientRatingCard, NoReview, plain, ReviewPair, ReviewSide, scoreLabels, StarInput } from "../review-parts";
import { draftErrors, TEXT_MAX, writeCopy } from "../review-writing";
import { STALE_AFTER } from "../reviews-store";
import { colors, fonts, radius, type } from "../theme";
import { Button, Card, Check, Field, FieldError, LinkText, ListLink, Notice, P, Screen } from "../ui";
import { formatDate, serviceKeys } from "./shared";

const order = ["write", "sent", "published", "closed", "upcoming"];

// "" for anything but the app's own keys: a job's service is typed by staff in
// the console, so it can be any text, even "constructor", which every object has.
const serviceLabel = (key) => (serviceKeys.includes(key) ? copy.services[key] : "");

// Shown by Account for its Reviews tab; pull-to-refresh is the Account
// screen's (see AccountScreen).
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
  const { nav, reviews, reviewDraft, reviewsData } = useApp();
  const live = copy.liveReviews;
  const { job, role, own, other } = item;
  const homeowner = role === "homeowner";
  // The other side of the job, by the name staff entered for it. Without one
  // the name is left out (the role label, if any, stays), and the sentences
  // say "the contractor" or "the client".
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
    // Sent, and not stored: the send failed, or the app was closed before it
    // was through (see sendReviewDraft in reviews-store.js). Not while it is
    // still on its way, which the app has said. The button opens the draft.
    const unsent = reviewDraft(job.id).sentAt !== null && !reviewsData.isSending(reviews.uid, item);
    body = (
      <>
        {other.state === "hidden" ? (
          <Notice icon="eye-off-outline">{opening(live.theyWroteHidden(name, deadline))}</Notice>
        ) : (
          <Notice icon="time-outline">{live.deadline(deadline)}</Notice>
        )}
        {unsent ? <Notice icon="alert-circle-outline">{writeCopy.unsent}</Notice> : null}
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
        {named || label ? <Party label={label} name={named} uid={homeowner ? plain(job.contractorUid) : ""} /> : null}
        {meta ? <Text style={styles.metaText}>{meta}</Text> : null}
      </View>
      {body}
    </Card>
  );
}

// The other party, after the role label when there is one: a homeowner's
// contractor links to their profile; a contractor's client is plain text, as a
// homeowner has no profile, and so is a contractor whose uid staff left out or
// typed as something other than text. Without a name, only the label is shown.
function Party({ label, name, uid }) {
  const { nav } = useApp();
  const words = (
    <>
      {label ? <Text style={styles.partyLabel}>{name ? `${label}: ` : label}</Text> : null}
      {name ? <Text style={uid ? styles.partyLink : styles.partyName}>{name}</Text> : null}
    </>
  );
  if (!uid || !name) return <Text style={styles.party}>{words}</Text>;
  return (
    <Pressable onPress={() => nav.push("contractor", { uid })} accessibilityRole="link" hitSlop={{ top: 12, bottom: 12 }} style={styles.partyPress}>
      <Text style={styles.party}>{words}</Text>
    </Pressable>
  );
}

// Writing a review, on a screen of its own (a job's card pushes it with
// { jobId }): the website's form (LiveReviewForm), with its text, and a check
// box for the Terms, which the app asks for with each review. Each change goes
// to the job's draft at once (see reviews-store.js), so nothing written is
// lost on the way to the Terms and back, or when the app is closed. A job that
// is not there, or not to be reviewed now, shows that the reviews could not be
// loaded, with Back. Once a load shows the review stored (sent after this
// screen stopped waiting, or from another device), the screen gives way to
// Account → Reviews, where the job's card says where it stands.
export function WriteReviewScreen({ params }) {
  const app = useApp();
  const { nav, reviews } = app;
  const live = copy.liveReviews;
  const scrollRef = useRef(null);
  // Where each field is in the scroll view, to show the first with an error.
  const places = useRef({});
  const mounted = useRef(true);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const item = reviews.items.find((entry) => entry.job.id === params?.jobId);
  const stored = !!item?.own;
  const stage = item ? liveStage(item, Date.now()) : null;
  // Only a card that offers to write the review opens this screen, so a job
  // "closed" here passed its deadline, by this device's clock, after that:
  // while the form was open, under the Terms, or behind another tab. The form
  // stays, as on the website (shownStage): the server decides whether the
  // review is accepted, and lateNote says so.
  const writing = !stored && (stage === "write" || stage === "closed");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (stored) nav.openTab("account", { tab: "reviews" });
  }, [stored, nav]);

  if (!writing) {
    if (stored) return null; // giving way to Account → Reviews (above)
    // Right after signing in, the jobs are still on their way.
    if (!item && reviews.uid && (reviews.status === "idle" || reviews.status === "loading")) {
      return (
        <Screen>
          <P style={{ color: colors.ink3 }}>{live.reviewsLoading}</P>
        </Screen>
      );
    }
    return (
      <Screen>
        <View style={styles.empty}>
          <P>{live.loadFailed}</P>
          <Button variant="secondary" onPress={nav.back}>Back</Button>
        </View>
      </Screen>
    );
  }

  const { job, role } = item;
  const homeowner = role === "homeowner";
  const draft = app.reviewDraft(job.id);
  const title = plain(job.title);
  const late = Date.now() >= reviewDeadline(job);

  // Each change goes to the draft, and takes away its field's error.
  function change(patch) {
    app.setReviewDraft(job.id, patch);
    setErrors((shown) => Object.fromEntries(Object.entries(shown).filter(([key]) => !(key in patch))));
  }
  const rateArea = (index) => (score) => change({ scores: draft.scores.map((value, at) => (at === index ? score : value)) });
  const toggleAgreed = () => change({ agreed: !draft.agreed });
  const openTerms = () => nav.push("terms");
  const place = (key) => (event) => {
    places.current[key] = event.nativeEvent.layout.y;
  };

  // As the website's submitLiveReview: each error under its field, the first
  // scrolled to and announced; or, without any, the review sent (see
  // sendReviewDraft in reviews-store.js), then Account → Reviews once it is
  // stored. Otherwise the screen stays, with the draft.
  async function send() {
    const found = draftErrors(draft, role);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      scrollRef.current?.scrollTo({ y: Math.max(0, (places.current[first] ?? 0) - 12), animated: true });
      AccessibilityInfo.announceForAccessibility(found[first]);
      return;
    }
    setBusy(true);
    let sent = false;
    try {
      sent = await app.sendReviewDraft(item, { rating: draft.rating, scores: draft.scores, text: draft.text });
    } finally {
      if (mounted.current) setBusy(false);
    }
    if (sent && mounted.current) nav.openTab("account", { tab: "reviews" });
  }

  return (
    <Screen scrollRef={scrollRef}>
      <View style={styles.writeHead}>
        <Text style={type.h1} accessibilityRole="header">{copy.reviews.write}</Text>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Party label={homeowner ? "Your contractor" : "Your client"} name={plain(homeowner ? job.contractorName : job.homeownerDisplay)} uid="" />
      </View>
      <View onLayout={place("rating")}>
        <StarInput large label={copy.reviews.overall} value={draft.rating} onChange={(rating) => change({ rating })} error={errors.rating} />
      </View>
      <View onLayout={place("scores")} style={styles.areas}>
        {scoreLabels(role).map((label, index) => (
          <StarInput key={label} label={label} value={draft.scores[index]} onChange={rateArea(index)} />
        ))}
        {errors.scores ? <FieldError>{errors.scores}</FieldError> : null}
      </View>
      <View onLayout={place("text")} style={styles.textField}>
        <Field
          label={homeowner ? copy.reviews.text : live.clientText}
          hint={homeowner ? copy.reviews.textHint : live.clientTextHint}
          error={errors.text}
          value={draft.text}
          onChangeText={(text) => change({ text })}
          multiline
          maxLength={TEXT_MAX}
        />
        <Text style={styles.count} accessibilityLabel={writeCopy.countLabel(draft.text.length)}>{writeCopy.count(draft.text.length)}</Text>
      </View>
      {homeowner ? <Text style={styles.note}>{writeCopy.publicNote(job.contractorName, job.homeownerDisplay)}</Text> : null}
      <View onLayout={place("agreed")} style={styles.agree}>
        {/* VoiceOver and TalkBack reach the box as one element: the link in
            its label is offered as an action of its own, and a double tap
            always ticks the box, wherever the link is. */}
        <Check
          checked={draft.agreed}
          onToggle={toggleAgreed}
          accessibilityLabel={writeCopy.agree}
          accessibilityActions={[{ name: "activate" }, { name: "terms", label: writeCopy.openTerms }]}
          onAccessibilityAction={(event) => (event.nativeEvent.actionName === "terms" ? openTerms() : toggleAgreed())}
        >
          <Text style={type.body}>
            {writeCopy.agreeBefore}
            <LinkText onPress={openTerms}>{copy.auth.terms}</LinkText>
            {writeCopy.agreeAfter}
          </Text>
        </Check>
        {errors.agreed ? <FieldError>{errors.agreed}</FieldError> : null}
      </View>
      {late ? <Notice icon="time-outline">{live.lateNote}</Notice> : null}
      <Text style={type.small}>{live.sendNote}</Text>
      <View style={styles.formActions}>
        <Button variant="secondary" onPress={nav.back}>{copy.reviews.cancel}</Button>
        <Button onPress={send} busy={busy}>{busy ? live.sending : live.send}</Button>
      </View>
    </Screen>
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
  writeHead: { gap: 8, paddingTop: 8 },
  areas: { gap: 8 },
  textField: { gap: 4 },
  count: { alignSelf: "flex-end", fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink3, fontVariant: ["tabular-nums"] },
  note: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink2 },
  agree: { gap: 6 },
  formActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 4 },
});
