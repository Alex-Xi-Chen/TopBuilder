// What there is to read, most of it under Account: Help, How it works, For contractors, About,
// How we review contractors and the legal pages, with the website's texts. And the Contact
// form of 1.2.0, until Task 15 rebuilds it.
import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { texts } from "../app-copy";
import { useApp, WEBSITE } from "../app-context";
import { ChoiceRows, Field } from "../fields";
import { addressToShow } from "../format";
import { helpItems, searchHelp } from "../help-answers";
import { useOutcome, useSearch } from "../nav/header";
import { onAskedAgain, open, SLIDE } from "../nav/open";
import { sendDocument, displayName } from "../services";
import { messages, theseForms } from "../stores";
import { useTextSize } from "../text-size";
import { colors, LARGE_TEXT_SCALE, markSize, radius, type, wholeWords } from "../theme";
import { Actions, Button, Card, Group, H2, Heading, Icon, LinkText, MessageArt, moveFocusTo, Nothing, P, PageHead, PageTitle, Point, Row, rowLook, Screen, Small, SmallPrint, Text, useLine, WholeWords } from "../ui";
import { copy } from "../web/content";
import { serviceKeys } from "../web/data";
import { LegalLinks } from "./match";
import { isEmail, showFieldErrors } from "./shared";
import { TourCard } from "./tour";

// Opens a web page or an email outside the app. Linking.openURL fails when
// nothing on the phone can (a work profile with no browser, or a phone with no
// email app): then the person is told, as the tap would otherwise do nothing.
function openOutside(url) {
  Linking.openURL(url).catch(() => messages.say(texts.notOpened));
}

// What a page says, as a few passages in one white group: each [its title, its text].
function Passages({ title, items }) {
  return (
    <Group title={title}>
      {items.map(([name, text]) => (
        <View key={name} style={styles.passage}>
          <Heading style={type.h3}>{name}</Heading>
          <Text style={type.lead}>{text}</Text>
        </View>
      ))}
    </Group>
  );
}
const numbered = (items) => items.map(([title, text], index) => [`${index + 1}. ${title}`, text]);

// What a page ends with: a few words, and beneath them what can be done now.
function Closing({ title, text, children }) {
  return (
    <Group title={title}>
      <View style={styles.words}>
        <Text style={type.body}>{text}</Text>
        {children}
      </View>
    </Group>
  );
}

// Questions, by their keys in helpItems, each with its answer right below it once it is
// pressed, until it is pressed again. Opening one never closes another: what stood below
// that would move up, the answer just opened from under the finger.
function useOpened() {
  const [opened, setOpened] = useState([]);
  const press = (key) => setOpened((now) => (now.includes(key) ? now.filter((other) => other !== key) : [...now, key]));
  return { opened, press };
}
function Questions({ title, keys, opened, press }) {
  const mark = markSize(22, useTextSize());
  return (
    <Group title={title}>
      {keys.map((key) => {
        const [question, answer] = helpItems[key];
        const isOpen = opened.includes(key);
        return (
          <View key={key}>
            <Pressable onPress={() => press(key)} accessibilityRole="button" aria-expanded={isOpen} style={rowLook}>
              <View style={styles.question}>
                <WholeWords less={2 * 16 + 12 + mark} style={type.row}>{question}</WholeWords>
              </View>
              <Icon name={isOpen ? "remove" : "add"} size={mark} color={colors.ink3} />
            </Pressable>
            {isOpen ? <Text style={[type.lead, styles.answer]}>{answer}</Text> : null}
          </View>
        );
      })}
    </Group>
  );
}

// The search in its bar shows the groups with what it finds in them. What is open there stays
// so, and is open again when the search is over.
export function HelpScreen() {
  const { typed, clear, page } = useSearch(copy.help.search);
  const questions = useOpened();
  const groups = searchHelp(typed);
  const nothing = groups.length ? "" : copy.help.empty;
  useOutcome(typed, nothing);
  return (
    <Screen {...page} contentStyle={styles.page}>
      {nothing ? (
        <Nothing action={[copy.guides.clear, clear]}>{nothing}</Nothing>
      ) : (
        groups.map(([title, keys]) => <Questions key={title} title={title} keys={keys} {...questions} />)
      )}
      <Closing title={copy.help.contactTitle} text={copy.help.contactLead}>
        <Button block onPress={() => open.contact()}>{copy.help.contactButton}</Button>
      </Closing>
    </Screen>
  );
}

// The five steps, with the public website's points where they differ from its demo's
// (copy.how.livePoints). `params.section`, a step's id, is the one it is opened at: from a
// contractor's profile, and from an answer in Ask. It is at the top of the page then, and
// VoiceOver goes on from its heading, each time that it is asked for, also where the page
// lies beneath the sheet that it was asked for in. In between the page stays where the person
// has moved it.
export function HowScreen({ route: { key, params } }) {
  const section = params?.section;
  const navigation = useNavigation();
  const scrollRef = useRef(null);
  const heading = useRef(null);
  const place = useRef(undefined);
  useEffect(() => {
    if (!heading.current) return undefined;
    // VoiceOver is led once everything stands still: iOS puts it at the top of a page that has
    // just slid in, or that a sheet has uncovered.
    let timer;
    const lead = () => {
      clearTimeout(timer);
      timer = setTimeout(() => navigation.isFocused() && moveFocusTo(heading.current), SLIDE);
    };
    lead();
    const end = onAskedAgain(key, () => {
      scrollRef.current?.openAt(place.current, { again: true });
      lead();
    });
    return () => {
      clearTimeout(timer);
      end();
    };
  }, [navigation, key]);
  return (
    <Screen scrollRef={scrollRef} contentStyle={styles.page}>
      {copy.how.steps.map((step, index) => {
        const here = step.id === section;
        const onLayout = ({ nativeEvent: { layout } }) => {
          place.current = layout.y;
          scrollRef.current?.openAt(layout.y);
        };
        return (
          <View key={step.id} style={styles.step} onLayout={here ? onLayout : undefined}>
            <Heading ref={here ? heading : undefined}>{`${index + 1}. ${step.title}`}</Heading>
            <HowStep step={step} />
            {step.id === "compare" ? <TourCard /> : null}
          </View>
        );
      })}
      <Closing title={copy.how.closingTitle} text={copy.how.closingLead}>
        <Button block onPress={() => open.request()}>{copy.nav.match}</Button>
        <LinkText onPress={() => open.forContractors()}>{copy.how.closingPros}</LinkText>
      </Closing>
    </Screen>
  );
}

const standing = { open: colors.ok, try: colors.ok }; // what is not open yet is grey
function HowStep({ step: { id, body, points, status, actions } }) {
  return (
    <Group>
      <View style={styles.words}>
        {body.map((text) => <Text key={text} style={type.body}>{text}</Text>)}
        {(copy.how.livePoints[id] || points || []).map((text) => (
          <Point key={text}>{text}</Point>
        ))}
        {status.map(([name, state]) => (
          <Point key={name} beside look={type.second} mark={<View style={[styles.dot, { backgroundColor: standing[state] || colors.ink3 }]} />}>
            {`${name}: ${copy.how.statusText[state]}`}
          </Point>
        ))}
        {/* Get matched is what the page leads to: the other buttons are second ones. */}
        {id === "plan" || actions.length ? (
          <Actions>
            {id === "plan" ? <Button size="sm" variant="secondary" onPress={() => open.ask()}>{copy.assistant.launcher}</Button> : null}
            {actions.map(([label, target]) => (
              <Button key={label} size="sm" variant={target === "match" ? "primary" : "secondary"} onPress={() => open.website(target)}>{label}</Button>
            ))}
          </Actions>
        ) : null}
      </View>
    </Group>
  );
}

// What a contractor gets and how joining works. The website's first step speaks of the form
// "below". Until Task 15 puts the application into the sheet it stands at the page's end.
const joining = copy.pros.steps.map(([title, text], index) => [title, index ? text : text.replace(/^[^.]*/, texts.pros.tellUs)]);

export function ProsScreen() {
  const scrollRef = useRef(null);
  const questions = useOpened();
  return (
    <Screen scrollRef={scrollRef} contentStyle={styles.page}>
      <View style={styles.opening}>
        <Heading>{copy.pros.title}</Heading>
        <Text style={type.lead}>{copy.pros.lead}</Text>
      </View>
      <Passages items={copy.pros.benefits} />
      <Passages title={copy.pros.stepsTitle} items={numbered(joining)} />
      <Questions title={copy.pros.faqTitle} keys={copy.pros.faqKeys} {...questions} />
      <Application scrollRef={scrollRef} />
    </Screen>
  );
}

const emptyApplication = { company: "", contactName: "", email: "", phone: "", city: "", service: "home", intro: "" };
// The fields checked before an application is sent, in the order shown.
const applicationChecked = ["company", "contactName", "email", "phone", "city"];

// The contractor application of 1.2.0. What is typed is kept at app level
// (`prosDraft`, see App.js), as the Contact form's is, so that Back does not
// lose it. Sent with a field to fix, the page, whose `scrollRef` it gets, scrolls
// to the first and puts the cursor in it, and VoiceOver and TalkBack say how many
// fields need attention.
function Application({ scrollRef }) {
  const { prosDraft, setProsDraft } = useApp();
  const values = { ...emptyApplication, ...prosDraft };
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // Where the form is in the page and each field is in the form, and the
  // fields' inputs, by key.
  const formAt = useRef(0);
  const places = useRef({});
  const inputs = useRef({});
  const set = (key) => (value) => {
    setProsDraft((draft) => ({ ...draft, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const field = (key) => ({
    value: values[key],
    onChangeText: set(key),
    error: errors[key],
    inputRef: (element) => {
      inputs.current[key] = element;
    },
    onLayout: (event) => (places.current[key] = event.nativeEvent.layout.y),
  });

  async function submit() {
    const clean = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));
    const next = {};
    ["company", "contactName", "phone", "city"].forEach((key) => {
      if (!clean[key]) next[key] = "Fill in this field.";
    });
    if (!isEmail(clean.email)) next.email = copy.authErrors["auth/invalid-email"];
    if (Object.keys(next).length) {
      setErrors(next);
      showFieldErrors(next, applicationChecked, {
        scrollRef,
        placeOf: (key) => (places.current[key] === undefined ? undefined : formAt.current + places.current[key]),
        focus: (key) => inputs.current[key]?.focus(),
      });
      return;
    }
    setBusy(true);
    const stillTheirs = theseForms();
    const result = await sendDocument("contractorApplications", { ...clean, status: "new" });
    if (!stillTheirs()) return;
    setBusy(false);
    if (!result.ok) {
      messages.say(result.message);
      return;
    }
    // The application sent is cleared, unless it was changed while it was
    // being sent.
    setProsDraft((draft) => {
      const now = { ...emptyApplication, ...draft };
      return Object.keys(clean).every((key) => now[key].trim() === clean[key]) ? {} : draft;
    });
    setSent(true);
    messages.say(copy.pros.submitted);
  }

  return (
    <View style={styles.form} onLayout={(event) => (formAt.current = event.nativeEvent.layout.y)}>
      <Heading>{copy.pros.formTitle}</Heading>
      {sent ? (
        <>
          <MessageArt />
          <Text style={type.body}>{copy.pros.submitted}</Text>
          <LinkText onPress={() => setSent(false)}>{texts.application.another}</LinkText>
        </>
      ) : (
        <>
          <Field label={copy.pros.company} {...field("company")} maxLength={120} textContentType="organizationName" />
          <Field label={copy.pros.contactName} {...field("contactName")} maxLength={100} autoComplete="name" textContentType="name" />
          <Field label={copy.pros.email} {...field("email")} maxLength={200} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
          <Field label={copy.pros.phone} {...field("phone")} maxLength={40} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          <Field label={copy.pros.city} {...field("city")} maxLength={80} textContentType="addressCity" />
          <ChoiceRows label={copy.pros.service} options={serviceKeys.map((key) => ({ value: key, title: copy.services[key] }))} value={values.service} onChange={set("service")} />
          <Field label={copy.pros.intro} hint={copy.pros.introHint} value={values.intro} onChangeText={set("intro")} multiline maxLength={2000} />
          <SmallPrint>
            {`${copy.pros.consent} `}
            <LegalLinks />.
          </SmallPrint>
          <Button onPress={submit} busy={busy}>{busy ? copy.pros.sending : copy.pros.submit}</Button>
        </>
      )}
    </View>
  );
}

export function AboutScreen() {
  return (
    <Screen contentStyle={styles.page}>
      <Text style={type.lead}>{copy.about.lead}</Text>
      <Passages items={copy.about.sections} />
      <Closing text={copy.about.contact}>
        <Button block onPress={() => open.contact()}>{copy.about.contactButton}</Button>
      </Closing>
    </Screen>
  );
}

export function ReviewScreen() {
  return (
    <Screen contentStyle={styles.page}>
      <Text style={type.lead}>{copy.review.lead}</Text>
      <Passages items={numbered(copy.review.steps)} />
      <Text style={type.body}>{copy.review.after}</Text>
      <Group>
        <Row title={copy.review.guideLink} onPress={() => open.guide("contractor-estimates")} />
      </Group>
    </Screen>
  );
}

// The Contact form. What is typed is kept at app level (`contactDraft`, see
// App.js), so Back or Close does not lose it: each field as typed, or, until it
// is, the name and email of the account signed in. Report on a review opens it
// with `params.message` (see useReportOrBlock), which takes the place of the
// message in the draft, once: the page's params then forget it.
export function ContactScreen({ route }) {
  const app = useApp();
  const { nav, user, contactDraft, setContactDraft } = app;
  const scrollRef = useRef(null);
  const opening = typeof route.params?.message === "string" ? route.params.message : null;
  useEffect(() => {
    if (opening === null) return;
    setContactDraft((draft) => ({ ...draft, message: opening }));
    nav.setParams({ message: undefined });
  }, []);
  const values = {
    name: contactDraft.name ?? (user ? displayName(user, app.profile) : ""),
    email: contactDraft.email ?? (user?.email || ""),
    message: opening ?? contactDraft.message ?? "",
  };
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [doneEmail, setDoneEmail] = useState("");
  const set = (key) => (value) => {
    setContactDraft((draft) => ({ ...draft, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const mail = () => openOutside(`mailto:${copy.contact.address}`);

  async function submit() {
    const clean = { name: values.name.trim(), email: values.email.trim(), message: values.message.trim() };
    const next = {};
    if (!clean.name) next.name = "Enter your name.";
    if (!isEmail(clean.email)) next.email = copy.authErrors["auth/invalid-email"];
    if (!clean.message) next.message = "Write your message.";
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setBusy(true);
    const stillTheirs = theseForms();
    const result = await sendDocument("contactMessages", clean);
    if (!stillTheirs()) return;
    setBusy(false);
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    setDoneEmail(clean.email);
    // The message sent is cleared, and only it: a send can end after the
    // person has left this screen and the draft holds another message by
    // then (a report opened from a review, say), or one changed meanwhile.
    setContactDraft((draft) => ((draft.message ?? "").trim() === clean.message ? { ...draft, message: "" } : draft));
    scrollRef.current?.scrollToTop();
  }

  if (doneEmail) {
    return (
      <Screen>
        <Card style={{ gap: 18, marginTop: 12 }}>
          <MessageArt />
          <PageTitle>{copy.contact.doneTitle}</PageTitle>
          <Text style={type.lead}>{copy.contact.done(doneEmail)}</Text>
          <P>
            {`${copy.contact.doneNote} `}
            <LinkText inline onPress={mail}>{copy.contact.address}</LinkText>.
          </P>
          <H2>{copy.contact.doneNext}</H2>
          <View style={{ gap: 12 }}>
            <Button block onPress={() => nav.openTab("guides")}>{copy.contact.doneGuides}</Button>
            <Button block variant="secondary" onPress={() => nav.openTab("checklists")}>{copy.contact.doneChecklists}</Button>
          </View>
          <LinkText onPress={() => setDoneEmail("")}>{copy.contact.another}</LinkText>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scrollRef={scrollRef}>
      <PageHead title={copy.contact.title} lead={copy.contact.lead}>
        <LinkText onPress={mail}>{copy.contact.address}</LinkText>
      </PageHead>
      <Card>
        <Field label={copy.contact.name} value={values.name} onChangeText={set("name")} error={errors.name} maxLength={100} autoComplete="name" textContentType="name" />
        <Field label={copy.contact.email} value={values.email} onChangeText={set("email")} error={errors.email} maxLength={200} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
        <Field label={copy.contact.message} value={values.message} onChangeText={set("message")} error={errors.message} multiline maxLength={4000} />
        <Small>
          {`${copy.contact.consent} `}
          <LegalLinks />.
        </Small>
        <Button onPress={submit} busy={busy}>{busy ? copy.contact.sending : copy.contact.submit}</Button>
      </Card>
    </Screen>
  );
}

// The Privacy Policy and the Terms, the website's own text. Their first sentences belong to
// it: that somebody agrees to the Terms by creating an account or sending a request stands
// nowhere else. Both end with a link to their latest version on the website (`#privacy` and
// `#terms` there).
export function LegalScreen({ route }) {
  const name = route.name === "Privacy" ? "privacy" : "terms";
  const { lead, updated, sections } = copy.legal[name];
  // An address goes to the next line as a whole, as every word does, and may break only in text
  // so large that it is longer than a line, which is shorter where a point's sign stands beside
  // it (see Point in ui.js). (The letters of the phone's own font are at most 0.87 times as wide
  // as those that wholeWords knows.)
  const [size, line] = [useTextSize(), useLine()];
  const { fontSize } = type.body;
  const shown = (text, room = line) => (wholeWords(text, 0.87 * fontSize, room) < size ? addressToShow(text) : text);
  const lineOfPoint = size > LARGE_TEXT_SCALE ? line : line - 10 - fontSize * size;
  return (
    <Screen>
      <Text accessibilityLabel={lead} style={type.lead}>{shown(lead)}</Text>
      <SmallPrint>{updated}</SmallPrint>
      <View style={styles.note}>
        <Text style={type.body}>{texts.legal[name]}</Text>
      </View>
      {sections.map(([heading, items]) => (
        <View key={heading} style={styles.section}>
          <Heading>{heading}</Heading>
          {items.length > 1
            ? items.map((item) => <Point key={item} accessibilityLabel={item} mark={<Text style={type.body}>•</Text>}>{shown(item, lineOfPoint)}</Point>)
            : <Text accessibilityLabel={items[0]} style={type.body}>{shown(items[0])}</Text>}
        </View>
      ))}
      <View>
        <LinkText onPress={() => open.contact()}>{copy.contact.title}</LinkText>
        <LinkText label={texts.legal.latest} onPress={() => openOutside(`${WEBSITE}#${name}`)}>{shown(texts.legal.latest)}</LinkText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 28 },
  passage: { gap: 4, paddingHorizontal: 16, paddingVertical: 12 },
  words: { gap: 12, padding: 16 },
  question: { flex: 1 },
  answer: { paddingHorizontal: 16, paddingBottom: 14 },
  step: { gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  opening: { gap: 8 },
  form: { gap: 16 },
  note: { padding: 16, borderRadius: radius.lg, backgroundColor: colors.sheet },
  section: { gap: 10 },
});
