// Reviews, a page of Account's: the person's finished jobs, grouped by where their reviews
// stand, as on the website (LiveReviewsPanel and LiveReviewCard in src/main.js), with its
// text, and the screen that writes a review (LiveReviewForm). The store (reviews-store.js)
// loads the jobs and keeps what is being written; a contractor who is also a homeowner sees
// both kinds of job.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { copy } from "../web/content";
import { onPublicProfile, otherSide, reviewDeadline, reviewId, toMillis } from "../web/reviews";
import { useApp } from "../app-context";
import { Field, FieldError } from "../fields";
import { formatDate, plain, serviceLabel } from "../format";
import { open } from "../nav/open";
import { clientRatingOf, liveStage } from "../reviews-data";
import { BlockedSide, ClientRatingCard, NoReview, ReviewSide, scoreLabels, StarInput, useReportOrBlock } from "../review-parts";
import { agreeActions, draftErrors, reviewStored, TEXT_MAX, writeCopy } from "../review-writing";
import { STALE_AFTER, useReviews } from "../reviews-store";
import { account } from "../stores";
import { useStore } from "../stores/use-store";
import { colors, radius, type } from "../theme";
import { Button, Check, Group, Heading, LinkText, Notice, Nothing, P, PageTitle, Row, Screen, Text, usePull } from "../ui";
import { LoggedOut } from "./account";

const order = ["write", "sent", "published", "closed", "upcoming"];

// `jobId`: the page opens at the card of that job, as after its review has been sent: others
// may still be waiting above it. (The website does the same, in submitLiveReview.)
export function ReviewsScreen({ route }) {
  const { jobId } = route.params || {};
  const ready = useStore(account.store, (known) => known.ready);
  const { reviews, reloadReviews } = useReviews();
  const scrollRef = useRef(null);
  const refreshControl = usePull(() => reloadReviews({ quiet: true, asked: true }));
  const live = copy.liveReviews;

  // Each time the page comes into view (not each time the list changes): loaded again if
  // the last load failed, or quietly once what it shows is old.
  const latest = useRef(null);
  latest.current = { reviews, reloadReviews };
  useFocusEffect(
    useCallback(() => {
      const { reviews: shown, reloadReviews: reload } = latest.current;
      if (shown.status === "error") reload();
      else if (shown.status === "ready" && Date.now() - shown.loadedAt > STALE_AFTER) reload({ quiet: true });
    }, []),
  );

  let page;
  if (!ready) page = <Nothing>{copy.account.loading}</Nothing>;
  else if (!reviews.uid) page = <LoggedOut />;
  else if (reviews.status === "error") page = <Nothing action={[live.retry, () => reloadReviews()]}>{live.loadFailed}</Nothing>;
  else if (reviews.status !== "ready") page = <Nothing>{live.reviewsLoading}</Nothing>;
  else page = <Jobs jobId={jobId} scrollRef={scrollRef} />;
  return (
    <Screen scrollRef={scrollRef} contentStyle={styles.page} refreshControl={refreshControl}>
      {page}
    </Screen>
  );
}

function Jobs({ jobId, scrollRef }) {
  const { reviews, now } = useReviews();
  const { isContractor, items, uid } = reviews;
  const live = copy.liveReviews;
  // Where the groups are in the page, by their stage, and the card of `jobId` in its group.
  const groupsAt = useRef({}).current;
  const cardAt = useRef(undefined);

  const groups = Object.fromEntries(order.map((stage) => [stage, []]));
  items.forEach((item) => groups[liveStage(item, now)].push(item));
  const titles = { write: copy.reviews.waitingTitle, sent: live.sentTitle, published: copy.reviews.publishedTitle, closed: live.closedTitle, upcoming: live.upcomingTitle };
  const homeownerItems = items.filter((item) => item.role === "homeowner");
  // Someone with jobs on both sides is told on each card which side they were on.
  const bothRoles = isContractor && homeownerItems.length > 0 && homeownerItems.length < items.length;
  const wanted = order.find((stage) => groups[stage].some(({ job }) => job.id === jobId));
  const openHere = () => {
    if (groupsAt[wanted] !== undefined && cardAt.current !== undefined) scrollRef.current?.openAt(groupsAt[wanted] + cardAt.current);
  };
  return (
    <>
      {isContractor ? (
        <Group>
          <Row title={live.yourProfile} onPress={() => open.contractor(uid)} />
        </Group>
      ) : null}
      {homeownerItems.length ? <ClientRatingCard rating={clientRatingOf(items)} note={live.clientRatingNote} none={live.clientRatingNone} /> : null}
      {items.length ? null : <Nothing>{copy.reviews.empty}</Nothing>}
      {order
        .filter((stage) => groups[stage].length)
        .map((stage) => (
          <View
            key={stage}
            style={styles.group}
            onLayout={({ nativeEvent: { layout } }) => {
              groupsAt[stage] = layout.y;
              if (stage === wanted) openHere();
            }}
          >
            <Heading>{titles[stage]}</Heading>
            {groups[stage].map((item) => (
              <JobCard
                key={item.job.id}
                item={item}
                stage={stage}
                now={now}
                roleLabel={bothRoles}
                onLayout={
                  item.job.id === jobId
                    ? ({ nativeEvent: { layout } }) => {
                        cardAt.current = layout.y;
                        openHere();
                      }
                    : undefined
                }
              />
            ))}
          </View>
        ))}
    </>
  );
}

// One job: what it was, with whom, and how it stands with its two reviews, which follow
// one below the other.
function JobCard({ item, stage, now, roleLabel, onLayout }) {
  const { unsent } = useReviews();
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
    theirs = hidden(other.review) ? <BlockedSide /> : <ReviewSide label={opening(copy.reviews.theyWrote(name))} review={other.review} side={otherSide(role)} onMore={report} />;
  }

  let state = null; // in words
  let sides = [];
  let note;
  if (stage === "write") {
    // The button opens the draft, also of a review that may not have arrived.
    state = (
      <>
        {other.state === "hidden" ? (
          <Notice icon="eye-off-outline">{opening(live.theyWroteHidden(name, deadline))}</Notice>
        ) : (
          <Notice icon="time-outline">{live.deadline(deadline)}</Notice>
        )}
        {unsent.includes(job.id) ? <Notice icon="alert-circle-outline">{writeCopy.unsent}</Notice> : null}
        {/* Named with its job for VoiceOver and TalkBack: a list can have
            several of these buttons. */}
        <Button block onPress={() => open.writeReview(job.id)} accessibilityLabel={`${copy.reviews.write}: ${title || name}`}>{copy.reviews.write}</Button>
      </>
    );
  } else if (stage === "sent") {
    state = <Notice tone="ok" icon="checkmark-circle-outline">{live.sent(name, deadline)}</Notice>;
    sides = [mine];
  } else if (stage === "published") {
    sides = [mine, theirs || <NoReview label={opening(copy.reviews.theyWrote(name))} text={opening(live.didNotReview(name))} />];
    // Only once the homeowner's own review is on the profile: paired, which a
    // device clock behind the server's cannot hide, or visible by now.
    if (homeowner && onPublicProfile(own, now)) note = live.onProfile;
  } else if (stage === "closed") {
    state = <Text style={type.body}>{live.closed(deadline)}</Text>;
    if (theirs) sides = [theirs];
  } else {
    state = <Text style={type.body}>{live.upcoming(completed)}</Text>;
  }

  return (
    <View onLayout={onLayout}>
      <Group note={note}>
        <View style={styles.job}>
          <View style={styles.what}>
            {title ? <Heading style={type.h3}>{title}</Heading> : null}
            {named || label ? <Party label={label} name={named} uid={homeowner ? plain(job.contractorUid) : ""} /> : null}
            {meta ? <Text style={type.second}>{meta}</Text> : null}
          </View>
          {state}
        </View>
        {sides}
      </Group>
    </View>
  );
}

// The other party, after the role label when there is one: a homeowner's
// contractor links to their profile; a contractor's client is plain text, as a
// homeowner has no profile, and so is a contractor whose uid staff left out or
// typed as something other than text. Without a name, only the label is shown.
function Party({ label, name, uid }) {
  const words = (
    <>
      {label ? <Text style={styles.partyLabel}>{name ? `${label}: ` : label}</Text> : null}
      {name ? <Text style={uid ? styles.partyLink : styles.partyName}>{name}</Text> : null}
    </>
  );
  if (!uid || !name) return <Text style={type.row}>{words}</Text>;
  return (
    <Pressable onPress={() => open.contractor(uid)} accessibilityRole="link" hitSlop={{ top: 11, bottom: 11 }} style={({ pressed }) => [styles.partyPress, pressed && styles.partyPressed]}>
      <Text style={type.row}>{words}</Text>
    </Pressable>
  );
}

// Writing a review, on a screen of its own (a job's card pushes it with
// { jobId }): the website's form (LiveReviewForm), with its text, and a check
// box for the Terms, which the app asks for with each review. Each change goes
// to the job's draft at once (see reviews-store.js), so nothing written is
// lost when the form or the app is closed. A job that is not there, or not to
// be reviewed now, shows that the reviews could not be loaded, with Back.
// Once the review is stored (sent from here, or from another device and shown
// by a load), the screen gives way to Account → Reviews, where the job's card
// says where it stands: at once, or when it is in view again after the Terms.
export function WriteReviewScreen({ route }) {
  const app = useApp();
  const { nav, reviews } = app;
  const live = copy.liveReviews;
  const scrollRef = useRef(null);
  // Where each field is in the scroll view, to show the first with an error.
  const places = useRef({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const jobId = route.params?.jobId;
  const item = reviews.items.find((entry) => entry.job.id === jobId);
  const stored = reviewStored(reviews, jobId);
  const stage = item ? liveStage(item, Date.now()) : null;
  // Only a card that offers to write the review opens this screen, so a job
  // "closed" here passed its deadline, by this device's clock, after that:
  // while the form was open. The form stays, as on the website (shownStage):
  // the server decides whether the review is accepted, and lateNote says so.
  const writing = !stored && (stage === "write" || stage === "closed");

  const inView = useIsFocused();
  useEffect(() => {
    if (stored && inView) nav.openTab("account", { tab: "reviews", jobId });
  }, [stored, inView, nav, jobId]);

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
  // stored (above). Otherwise the screen stays, with the draft.
  async function send() {
    const found = draftErrors(draft, role);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      scrollRef.current?.scrollToPlace((places.current[first] ?? 0) - 12);
      AccessibilityInfo.announceForAccessibility(found[first]);
      return;
    }
    setBusy(true);
    try {
      await app.sendReviewDraft(item, { rating: draft.rating, scores: draft.scores, text: draft.text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scrollRef={scrollRef}>
      <View style={styles.writeHead}>
        <PageTitle>{copy.reviews.write}</PageTitle>
        {title ? <Text style={type.heading}>{title}</Text> : null}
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
  page: { gap: 28 },
  group: { gap: 12 },
  job: { gap: 12, padding: 16 },
  what: { gap: 4 },
  partyPress: { alignSelf: "flex-start", maxWidth: "100%" },
  partyPressed: { opacity: 0.6 },
  partyLabel: { color: colors.ink2 },
  partyName: { fontWeight: "600", color: colors.ink },
  partyLink: { fontWeight: "600", color: colors.link },

  // For the form of 1.2.0.
  empty: { gap: 14, alignItems: "flex-start", padding: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.line2, borderRadius: radius.lg },
  writeHead: { gap: 8, paddingTop: 8 },
  areas: { gap: 8 },
  textField: { gap: 4 },
  count: { alignSelf: "flex-end", fontSize: 14, lineHeight: 20, color: colors.ink3, fontVariant: ["tabular-nums"] },
  note: { fontSize: 15, lineHeight: 22, color: colors.ink2 },
  agree: { gap: 6 },
  // At the accessibility text sizes the two buttons no longer fit side by side: the second goes below.
  formActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 4 },
});
