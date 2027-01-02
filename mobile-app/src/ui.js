// The parts the screens are built of: pages, headings, rows in white groups,
// tiles, buttons, links, notices, progress and the line drawings. (What a person
// fills in is in fields.js, the short message in message-bar.js.) Then the parts
// that only the screens of 1.2.0 use, until each of them is rebuilt.
import React, { createContext, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Alert, Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text as PlainText, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRoute, useScrollToTop } from "@react-navigation/native";
import { SvgXml } from "react-native-svg";
import { howFar } from "./format";
import { copy } from "./web/content";
import { houseSection, messageArt, vignette } from "./web/drawing";
import { houseWithoutWords, nativeSvg, withoutGround } from "./svg";
import { emulatorHost } from "./test-build";
import { useGrown, useTextSize } from "./text-size";
import { colors, LARGE_TEXT_SCALE, markSize, pageMargin, radius, type, wholeWords, withRoom } from "./theme";

export const photos = {
  hero: require("../assets/hero-renovation.webp"),
  addition: require("../assets/project-addition.webp"),
  basement: require("../assets/project-basement.webp"),
  bathroom: require("../assets/project-bathroom.webp"),
  commercial: require("../assets/project-commercial.webp"),
  auth: require("../assets/auth-illustration.webp"),
};

// Every text in the app: React Native's own can lose its last line on an iPhone. And iOS
// breaks its lines as in its own apps, where it can without a single word on the last one.
export function Text({ style, ...rest }) {
  return <PlainText lineBreakStrategyIOS="standard" {...rest} style={withRoom(useGrown(style, rest.maxFontSizeMultiplier))} />;
}

// An icon. It is drawn with a font, and to VoiceOver its sign would be a word of
// the button or row it stands in, and a strange one: so it is not spoken, and the
// spoken name is what can be read, or the label the part is given. It is as large as its
// `size` says, at every text size of the phone. (It asks for that itself, by allowFontScaling,
// but within a text React Native passes only maxFontSizeMultiplier on.)
export function Icon({ style, ...rest }) {
  return <Ionicons aria-hidden accessible={false} maxFontSizeMultiplier={1} {...rest} style={withRoom(style)} />;
}
// Until that font is there an icon is a text without a sign, and the words beside it take
// its room as well. So the app opens with it, as with the fonts of the theme (App.js).
export const iconFont = Ionicons.font;

// How wide a page's content is at most: on a tablet it stays readable, centred. And what
// it leaves free at its sides, for a part that reaches to them or stands beside the page.
export const PAGE_WIDTH = 760;
export const usePageMargin = () => pageMargin(useWindowDimensions().width);
// How long a line of a page is, in points.
export const useLine = () => Math.min(useWindowDimensions().width, PAGE_WIDTH) - 2 * usePageMargin();

// A page: one ScrollView, the first view of its screen, or a large title would
// not shrink as the page is scrolled. `wide` lets its content be as wide as the
// screen. `scrollRef` gets the scroll view with two functions of its own, the only
// ones that screens scroll with: scrollToTop({ animated }), which pressing the open
// tab again calls too, and scrollToPlace(y, { animated }), to a place in the page's
// content. And openAt(y), for a page that was opened for something in it, such as one
// card of a list: what stands at that place is as far below the bar as a page's first
// part is, without a movement. It is called whenever that place has been laid out, also
// when the list comes later or changes, and the page follows, until somebody has moved it;
// with { again: true }, where it is asked for once more, also after that.
//
// `bottom` is a BottomBar. Where it is fixed it stands below the ScrollView, which is not the
// first view of such a page: so that has no large title. A page gives null for as long as it
// has none to show, and stays the same one as it comes, goes or changes its place.
//
// They start from where the page rests at its top. That is 0 under a solid bar,
// but above it where the page begins beneath the bar, as it does under a large
// title: at 0 the title would be a small one, with the page's first lines under
// it. Nothing tells that offset but the scroll events, as iOS moves the page
// there by itself: it is the highest one seen before anybody scrolled.
//
// In a search the page's top is where the bar ends just then: that is `searchBar` points high
// (see useSearch in nav/header.js).
//
// A page that is shorter than the screen an iPad leaves half a point below its top, once
// somebody has pushed it up: its large title comes back with it, and where the two meet the
// movement ends. Nobody can see that. But iOS takes it for a page that was scrolled: after a
// page that is opened from it it has its small title, and all of it stands 52 points further
// up. So the app sends it to its top as soon as it rests, once for each time that a finger has
// pushed it. (A page that the app itself has moved tells in the same way that it rests, and one
// that went there again would never end.) An iPhone puts all this right by itself, and so does
// an iPad in a search. There `searchBar` is told later than the page rests: it would be sent to
// where the bar ended while it was pushed.
//
// Behind all of it lies `Behind`, as a page has to be moved also beside its words.
const TOP = 20; // the room above the first part of a page
export function Screen({ children, bottom, wide, scrollRef, searchBar, contentStyle, onLayout, onContentSizeChange, ...rest }) {
  const { key, name } = useRoute();
  const paddingHorizontal = usePageMargin();
  const fixed = useBottomFixed();
  const testID = `screen-${name}`;
  const view = useRef(null);
  const seen = useRef({ rest: 0, scrolled: false, height: 0, content: 0 }).current;
  seen.searchBar = searchBar;
  // Where a page that was opened at a place has been moved to (`openedAt`) it stays as long as
  // it is found there. How high the page and its content are may be told after the place.
  const openAgain = () => {
    if (seen.openAt === undefined || seen.held || !seen.height || !seen.content) return;
    if (seen.openedAt !== undefined && Math.abs(seen.y - seen.openedAt) > 1) {
      seen.openAt = undefined;
      return;
    }
    view.current?.scrollToPlace(seen.openAt - TOP, { animated: false });
    seen.openedAt = seen.y;
  };
  const hold = useCallback(
    (element) => {
      if (element) {
        const top = () => (seen.searchBar === undefined ? seen.rest : -seen.searchBar);
        const go = (y, animated) => {
          seen.scrolled = true;
          if (!animated) seen.y = y;
          element.scrollTo({ y, animated });
        };
        // As long as nobody has scrolled the page iOS keeps it at its top by itself, also
        // while the bar above it changes.
        element.scrollToTop = ({ animated = true } = {}) => {
          if (seen.scrolled) go(top(), animated);
        };
        // With `scrollToOverflowEnabled`, which the way above 0 needs, iOS no
        // longer stops at the end of the page by itself.
        element.scrollToPlace = (y, { animated = true } = {}) => {
          const end = seen.height && seen.content ? Math.max(top(), seen.content - seen.height) : Infinity;
          go(Math.min(top() + Math.max(0, y), end), animated);
        };
        element.openAt = (y, { again = false } = {}) => {
          if (again) seen.openedAt = undefined;
          else if (seen.openedAt !== undefined && seen.openAt === undefined) return;
          seen.openAt = y;
          openAgain();
        };
      }
      view.current = element;
      if (scrollRef) scrollRef.current = element;
    },
    [seen, scrollRef],
  );
  useScrollToTop(view);
  const page = (
    <ScrollView
      ref={hold}
      testID={bottom === undefined ? testID : undefined}
      contentContainerStyle={[styles.screen, { paddingHorizontal }, wide && styles.wide, contentStyle]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      scrollToOverflowEnabled
      scrollEventThrottle={16}
      onScroll={({ nativeEvent: { contentOffset: { y } } }) => {
        // VoiceOver scrolls without a drag.
        if (y > 0) seen.scrolled = true;
        else if (!seen.scrolled) seen.rest = Math.min(seen.rest, y);
        seen.y = y;
        places.get(key)?.(y - seen.rest);
      }}
      onScrollBeginDrag={() => {
        seen.scrolled = true;
        seen.held = true;
      }}
      onScrollEndDrag={() => {
        seen.held = false;
        seen.pushed = true;
        openAgain();
      }}
      onMomentumScrollEnd={({ nativeEvent: { contentOffset: { y } } }) => {
        const { pushed } = seen;
        seen.pushed = false;
        if (!Platform.isPad || !pushed || searchBar !== undefined) return;
        if (y > seen.rest && y < seen.rest + 1) view.current?.scrollToTop({ animated: false });
      }}
      onLayout={(event) => {
        seen.height = event.nativeEvent.layout.height;
        openAgain();
        onLayout?.(event);
      }}
      onContentSizeChange={(width, height) => {
        seen.content = height;
        openAgain();
        onContentSizeChange?.(width, height);
      }}
      {...rest}
    >
      <Behind />
      {children}
      {fixed ? null : bottom}
    </ScrollView>
  );
  if (bottom === undefined) return page;
  return (
    <View style={styles.withBottom} testID={testID}>
      {page}
      {fixed ? bottom : null}
    </View>
  );
}

// What a page is there for, as its `bottom` (see Screen): a button that stays at its foot
// while the rest is scrolled, with the `line` that belongs to it right above it. The two grow
// with the phone's text: at the first accessibility size they would take half of what a small
// iPhone has between its bars, and at the larger ones all of it. So beyond LARGE_TEXT_SCALE
// they are the last part of the page.
const useBottomFixed = () => useTextSize() <= LARGE_TEXT_SCALE;
export function BottomBar({ line, children }) {
  const paddingHorizontal = usePageMargin();
  const fixed = useBottomFixed();
  const inside = (
    <View style={[styles.bottom, fixed && [styles.bottomFixed, { paddingHorizontal }]]}>
      {line ? <SmallPrint>{line}</SmallPrint> : null}
      {children}
    </View>
  );
  return fixed ? <View style={styles.bottomBar} testID="fixed-button">{inside}</View> : inside;
}

// A phone moves a page only by a finger that is put down on something in it. So this lies
// behind all else in a ScrollView and reaches beyond the edges of what it holds: a short page
// can be dragged below its end too, and one with free sides beside its words.
const BEYOND = 4000;
export const Behind = () => <View style={StyleSheet.absoluteFill} hitSlop={BEYOND} collapsable={false} />;

// The `refreshControl` of a page that loads again when it is pulled down: `load` does that, and
// resolves once it is over. Until then iOS keeps its sign above the page. A page has it also
// while it has nothing to load: with one a ScrollView is another view than without, and the
// whole page would be made anew as it comes or goes.
export function usePull(load) {
  const [pulled, setPulled] = useState(false);
  const pull = () => {
    setPulled(true);
    load().finally(() => setPulled(false));
  };
  return <RefreshControl refreshing={pulled} onRefresh={pull} tintColor={colors.ink3} colors={[colors.ink]} />;
}

// Tells `scrolled` from now on how far the page of a route, by its key, has been scrolled
// down from its top. Gives the function that ends it.
const places = new Map();
export function watchPlace(key, scrolled) {
  places.set(key, scrolled);
  return () => void places.delete(key);
}

// A text that grows with the phone's text size as far as its longest word fits on a
// line: beyond that a phone breaks the word in the middle (see wholeWords in
// theme.js). `less` is what its line lacks to the page's width, or to a column's
// where the page has some (`columns`).
export function WholeWords({ children, style, less, columns = 1, ...rest }) {
  const words = React.Children.toArray(children).join("");
  const room = (useLine() - (columns - 1) * TILE_GAP) / columns - less;
  return (
    <Text maxFontSizeMultiplier={wholeWords(words, StyleSheet.flatten(style).fontSize, room)} {...rest} style={style}>
      {children}
    </Text>
  );
}

// A page's own title, where the bar has none or a short one, and a heading in the
// page. They reckon with a line in a card, where a heading has the least room;
// `beside` is what a picture in the same line takes.
const CARD = 20;
const headline = (look) =>
  function Headline({ style, beside = 0, ...rest }) {
    return <WholeWords accessibilityRole="header" less={2 * CARD + beside} {...rest} style={[look, style]} />;
  };
export const PageTitle = headline(type.pageTitle);
export const Heading = headline(type.heading);

export function SmallPrint({ children, style }) {
  return <Text style={[type.small, style]}>{children}</Text>;
}

// The main button is flat orange, the second (`secondary`) a soft grey-blue, and a
// `quiet` one is words alone. It is as wide as its words, or its line with `block`,
// and as tall as they need at every text size. As in a row, `danger` has its words in
// red. One that is `disabled` or `busy` cannot be pressed and is grey, its words still
// to be read.
export function Button({ children, onPress, variant = "primary", size = "md", icon, danger, disabled, busy, block, accessibilityLabel }) {
  const small = size === "sm";
  const inactive = !!(disabled || busy);
  const color = inactive ? colors.ink3 : danger ? colors.danger : variant === "quiet" ? colors.link : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: !!busy }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        block && styles.block,
        variant === "quiet" ? styles.quiet : inactive || variant === "secondary" ? styles.secondary : styles.primary,
        pressed && (variant === "quiet" ? styles.faded : variant === "secondary" ? styles.secondaryPressed : styles.primaryPressed),
      ]}
    >
      {icon ? <Icon name={icon} size={small ? 16 : 18} color={color} /> : null}
      <WholeWords less={2 * 20 + (icon ? 26 : 0)} style={[styles.buttonText, small && styles.buttonTextSmall, { color }]}>{children}</WholeWords>
    </Pressable>
  );
}

export function Actions({ children, style }) {
  return <View style={[styles.actions, style]}>{children}</View>;
}

// A link. On its own (the default) it is at least 44 points tall to touch, as a
// button is: the room above and below the words is part of it. It sizes itself to
// its words, at the start of its line, and `style` places it. `label` is what VoiceOver
// says in the words' place, and begins with them. `inline` for a link inside a
// sentence's Text: then it is a Text of its own in that Text, with the sentence's size,
// and `style` goes to its words.
export function LinkText({ children, onPress, style, label, inline }) {
  if (inline) {
    return (
      <Text onPress={onPress} accessibilityRole="link" style={[styles.link, style]}>
        {children}
      </Text>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={({ pressed }) => [styles.linkAlone, pressed && styles.faded, style]}>
      <Text style={[type.row, styles.link]}>{children}</Text>
    </Pressable>
  );
}

// What stands beside the first line of a text in the style `look`, such as an icon:
// in the middle of that line at every text size.
export function Beside({ look, children }) {
  const fontScale = useTextSize();
  return <View style={[styles.beside, { height: look.lineHeight * fontScale }]}>{children}</View>;
}

// One of a few points: a text with a sign beside its first line, which is for the eye only. It
// is a tick, or the `mark` that is given. `look` is the text's style, and what else is given
// goes to it too. Beyond LARGE_TEXT_SCALE the sign stands in that line, and the lines below it
// begin at the edge: beside the sign many a word would be longer than its line, and a phone
// breaks it in the middle then. A text can hold an icon or a text; any other mark stays `beside`.
export function Point({ mark, look = type.body, beside, children, ...rest }) {
  const size = useTextSize();
  const within = size > LARGE_TEXT_SCALE && !beside;
  // On iOS all lines of a text are as high as the first sign in it says. An icon does not grow,
  // so it would say what they are at the ordinary text size: it is told what they are now.
  const line = within && { lineHeight: look.lineHeight * size };
  const sign = mark ?? <Icon name="checkmark" size={markSize(20, size)} color={colors.ink} style={line} />;
  if (within) return <Text accessibilityLabel={children} {...rest} style={look}>{sign} {children}</Text>;
  return (
    <View style={styles.point}>
      <View aria-hidden><Beside look={look}>{sign}</Beside></View>
      <Text {...rest} style={[look, styles.pointWords]}>{children}</Text>
    </View>
  );
}

// Words with a picture at their left, or without one. Where there is no room for a
// long word beside it, as with large text on a phone, the words go beneath the
// picture and take the whole line; with `beneath` they do so in any case. The picture
// is for the eye only.
const LONG_WORD = 120; // points, in a row's title
export function Pictured({ picture, beneath, children }) {
  const fontScale = useTextSize();
  return (
    <View style={styles.pictured}>
      {picture ? <View aria-hidden style={styles.shrinks}>{picture}</View> : null}
      <View style={[styles.words, { flexBasis: beneath ? "100%" : LONG_WORD * fontScale }]}>{children}</View>
    </View>
  );
}

// Rows below each other with a thin line between them, and the look of one that can be
// pressed: in a Group, and where one of a few is chosen (ChoiceRows in fields.js).
export const lined = (rows) =>
  rows.map((row, index) => (
    <Fragment key={row.key ?? index}>
      {index ? <View style={styles.rowLine} /> : null}
      {row}
    </Fragment>
  ));
export const rowLook = ({ pressed }) => [styles.row, pressed && styles.rowPressed];

// Tells a tick that it is a row in a group (see CheckRow in fields.js).
export const InGroup = createContext(false);

// Rows that belong together: a white box, with thin lines between them. `action`
// is a link beside the title, [its words, what it does], or without the second just
// the words, such as how many are done; `note` is small print under the box. The link's
// words, such as "See all", do not say what it opens: so VoiceOver says the title too.
//
// The link is 44 points tall to be touched, and takes the room of its words only: what
// it has above and below them lies over the empty room around, or a title with a link
// would stand further from its rows than one without. (A phone forgets such a margin
// for what stands at the start of a line that can wrap: hence `titleLink`.)
export function Group({ title, action, note, children }) {
  const rows = React.Children.toArray(children);
  const fontScale = useTextSize();
  const around = Math.min(0, (type.row.lineHeight * fontScale - styles.linkAlone.minHeight) / 2);
  return (
    <View style={styles.group}>
      {title || action ? (
        <View style={styles.groupHead}>
          {title ? <Heading style={styles.groupTitle}>{title}</Heading> : null}
          {action?.[1] ? (
            <LinkText onPress={action[1]} label={[action[0], title].filter(Boolean).join(", ")} style={[styles.titleLink, { marginVertical: around }]}>{action[0]}</LinkText>
          ) : action ? (
            <Text style={[type.second, styles.shrinks]}>{action[0]}</Text>
          ) : null}
        </View>
      ) : null}
      {rows.length ? (
        <InGroup.Provider value>
          <View style={styles.rows}>{lined(rows)}</View>
        </InGroup.Provider>
      ) : null}
      {note ? <SmallPrint>{note}</SmallPrint> : null}
    </View>
  );
}

// How a word looks that is good news, such as that somebody has replied to a request.
export const goodNews = { fontSize: type.second.fontSize, fontWeight: "600", color: colors.ok };

// A row of a Group. Under its `title` a second line (`detail`) and `children`, such
// as a checklist's bar; a `strong` title is semibold, for a list whose rows all have
// two lines; at the right a short `value`, which goes under the title where the two do
// not fit side by side and is green if it is `good` news, and a count (`badge`); at
// the left a picture (`left`). With `onPress` it is one button.
// Its chevron says that a screen slides in: `opens={false}` for a row that does
// something else. VoiceOver says the words in one, or `label` in their place; pictures
// and `children` are not spoken.
export function Row({ title, strong, detail, value, good, left, badge, onPress, opens = true, danger, label, children }) {
  const fontScale = useTextSize();
  const chevron = markSize(18, fontScale);
  const less = 2 * 16 + 12 + chevron + (badge ? 12 + widthOfBadge(badge) : 0); // the room at its sides, and what stands beside the words
  const inside = (
    <>
      <Pictured picture={left}>
        <View style={styles.rowFirst}>
          <WholeWords less={less} style={[strong ? type.h3 : type.row, styles.rowTitle, danger && styles.danger]}>{title}</WholeWords>
          {value ? <WholeWords less={less} style={[type.row, styles.shrinks, styles.rowValue, good && goodNews]}>{value}</WholeWords> : null}
        </View>
        {detail ? <Text style={type.second}>{detail}</Text> : null}
        {children ? <View aria-hidden style={styles.rowMore}>{children}</View> : null}
      </Pictured>
      <Badge count={badge} />
      {onPress && opens ? <Icon name="chevron-forward" size={chevron} color={colors.field} /> : null}
    </>
  );
  const spoken = label || [title, value, detail, badge].filter(Boolean).join(", ");
  if (!onPress) return <View accessible accessibilityLabel={spoken} style={styles.row}>{inside}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken} style={rowLook}>
      {inside}
    </Pressable>
  );
}

// In a group whose rows are on their way: as tall as a row with two lines, so that as
// little as possible moves when they come.
export function Loading({ children }) {
  return (
    <View style={styles.loading}>
      <Text style={type.second}>{children}</Text>
    </View>
  );
}

// Tiles in two columns, in three on an iPad, or one below the other with the accessibility
// text sizes.
const TILE_GAP = 12;
const THREE = 700; // points, of a window that has room for three
function useColumns() {
  const { width } = useWindowDimensions();
  if (useTextSize() > LARGE_TEXT_SCALE) return 1;
  return width < THREE ? 2 : 3;
}
export function Tiles({ children }) {
  const across = useColumns();
  const tiles = React.Children.toArray(children);
  const lines = Array.from({ length: Math.ceil(tiles.length / across) }, (_, line) => tiles.slice(line * across, (line + 1) * across));
  return (
    <View style={styles.tiles}>
      {lines.map((line) => (
        <View key={line[0].key} style={styles.tileLine}>
          {line}
          {Array.from({ length: across - line.length }, (_, less) => <View key={less} style={styles.tileLess} />)}
        </View>
      ))}
    </View>
  );
}

// A type of project: its drawing, its short name and a second line, on one white tile. (The
// page has the colour of the drawing's own ground: with that only the words would look like a
// tile.) Where the tile is wider than on any phone, as in one column on an iPad, the drawing
// gets no taller than there. It keeps its shape then and is narrower than the tile: so it
// stands in the middle.
export function Tile({ service, detail, onPress }) {
  const name = copy.serviceShort[service];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, detail].filter(Boolean).join(", ")}
      style={({ pressed }) => [styles.tile, pressed && styles.rowPressed]}
    >
      <View style={styles.tileTop}>
        <Vignette bare service={service} style={styles.tileArt} />
      </View>
      <View style={styles.tileWords}>
        <WholeWords columns={useColumns()} less={2 * 12} style={styles.tileName}>{name}</WholeWords>
        {detail ? <Text style={type.second}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

// Moves VoiceOver's or TalkBack's focus to `element`, a View's or a Text's ref.
// The web build, used for testing, has no such focus to move: there
// AccessibilityInfo has no sendAccessibilityEvent.
export function moveFocusTo(element) {
  if (element && typeof AccessibilityInfo.sendAccessibilityEvent === "function") AccessibilityInfo.sendAccessibilityEvent(element, "focus");
}

// Has VoiceOver or TalkBack say `text` by itself.
export const announce = (text) => AccessibilityInfo.announceForAccessibility(text);

// The web build has nobody to say it, or to go on from somewhere. So a test build writes down
// what the phone is told, and where VoiceOver is led, by the words there, in the place where
// that is done, whichever part of the app does it: there the checks read it.
if (emulatorHost) {
  const [said, ledTo] = [[], []];
  const { announceForAccessibility: tell, sendAccessibilityEvent: lead } = AccessibilityInfo;
  AccessibilityInfo.announceForAccessibility = (text) => {
    said.push(text);
    tell(text);
  };
  AccessibilityInfo.sendAccessibilityEvent = (element, event) => {
    ledTo.push(element.innerText);
    lead?.(element, event);
  };
  globalThis.__app = { ...globalThis.__app, said: () => said, ledTo: () => ledTo };
}

// A small count, such as the reviews waiting to be written. Nothing for 0.
// The control it sits on says the count in words, so it is not read itself.
// It grows with the text size, up to a point, so that its digits stay inside
// it without covering what it sits on.
const BADGE_GROWS = 1.4;
const inBadge = (count) => (count > 99 ? "99+" : String(count));
export function Badge({ count }) {
  if (!count) return null;
  return (
    <View style={styles.badge} aria-hidden>
      <Text style={styles.badgeText} numberOfLines={1} maxFontSizeMultiplier={BADGE_GROWS}>{inBadge(count)}</Text>
    </View>
  );
}
// The most that one can take of its line: its edges, and a sign's width as in wholeWords.
const widthOfBadge = (count) => 12 + 0.68 * 12 * BADGE_GROWS * inBadge(count).length;

// How much of a list is done, or how good a score is, as a bar. It is calm, without the dark
// edge that the stars have, and so too pale to be all that tells it: no bar stands without the
// words that say the same. `label` says what it is the progress of. VoiceOver stops at a bar
// that has one, and reads its number. Where the words beside the bar are read anyway, as in a
// row, the label is left out, and the number too: React Native knows whole ones only there, and
// a score may be 4.5. Without `done` nobody knows yet: the bar is empty and tells no number.
export function Bar({ done, total, label }) {
  return (
    <View
      style={styles.bar}
      accessible={!!label}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={label && done !== undefined ? { min: 0, max: total, now: done } : undefined}
    >
      <View style={[styles.barDone, { width: `${done ? (done / total) * 100 : 0}%` }]} />
    </View>
  );
}

// The same in words, or `words` in their place, and the bar beneath them.
export function Progress({ done, total, label, words = howFar({ done, total }) }) {
  return (
    <View style={styles.progress}>
      <Text style={type.second}>{words}</Text>
      <Bar done={done} total={total} label={label} />
    </View>
  );
}

// A notice in the page: `warn` in the brand's pale orange, `ok` in green.
export function Notice({ children, tone = "warn", icon = "information-circle-outline" }) {
  return (
    <View style={[styles.notice, tone === "ok" && styles.noticeOk]}>
      <Beside look={type.second}><Icon name={icon} size={20} color={tone === "ok" ? colors.ok : colors.ink} /></Beside>
      <View style={styles.noticeWords}>{typeof children === "string" ? <Text style={styles.noticeText}>{children}</Text> : children}</View>
    </View>
  );
}

// Where there is nothing to show, such as what a search has not found: the sentence that
// says so, in the middle and some way below the bar, and beneath it what can be done about
// it, if anything: `action` is a button, [its words, what it does], and `busy` while that is
// being done.
export function Nothing({ children, action, busy }) {
  return (
    <View style={styles.nothing}>
      <Text style={styles.nothingWords}>{children}</Text>
      {action ? (
        <Actions style={styles.nothingAction}>
          <Button variant="secondary" busy={busy} onPress={action[1]}>{action[0]}</Button>
        </Actions>
      ) : null}
    </View>
  );
}

// In the place of a page that there is not, such as that of a guide with a wrong name. No
// link in the app leads to one. `action` leads to those that there are, [its words, what it
// does].
export function NotThere({ action }) {
  return (
    <Screen>
      <PageTitle>{copy.notFound.title}</PageTitle>
      <Text style={type.lead}>{copy.notFound.lead}</Text>
      <Button onPress={action[1]}>{action[0]}</Button>
    </Screen>
  );
}

function Drawing({ svg, style }) {
  const xml = useMemo(() => nativeSvg(svg), [svg]);
  return (
    <View style={[styles.drawing, style]} aria-hidden>
      <SvgXml xml={xml} width="100%" height="100%" />
    </View>
  );
}

// The drawing of a type of project; with `bare` its lines alone, without a ground.
export function Vignette({ service, bare, style }) {
  const svg = vignette(service);
  return <Drawing svg={bare ? withoutGround(svg) : svg} style={[{ aspectRatio: 240 / 170 }, bare && styles.bare, style]} />;
}

export function MessageArt({ style }) {
  return <Drawing svg={messageArt()} style={[{ aspectRatio: 240 / 170 }, style]} />;
}

const house = houseWithoutWords(houseSection(() => "", () => ""));
// `style` says how wide it is, with a `maxWidth` too. That needs a view of its own: a
// phone works out a view's height from the width it had before its `maxWidth`.
export function HouseDrawing({ style }) {
  return (
    <View style={style}>
      <Drawing svg={house} style={{ aspectRatio: 580 / 384 }} />
    </View>
  );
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

// What follows is for the screens of 1.2.0, until each of them is rebuilt.

export function PageHead({ title, lead, children }) {
  return (
    <View style={styles.pageHead}>
      <PageTitle>{title}</PageTitle>
      {lead ? <Text style={type.lead}>{lead}</Text> : null}
      {children}
    </View>
  );
}

export const H2 = Heading;
export const Small = SmallPrint;

export function P({ children, style, ...rest }) {
  return <Text style={[type.body, style]} {...rest}>{children}</Text>;
}

export function Card({ children, style, onLayout }) {
  return <View style={[styles.card, style]} onLayout={onLayout}>{children}</View>;
}

export function SidePanel({ children, style }) {
  return <View style={[styles.sidePanel, style]}>{children}</View>;
}

// A question with a few fixed answers, shown as radio rows (the web uses a select).
export function Options({ label, options, value, onChange }) {
  return (
    <View style={styles.optionsField} accessibilityRole="radiogroup" accessibilityLabel={label}>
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
      <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Icon name="checkmark" size={16} color={colors.ink} /> : null}</View>
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? <Text style={[small ? type.small : type.body, small && { color: colors.ink }, checked && !small && styles.checkDone]}>{children}</Text> : children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { width: "100%", maxWidth: PAGE_WIDTH, alignSelf: "center", paddingTop: TOP, paddingBottom: 48, gap: 20 },
  wide: { maxWidth: "100%" },
  withBottom: { flex: 1 },
  bottom: { gap: 8 },
  bottomBar: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line2, backgroundColor: colors.paper },
  bottomFixed: { width: "100%", maxWidth: PAGE_WIDTH, alignSelf: "center", paddingVertical: 12 },
  // A button is 50 points tall, a small one 44, also where the phone's text is small and
  // its lines are low; with large text, or words on more lines than one, it is taller.
  button: {
    minHeight: 50,
    maxWidth: "100%",
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: radius.md,
  },
  buttonSmall: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 12 },
  buttonText: { ...type.row, flexShrink: 1, fontWeight: "600", textAlign: "center" },
  buttonTextSmall: { fontSize: 15, lineHeight: 20 },
  primary: { backgroundColor: colors.brand },
  primaryPressed: { backgroundColor: colors.brandDeep },
  secondary: { backgroundColor: colors.sheet2 },
  secondaryPressed: { backgroundColor: colors.line2 },
  quiet: { paddingHorizontal: 0 },
  faded: { opacity: 0.6 },
  block: { alignSelf: "stretch" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  link: { fontWeight: "600", color: colors.link },
  // A link on its own (see LinkText): 44 points tall at the least, its words centred in it.
  linkAlone: { alignSelf: "flex-start", maxWidth: "100%", minHeight: 44, justifyContent: "center" },
  beside: { justifyContent: "center" },
  point: { flexDirection: "row", gap: 10 },
  pointWords: { flex: 1 },
  // In a line that wraps, all parts have to be able to shrink, not only the one that
  // also grows: else a phone does not measure that one, and the line never wraps
  // (linesWrap in test/app-check/page.cjs says why, and looks for such lines).
  shrinks: { flexShrink: 1 },
  pictured: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 8 },
  words: { flexGrow: 1, flexShrink: 1, gap: 2 },
  group: { gap: 8 },
  groupHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12 },
  groupTitle: { flexGrow: 1, flexShrink: 1 },
  titleLink: { flexShrink: 1, alignSelf: "center" },
  // The hair of a line around the box is for a white page.
  rows: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: "hidden", backgroundColor: colors.paper },
  rowLine: { height: StyleSheet.hairlineWidth, marginLeft: 16, backgroundColor: colors.line2 },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rowPressed: { backgroundColor: colors.sheet },
  // The title takes the room that is left beside the value; without enough of it
  // the value goes to the next line.
  rowFirst: { flexDirection: "row", flexWrap: "wrap", columnGap: 12 },
  rowTitle: { flexGrow: 1, flexShrink: 1 },
  rowValue: { color: colors.ink3 },
  rowMore: { marginTop: 6 },
  danger: { color: colors.danger },
  loading: { minHeight: 68, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 12 },
  tiles: { gap: TILE_GAP },
  tileLine: { flexDirection: "row", gap: TILE_GAP },
  tileLess: { flex: 1 },
  tile: { flex: 1, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: "hidden", backgroundColor: colors.paper },
  tileTop: { alignItems: "center" },
  tileArt: { maxHeight: 300, borderRadius: 0 },
  tileWords: { paddingHorizontal: 12, paddingVertical: 10 },
  tileName: { ...type.row, fontWeight: "600" },
  badge: {
    minWidth: 22,
    minHeight: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.ink,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brand,
  },
  badgeText: { ...type.small, fontSize: 12, fontWeight: "700", lineHeight: 16, color: colors.ink },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: "hidden" },
  barDone: { height: "100%", borderRadius: 3, backgroundColor: colors.brand },
  progress: { gap: 8 },
  notice: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderWidth: 1, borderColor: colors.brandLine, borderRadius: radius.md, backgroundColor: colors.brandWash, padding: 12 },
  noticeOk: { borderColor: "#a8d8bf", backgroundColor: colors.okWash },
  noticeWords: { flex: 1 },
  noticeText: { ...type.second, color: colors.ink },
  nothing: { gap: 16, paddingTop: 20 }, // below the room that every page has at its top
  nothingWords: { ...type.body, textAlign: "center", color: colors.ink3 },
  nothingAction: { justifyContent: "center" },
  drawing: { width: "100%", borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.sheet },
  bare: { backgroundColor: "transparent" },
  photo: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.sheet },
  photoImage: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  questionShade: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "rgba(22, 32, 46, 0.45)" },
  question: { width: "100%", maxWidth: 400, gap: 10, padding: 20, borderRadius: radius.lg, backgroundColor: colors.paper },
  questionButtons: { gap: 10, marginTop: 6 },

  // For the screens of 1.2.0.
  pageHead: { gap: 12, paddingTop: 8 },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.paper, padding: CARD, gap: 16 },
  sidePanel: { borderTopWidth: 3, borderTopColor: colors.ink, paddingTop: 18, gap: 14 },
  optionsField: { gap: 6 },
  options: { borderWidth: 1, borderColor: colors.field, borderRadius: radius.md, overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.paper },
  optionDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  optionSelected: { backgroundColor: colors.brandWash },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.ink, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  radioOn: { backgroundColor: colors.brand },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  optionText: { ...type.row, flex: 1 },
  check: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 2 },
  box: { width: 24, height: 24, marginTop: 1, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  boxOn: { backgroundColor: colors.brand },
  checkDone: { color: colors.ink3, textDecorationLine: "line-through", textDecorationColor: colors.line2 },
});
