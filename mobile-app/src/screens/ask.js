// Ask: the conversation with the assistant, as a tab and as a page of the request's sheet.
// What is said and answered is not kept here but in src/ask.js. So both can be there at the
// same time and show the same, also with the text that has not been sent, and leaving either
// ends nothing. Of the two only the one in front has to do with the keyboard, and has an
// answer read out.
import React, { memo, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useIsFocused, useScrollToTop } from "@react-navigation/native";
import { AppContext } from "../app-context";
import { texts } from "../app-copy";
import { spokenStart } from "../ask";
import { useFootRoom } from "../keyboard";
import { open } from "../nav/open";
import { conversation, messages } from "../stores";
import { useStore } from "../stores/use-store";
import { useTextSize } from "../text-size";
import { colors, LARGE_TEXT_SCALE, markSize, radius, type } from "../theme";
import { Actions, announce, Behind, Button, Group, Icon, LinkText, PAGE_WIDTH, Row, SmallPrint, Text, usePageMargin, WholeWords } from "../ui";
import { copy } from "../web/content";

const words = copy.assistant;
const phone = Platform.OS !== "web";

export function AskScreen() {
  const paddingHorizontal = usePageMargin();
  return (
    <View style={styles.page} testID="screen-Ask">
      <View style={[styles.fixed, { paddingHorizontal }]}>
        <Text style={styles.fixedWords} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{texts.ask.note}</Text>
      </View>
      <Conversation />
      <Writing />
    </View>
  );
}

// How near to the end of the conversation somebody counts as being there, in points: a finger
// that only touches it may move it a little.
const NEAR = 40;

// The messages. Who is at their end stays there: as an answer grows, a message is added, or
// the keyboard takes a part of the page. Who reads further up is left alone. A conversation
// in which nobody has said anything begins with its greeting, also where large text leaves no
// room for all of that.
function Conversation() {
  const all = useStore(conversation.store, (now) => now.messages);
  const busy = useStore(conversation.store, (now) => now.busy);
  const inFront = useIsFocused();
  const paddingHorizontal = usePageMargin();
  const view = useRef(null);
  const is = useRef({ atEnd: all.length > 1, y: 0 }).current;
  const toEnd = (animated) => view.current?.scrollToEnd({ animated });

  // Whether the person is at the end, by where the page is, or where it will be once a finger
  // has let it go. What moves it up without a finger, as VoiceOver does, leaves the end at once:
  // an answer that grows meanwhile would take it back. (In the web build a page that is hidden
  // is nothing high, and so is what it holds.)
  const look = ({ contentOffset: now, targetContentOffset: target = now, contentSize, layoutMeasurement: { height } }) => {
    if (!height) return;
    const up = target.y < is.y;
    if (contentSize.height - height - target.y <= (up && !is.held ? 1 : NEAR)) is.atEnd = true;
    else if (up) is.atEnd = false;
    is.y = Math.min(now.y, target.y);
  };
  // Where all of it is in sight, or nearly, one is at its end.
  const fits = () => {
    if (is.content && is.content <= is.height + NEAR) is.atEnd = true;
  };
  // While the page gets lower or higher, for the keyboard or a line more in the field, its
  // end moves for as long as that takes.
  const stay = (since = Date.now()) => {
    if (!is.atEnd || is.held) return;
    toEnd(false);
    if (Date.now() - since < 500) is.next = requestAnimationFrame(() => stay(since));
  };
  useEffect(() => () => cancelAnimationFrame(is.next), [is]);

  // Who comes back to the end finds it, also if leaving has cut off the way there. (The web
  // build goes there by itself.)
  useLayoutEffect(() => {
    if (inFront && is.atEnd) toEnd(false);
  }, [inFront]);
  // What one says goes to the end, from anywhere.
  useLayoutEffect(() => {
    if (!inFront || all.at(-1).from !== "you") return;
    is.atEnd = true;
    toEnd(true);
  }, [all]);
  // Pressing the tab one is in leads to the newest message, not to the top.
  useScrollToTop(useRef({ scrollToTop: () => {
    is.atEnd = true;
    toEnd(true);
  } }));

  // VoiceOver says how an answer begins. (A live region would have TalkBack read it as it is
  // being written, and once more.)
  const wasBusy = useRef(busy);
  useEffect(() => {
    if (wasBusy.current && !busy && inFront && all.length > 1) announce(spokenStart(all.at(-1).text));
    wasBusy.current = busy;
  }, [busy]);

  return (
    <ScrollView
      ref={view}
      style={styles.page}
      contentContainerStyle={[styles.messages, { paddingHorizontal }]}
      keyboardShouldPersistTaps="handled"
      // (In the web build a field loses the focus whenever such a page moves, also by itself.)
      keyboardDismissMode={phone ? "on-drag" : "none"}
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => look(nativeEvent)}
      onScrollBeginDrag={() => (is.held = true)}
      onScrollEndDrag={({ nativeEvent }) => {
        look(nativeEvent);
        if (is.missed && is.atEnd) toEnd(true);
        is.held = is.missed = false;
      }}
      onLayout={({ nativeEvent: { layout } }) => {
        if (is.height && is.height !== layout.height) stay();
        is.height = layout.height;
        fits();
      }}
      onContentSizeChange={(width, height) => {
        // Never away from under a finger. And at once where the page is drawn for the first
        // time, or its width has changed.
        if (is.held) is.missed = true;
        else if (is.atEnd) toEnd(inFront && is.width === width);
        is.width = width;
        is.content = height;
        fits();
      }}
    >
      <Behind />
      <SmallPrint>{words.note}</SmallPrint>
      {all.map((message, index) => (
        <Message key={index} message={message} last={index === all.length - 1 && !busy} />
      ))}
      {busy ? <Coming /> : null}
    </ScrollView>
  );
}

// A message, with what belongs to a reply: why the phone has answered, the request it has put
// together, where to read more and, under the last one, what could be said next.
const Message = memo(function Message({ message: { from, text, note, draft, links = [], choices = [] }, last }) {
  return (
    <View style={styles.message}>
      <Bubble mine={from === "you"}>{text}</Bubble>
      {note ? <SmallPrint style={styles.note}>{note}</SmallPrint> : null}
      {draft ? <Draft draft={draft} /> : null}
      {links.length ? (
        <View style={styles.note}>
          {links.map(([name, target]) => <LinkText key={name} onPress={() => open.website(target)} style={styles.link}>{name}</LinkText>)}
        </View>
      ) : null}
      {last && choices.length ? (
        <View style={styles.suggestions}>
          {choices.map(([name, value]) => (
            <Pressable
              key={name}
              onPress={() => conversation.choose(name, value)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
            >
              <WholeWords less={2 * 16} style={styles.suggestionWords}>{name}</WholeWords>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
});

// The answer that is on its way, as far as it has arrived.
function Coming() {
  const writing = useStore(conversation.store, (now) => now.writing);
  return (
    <View style={styles.message} accessibilityLabel={words.typing}>
      <Bubble>{writing || "…"}</Bubble>
    </View>
  );
}

// What somebody says, as paragraphs and lists: lines that begin with "- " are a list's.
function Bubble({ mine, children }) {
  const blocks = [];
  let block = null;
  for (const line of children.split("\n").map((each) => each.trim())) {
    const [, item] = /^-\s+(.*)/.exec(line) || [];
    const kind = item !== undefined ? "list" : "words";
    if (!line) block = null;
    else {
      if (block?.kind !== kind) blocks.push((block = { kind, lines: [] }));
      block.lines.push(item ?? line);
    }
  }
  const look = [styles.words, mine && styles.mineWords];
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      {blocks.map(({ kind, lines }, index) =>
        kind === "words" ? (
          <Text key={index} style={look}>{lines.join("\n")}</Text>
        ) : (
          <View key={index} style={styles.list}>
            {lines.map((line, at) => (
              <View key={at} style={styles.item}>
                <Text style={look}>•</Text>
                <Text style={[look, styles.itemWords]}>{line}</Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

const nameIn = (list, value) => list.find(([key]) => key === value)?.[1];

// The request that was put together here, to be looked over and taken into the form.
function Draft({ draft: { service, postal, timeline, budget, description } }) {
  const { setMatch } = useContext(AppContext);
  const use = () => {
    setMatch((held) => {
      const base = held.done ? { ...held, done: null } : held;
      return { ...base, service, postal: postal || base.postal, timeline: timeline || base.timeline, budget, description, step: 2, errors: {} };
    });
    conversation.filledIn();
    open.request();
    messages.say(words.filledToast);
  };
  return (
    <View style={styles.draft}>
      <Group>
        <Row title={words.draftLabels.service} value={copy.services[service]} />
        <Row title={words.draftLabels.postal} value={postal || words.notGiven} />
        <Row title={words.draftLabels.timeline} value={nameIn(copy.match.timelines, timeline)} />
        <Row title={words.draftLabels.budget} value={nameIn(copy.match.budgets, budget)} />
        <Text style={styles.description}>{description}</Text>
      </Group>
      <Actions>
        <Button onPress={use}>{words.useDraft}</Button>
        <Button variant="secondary" onPress={() => conversation.say(words.restart, "restart")}>{words.restart}</Button>
      </Actions>
    </View>
  );
}

// The field, and the button to send. They stand on the tab bar, at the foot of the sheet, or
// on the keyboard.
function Writing() {
  const input = useStore(conversation.store, (now) => now.input);
  const busy = useStore(conversation.store, (now) => now.busy);
  const { height } = useWindowDimensions();
  const fontScale = useTextSize();
  const paddingHorizontal = usePageMargin();
  const room = useFootRoom();
  const send = () => conversation.say(conversation.store.get().input);
  const nothing = busy || !input.trim();
  // A text that the app itself has changed, as by sending it, leaves the field as tall as the
  // one before: React Native measures it before it knows of the change, and not again. Any
  // other change of the field has it measured anew. So one follows each text, unseen.
  const [measured, setMeasured] = useState(input);
  useLayoutEffect(() => setMeasured(input), [input]);
  return (
    <View style={styles.foot}>
      <View style={[styles.writing, { paddingHorizontal }]}>
        {/* On a phone it grows by the line, up to a fifth of the screen, and its Return key
            sends. (The web build's would be two lines tall, and Return would begin a third.)
            Its text grows with the phone's up to twice its size: beyond that the words that
            stand in an empty one would have no room there. Those are its name for iOS then. */}
        <TextInput
          value={input}
          onChangeText={conversation.setInput}
          placeholder={words.placeholder}
          placeholderTextColor={colors.ink3}
          accessibilityLabel={phone && !input ? undefined : words.placeholder}
          multiline={phone}
          submitBehavior="submit"
          blurOnSubmit={false}
          returnKeyType="send"
          onSubmitEditing={send}
          maxLength={600}
          textAlignVertical="center"
          maxFontSizeMultiplier={2}
          style={[styles.field, { maxHeight: height / 5 }, measured !== input && styles.changed]}
        />
        <Pressable
          onPress={send}
          disabled={nothing}
          accessibilityRole="button"
          accessibilityLabel={words.send}
          accessibilityState={{ disabled: nothing }}
          style={({ pressed }) => [styles.send, nothing ? styles.sendNothing : pressed && styles.sendPressed]}
        >
          <Icon name="arrow-up" size={Math.min(markSize(24, fontScale), 32)} color={nothing ? colors.ink3 : colors.ink} />
        </Pressable>
      </View>
      <View style={{ height: room }} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  fixed: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line2 },
  fixedWords: { ...type.small, textAlign: "center" },
  messages: { width: "100%", maxWidth: PAGE_WIDTH, alignSelf: "center", paddingVertical: 16, gap: 16 },
  message: { gap: 8 },
  bubble: { maxWidth: "90%", gap: 8, borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10 },
  theirs: { alignSelf: "flex-start", borderTopLeftRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper },
  mine: { alignSelf: "flex-end", borderTopRightRadius: radius.sm, backgroundColor: colors.ink },
  words: type.row,
  mineWords: { color: colors.paper },
  list: { gap: 4 },
  item: { flexDirection: "row", gap: 8 },
  itemWords: { flex: 1 },
  note: { paddingHorizontal: 4 },
  link: { paddingVertical: 6 }, // or two of them, each on two lines, would look like one
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  // (Their corners are round also where the words take more than one line.)
  suggestion: { minHeight: 44, maxWidth: "100%", justifyContent: "center", borderWidth: 1, borderColor: colors.line2, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.paper },
  suggestionPressed: { backgroundColor: colors.sheet2 },
  suggestionWords: { ...type.second, fontWeight: "600", color: colors.ink },
  draft: { gap: 12 },
  description: { ...type.row, paddingHorizontal: 16, paddingVertical: 12 },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line2 },
  writing: { width: "100%", maxWidth: PAGE_WIDTH, alignSelf: "center", flexDirection: "row", alignItems: "flex-end", gap: 8, paddingVertical: 8 },
  // As the fields of the forms (fields.js), without a line height for the same reason.
  field: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: colors.paper,
    fontSize: type.row.fontSize,
    color: colors.ink,
  },
  changed: { top: 0 }, // (where it is anyway, see Writing)
  send: { width: 44, height: 44, marginBottom: 3, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.brand },
  sendPressed: { backgroundColor: colors.brandDeep },
  sendNothing: { backgroundColor: colors.sheet2 },
});
