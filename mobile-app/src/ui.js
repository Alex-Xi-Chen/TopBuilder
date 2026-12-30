// Building blocks that look like the web app's: the tactile primary button,
// outlined secondary buttons, square-cornered chips, underlined tabs, bordered
// cards and fields, ink checkboxes that fill with brand orange, and the line
// drawings.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Alert, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRoute, useScrollToTop } from "@react-navigation/native";
import { SvgXml } from "react-native-svg";
import { featureArt, messageArt, vignette } from "./web/drawing";
import { nativeSvg } from "./svg";
import { colors, fonts, radius, space, type } from "./theme";

export const photos = {
  hero: require("../assets/hero-renovation.webp"),
  addition: require("../assets/project-addition.webp"),
  basement: require("../assets/project-basement.webp"),
  bathroom: require("../assets/project-bathroom.webp"),
  commercial: require("../assets/project-commercial.webp"),
  auth: require("../assets/auth-illustration.webp"),
};

// A page: one ScrollView, the first view of its screen, or a large title would
// not shrink as the page is scrolled. `scrollRef` gets the scroll view with two
// functions of its own, the only ones that screens scroll with:
// scrollToTop({ animated }), which pressing the open tab again calls too, and
// scrollToPlace(y, { animated }), to a place in the page's content.
//
// Both start from where the page rests at its top. That is 0 under a solid bar,
// but above it where the page begins beneath the bar, as it does under a large
// title: at 0 the title would be a small one, with the page's first lines under
// it. Nothing tells that offset but the scroll events, as iOS moves the page
// there by itself: it is the last one seen before anybody scrolled.
export function Screen({ children, scrollRef, contentStyle, onLayout, onContentSizeChange, ...rest }) {
  const { name } = useRoute();
  const view = useRef(null);
  const seen = useRef({ rest: 0, scrolled: false, height: 0, content: 0 }).current;
  const hold = useCallback(
    (element) => {
      if (element) {
        const go = (y, animated) => {
          seen.scrolled = true;
          element.scrollTo({ y, animated });
        };
        element.scrollToTop = ({ animated = true } = {}) => go(seen.rest, animated);
        // With `scrollToOverflowEnabled`, which the way above 0 needs, iOS no
        // longer stops at the end of the page by itself.
        element.scrollToPlace = (y, { animated = true } = {}) => {
          const end = seen.height && seen.content ? Math.max(seen.rest, seen.content - seen.height) : Infinity;
          go(Math.min(seen.rest + Math.max(0, y), end), animated);
        };
      }
      view.current = element;
      if (scrollRef) scrollRef.current = element;
    },
    [seen, scrollRef],
  );
  useScrollToTop(view);
  return (
    <ScrollView
      ref={hold}
      testID={`screen-${name}`}
      contentContainerStyle={[styles.screen, contentStyle]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      scrollToOverflowEnabled
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => {
        if (!seen.scrolled && nativeEvent.contentOffset.y <= 0) seen.rest = nativeEvent.contentOffset.y;
      }}
      onScrollBeginDrag={() => {
        seen.scrolled = true;
      }}
      onLayout={(event) => {
        seen.height = event.nativeEvent.layout.height;
        onLayout?.(event);
      }}
      onContentSizeChange={(width, height) => {
        seen.content = height;
        onContentSizeChange?.(width, height);
      }}
      {...rest}
    >
      {children}
    </ScrollView>
  );
}

export function PageHead({ title, lead, children }) {
  return (
    <View style={styles.pageHead}>
      <Text style={type.h1} accessibilityRole="header">{title}</Text>
      {lead ? <Text style={type.lead}>{lead}</Text> : null}
      {children}
    </View>
  );
}

export function H2({ children, style }) {
  return <Text style={[type.h2, style]} accessibilityRole="header">{children}</Text>;
}

export function H3({ children, style }) {
  return <Text style={[type.h3, style]} accessibilityRole="header">{children}</Text>;
}

export function P({ children, style, ...rest }) {
  return <Text style={[type.body, style]} {...rest}>{children}</Text>;
}

export function Small({ children, style }) {
  return <Text style={[type.small, style]}>{children}</Text>;
}

export function Button({ children, onPress, variant = "primary", size = "md", icon, disabled, busy, block, onInk, accessibilityLabel }) {
  const small = size === "sm";
  const label = (
    <>
      {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={colors.ink} /> : null}
      <Text style={[styles.buttonText, small && styles.buttonTextSmall, variant === "quiet" && styles.quietText]}>{children}</Text>
    </>
  );
  const inactive = disabled || busy;
  if (variant === "primary") {
    return (
      <Pressable
        onPress={onPress}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!inactive, busy: !!busy }}
        accessibilityLabel={accessibilityLabel}
        style={[styles.primaryWrap, block && styles.block, inactive && styles.disabled]}
      >
        {({ pressed }) => (
          <>
            {!inactive ? <View style={[styles.primaryShadow, onInk && styles.primaryShadowOnInk, small && styles.buttonSmall]} /> : null}
            <View style={[styles.button, styles.primaryFace, small && styles.buttonSmall, pressed && styles.primaryPressed]}>{label}</View>
          </>
        )}
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!busy }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.button,
        variant === "quiet" ? styles.quiet : styles.secondary,
        small && styles.buttonSmall,
        block && styles.block,
        pressed && variant !== "quiet" && { backgroundColor: colors.sheet },
        inactive && styles.disabled,
      ]}
    >
      {label}
    </Pressable>
  );
}

export function Actions({ children, style }) {
  return <View style={[styles.actions, style]}>{children}</View>;
}

// A link. On its own (the default), its words are 16 points and it is at
// least 44 points tall to touch, as a button is: the room above and below the
// words is part of it. It sizes itself to its words, at the start of its line,
// and `style` places it. `inline` for a link inside a sentence's Text: then it
// is a Text of its own in that Text, with the sentence's size, and `style`
// goes to its words.
export function LinkText({ children, onPress, style, onInk, inline }) {
  const words = [styles.link, onInk && styles.linkOnInk];
  if (inline) {
    return (
      <Text onPress={onPress} accessibilityRole="link" style={[...words, style]}>
        {children}
      </Text>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => [styles.linkAlone, pressed && { opacity: 0.6 }, style]}>
      <Text style={[...words, styles.linkAloneText]}>{children}</Text>
    </Pressable>
  );
}

// Moves VoiceOver's or TalkBack's focus to `element`, a View's or a Text's ref.
// The web build, used for testing, has no such focus to move: there
// AccessibilityInfo has no sendAccessibilityEvent.
export function moveFocusTo(element) {
  if (element && typeof AccessibilityInfo.sendAccessibilityEvent === "function") AccessibilityInfo.sendAccessibilityEvent(element, "focus");
}

// A chip, 40 points tall; `style` sizes or places it.
export function Chip({ active, onPress, children, style }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }} style={[styles.chip, active && styles.chipActive, style]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{children}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

// The role of a tab for screen readers. React Native gives "tab" no trait on
// iOS, so VoiceOver would read a tab as plain text, without saying it can be
// pressed; there it is a button, and the one shown is also read as selected.
// TalkBack and the web build (used for testing) have a tab role.
export const tabRole = Platform.OS === "ios" ? "button" : "tab";

// How far a tab's label grows with the phone's text size (see Tabs).
const TAB_TEXT_SCALE = 1.3;

// Underlined tabs, as the website's account tabs on a phone: equal widths, the
// one shown marked in brand orange. `badge` adds a count (see Badge), which
// `badgeLabel` says in words to VoiceOver and TalkBack. The selected state is
// given as aria-selected, which React Native passes on as accessibilityState
// and the web build as the attribute.
// A label and its count stay inside their tab, on phones from 320 points wide
// and at every text size:
// - The count keeps its whole width: beside the label when the tab has room
//   for both, otherwise under it (the tab's row wraps). Both stay centred.
// - A label takes the room it needs in bold, as in the tab chosen, whichever
//   tab is chosen: so choosing a tab does not move its count to the next line
//   or back, and the tabs keep their height.
// - The label grows with the text size only up to TAB_TEXT_SCALE, as a tab
//   bar's labels stop growing. Each is one word, so it never wraps: on a phone
//   too narrow for it at that size, it shrinks to fit its tab instead (iOS
//   and Android; the web build, used for testing, does not shrink text, and
//   its text never grows).
export function Tabs({ items, value, onChange }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {items.map(({ key, label, badge, badgeLabel }) => {
        const selected = key === value;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            accessibilityRole={tabRole}
            aria-selected={selected}
            accessibilityLabel={badge ? `${label}, ${badgeLabel || badge}` : label}
            style={({ pressed }) => [styles.tabItem, selected && styles.tabItemSelected, pressed && { backgroundColor: colors.sheet }]}
          >
            <View style={styles.tabLabel}>
              {/* Unseen: the label in bold, which sizes the room. */}
              <Text style={[styles.tabText, styles.tabTextSelected, styles.tabRoom]} numberOfLines={1} maxFontSizeMultiplier={TAB_TEXT_SCALE} accessibilityElementsHidden importantForAccessibility="no">
                {label}
              </Text>
              <View style={styles.tabLabelShown}>
                <Text
                  style={[styles.tabText, selected && styles.tabTextSelected]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={TAB_TEXT_SCALE}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {label}
                </Text>
              </View>
            </View>
            <Badge count={badge} style={styles.tabCount} />
          </Pressable>
        );
      })}
    </View>
  );
}

// A small count, such as the reviews waiting to be written. Nothing for 0.
// The control it sits on says the count in words, so it is not read itself.
// It grows with the text size, up to a point, so that its digits stay inside
// it without covering what it sits on.
export function Badge({ count, style }) {
  if (!count) return null;
  return (
    <View style={[styles.badge, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.badgeText} numberOfLines={1} maxFontSizeMultiplier={1.4}>{count > 99 ? "99+" : String(count)}</Text>
    </View>
  );
}

export function Tag({ children, style }) {
  return <Text style={[styles.tag, style]}>{children}</Text>;
}

export function Card({ children, style, onLayout }) {
  return <View style={[styles.card, style]} onLayout={onLayout}>{children}</View>;
}

export function SidePanel({ children, style }) {
  return <View style={[styles.sidePanel, style]}>{children}</View>;
}

export function Notice({ children, tone = "warn", icon = "information-circle-outline" }) {
  return (
    <View style={[styles.notice, tone === "ok" && styles.noticeOk]}>
      <Ionicons name={icon} size={20} color={tone === "ok" ? colors.ok : colors.ink} />
      <View style={{ flex: 1 }}>{typeof children === "string" ? <Text style={styles.noticeText}>{children}</Text> : children}</View>
    </View>
  );
}

// A labelled text field. `inputRef` is its TextInput's ref (to focus it), and
// `onLayout` is its whole block's (to scroll to it).
// A large field (`multiline`) grows with its text and does not scroll by itself:
// only then does iOS scroll the page, when the keyboard would cover the line one
// types in.
export function Field({ label, hint, error, multiline, style, inputRef, onLayout, ...input }) {
  return (
    <View style={[styles.field, style]} onLayout={onLayout}>
      <Text style={type.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        placeholderTextColor={colors.ink3}
        style={[styles.input, multiline && styles.textarea, error && styles.inputError, input.editable === false && styles.inputDisabled]}
        multiline={multiline}
        scrollEnabled={!multiline}
        textAlignVertical={multiline ? "top" : "center"}
        accessibilityLabel={label}
        accessibilityHint={error || hint}
        {...input}
      />
      {error ? <FieldError>{error}</FieldError> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function FieldError({ children }) {
  return (
    <View style={styles.fieldError}>
      <Ionicons name="alert-circle" size={18} color={colors.danger} />
      <Text style={styles.fieldErrorText}>{children}</Text>
    </View>
  );
}

// A question with a few fixed answers, shown as radio rows (the web uses a select).
export function Options({ label, options, value, onChange }) {
  return (
    <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={type.label}>{label}</Text>
      <View style={styles.options}>
        {options.map(([key, text], index) => {
          const selected = value === key;
          return (
            <Pressable
              key={key || "none"}
              onPress={() => onChange(key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={[styles.option, index > 0 && styles.optionDivider, selected && styles.optionSelected]}
            >
              <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
              <Text style={styles.optionText}>{text}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// A check box with its label. Whether it is ticked is given as aria-checked,
// which React Native passes on as accessibilityState and the web build as the
// attribute. `rest` goes to the box: an accessibility label or actions, say,
// for a label with a link in it (see WriteReviewScreen).
export function Check({ checked, onToggle, children, small, ...rest }) {
  return (
    <Pressable onPress={onToggle} accessibilityRole="checkbox" aria-checked={!!checked} style={styles.check} hitSlop={4} {...rest}>
      <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Ionicons name="checkmark" size={16} color={colors.ink} /> : null}</View>
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? <Text style={[small ? type.small : styles.checkText, small && { color: colors.ink }, checked && !small && styles.checkDone]}>{children}</Text> : children}
      </View>
    </Pressable>
  );
}

export function Progress({ done, total, label }) {
  return (
    <View style={styles.progress}>
      <View style={styles.progressBar} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: total, now: done }}>
        <View style={[styles.progressFill, { width: `${total ? (done / total) * 100 : 0}%` }]} />
      </View>
      <Text style={styles.progressText}>{`${done} of ${total} done`}</Text>
    </View>
  );
}

export function Steps({ items }) {
  return (
    <View style={styles.steps}>
      {items.map(([title, body], index) => (
        <View key={title} style={styles.step}>
          <View style={styles.stepRail}>
            <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
            {index < items.length - 1 ? <View style={styles.stepLine} /> : null}
          </View>
          <View style={styles.stepBody}>
            <H3>{title}</H3>
            <P style={{ color: colors.ink2 }}>{body}</P>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Faq({ items }) {
  const [open, setOpen] = useState(null);
  return (
    <View style={styles.faq}>
      {items.map(([question, answer]) => {
        const isOpen = open === question;
        return (
          <View key={question} style={styles.faqItem}>
            <Pressable onPress={() => setOpen(isOpen ? null : question)} style={styles.faqSummary} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
              <Text style={styles.faqQuestion}>{question}</Text>
              <Ionicons name={isOpen ? "remove" : "add"} size={22} color={colors.ink} />
            </Pressable>
            {isOpen ? <P style={styles.faqAnswer}>{answer}</P> : null}
          </View>
        );
      })}
    </View>
  );
}

export function ListLink({ title, summary, tag, onPress, compact }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => [styles.listLink, compact && styles.listLinkCompact, pressed && { backgroundColor: colors.sheet }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.listLinkTitle}>{title}</Text>
        {summary ? <Text style={styles.listLinkSummary}>{summary}</Text> : null}
        {tag ? <Tag>{tag}</Tag> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
    </Pressable>
  );
}

function Drawing({ svg, style }) {
  const xml = useMemo(() => nativeSvg(svg), [svg]);
  return (
    <View style={[styles.drawing, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={xml} width="100%" height="100%" />
    </View>
  );
}

export function Vignette({ service, style }) {
  return <Drawing svg={vignette(service)} style={[{ aspectRatio: 240 / 170 }, style]} />;
}

export function FeatureArt({ kind, style }) {
  return <Drawing svg={featureArt(kind)} style={[{ aspectRatio: 240 / 170 }, style]} />;
}

export function MessageArt({ style }) {
  return <Drawing svg={messageArt()} style={[{ aspectRatio: 240 / 170 }, style]} />;
}

export function HouseDrawing({ svg }) {
  return <Drawing svg={svg} style={{ aspectRatio: 580 / 444 }} />;
}

// The frame sets the size; the image fills it. (Sized directly, an image can
// take its file's own height instead of the aspect ratio.)
export function Photo({ name, style }) {
  return (
    <View style={[styles.photo, style]}>
      <Image source={photos[name] || photos.hero} style={styles.photoImage} resizeMode="cover" accessibilityIgnoresInvertColors />
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

// Asks a question with buttons: React Native's Alert, with its buttons ({
// text, style, onPress }; "OK" when none are given). List the actions most
// important first; a button with style "cancel" can go anywhere. iOS shows
// three or more one under the other, in that order, with Cancel last. Android
// shows the last button given on the right, or on top when they are stacked,
// and a Cancel first on the left, or at the bottom: so there the buttons go in
// the other order, Cancel first. The web build, which is used for testing (see
// test-build.js), has no Alert (react-native-web's does nothing): there the
// question is drawn over the app by QuestionHost, which App draws once, with
// the buttons as iOS shows them.
let showQuestion = null;

export function ask(title, message, buttons = [{ text: "OK" }]) {
  const cancel = buttons.filter((button) => button.style === "cancel");
  const actions = buttons.filter((button) => button.style !== "cancel");
  if (Platform.OS === "web") showQuestion?.({ title, message, buttons: [...actions, ...cancel] });
  else Alert.alert(title, message, Platform.OS === "android" ? [...cancel, ...actions.reverse()] : [...actions, ...cancel]);
}

// The web build's questions (see ask): one at a time, over the app, until a
// button is pressed. A button that asks another question shows it in its place.
export function QuestionHost() {
  const [question, setQuestion] = useState(null);
  useEffect(() => {
    showQuestion = setQuestion;
    return () => {
      if (showQuestion === setQuestion) showQuestion = null;
    };
  }, []);
  if (!question) return null;
  const answer = (button) => () => {
    setQuestion(null);
    button.onPress?.();
  };
  return (
    <View style={styles.questionShade}>
      <View style={styles.question} role="alertdialog" aria-modal aria-label={question.title}>
        <Text style={type.h3}>{question.title}</Text>
        {question.message ? <P style={{ color: colors.ink2 }}>{question.message}</P> : null}
        <View style={styles.questionButtons}>
          {question.buttons.map((button) => (
            <Button key={button.text} block variant="secondary" onPress={answer(button)}>{button.text}</Button>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // On a tablet the page keeps a readable width, centred.
  screen: { width: "100%", maxWidth: 760, alignSelf: "center", padding: space.page, paddingBottom: 48, gap: 20, backgroundColor: colors.paper },
  pageHead: { gap: 12, paddingTop: 8 },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.ink,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.paper,
  },
  buttonSmall: { minHeight: 40, paddingHorizontal: 14 },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink, textAlign: "center" },
  buttonTextSmall: { fontSize: 15 },
  primaryWrap: { alignSelf: "flex-start", marginRight: 3, marginBottom: 3 },
  primaryFace: { backgroundColor: colors.brand },
  primaryShadow: { ...StyleSheet.absoluteFill, top: 3, left: 3, right: -3, bottom: -3, borderRadius: radius.md, backgroundColor: colors.ink },
  primaryShadowOnInk: { backgroundColor: colors.paper },
  primaryPressed: { transform: [{ translateX: 3 }, { translateY: 3 }] },
  secondary: { alignSelf: "flex-start" },
  quiet: { alignSelf: "flex-start", borderColor: "transparent", backgroundColor: "transparent", paddingHorizontal: 4 },
  quietText: { fontFamily: fonts.medium, textDecorationLine: "underline", textDecorationColor: colors.line2 },
  block: { alignSelf: "stretch" },
  disabled: { opacity: 0.6 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  link: { fontFamily: fonts.semibold, color: colors.ink, textDecorationLine: "underline", textDecorationColor: colors.brandDeep },
  linkOnInk: { color: colors.paper, textDecorationColor: colors.inkSoft },
  // A link on its own (see LinkText): 44 points tall at the least, its words centred in it.
  linkAlone: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  linkAloneText: { fontSize: 16, lineHeight: 22 },
  chipScroll: { flexGrow: 0, marginHorizontal: -space.page },
  chipRow: { gap: 8, paddingHorizontal: space.page },
  chip: { minHeight: 40, borderWidth: 1.5, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, justifyContent: "center", backgroundColor: colors.paper },
  chipActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  chipTextActive: { color: colors.paper },
  tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.line },
  // A tab's label and count, in a row that wraps: the count goes under the
  // label when the two do not fit side by side (see Tabs).
  tabItem: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    alignContent: "center",
    justifyContent: "center",
    columnGap: 5,
    rowGap: 2,
    paddingHorizontal: 4,
    marginBottom: -1,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabItemSelected: { borderBottomColor: colors.brand },
  // A label's room. Alone on its line, and still wider than the tab, it gives
  // way (and the label shrinks its text, see Tabs); one that fits is never
  // made narrower.
  tabLabel: { flexShrink: 1, maxWidth: "100%" },
  tabRoom: { opacity: 0 },
  tabLabelShown: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  tabText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink2 },
  tabTextSelected: { fontFamily: fonts.bold, color: colors.ink },
  // The count never gives up any of its width: it moves to the next line instead.
  tabCount: { flexShrink: 0 },
  badge: {
    minWidth: 22,
    minHeight: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.ink,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brand,
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: colors.ink },
  tag: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.line2,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 1,
    overflow: "hidden",
    backgroundColor: colors.paper,
    color: colors.ink2,
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 20,
  },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.paper, padding: 20, gap: 16 },
  sidePanel: { borderTopWidth: 3, borderTopColor: colors.ink, paddingTop: 18, gap: 14 },
  notice: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderWidth: 1, borderColor: colors.brandLine, borderRadius: radius.md, backgroundColor: colors.brandWash, padding: 12 },
  noticeOk: { borderColor: "#a8d8bf", backgroundColor: colors.okWash },
  noticeText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink },
  field: { gap: 6 },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: colors.field,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.paper,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
  },
  textarea: { minHeight: 150 },
  inputError: { borderColor: colors.danger },
  inputDisabled: { borderColor: colors.line, backgroundColor: colors.sheet, color: colors.ink3 },
  hint: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink3 },
  fieldError: { flexDirection: "row", gap: 6, alignItems: "flex-start", marginTop: 2 },
  fieldErrorText: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.danger },
  options: { borderWidth: 1.5, borderColor: colors.field, borderRadius: radius.md, overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.paper },
  optionDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  optionSelected: { backgroundColor: colors.brandWash },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.ink, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  radioOn: { backgroundColor: colors.brand },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  optionText: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  check: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 2 },
  box: { width: 24, height: 24, marginTop: 1, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  boxOn: { backgroundColor: colors.brand },
  // For one run on the simulators: is it the frame's missing hair that costs this
  // row its second line on a 3x screen? The frame stays as it is, the lines take
  // two hundredths of a point less.
  checkText: { ...type.body, lineHeight: 24.99 },
  checkDone: { color: colors.ink3, textDecorationLine: "line-through", textDecorationColor: colors.line2 },
  progress: { gap: 8 },
  progressBar: { height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.paper, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.brand },
  progressText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink2 },
  steps: { gap: 0 },
  step: { flexDirection: "row", gap: 14 },
  stepRail: { alignItems: "center", width: 36 },
  stepNumber: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  stepNumberText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  stepLine: { flex: 1, width: 1.5, backgroundColor: colors.line2, marginVertical: 4 },
  stepBody: { flex: 1, gap: 4, paddingBottom: 22, paddingTop: 6 },
  faq: { borderTopWidth: 1, borderTopColor: colors.line },
  faqItem: { borderBottomWidth: 1, borderBottomColor: colors.line },
  faqSummary: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 16 },
  faqQuestion: { flex: 1, fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23, color: colors.ink },
  faqAnswer: { paddingBottom: 16, color: colors.ink2 },
  listLink: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  listLinkCompact: { paddingVertical: 12 },
  listLinkTitle: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23, color: colors.ink },
  listLinkSummary: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink3 },
  drawing: { width: "100%", borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.sheet },
  photo: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.sheet },
  photoImage: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  divider: { height: 1, backgroundColor: colors.line },
  questionShade: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "rgba(22, 32, 46, 0.45)" },
  question: { width: "100%", maxWidth: 400, gap: 10, padding: 20, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, backgroundColor: colors.paper },
  questionButtons: { gap: 10, marginTop: 6 },
});
