// The parts the screens are built of: pages, headings, rows in white groups,
// tiles, buttons, links, notices, progress and the line drawings. (What a person
// fills in is in fields.js, the short message in message-bar.js.) Then the parts
// that only the screens of 1.2.0 use, until each of them is rebuilt.
import React, { createContext, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Alert, Image, Platform, Pressable, ScrollView, StyleSheet, Text as PlainText, useWindowDimensions, View } from "react-native";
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
// spoken name is what can be read, or the label the part is given.
export function Icon({ style, ...rest }) {
  return <Ionicons aria-hidden accessible={false} {...rest} style={withRoom(style)} />;
}
// Until that font is there an icon is a text without a sign, and the words beside it take
// its room as well. So the app opens with it, as with the fonts of the theme (App.js).
export const iconFont = Ionicons.font;

// How wide a page's content is at most: on a tablet it stays readable, centred. And what
// it leaves free at its sides, for a part that reaches to them or stands beside the page.
export const PAGE_WIDTH = 760;
export const usePageMargin = () => pageMargin(useWindowDimensions().width);

// A page: one ScrollView, the first view of its screen, or a large title would
// not shrink as the page is scrolled. `wide` lets its content be as wide as the
// screen. `scrollRef` gets the scroll view with two functions of its own, the only
// ones that screens scroll with: scrollToTop({ animated }), which pressing the open
// tab again calls too, and scrollToPlace(y, { animated }), to a place in the page's
// content.
//
// Both start from where the page rests at its top. That is 0 under a solid bar,
// but above it where the page begins beneath the bar, as it does under a large
// title: at 0 the title would be a small one, with the page's first lines under
// it. Nothing tells that offset but the scroll events, as iOS moves the page
// there by itself: it is the highest one seen before anybody scrolled.
//
// While a search is open in the page's bar iOS has taken the title out of it, the large
// one and the small one, and the page's top is where the rest of the bar ends: `searchBar`
// is how high the bar is then (see useSearch in nav/header.js). An iPad also ends a search
// by itself. When the field is emptied while the keyboard is closed it tells nobody; but the
// bar is higher again after that. When the field is left with nothing typed it brings the
// large title back too, but not if that was done by a finger that pulls the page down: this
// then comes to rest at its top without it. So useSearch calls `searchLeft()`, and a page
// that stands at its top goes there with its title, as if the tab had been pressed.
//
// Behind all of it lies `Behind`, as a page has to be moved also beside its words.
const LARGE_TITLE = 52; // iOS's heights of the two titles in a bar, of the small one at least
const SMALL_TITLE = 44;
export function Screen({ children, wide, scrollRef, searchBar = Infinity, contentStyle, onLayout, onContentSizeChange, ...rest }) {
  const { key, name } = useRoute();
  const paddingHorizontal = usePageMargin();
  const view = useRef(null);
  const seen = useRef({ rest: 0, scrolled: false, height: 0, content: 0 }).current;
  seen.searchBar = searchBar;
  // `left` is where the page's top was in the search that has just been left, and `y` where
  // the page is, or where it comes to rest once a finger has let it go.
  const afterSearch = (y) => {
    if (y <= seen.left + 1) view.current?.scrollToTop();
    seen.left = undefined;
  };
  const hold = useCallback(
    (element) => {
      if (element) {
        // A bar that is lower than it is without its large title alone has lost both.
        const top = () => (seen.searchBar < -seen.rest - LARGE_TITLE - SMALL_TITLE / 2 ? -seen.searchBar : seen.rest);
        const go = (y, animated) => {
          seen.scrolled = true;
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
        // That a finger drags the page iOS tells in the same moment, before this or after. The
        // end of a search it may tell twice: by the second time the page no longer knows how
        // high the bar was in it.
        element.searchLeft = () => {
          if (seen.searchBar === Infinity) return;
          Object.assign(seen, { left: -seen.searchBar, searchBar: Infinity });
          setTimeout(() => seen.held || afterSearch(seen.y), 100);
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
      onScrollEndDrag={({ nativeEvent: { contentOffset, targetContentOffset = contentOffset } }) => {
        seen.held = false;
        afterSearch(targetContentOffset.y);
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
      <Behind />
      {children}
    </ScrollView>
  );
}

// A phone moves a page only by a finger that is put down on something in it. So this lies
// behind all else in a ScrollView and reaches beyond the edges of what it holds: a short page
// can be dragged below its end too, and one with free sides beside its words.
const BEYOND = 4000;
export const Behind = () => <View style={StyleSheet.absoluteFill} hitSlop={BEYOND} collapsable={false} />;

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
  const { width } = useWindowDimensions();
  const words = React.Children.toArray(children).join("");
  const room = (Math.min(width, PAGE_WIDTH) - 2 * pageMargin(width) - (columns - 1) * TILE_GAP) / columns - less;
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
// and as tall as they need at every text size. One that is `disabled` or `busy`
// cannot be pressed and is grey, its words still to be read.
export function Button({ children, onPress, variant = "primary", size = "md", icon, disabled, busy, block, accessibilityLabel }) {
  const small = size === "sm";
  const inactive = !!(disabled || busy);
  const color = inactive ? colors.ink3 : variant === "quiet" ? colors.link : colors.ink;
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

// Words with a picture at their left, or without one. Where there is no room for a
// long word beside it, as with large text on a phone, the words go beneath the
// picture and take the whole line. The picture is for the eye only.
const LONG_WORD = 120; // points, in a row's title
export function Pictured({ picture, children }) {
  const fontScale = useTextSize();
  return (
    <View style={styles.pictured}>
      {picture ? <View aria-hidden style={styles.shrinks}>{picture}</View> : null}
      <View style={[styles.words, { flexBasis: LONG_WORD * fontScale }]}>{children}</View>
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

// A row of a Group. Under its `title` a second line (`detail`) and `children`, such
// as a checklist's bar; at the right a short `value`, which goes under the title
// where the two do not fit side by side, and a count (`badge`); at the left a
// picture (`left`). With `onPress` it is one button. Its chevron says that a screen
// slides in: `opens={false}` for a row that does something else. VoiceOver says the
// words in one, or `label` in their place; pictures and `children` are not spoken.
export function Row({ title, detail, value, left, badge, onPress, opens = true, danger, label, children }) {
  const fontScale = useTextSize();
  const chevron = markSize(18, fontScale);
  const less = 2 * 16 + 12 + chevron; // the room at its sides, and the chevron
  const inside = (
    <>
      <Pictured picture={left}>
        <View style={styles.rowFirst}>
          <WholeWords less={less} style={[type.row, styles.rowTitle, danger && styles.danger]}>{title}</WholeWords>
          {value ? <WholeWords less={less} style={[type.row, styles.shrinks, styles.rowValue]}>{value}</WholeWords> : null}
        </View>
        {detail ? <Text style={type.second}>{detail}</Text> : null}
        {children ? <View aria-hidden style={styles.rowMore}>{children}</View> : null}
      </Pictured>
      <Badge count={badge} />
      {onPress && opens ? <Icon name="chevron-forward" size={chevron} color={colors.ink3} /> : null}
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

// Tiles in two columns, or one below the other with the accessibility text sizes.
const TILE_GAP = 12;
const useColumns = () => (useTextSize() > LARGE_TEXT_SCALE ? 1 : 2);
export function Tiles({ children }) {
  const across = useColumns();
  const tiles = React.Children.toArray(children);
  const lines = Array.from({ length: Math.ceil(tiles.length / across) }, (_, line) => tiles.slice(line * across, (line + 1) * across));
  return (
    <View style={styles.tiles}>
      {lines.map((line) => (
        <View key={line[0].key} style={styles.tileLine}>
          {line}
          {line.length < across ? <View style={styles.tileLess} /> : null}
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

// The web build has nobody to say it. So a test build writes down what the phone is told, in
// the place where it is told, whichever part of the app does it: there the checks read it.
if (emulatorHost) {
  const said = [];
  const { announceForAccessibility: tell } = AccessibilityInfo;
  AccessibilityInfo.announceForAccessibility = (text) => {
    said.push(text);
    tell(text);
  };
  globalThis.__app = { ...globalThis.__app, said: () => said };
}

// A small count, such as the reviews waiting to be written. Nothing for 0.
// The control it sits on says the count in words, so it is not read itself.
// It grows with the text size, up to a point, so that its digits stay inside
// it without covering what it sits on.
export function Badge({ count, style }) {
  if (!count) return null;
  return (
    <View style={[styles.badge, style]} aria-hidden>
      <Text style={styles.badgeText} numberOfLines={1} maxFontSizeMultiplier={1.4}>{count > 99 ? "99+" : String(count)}</Text>
    </View>
  );
}

// How much of a list is done, as a bar: orange with a thin dark edge, as orange by
// itself is too pale to be seen. `label` says what it is the progress of. VoiceOver stops
// at a bar that has one. It is left out where the words beside the bar are read anyway, as
// in a row. Without `done` nobody knows yet: the bar is empty and tells no number.
export function Bar({ done, total, label }) {
  return (
    <View
      style={styles.bar}
      accessible={!!label}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={done === undefined ? undefined : { min: 0, max: total, now: done }}
    >
      <View style={[styles.barDone, { width: `${done ? (done / total) * 100 : 0}%` }]} />
    </View>
  );
}

// The same and beneath it in words, or `words` in their place.
export function Progress({ done, total, label, words = howFar({ done, total }) }) {
  return (
    <View style={styles.progress}>
      <Bar done={done} total={total} label={label} />
      <Text style={type.second}>{words}</Text>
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
// it, if anything: `action` is a button, [its words, what it does].
export function Nothing({ children, action }) {
  return (
    <View style={styles.nothing}>
      <Text style={styles.nothingWords}>{children}</Text>
      {action ? (
        <Actions style={styles.nothingAction}>
          <Button variant="secondary" onPress={action[1]}>{action[0]}</Button>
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
export const H3 = headline(type.h3);
export const Small = SmallPrint;

export function P({ children, style, ...rest }) {
  return <Text style={[type.body, style]} {...rest}>{children}</Text>;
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
  const margin = usePageMargin();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.chipScroll, { marginHorizontal: -margin }]} contentContainerStyle={[styles.chipRow, { paddingHorizontal: margin }]}>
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
              <Text style={[styles.tabText, styles.tabTextSelected, styles.tabRoom]} numberOfLines={1} maxFontSizeMultiplier={TAB_TEXT_SCALE} aria-hidden>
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

export function Steps({ items }) {
  return (
    <View style={styles.steps}>
      {items.map(([title, body], index) => (
        <View key={title} style={styles.step}>
          <View style={styles.stepRail}>
            <View style={styles.stepNumber}><Text style={styles.stepNumberText} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{index + 1}</Text></View>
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
              <Icon name={isOpen ? "remove" : "add"} size={22} color={colors.ink} />
            </Pressable>
            {isOpen ? <P style={styles.faqAnswer}>{answer}</P> : null}
          </View>
        );
      })}
    </View>
  );
}

export function ListLink({ title, summary, onPress, compact }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => [styles.listLink, compact && styles.listLinkCompact, pressed && { backgroundColor: colors.sheet }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={type.h3}>{title}</Text>
        {summary ? <Text style={type.second}>{summary}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={colors.ink3} />
    </Pressable>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  screen: { width: "100%", maxWidth: PAGE_WIDTH, alignSelf: "center", paddingTop: 20, paddingBottom: 48, gap: 20 },
  wide: { maxWidth: "100%" },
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
  bar: { height: 8, borderRadius: 4, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.paper, overflow: "hidden" },
  barDone: { height: "100%", backgroundColor: colors.brand },
  progress: { gap: 6 },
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
  chipScroll: { flexGrow: 0 },
  chipRow: { gap: 8 },
  chip: { minHeight: 40, maxWidth: "100%", borderWidth: 1.5, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 6, justifyContent: "center", backgroundColor: colors.paper },
  chipActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { fontWeight: "600", fontSize: 15, color: colors.ink },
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
  tabText: { fontWeight: "600", fontSize: 16, color: colors.ink2 },
  tabTextSelected: { fontWeight: "700", color: colors.ink },
  // The count never gives up any of its width: it moves to the next line instead.
  tabCount: { flexShrink: 0 },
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
  steps: { gap: 0 },
  step: { flexDirection: "row", gap: 14 },
  stepRail: { alignItems: "center", width: 36 },
  stepNumber: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  stepNumberText: { fontWeight: "700", fontSize: 16, color: colors.ink },
  stepLine: { flex: 1, width: 1.5, backgroundColor: colors.line2, marginVertical: 4 },
  stepBody: { flex: 1, gap: 4, paddingBottom: 22, paddingTop: 6 },
  faq: { borderTopWidth: 1, borderTopColor: colors.line },
  faqItem: { borderBottomWidth: 1, borderBottomColor: colors.line },
  faqSummary: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 16 },
  faqQuestion: { ...type.h3, flex: 1 },
  faqAnswer: { paddingBottom: 16, color: colors.ink2 },
  listLink: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  listLinkCompact: { paddingVertical: 12 },
  divider: { height: 1, backgroundColor: colors.line },
});
