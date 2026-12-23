// The pieces of two-way reviews the app shows: stars, stars to choose from,
// scores as bars, one side of a job's pair of reviews, and the client rating.
// They follow the website's (Stars, StarInput, ScoreList, LiveSide and
// ClientRatingCard in src/main.js), with its text, from content.js through
// sync-web. Report and Block, which only the app has, are here too (see
// moderation.js).
import React from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { copy } from "./web/content";
import { useApp } from "./app-context";
import { authorOf, blockedAuthor, blockNotice, moderationCopy, reportable, reportMessage, senderName } from "./moderation";
import { wellFormed } from "./reviews-data";
import { sendDocument } from "./services";
import { colors, fonts, LARGE_TEXT_SCALE, radius, type } from "./theme";
import { ask, FieldError } from "./ui";

// Homeowners rate the contractor in five areas, contractors the client in four.
export const scoreLabels = (side) => (side === "homeowner" ? copy.reviews.categories : copy.reviews.clientCategories);

// The count on the Account and Reviews tabs, in words, for VoiceOver and TalkBack.
export const toWrite = (n) => (n === 1 ? "1 review to write" : `${n} reviews to write`);

// Staff type jobs, and can change a review, in the console: a value meant as
// text that is anything else is shown as nothing, never handed to React.
export const plain = (value) => (typeof value === "string" ? value.trim() : "");

// The website's star icon: brand orange with an ink outline when on, white
// with a grey one when off.
const STAR = "m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z";

function Star({ on, size, strokeWidth = 1.4 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={STAR} fill={on ? colors.brand : colors.paper} stroke={on ? colors.ink : colors.ink3} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </Svg>
  );
}

// Five stars, read only: `value` of them on (an average to the nearest whole star).
export function Stars({ value, size = 18 }) {
  const shown = Number.isInteger(value) ? value : Number(value.toFixed(1));
  return (
    <View style={styles.stars} accessible accessibilityRole="image" accessibilityLabel={copy.reviews.stars(shown)}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} on={n <= Math.round(value)} size={size} />)}
    </View>
  );
}

// The smallest touch target a star to choose from has, in points.
const STAR_TARGET = 44;

// Five stars to choose a rating from 1 to 5, as the website's: a radio group
// named `label`, shown above the stars, each star a radio button of its own
// that says how many stars it gives. `value` is the rating chosen (0 for none
// yet): the stars up to it are on, and its star is the one checked (given as
// aria-checked, which React Native passes on as accessibilityState and the
// web build as the attribute). `error`, if any, is shown under the stars.
// `large` for the overall rating, which comes first.
export function StarInput({ label, value, onChange, error, large = false }) {
  const size = large ? 34 : 28;
  return (
    <View style={styles.starInput}>
      <Text style={large ? type.h3 : type.label}>{label}</Text>
      {/* The first star's outline lines up with the label; its target reaches into the margin. */}
      <View style={[styles.starRow, { marginLeft: -(STAR_TARGET - size) / 2 }]} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            accessibilityRole="radio"
            aria-checked={n === value}
            accessibilityLabel={copy.reviews.stars(n)}
            style={({ pressed }) => [styles.starTarget, pressed && { backgroundColor: colors.sheet }]}
          >
            <Star on={n <= value} size={size} strokeWidth={large ? 1.5 : 1.4} />
          </Pressable>
        ))}
      </View>
      {error ? <FieldError>{error}</FieldError> : null}
    </View>
  );
}

// The widths of a score bar's label and score at the default text size: the
// longest label, "Communication", and a score such as "4.3" fit with room to
// spare. Both grow with the text, as React Native scales it (fontScale).
const BAR_LABEL_WIDTH = 112;
const BAR_VALUE_WIDTH = 28;

// Scores out of 5 as labelled bars: a review's own (digits 0), or averages,
// with one decimal as the website shows them. The label and score columns
// widen with the phone's text size, so that a word or a score never breaks
// across lines and the bars still line up; at the accessibility text sizes,
// where a row cannot hold both and a bar, each label goes above its bar.
export function ScoreBars({ labels, scores, digits = 1 }) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > LARGE_TEXT_SCALE;
  return (
    <View style={styles.bars}>
      {labels.map((label, index) => {
        const score = scores[index];
        const shown = score.toFixed(digits);
        return (
          <View key={label} style={[styles.bar, stacked && styles.barStacked]} accessible accessibilityLabel={`${label}: ${copy.reviews.outOfFive(shown)}`}>
            <Text style={[styles.barLabel, !stacked && { width: BAR_LABEL_WIDTH * fontScale }]}>{label}</Text>
            <View style={[styles.barScore, !stacked && styles.barScoreBeside]}>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(score / 5) * 100}%` }]} />
              </View>
              <Text style={[styles.barValue, { width: BAR_VALUE_WIDTH * fontScale }]}>{shown}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// One side of a job's pair of reviews: who wrote it, the stars and the scores
// (only when they have the shape the rules give them: staff could have changed
// the review by hand), then the text. `theirs`: the other side's review.
// `onMore`, on a review the viewer did not write, adds Report under it (see
// useReportOrBlock).
export function ReviewSide({ label, review, side, theirs = false, onMore }) {
  const shaped = wellFormed(review, side);
  return (
    <View style={[styles.side, theirs && styles.theirs]}>
      <Text style={styles.sideLabel}>{label}</Text>
      {shaped ? <Stars value={review.rating} /> : null}
      {shaped ? <ScoreBars labels={scoreLabels(side)} scores={review.scores} digits={0} /> : null}
      <Text style={styles.reviewText}>{plain(review?.text)}</Text>
      {onMore ? <ReportButton name={plain(review?.authorDisplay)} onPress={onMore} /> : null}
    </View>
  );
}

// The other side's place in a job's pair when its author is blocked on this
// phone: one line, and nothing of the review.
export function BlockedSide() {
  return (
    <View style={[styles.side, styles.theirs]}>
      <Text style={styles.blockedText}>{moderationCopy.hidden}</Text>
    </View>
  );
}

// "Report", under a review the viewer did not write: it opens Report or block
// (see useReportOrBlock). A text button at least 44 points tall to touch, the
// room above and below its words reaching into the space around it. VoiceOver
// and TalkBack also say whose review it is (`name`, the author's display
// name), as a profile lists many.
export function ReportButton({ name, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={moderationCopy.reportLabel(name)}
      accessibilityHint={moderationCopy.reportHint}
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => [styles.report, pressed && { opacity: 0.6 }]}
    >
      <Text style={styles.reportText}>{moderationCopy.report}</Text>
    </Pressable>
  );
}

// Report and Block, wherever the app shows reviews (Apple's guideline 1.2):
// - `hidden(review)`: its author is blocked on this phone, so it is shown as
//   one line (moderationCopy.hidden). A profile's average and count still
//   count it: they are the public figures, the same for everyone.
// - `canReport(review)`: Report is offered under it, as on every review the
//   viewer did not write (signed out, every review).
// - `reportOrBlock(id, review)`: what Report opens, for the review with the
//   document id `id`. "Report this review" opens Contact with a message that
//   names the review (reportMessage), for the person to give the reason;
//   Contact works signed out. "Block this person" asks first, then hides the
//   author's reviews on this phone, says so (a toast), and, signed in, tells
//   staff who blocked whom (blockNotice) through the Contact inbox, under the
//   person's name and email; that notice is not waited for, and a failure is
//   only logged. Signed out, blocking only hides. A review that names no
//   author can only be reported.
export function useReportOrBlock() {
  const { nav, user, profile, blocked, block, toast } = useApp();
  function confirmBlock(id, review, author) {
    const name = plain(review?.authorDisplay);
    ask(moderationCopy.blockTitle(name), moderationCopy.blockText, [
      { text: moderationCopy.cancel, style: "cancel" },
      {
        text: moderationCopy.block,
        style: "destructive",
        onPress: () => {
          block(author);
          // The review, and the Report that opened this, give way to one line: the toast says it is done.
          toast(moderationCopy.blockedToast);
          if (!user) return;
          const message = blockNotice({ uid: user.uid, authorUid: author, reviewId: id });
          sendDocument("contactMessages", { name: senderName(profile?.name || user.displayName), email: user.email || "", message }).then((result) => {
            if (!result.ok) console.warn("Could not send the block notice", id);
          });
        },
      },
    ]);
  }
  function reportOrBlock(id, review) {
    const author = authorOf(review);
    const report = { text: moderationCopy.reportReview, onPress: () => nav.push("contact", { message: reportMessage(id) }) };
    const blocking = { text: moderationCopy.blockPerson, onPress: () => confirmBlock(id, review, author) };
    ask(moderationCopy.title, undefined, [report, ...(author ? [blocking] : []), { text: moderationCopy.cancel, style: "cancel" }]);
  }
  return {
    hidden: (review) => blockedAuthor(blocked, review),
    canReport: (review) => reportable(review, user?.uid),
    reportOrBlock,
  };
}

// The other side's place in a published pair when they wrote nothing.
export function NoReview({ label, text }) {
  return (
    <View style={[styles.side, styles.theirs]}>
      <Text style={styles.sideLabel}>{label}</Text>
      <Text style={type.body}>{text}</Text>
    </View>
  );
}

// Both sides of a job's reviews, one above the other in a box.
export function ReviewPair({ children }) {
  return <View style={styles.pair}>{children}</View>;
}

// What contractors have said about the user as a client: `rating` is
// summarize()'s { count, rating, scores }, or null before any can be read.
// `note` says who sees it; `none` replaces it without one. At the
// accessibility text sizes the rating goes above the words, as a score's
// label goes above its bar: beside it, they would have a few letters a line.
export function ClientRatingCard({ rating, note, none }) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > LARGE_TEXT_SCALE;
  return (
    <View style={styles.client}>
      <View style={[styles.clientMain, stacked && styles.clientStacked]}>
        {rating ? (
          <View style={styles.bigRating} accessible accessibilityRole="image" accessibilityLabel={copy.reviews.outOfFive(rating.rating.toFixed(1))}>
            <Star on size={30} strokeWidth={1.9} />
            <Text style={styles.bigRatingText}>{rating.rating.toFixed(1)}</Text>
          </View>
        ) : null}
        <View style={[styles.clientWords, !stacked && styles.clientWordsBeside]}>
          <Text style={type.h3} accessibilityRole="header">{copy.reviews.clientRating}</Text>
          <Text style={styles.clientText}>{rating ? `${copy.reviews.clientRatingCount(rating.count)} ${note}` : none}</Text>
        </View>
      </View>
      {rating ? <ScoreBars labels={copy.reviews.clientCategories} scores={rating.scores} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stars: { flexDirection: "row", gap: 2 },
  starInput: { gap: 2 },
  starRow: { flexDirection: "row" },
  starTarget: { width: STAR_TARGET, height: STAR_TARGET, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  bars: { gap: 8, alignSelf: "stretch" },
  bar: { flexDirection: "row", alignItems: "center", gap: 10 },
  barStacked: { flexDirection: "column", alignItems: "stretch", gap: 4 },
  barLabel: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.ink },
  barScore: { flexDirection: "row", alignItems: "center", gap: 10 },
  barScoreBeside: { flex: 1 },
  barTrack: { flex: 1, height: 8, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 99, backgroundColor: colors.paper, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: colors.brand },
  barValue: { textAlign: "right", fontFamily: fonts.bold, fontSize: 15, color: colors.ink, fontVariant: ["tabular-nums"] },
  pair: { alignSelf: "stretch", borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, overflow: "hidden" },
  side: { gap: 10, padding: 16, backgroundColor: colors.paper },
  theirs: { backgroundColor: colors.sheet, borderTopWidth: 1, borderTopColor: colors.line2, marginTop: -1 },
  sideLabel: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 19, color: colors.ink2 },
  reviewText: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 25, color: colors.ink },
  blockedText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink2 },
  report: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginTop: -10, marginBottom: -12 },
  reportText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink2, textDecorationLine: "underline", textDecorationColor: colors.line2 },
  client: { gap: 18, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, padding: 18, backgroundColor: colors.paper },
  clientMain: { flexDirection: "row", alignItems: "center", gap: 16 },
  clientStacked: { flexDirection: "column", alignItems: "flex-start" },
  bigRating: { flexDirection: "row", alignItems: "center", gap: 6 },
  bigRatingText: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42, color: colors.ink },
  clientWords: { gap: 4 },
  clientWordsBeside: { flex: 1 },
  clientText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink2 },
});
