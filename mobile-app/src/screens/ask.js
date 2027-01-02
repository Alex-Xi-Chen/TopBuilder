// Ask: the conversation with the assistant, as a tab and as a page of the request's sheet.
// What is said and answered is not kept here but in src/ask.js. So both can be there at the
// same time and show the same, also with the text that has not been sent, and leaving either
// ends nothing. Of the two only the one in front has to do with the keyboard, and has an
// answer read out.
import React, { memo, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useIsFocused, useScrollToTop } from "@react-navigation/native";
import { AppContext } from "../app-context";
import { texts } from "../app-copy";
import { spokenStart } from "../ask";
import { createFollowing } from "../following";
import { labelIn } from "../format";
import { useFootRoom } from "../keyboard";
import { open } from "../nav/open";
import { fromWebsite } from "../nav/routes";
import { conversation, messages } from "../stores";
import { useStore } from "../stores/use-store";
import { useTextSize } from "../text-size";
import { colors, LARGE_TEXT_SCALE, markSize, type, wholeAddress } from "../theme";
import { Actions, announce, Behind, Button, Group, Icon, PAGE_WIDTH, Row, SmallPrint, Text, useLine, usePageMargin, WholeWords } from "../ui";
import { copy } from "../web/content";

const words = copy.assistant;
const phone = Platform.OS !== "web";

export function AskScreen() {
  return (
    <View style={styles.page} testID="screen-Ask">
      <Conversation />
      <Writing />
    </View>
  );
}

// The messages. Who is at their end goes along as they grow, and who reads further up is left
// alone: see src/following.js. A conversation in which nobody has said anything begins with its
// greeting, also where large text leaves no room for all of that.
function Conversation() {
  const all = useStore(conversation.store, (now) => now.messages);
  const busy = useStore(conversation.store, (now) => now.busy);
  const inFront = useIsFocused();
  const large = useTextSize() > LARGE_TEXT_SCALE;
  const paddingHorizontal = usePageMargin();
  const view = useRef(null);
  const [following] = useState(() => createFollowing({ atEnd: all.length > 1, toEnd: (animated) => view.current?.scrollToEnd({ animated }) }));

  // While the page gets lower or higher, for the keyboard or a line more in the field, its
  // end moves for as long as that takes.
  const next = useRef(0);
  const stay = (since = Date.now()) => {
    if (following.stay() && Date.now() - since < 500) next.current = requestAnimationFrame(() => stay(since));
  };
  useEffect(() => () => cancelAnimationFrame(next.current), []);

  // Who comes back to the end finds it, also if leaving has cut off the way there. (The web
  // build goes there by itself.)
  useLayoutEffect(() => {
    if (inFront) following.stay();
  }, [inFront]);
  // What one says goes to the end, from anywhere. At the accessibility text sizes it closes
  // the keyboard as well: on an iPhone no line of the answer would be in sight above it. (An
  // iPad has the room.)
  useLayoutEffect(() => {
    if (!inFront || all.at(-1).from !== "you") return;
    following.go();
    if (large && !Platform.isPad) Keyboard.dismiss();
  }, [all]);
  // Pressing the tab one is in leads to the newest message, not to the top.
  useScrollToTop(useRef({ scrollToTop: following.go }));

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
      onScroll={({ nativeEvent }) => following.moved(nativeEvent)}
      onScrollBeginDrag={({ nativeEvent }) => following.held(nativeEvent)}
      onScrollEndDrag={({ nativeEvent }) => following.letGo(nativeEvent)}
      onMomentumScrollEnd={({ nativeEvent }) => following.rested(nativeEvent)}
      onLayout={({ nativeEvent }) => {
        if (following.laidOut(nativeEvent.layout.height)) stay();
      }}
      onContentSizeChange={(width, height) => following.grew(width, height, inFront)}
    >
      <Behind />
      <SmallPrint>{texts.ask.model}</SmallPrint>
      {all.map((message, index) => (
        <Message key={index} message={message} last={index === all.length - 1 && !busy} />
      ))}
      {busy ? <Coming /> : null}
    </ScrollView>
  );
}

// What a reply links to is a row, and a guide's row is its title everywhere in the app: so it goes
// without the "Read: " in front, which VoiceOver says. One that leads to a form has no chevron, as
// no screen slides in from it (see Row).
const READ = words.readGuide("");
const titleOf = (name) => (name.startsWith(READ) ? name.slice(READ.length) : name);
const toForm = (target) => ["request", "contact"].includes(fromWebsite(target)?.[0]);

// A message, with what belongs to a reply: why the phone has answered, the request it has put
// together, where to read more and, under the last one, what could be said next.
const Message = memo(function Message({ message: { from, text, note, draft, links = [], choices = [] }, last }) {
  return (
    <View style={styles.message}>
      <Bubble mine={from === "you"}>{text}</Bubble>
      {note ? <SmallPrint style={styles.note}>{note}</SmallPrint> : null}
      {draft ? <Draft draft={draft} /> : null}
      {links.length ? (
        <Group>
          {links.map(([name, target]) => <Row key={name} title={titleOf(name)} label={name} opens={!toForm(target)} onPress={() => open.website(target)} />)}
        </Group>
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
  // With large text an address in it can be longer than a line of the widest bubble, or than what
  // a list's dot leaves of that.
  const fontSize = type.row.fontSize * useTextSize();
  const room = 0.9 * useLine() - 2 * 16;
  const beside = room - 8 - fontSize;
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      {blocks.map(({ kind, lines }, index) =>
        kind === "words" ? (
          <Text key={index} accessibilityLabel={lines.join("\n")} style={look}>{wholeAddress(lines.join("\n"), fontSize, room)}</Text>
        ) : (
          <View key={index} style={styles.list}>
            {lines.map((line, at) => (
              <View key={at} style={styles.item}>
                <Text style={look}>•</Text>
                <Text accessibilityLabel={line} style={[look, styles.itemWords]}>{wholeAddress(line, fontSize, beside)}</Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

// The request that was put together here, to be looked over and taken into the form.
function Draft({ draft: { service, postal, timeline, budget, description } }) {
  const { setMatch } = useContext(AppContext);
  const busy = useStore(conversation.store, (now) => now.busy);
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
        <Row title={words.draftLabels.timeline} value={labelIn(copy.match.timelines, timeline)} />
        <Row title={words.draftLabels.budget} value={labelIn(copy.match.budgets, budget)} />
        <View style={styles.description}>
          <Text style={type.row}>{description}</Text>
        </View>
      </Group>
      <Actions>
        <Button onPress={use}>{words.useDraft}</Button>
        {/* (Nothing can be said while an answer is on its way.) */}
        <Button variant="secondary" disabled={busy} onPress={() => conversation.say(words.restart, "restart")}>{words.restart}</Button>
      </Actions>
    </View>
  );
}

// The field and the button to send, in one capsule, and beneath it the line about the answers:
// always in sight, above all while somebody types, as that is when personal details are typed.
// They stand on the tab bar, at the foot of the sheet, or on the keyboard.
function Writing() {
  const input = useStore(conversation.store, (now) => now.input);
  const busy = useStore(conversation.store, (now) => now.busy);
  const { height } = useWindowDimensions();
  const fontScale = useTextSize();
  const paddingHorizontal = usePageMargin();
  const room = useFootRoom();
  const send = () => conversation.say(conversation.store.get().input);
  const nothing = busy || !input.trim();
  const circle = Math.min(markSize(32, fontScale), 40); // in a place of 44 points
  // A text that the app itself has changed, as by sending it, leaves the field as tall as the
  // one before: React Native measures it before it knows of the change, and not again. Any
  // other change of the field has it measured anew. So one follows each text, unseen.
  const [measured, setMeasured] = useState(input);
  useLayoutEffect(() => setMeasured(input), [input]);
  return (
    <View>
      <View style={[styles.writing, { paddingHorizontal }]}>
        <View style={styles.capsule}>
          {/* On a phone it grows by the line, up to a fifth of the screen, and its Return key
              sends. (The web build's would be two lines tall, and Return would begin a third.)
              Its text grows with the phone's up to twice its size: beyond that the words that
              stand in an empty one would have no room there. Those are its name for iOS then.
              The line beneath it VoiceOver says with the field, or who cannot see that line
              would hear it only after typing. */}
          <TextInput
            value={input}
            onChangeText={conversation.setInput}
            placeholder={words.placeholder}
            placeholderTextColor={colors.ink3}
            accessibilityLabel={phone && !input ? undefined : words.placeholder}
            accessibilityHint={texts.ask.note}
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
            style={styles.send}
          >
            {({ pressed }) => (
              <View style={[styles.circle, { width: circle, height: circle, borderRadius: circle / 2 }, nothing ? styles.sendNothing : pressed && styles.sendPressed]}>
                <Icon name="arrow-up" size={(circle * 20) / 32} color={nothing ? colors.ink3 : colors.ink} />
              </View>
            )}
          </Pressable>
        </View>
        <Text style={styles.always} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{texts.ask.note}</Text>
      </View>
      <View style={{ height: room }} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  messages: { width: "100%", maxWidth: PAGE_WIDTH, alignSelf: "center", paddingVertical: 16, gap: 16 },
  message: { gap: 8 },
  bubble: { maxWidth: "90%", gap: 8, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10 },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.paper },
  mine: { alignSelf: "flex-end", backgroundColor: colors.ink },
  words: type.row,
  mineWords: { color: colors.paper },
  list: { gap: 4 },
  item: { flexDirection: "row", gap: 8 },
  itemWords: { flex: 1 },
  note: { paddingHorizontal: 4 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  // As the app's second buttons. (Their corners are round also where the words take more than one line.)
  suggestion: { minHeight: 44, maxWidth: "100%", justifyContent: "center", borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.sheet2 },
  suggestionPressed: { backgroundColor: colors.line2 },
  suggestionWords: { ...type.second, fontWeight: "600", color: colors.ink },
  draft: { gap: 12 },
  description: { minHeight: 52, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 12 }, // as a Row
  writing: { width: "100%", maxWidth: PAGE_WIDTH, alignSelf: "center", gap: 6, paddingVertical: 8 },
  // Its edge is that of the forms' fields (fields.js). As the text grows by lines the button to
  // send stays beside the last one.
  capsule: { flexDirection: "row", alignItems: "flex-end", borderWidth: 1, borderColor: colors.field, borderRadius: 23, backgroundColor: colors.paper },
  // (Without a line height, for the same reason as those.)
  field: { flex: 1, minWidth: 0, minHeight: 44, paddingLeft: 16, paddingVertical: 11, fontSize: type.row.fontSize, color: colors.ink },
  changed: { top: 0 }, // (where it is anyway, see Writing)
  send: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  circle: { alignItems: "center", justifyContent: "center", backgroundColor: colors.brand },
  sendPressed: { backgroundColor: colors.brandDeep },
  sendNothing: { backgroundColor: colors.sheet2 },
  always: { ...type.small, textAlign: "center" },
});
