// Account → Reviews: the user's finished jobs, grouped by where their reviews
// stand, as on the website (LiveReviewsPanel and LiveReviewCard in
// src/main.js), with its text, and the screen that writes a review
// (LiveReviewForm). The store (reviews-store.js) loads the jobs and keeps what
// is being written; a contractor who is also a homeowner sees both kinds of job.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { copy } from "../web/content";
import { onPublicProfile, otherSide, reviewDeadline, reviewId, toMillis } from "../web/reviews";
import { useApp } from "../app-context";
import { clientRatingOf, liveStage } from "../reviews-data";
import { BlockedSide, ClientRatingCard, NoReview, plain, ReviewPair, ReviewSide, scoreLabels, StarInput, useReportOrBlock } from "../review-parts";
import { agreeActions, draftErrors, reviewStored, TEXT_MAX, writeCopy } from "../review-writing";
import { STALE_AFTER } from "../reviews-store";
import { colors, fonts, radius, type } from "../theme";
import { Button, Card, Check, Field, FieldError, LinkText, ListLink, Notice, P, Screen } from "../ui";
import { formatDate, serviceLabel } from "./shared";

const order = ["write", "sent", "published", "closed", "upcoming"];

// Shown by Account for its Reviews tab; pull-to-refresh is the Account
// screen's (see AccountScreen). After a review is sent, Account opens it with
// the job's id (`showJob`): once the job's card is drawn in its new place, it
// is scrolled to (`scrollTo(y)`, y in Account's scroll view), as the website
// does (submitLiveReview), since other jobs may still be waiting above it.
// `onShown` then, or when the job is not in the list that came.
export function ReviewsPanel({ showJob, scrollTo, onShown }) {
  const { nav, reviews, reloadReviews } = useApp();
  const live = copy.liveReviews;
  // Where the panel is in the scroll view, the card's group in the panel,
  // and the card in its group: the card's place is their sum.
  const places = useRef({});

  // Each time the tab is shown (not each time `reviews` changes): loaded again
  // if the last load failed, or quietly once what it shows is old.
  useEffect(() => {
    if (reviews.status === "error") reloadReviews();
    else if (reviews.status === "ready" && Date.now() - reviews.loadedAt > STALE_AFTER) reloadReviews({ quiet: true });
  }, []);

  const listed = reviews.status === "ready" && reviews.items.some((item) => item.job.id === showJob);
  useEffect(() => {
    if (showJob && reviews.status === "ready" && !listed) onShown?.();
  }, [showJob, reviews.status, listed]);
  // Each layout below that the card's place depends on: once all three are known, it is shown.
  const placed = (key) => (event) => {
    places.current[key] = event.nativeEvent.layout.y;
    const { panel, group, card } = places.current;
    if (panel === undefined || group === undefined || card === undefined || places.current.shown) return;
    places.current.shown = true;
    scrollTo?.(Math.max(0, panel + group + card - 12));
    onShown?.();
  };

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
  const showing = listed && !places.current.shown;
  return (
    <View style={styles.panel} onLayout={showing ? placed("panel") : undefined}>
      {profile}
      {homeownerItems.length ? <ClientRatingCard rating={clientRatingOf(items)} note={live.clientRatingNote} none={live.clientRatingNone} /> : null}
      {order
        .filter((stage) => groups[stage].length)
        .map((stage) => {
          const holds = showing && groups[stage].some((item) => item.job.id === showJob);
          return (
            <View key={stage} style={styles.group} onLayout={holds ? placed("group") : undefined}>
              <Text style={type.h3} accessibilityRole="header">{titles[stage]}</Text>
              {groups[stage].map((item) => (
                <JobCard key={item.job.id} item={item} stage={stage} now={now} roleLabel={bothRoles} onLayout={holds && item.job.id === showJob ? placed("card") : undefined} />
              ))}
            </View>
          );
        })}
    </View>
  );
}

function JobCard({ item, stage, now, roleLabel, onLayout }) {
  const { nav, reviews, reviewDraft, reviewsData } = useApp();
  const { hidden, canReport, reportOrBlock } = useReportOrBlock();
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
  // The other side's review, with Report (see useReportOrBlock), or one line
  // in its place when its author is blocked on this phone. A contractor's
  // review of a homeowner is seen only by that homeowner, and can be reported
  // all the same.
  let theirs = null;
  if (other.state === "visible") {
    const report = canReport(other.review) ? () => reportOrBlock(reviewId(job.id, otherSide(role)), other.review) : undefined;
    theirs = hidden(other.review) ? (
      <BlockedSide />
    ) : (
      <ReviewSide label={opening(copy.reviews.theyWrote(name))} review={other.review} side={otherSide(role)} theirs onMore={report} />
    );
  }

  let body;
  if (stage === "write") {
    // Sent, and not stored: the connection failed, or the app was closed
    // before the send was through (a refusal takes the mark away, see
    // sendReviewDraft in reviews-store.js). Not while it is still on its way,
    // which the app has said. The button opens the draft.
    const unsent = reviewDraft(job.id).sentAt !== null && !reviewsData.isSending(reviews.uid, item);
    body = (
      <>
        {other.state === "hidden" ? (
          <Notice icon="eye-off-outline">{opening(live.theyWroteHidden(name, deadline))}</Notice>
        ) : (
          <Notice icon="time-outline">{live.deadline(deadline)}</Notice>
        )}
        {unsent ? <Notice icon="alert-circle-outline">{writeCopy.unsent}</Notice> : null}
        {/* Named with its job for VoiceOver and TalkBack: a list can have
            several of these buttons. */}
        <Button onPress={() => nav.push("writeReview", { jobId: job.id })} accessibilityLabel={`${copy.reviews.write}: ${title || name}`}>{copy.reviews.write}</Button>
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
    <Card style={styles.card} onLayout={onLayout}>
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
// lost on the way to the Terms and back, or when the app is closed; the form
// also comes back scrolled to where it was (`params.scrollY`). A job that is
// not there, or not to be reviewed now, shows that the reviews could not be
// loaded, with Back. Once the review is stored (sent after this screen
// stopped waiting, or from another device, and shown by a load), the screen
// gives way to Account → Reviews, where the job's card says where it stands.
export function WriteReviewScreen({ params }) {
  const app = useApp();
  const { nav, reviews } = app;
  const live = copy.liveReviews;
  const scrollRef = useRef(null);
  // Where each field is in the scroll view, to show the first with an error.
  const places = useRef({});
  // How far the form is scrolled. Only the top screen of a stack is drawn, so
  // after the Terms (the link by the check box), Ask or another tab, this
  // screen is drawn again from the top: the offset is kept in its params, a
  // moment after it stops moving and as the Terms open, and gone back to.
  const offset = useRef(params?.scrollY || 0);
  const restoring = useRef(offset.current > 0);
  const keeping = useRef(null);
  const mounted = useRef(true);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const jobId = params?.jobId;
  const item = reviews.items.find((entry) => entry.job.id === jobId);
  const stored = reviewStored(reviews, jobId);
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
      clearTimeout(keeping.current);
    };
  }, []);
  useEffect(() => {
    if (stored) nav.openTab("account", { tab: "reviews", jobId });
  }, [stored, nav, jobId]);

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
  const openTerms = () => {
    clearTimeout(keeping.current);
    nav.setParams({ scrollY: offset.current });
    nav.push("terms");
  };
  const place = (key) => (event) => {
    places.current[key] = event.nativeEvent.layout.y;
  };
  function scrolled(event) {
    offset.current = event.nativeEvent.contentOffset.y;
    clearTimeout(keeping.current);
    keeping.current = setTimeout(() => nav.setParams({ scrollY: offset.current }), 300);
  }
  // Drawn again: back to where it was, once the form has its height.
  function sized() {
    if (!restoring.current) return;
    restoring.current = false;
    scrollRef.current?.scrollTo({ y: offset.current, animated: false });
  }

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
    if (sent && mounted.current) nav.openTab("account", { tab: "reviews", jobId: job.id });
  }

  return (
    <Screen scrollRef={scrollRef} onScroll={scrolled} onScrollEndDrag={scrolled} onMomentumScrollEnd={scrolled} scrollEventThrottle={100} onContentSizeChange={sized}>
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
        {/* VoiceOver and TalkBack reach the box as one element, with the link
            in its label as an action of its own (see agreeActions). A double
            tap ticks the box, wherever the link is: VoiceOver's calls
            onAccessibilityTap, and TalkBack's is the "activate" action. Left
            to itself, VoiceOver would tap the middle of the box's row, which
            can be the link. */}
        <Check
          checked={draft.agreed}
          onToggle={toggleAgreed}
          accessibilityLabel={writeCopy.agree}
          accessibilityActions={agreeActions(Platform.OS)}
          onAccessibilityTap={toggleAgreed}
          onAccessibilityAction={(event) => {
            const { actionName } = event.nativeEvent;
            if (actionName === "terms") openTerms();
            else if (actionName === "activate") toggleAgreed();
          }}
        >
          <Text style={type.body}>
            {writeCopy.agreeBefore}
            <LinkText inline onPress={openTerms}>{copy.auth.terms}</LinkText>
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
  // At the accessibility text sizes the two buttons no longer fit side by side: the second goes below.
  formActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 4 },
});
