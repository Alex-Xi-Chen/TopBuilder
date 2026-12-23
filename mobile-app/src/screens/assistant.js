// The TopBuilder assistant in the app. It works as the website's chat panel
// does (src/assistant.js there): the replies to questions are written by a
// language model in the assistant service, which reads the site's own guides;
// the questions of a request and the answers to them never leave the phone;
// and whenever the service cannot answer, the reply is put together here from
// the guides by the website's own engine.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { copy as webCopy } from "../web/content";
import { guides } from "../web/guides";
import { cityFsas, parsePostal, serviceKeys } from "../web/data";
import { conversationFor, createEngine, tidyReply } from "../web/assistant";
import { ASSISTANT_SERVICE } from "../web/assistant-config";
import { useApp } from "../app-context";
import { helpItems } from "../help-answers";
import { colors, fonts, radius } from "../theme";
import { Button, Chip, LinkText } from "../ui";

// A few answers speak of the browser; in the app they speak of the app, and
// the Help answers are those of the app's Help screen (see help-answers.js).
const copy = {
  ...webCopy,
  assistant: {
    ...webCopy.assistant,
    kept: "What you type here is sent to the assistant service so that an AI model can write a reply. We do not store conversations, and they are gone when you close the app. Your answers to the questions I ask while filling in a request stay on your phone until you send the request yourself.",
  },
  help: { ...webCopy.help, items: helpItems },
};
const text = copy.assistant;

// What a reply links to, as app routes: "guide/<id>", "checklist/<type>", and so on.
const links = {
  how: (section = "") => `how/${section}`,
  search: (type = "") => `match/${type}`,
  guide: (id) => `guide/${id}`,
  checklist: (type) => `checklist/${type}`,
  help: () => "help",
  contact: () => "contact",
  review: () => "review",
  privacy: () => "privacy",
  pros: () => "pros",
};

const engine = createEngine({ copy, guides, serviceKeys, parsePostal, links, places: Object.keys(cityFsas) });
const label = (list, value) => list.find(([key]) => key === value)?.[1] || "";

class Problem extends Error {
  constructor(code, written = "") {
    super(code);
    this.code = code;
    this.written = written;
  }
}

// The conversation lasts while the app is open, wherever the person goes in it.
const session = {
  messages: [{ from: "bot", text: text.intro, choices: text.starters.map((name) => [name, ""]) }],
  flow: null,
  quietUntil: 0, // no calls to the service before this time
  told: false, // the person has been told the model is not available
};

const canCall = () => Boolean(ASSISTANT_SERVICE) && Date.now() >= session.quietUntil;

// After a failure the service is left alone for a while, and the replies come
// from the phone: until the minute's limit has passed, or for longer when the
// day's free allowance is used up.
function rest(code) {
  session.quietUntil = Date.now() + (code === "quota" ? 30 * 60000 : code === "rate_limited" ? 60000 : 45000);
}

/**
 * Sends `body` to the service. With `onText`, the reply is read as it arrives:
 * a stream of "data:" lines of JSON, one per piece of text. Gives up if no
 * answer has begun within `patience` ms, or a reply stops arriving for 15 s.
 * React Native's fetch cannot read a reply as it arrives; XMLHttpRequest can.
 */
function callService(path, body, { patience, onText, register }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let seen = 0;
    let buffer = "";
    let written = "";
    let timer = setTimeout(() => fail("timeout"), patience);
    let settled = false;
    function fail(code) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      xhr.abort();
      reject(new Problem(code, written));
    }
    const parse = (event) =>
      event.split("\n").forEach((line) => {
        if (!line.startsWith("data:")) return;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") return;
        try {
          const parsed = JSON.parse(data);
          const piece = parsed.choices?.[0]?.delta?.content ?? parsed.response ?? "";
          if (typeof piece === "string" && piece) {
            written += piece;
            onText(written);
          }
        } catch {
          // A line that is not JSON carries no text.
        }
      });
    function consume(final) {
      if (!onText) return;
      buffer += xhr.responseText.slice(seen).replace(/\r\n/g, "\n");
      seen = xhr.responseText.length;
      const events = buffer.split("\n\n");
      buffer = final ? "" : events.pop();
      events.forEach(parse);
    }
    register?.(() => fail("cancelled"));
    xhr.open("POST", `${ASSISTANT_SERVICE}${path}`);
    xhr.setRequestHeader("content-type", "application/json");
    xhr.setRequestHeader("x-topbuilder-app", "topbuilder-mobile");
    xhr.onprogress = () => {
      if (settled || xhr.status !== 200) return;
      clearTimeout(timer);
      timer = setTimeout(() => fail("stalled"), 15000);
      consume(false);
    };
    xhr.onload = () => {
      if (settled) return;
      clearTimeout(timer);
      if (xhr.status !== 200) {
        settled = true;
        let code = "unavailable";
        try {
          code = JSON.parse(xhr.responseText)?.error || code;
        } catch {
          // Not JSON: the code stays "unavailable".
        }
        reject(new Problem(code));
        return;
      }
      consume(true);
      settled = true;
      resolve({ header: (name) => xhr.getResponseHeader(name) || "", body: xhr.responseText, written });
    };
    xhr.onerror = () => fail("network");
    xhr.send(JSON.stringify(body));
  });
}

// Text as paragraphs and lists: lines that start with "- " become list items.
function Formatted({ value, style }) {
  const blocks = [];
  let lines = [];
  let items = [];
  const flush = () => {
    if (lines.length) blocks.push({ kind: "p", lines });
    if (items.length) blocks.push({ kind: "ul", items });
    lines = [];
    items = [];
  };
  String(value)
    .split("\n")
    .forEach((raw) => {
      const line = raw.trim();
      if (!line) flush();
      else if (/^-\s+/.test(line)) {
        if (lines.length) flush();
        items.push(line.replace(/^-\s+/, ""));
      } else {
        if (items.length) flush();
        lines.push(line);
      }
    });
  flush();
  return (
    <View style={{ gap: 8 }}>
      {blocks.map((block, index) =>
        block.kind === "p" ? (
          <Text key={index} style={style}>{block.lines.join("\n")}</Text>
        ) : (
          <View key={index} style={{ gap: 4 }}>
            {block.items.map((item) => (
              <View key={item} style={{ flexDirection: "row", gap: 8 }}>
                <Text style={style}>•</Text>
                <Text style={[style, { flex: 1 }]}>{item}</Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

function Draft({ draft, onUse, onRestart }) {
  const rows = [
    [text.draftLabels.service, copy.services[draft.service]],
    [text.draftLabels.postal, draft.postal || text.notGiven],
    [text.draftLabels.timeline, label(copy.match.timelines, draft.timeline)],
    [text.draftLabels.budget, label(copy.match.budgets, draft.budget)],
  ];
  return (
    <View style={styles.draft}>
      {rows.map(([name, value]) => (
        <View key={name} style={styles.draftRow}>
          <Text style={styles.draftName}>{name}</Text>
          <Text style={styles.draftValue}>{value}</Text>
        </View>
      ))}
      <Text style={styles.draftText}>{draft.description}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <Button size="sm" onPress={onUse}>{text.useDraft}</Button>
        <Button size="sm" variant="quiet" onPress={onRestart}>{text.restart}</Button>
      </View>
    </View>
  );
}

// The start of a reply, as VoiceOver and TalkBack say it when it arrives: at
// most its first 200 characters, ended at a whole word, without the dashes
// that start its list items. The rest is read in the conversation.
function spokenStart(value) {
  const words = String(value || "").replace(/^\s*-\s+/gm, "").replace(/\s+/g, " ").trim();
  if (words.length <= 200) return words;
  const cut = words.slice(0, 200);
  const end = cut.lastIndexOf(" ");
  return end > 0 ? cut.slice(0, end) : cut;
}

export function AssistantScreen() {
  const app = useApp();
  const { nav } = app;
  const [messages, setMessages] = useState(session.messages);
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState("");
  const [input, setInput] = useState("");
  const scrollRef = useRef(null);
  const cancel = useRef(null);
  const live = useRef(true);
  const timer = useRef(0);

  useEffect(
    () => () => {
      // Leaving the screen ends a call under way; the conversation is kept.
      live.current = false;
      cancel.current?.();
      clearTimeout(timer.current);
    },
    [],
  );

  function add(message) {
    session.messages = [...session.messages, message];
    if (live.current) setMessages(session.messages);
  }

  function finish(flow, reply) {
    session.flow = flow;
    // A step of the request, or the request itself: not part of what a model is told later.
    const local = reply.topic !== "model" && Boolean(flow?.ask || reply.draft);
    add({ from: "bot", ...reply, local });
    if (live.current) {
      setBusy(false);
      setWriting("");
      const said = spokenStart(reply.text);
      if (said) AccessibilityInfo.announceForAccessibility(said);
    }
  }

  const conversation = () => conversationFor(session.messages, text.starters);

  // Asks the model. `step` is what the phone would have replied: it is used if
  // the model cannot be reached, and says what follows the model's answer.
  async function answerWithModel(step) {
    try {
      let result;
      try {
        result = await callService("/chat", { messages: conversation(), ...(session.flow?.service ? { service: session.flow.service } : {}) }, {
          patience: 15000,
          onText: (soFar) => live.current && setWriting(tidyReply(soFar)),
          register: (stop) => (cancel.current = stop),
        });
      } catch (error) {
        // Cut off part-way: what arrived is kept if it reads as an answer, up to its last full sentence.
        const whole = tidyReply(error?.written || "").match(/^[\s\S]*[.!?](?=\s|$)/)?.[0] || "";
        if (error?.code === "cancelled" || whole.length < 80) throw error;
        result = { header: () => "", written: whole };
      }
      const answer = tidyReply(result.written);
      if (!answer) throw new Problem("empty");
      session.told = false;
      const reading = result
        .header("x-assistant-sources")
        .split(",")
        .filter(Boolean)
        .map((id) => guides.find((guide) => guide.id === id))
        .filter(Boolean)
        .map((guide) => [text.readGuide(guide.title), links.guide(guide.id)]);
      const { after, choices, links: own = [] } = step.ask;
      const drafted = session.messages.some((message) => message.draft);
      finish(step.flow, {
        topic: "model",
        said: answer,
        text: after ? `${answer}\n\n${after}` : answer,
        links: own.length ? own : reading,
        choices: after ? choices || [] : drafted ? [] : [[text.starters[0], "start"]],
      });
    } catch (error) {
      if (error?.code === "cancelled") {
        // The person left the screen: the browser's own reply stands in, quietly.
        finish(step.flow, step.reply);
        return;
      }
      rest(error?.code);
      // Said once, so the person knows why the answers have changed. It must
      // not claim an answer came from the guides when they had none.
      const quoted = /^(guide|help):/.test(step.reply.topic || "");
      const note = session.told ? "" : quoted ? text.offline : text.offlineNone;
      session.told = true;
      finish(step.flow, { ...step.reply, note });
    } finally {
      cancel.current = null;
    }
  }

  // What the person has already said about the project is read out of the
  // conversation, so the questions that follow are only the ones still open.
  async function draftWithModel(step) {
    let { flow, reply } = step;
    try {
      const response = await callService("/draft", { messages: conversation() }, { patience: 12000, register: (stop) => (cancel.current = stop) });
      const found = JSON.parse(response.body);
      const known = { ...step.flow };
      const noted = [];
      if (!known.service && serviceKeys.includes(found?.service)) {
        known.service = found.service;
        noted.push(copy.services[found.service].toLowerCase());
      }
      const postal = typeof found?.postal === "string" && found.postal ? parsePostal(found.postal) : null;
      if (known.postal === undefined && postal?.fsa) {
        known.postal = postal.value;
        noted.push(text.notedPostal(postal.value));
      }
      const timeline = label(copy.match.timelines, found?.timeline);
      if (!known.timeline && timeline) {
        known.timeline = found.timeline;
        noted.push(text.notedTimeline(timeline));
      }
      const budget = found?.budget ? label(copy.match.budgets, found.budget) : "";
      if (known.budget === undefined && budget) {
        known.budget = found.budget;
        noted.push(text.notedBudget(budget));
      }
      const description = typeof found?.description === "string" ? found.description.replace(/\s+/g, " ").trim().slice(0, 700) : "";
      if ((!known.description || known.description.length < 25) && description.length >= 25) {
        known.description = description;
        noted.push(text.notedDescription);
      }
      if (noted.length) {
        const next = engine.nextStep({ ...known, ask: undefined });
        flow = next.flow;
        reply = { ...next.reply, text: next.reply.draft ? text.draftFromTalk : `${text.noted(noted)}\n\n${next.reply.text}` };
      }
    } catch (error) {
      if (error?.code !== "cancelled") rest(error?.code);
    } finally {
      cancel.current = null;
    }
    finish(flow, reply);
  }

  function say(message, choice = "") {
    const said = message.trim();
    if (busy || !said) return;
    const idle = !session.flow?.ask || session.flow.ask === "done";
    const step = engine.reply(said, { flow: session.flow, choice });
    // An answer to a step of the request (a postal code, a budget) is for the form only.
    add({ from: "you", text: said, local: !idle && !step.ask });
    setInput("");
    setBusy(true);
    setWriting("");
    if (step.ask && canCall()) {
      answerWithModel(step);
      return;
    }
    // A request has just been started: see what the conversation already holds.
    const starting = idle && step.flow?.ask && step.flow.ask !== "done" && choice !== "restart";
    const spoken = session.messages.filter((item) => item.from === "you" && !text.starters.includes(item.text)).reduce((sum, item) => sum + item.text.length, 0);
    if (starting && spoken >= 60 && canCall()) {
      draftWithModel(step);
      return;
    }
    // A short pause so the reply does not appear before the question has been read.
    timer.current = setTimeout(() => finish(step.flow, step.reply), 550);
  }

  function choose(name, value) {
    const underWay = session.flow?.ask && session.flow.ask !== "done";
    if (value === "start") {
      if (!underWay) say(text.starters[0]);
    } else say(name, value);
  }

  function follow(target) {
    const [route, param = ""] = target.split("/");
    if (route === "guide") nav.push("guide", { id: param });
    else if (route === "checklist") nav.openTab("checklists", param ? { service: param } : undefined);
    else if (route === "match") nav.openTab("match", param ? { service: param } : undefined);
    else nav.push(route, param ? { section: param } : undefined);
  }

  function useDraft(draft) {
    session.flow = null;
    add({ from: "bot", text: text.filled });
    app.setMatch((held) => {
      const base = held.done ? { ...held, done: null, step: 1 } : held;
      return { ...base, service: draft.service, postal: draft.postal || base.postal, timeline: draft.timeline || base.timeline, budget: draft.budget, description: draft.description, step: 2, errors: {} };
    });
    nav.openTab("match");
    app.toast(text.filledToast);
  }

  const last = messages.length - 1;
  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.title} accessibilityRole="header">{text.title}</Text>
        <Text style={styles.note}>{text.note}</Text>
      </View>
      {/* Not a live region: TalkBack would read a reply as it is written, and
          again when finish() has it said. */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.log}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.map((message, index) => {
          const mine = message.from === "you";
          return (
            <View key={index} style={[styles.message, mine && styles.messageMine]}>
              <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleBot]}>
                <Formatted value={message.text} style={[styles.bubbleText, mine && { color: colors.paper }]} />
              </View>
              {message.note ? <Text style={styles.aside}>{message.note}</Text> : null}
              {message.draft ? <Draft draft={message.draft} onUse={() => useDraft(message.draft)} onRestart={() => say(text.restart, "restart")} /> : null}
              {message.links?.length ? (
                <View style={{ paddingHorizontal: 4 }}>
                  {message.links.map(([name, target]) => (
                    <LinkText key={name} onPress={() => follow(target)}>{name}</LinkText>
                  ))}
                </View>
              ) : null}
              {index === last && !busy && message.choices?.length ? (
                <View style={styles.choices}>
                  {message.choices.map(([name, value]) => (
                    <Chip key={name} onPress={() => choose(name, value)}>{name}</Chip>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
        {busy ? (
          <View style={styles.message} accessibilityLabel={text.typing}>
            <View style={[styles.bubble, styles.bubbleBot]}>
              {writing ? <Formatted value={writing} style={styles.bubbleText} /> : <Text style={[styles.bubbleText, { color: colors.ink3 }]}>…</Text>}
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.form}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={text.placeholder}
          placeholderTextColor={colors.ink3}
          style={styles.input}
          maxLength={600}
          returnKeyType="send"
          onSubmitEditing={() => say(input)}
          blurOnSubmit={false}
          accessibilityLabel={text.placeholder}
        />
        <Pressable onPress={() => say(input)} disabled={busy || !input.trim()} accessibilityRole="button" accessibilityLabel={text.send} style={[styles.send, (busy || !input.trim()) && { opacity: 0.5 }]}>
          <Ionicons name="send" size={20} color={colors.ink} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  top: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  title: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  note: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.ink3 },
  log: { padding: 16, gap: 14, width: "100%", maxWidth: 760, alignSelf: "center" },
  message: { gap: 8, alignItems: "flex-start", maxWidth: "92%" },
  messageMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  bubble: { borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10 },
  bubbleBot: { backgroundColor: colors.sheet, borderTopLeftRadius: radius.sm },
  bubbleMine: { backgroundColor: colors.ink, borderTopRightRadius: radius.sm },
  bubbleText: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.ink },
  aside: { fontFamily: fonts.regular, fontStyle: "italic", fontSize: 13, lineHeight: 18, color: colors.ink3, paddingHorizontal: 4 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  draft: { alignSelf: "stretch", gap: 8, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, padding: 14, backgroundColor: colors.paper },
  draftRow: { flexDirection: "row", gap: 12 },
  draftName: { width: 96, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink2 },
  draftValue: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  draftText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink, paddingVertical: 4 },
  form: { flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.paper },
  input: { flex: 1, minHeight: 46, borderWidth: 1.5, borderColor: colors.field, borderRadius: radius.md, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  send: { width: 46, height: 46, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
});
